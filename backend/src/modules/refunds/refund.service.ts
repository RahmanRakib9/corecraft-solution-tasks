import mongoose from "mongoose";
import { z } from "zod";
import { Booking } from "../../models/Booking";
import { Event } from "../../models/Event";
import { Refund } from "../../models/Refund";
import { AppError } from "../../utils/errors";

export const refundSchema = z.object({ reason: z.string().min(5).max(500) });
export const refundActionSchema = z.object({
  action: z.enum(["APPROVE", "REJECT", "PROCESS"])
});

export async function requestRefund(bookingId: string, customerId: string, reason: string) {
  const session = await mongoose.startSession();
  try {
    let created;
    await session.withTransaction(async () => {
      const booking = await Booking.findOne({ _id: bookingId }).session(session);
      if (!booking) throw new AppError(404, "Booking not found", "NOT_FOUND");
      if (booking.customerId.toString() !== customerId) throw new AppError(403, "Forbidden", "FORBIDDEN");
      if (booking.status !== "CONFIRMED") throw new AppError(409, "Only confirmed bookings are eligible", "REFUND_NOT_ELIGIBLE");
      const event = await Event.findById(booking.eventId).session(session);
      if (!event) throw new AppError(404, "Event not found", "NOT_FOUND");
      if (event.eventDate.getTime() - Date.now() < 24 * 60 * 60 * 1000) {
        throw new AppError(409, "Refund requests must be made at least 24 hours before the event", "REFUND_WINDOW_CLOSED");
      }
      if (await Refund.exists({ bookingId }).session(session)) {
        throw new AppError(409, "Refund already requested", "DUPLICATE_REFUND");
      }
      const bookingUpdate = await Booking.updateOne(
        { _id: bookingId, status: "CONFIRMED" },
        { $set: { status: "REFUND_REQUESTED" } },
        { session }
      );
      if (bookingUpdate.modifiedCount !== 1) throw new AppError(409, "Booking changed concurrently", "REFUND_STATE_CONFLICT");
      created = (await Refund.create([{
        bookingId, customerId, eventId: event._id, amount: booking.totalAmount,
        reason, status: "PENDING", requestedAt: new Date()
      }], { session }))[0];
    });
    return created;
  } finally {
    await session.endSession();
  }
}

export async function processRefund(refundId: string, action: "APPROVE" | "REJECT" | "PROCESS", userId: string, role: string) {
  const session = await mongoose.startSession();
  try {
    let refund;
    await session.withTransaction(async () => {
      refund = await Refund.findById(refundId).session(session);
      if (!refund) throw new AppError(404, "Refund not found", "NOT_FOUND");
      const event = await Event.findById(refund.eventId).session(session);
      if (!event) throw new AppError(404, "Event not found", "NOT_FOUND");
      if (role !== "ADMIN" && event.organizerId.toString() !== userId) throw new AppError(403, "Forbidden", "FORBIDDEN");

      if (action === "APPROVE") {
        if (refund.status !== "PENDING") throw new AppError(409, "Refund is not pending", "REFUND_STATE_CONFLICT");
        const updated = await Refund.updateOne(
          { _id: refund._id, status: "PENDING" },
          { $set: { status: "APPROVED" } },
          { session }
        );
        if (updated.modifiedCount !== 1) throw new AppError(409, "Refund changed concurrently", "DUPLICATE_REFUND");
      } else if (action === "REJECT") {
        if (refund.status !== "PENDING") throw new AppError(409, "Only pending refunds can be rejected", "REFUND_STATE_CONFLICT");
        const refundUpdate = await Refund.updateOne(
          { _id: refund._id, status: "PENDING" },
          { $set: { status: "REJECTED", processedAt: new Date() } },
          { session }
        );
        if (refundUpdate.modifiedCount !== 1) throw new AppError(409, "Refund changed concurrently", "DUPLICATE_REFUND");
        const bookingUpdate = await Booking.updateOne(
          { _id: refund.bookingId, status: "REFUND_REQUESTED" },
          { $set: { status: "CONFIRMED" } },
          { session }
        );
        if (bookingUpdate.modifiedCount !== 1) throw new AppError(409, "Booking state conflict", "REFUND_STATE_CONFLICT");
      } else {
        if (refund.status !== "APPROVED") throw new AppError(409, "Refund must be approved before processing", "REFUND_STATE_CONFLICT");
        const booking = await Booking.findOne({ _id: refund.bookingId, status: "REFUND_REQUESTED" }).session(session);
        if (!booking) throw new AppError(409, "Booking is not eligible for refund processing", "REFUND_STATE_CONFLICT");
        if (event.eventDate <= new Date()) throw new AppError(409, "Cannot process refunds after event starts", "EVENT_STARTED");

        const refundUpdate = await Refund.updateOne(
          { _id: refund._id, status: "APPROVED" },
          { $set: { status: "PROCESSED", processedAt: new Date() } },
          { session }
        );
        if (refundUpdate.modifiedCount !== 1) throw new AppError(409, "Refund already processed", "DUPLICATE_REFUND");
        const bookingUpdate = await Booking.updateOne(
          { _id: booking._id, status: "REFUND_REQUESTED" },
          { $set: { status: "REFUNDED", refundedAt: new Date() } },
          { session }
        );
        if (bookingUpdate.modifiedCount !== 1) throw new AppError(409, "Refund already processed", "DUPLICATE_REFUND");

        const eventUpdate = await Event.updateOne(
          { _id: event._id, availableCapacity: { $lte: event.totalCapacity - booking.quantity } },
          { $inc: { availableCapacity: booking.quantity } },
          { session }
        );
        if (eventUpdate.modifiedCount !== 1) throw new AppError(409, "Inventory could not be restored", "INVENTORY_CONFLICT");
        const ticketType = event.ticketTypes.find(ticket => ticket.name === booking.ticketType);
        if (!ticketType) throw new AppError(409, "Ticket type not found", "INVENTORY_CONFLICT");
        const ticketUpdate = await Event.updateOne(
          {
            _id: event._id,
            "ticketTypes.name": booking.ticketType,
            "ticketTypes.availableQuantity": { $lte: ticketType.totalQuantity - booking.quantity }
          },
          { $inc: { "ticketTypes.$.availableQuantity": booking.quantity } },
          { session }
        );
        if (ticketUpdate.modifiedCount !== 1) throw new AppError(409, "Inventory could not be restored", "INVENTORY_CONFLICT");
      }
    });
    return Refund.findById(refundId);
  } finally {
    await session.endSession();
  }
}
