import mongoose from "mongoose";
import { z } from "zod";
import { Event } from "../../models/Event";
import { Booking } from "../../models/Booking";
import { PromoCode } from "../../models/PromoCode";
import { env } from "../../config/env";
import { AppError } from "../../utils/errors";

export const bookingSchema = z.object({
  eventId: z.string(),
  ticketType: z.enum(["VIP", "REGULAR"]),
  quantity: z.number().int().min(1).max(20),
  promoCode: z.string().optional()
});

export async function createBooking(customerId: string, input: z.infer<typeof bookingSchema>) {
  const session = await mongoose.startSession();
  try {
    let booking;
    await session.withTransaction(async () => {
      const event = await Event.findOne({ _id: input.eventId, status: "PUBLISHED", eventDate: { $gt: new Date() } }).session(session);
      if (!event) throw new AppError(404, "Event is not available for booking", "EVENT_NOT_AVAILABLE");
      const index = event.ticketTypes.findIndex(ticket => ticket.name === input.ticketType);
      if (index < 0) throw new AppError(400, "Ticket type not found", "TICKET_TYPE_NOT_FOUND");
      const ticket = event.ticketTypes[index];

      let promoId: mongoose.Types.ObjectId | undefined;
      let discountAmount = 0;
      if (input.promoCode) {
        const promo = await PromoCode.findOne({ eventId: event._id, code: input.promoCode.toUpperCase() }).session(session);
        if (!promo) throw new AppError(404, "Promo code not found", "INVALID_PROMO");
        if (!promo.isActive) throw new AppError(400, "Promo code is inactive", "INVALID_PROMO");
        if (promo.expiresAt <= new Date()) throw new AppError(400, "Promo code has expired", "INVALID_PROMO");
        if (promo.usedCount >= promo.maxUsage) throw new AppError(400, "Promo code usage limit reached", "PROMO_USAGE_LIMIT");
        promoId = promo._id;
        const subtotalPreview = ticket.price * input.quantity;
        discountAmount = promo.discountType === "PERCENTAGE"
          ? subtotalPreview * promo.discountValue / 100
          : promo.discountValue;
        discountAmount = Math.min(discountAmount, subtotalPreview);
      }

      const reserved = await Event.updateOne(
        {
          _id: event._id,
          status: "PUBLISHED",
          availableCapacity: { $gte: input.quantity },
          [`ticketTypes.${index}.availableQuantity`]: { $gte: input.quantity }
        },
        {
          $inc: {
            availableCapacity: -input.quantity,
            [`ticketTypes.${index}.availableQuantity`]: -input.quantity
          }
        },
        { session }
      );
      if (reserved.modifiedCount !== 1) throw new AppError(409, "Not enough tickets available", "INSUFFICIENT_INVENTORY");

      const subtotal = ticket.price * input.quantity;
      booking = (await Booking.create([{
        bookingReference: `CC-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 8).toUpperCase()}`,
        customerId,
        eventId: event._id,
        ticketType: input.ticketType,
        quantity: input.quantity,
        unitPrice: ticket.price,
        subtotal,
        discountAmount,
        totalAmount: subtotal - discountAmount,
        promoCodeId: promoId,
        status: "PENDING",
        expiresAt: new Date(Date.now() + env.expiryMinutes * 60 * 1000)
      }], { session }))[0];
    });
    return booking;
  } finally {
    await session.endSession();
  }
}

async function expireBooking(bookingId: string) {
  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      const booking = await Booking.findOne({ _id: bookingId, status: "PENDING", expiresAt: { $lte: new Date() } }).session(session);
      if (!booking) return;
      const transitioned = await Booking.updateOne(
        { _id: booking._id, status: "PENDING", expiresAt: { $lte: new Date() } },
        { $set: { status: "EXPIRED" } }, { session }
      );
      if (transitioned.modifiedCount !== 1) return;
      await Event.updateOne(
        { _id: booking.eventId },
        { $inc: { availableCapacity: booking.quantity } },
        { session }
      );
      await Event.updateOne(
        { _id: booking.eventId, "ticketTypes.name": booking.ticketType },
        { $inc: { "ticketTypes.$.availableQuantity": booking.quantity } },
        { session }
      );
    });
  } finally {
    await session.endSession();
  }
}

export async function getBooking(id: string, customerId: string) {
  const booking = await Booking.findById(id);
  if (!booking) throw new AppError(404, "Booking not found", "NOT_FOUND");
  if (booking.customerId.toString() !== customerId) throw new AppError(403, "Forbidden", "FORBIDDEN");
  if (booking.status === "PENDING" && booking.expiresAt <= new Date()) await expireBooking(id);
  return Booking.findById(id);
}

export async function payBooking(id: string, customerId: string) {
  await expireBooking(id);
  const session = await mongoose.startSession();
  try {
    let paid;
    await session.withTransaction(async () => {
      const booking = await Booking.findOne({ _id: id, customerId, status: "PENDING", expiresAt: { $gt: new Date() } }).session(session);
      if (!booking) {
        const existing = await Booking.findById(id).session(session);
        if (!existing) throw new AppError(404, "Booking not found", "NOT_FOUND");
        if (existing.customerId.toString() !== customerId) throw new AppError(403, "Forbidden", "FORBIDDEN");
        if (existing.status !== "PENDING") throw new AppError(409, "Booking is not payable", "INVALID_BOOKING_STATE");
        throw new AppError(410, "Reservation has expired", "RESERVATION_EXPIRED");
      }
      const updated = await Booking.updateOne(
        { _id: booking._id, customerId, status: "PENDING", expiresAt: { $gt: new Date() } },
        { $set: { status: "CONFIRMED", paidAt: new Date() } },
        { session }
      );
      if (updated.modifiedCount !== 1) throw new AppError(409, "Booking was changed concurrently", "CONFLICT");
      if (booking.promoCodeId) {
        const promo = await PromoCode.findById(booking.promoCodeId).session(session);
        if (!promo) throw new AppError(409, "Promo code is no longer available", "PROMO_CONFLICT");
        const promoUpdate = await PromoCode.updateOne(
          { _id: promo._id, usedCount: { $lt: promo.maxUsage } },
          { $inc: { usedCount: 1 } },
          { session }
        );
        if (promoUpdate.modifiedCount !== 1) throw new AppError(409, "Promo code usage limit reached", "PROMO_USAGE_LIMIT");
      }
      paid = await Booking.findById(id).session(session);
    });
    return paid;
  } finally {
    await session.endSession();
  }
}

export async function expirePendingBookings() {
  const bookings = await Booking.find({ status: "PENDING", expiresAt: { $lte: new Date() } }).select("_id");
  for (const booking of bookings) await expireBooking(booking._id.toString());
  return bookings.length;
}

export async function expireCustomerPendingBookings(customerId: string) {
  const bookings = await Booking.find({
    customerId,
    status: "PENDING",
    expiresAt: { $lte: new Date() }
  }).select("_id");
  for (const booking of bookings) await expireBooking(booking._id.toString());
}
