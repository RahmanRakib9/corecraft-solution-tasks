import { Event } from "../../models/Event";
import { Booking } from "../../models/Booking";
import { Refund } from "../../models/Refund";
import { env } from "../../config/env";
import { AppError } from "../../utils/errors";

async function calculate(eventIds: string[] = []) {
  const eventFilter = eventIds.length ? { eventId: { $in: eventIds } } : {};
  const confirmed = await Booking.find({
    ...eventFilter,
    status: { $in: ["CONFIRMED", "REFUND_REQUESTED", "REFUND_PROCESSED"] }
  });
  const refunded = await Refund.find({ ...eventFilter, status: "PROCESSED" });
  const grossTicketSubtotal = confirmed.reduce((sum, b) => sum + b.subtotal, 0);
  const totalDiscounts = confirmed.reduce((sum, b) => sum + b.discountAmount, 0);
  const collected = confirmed.reduce((sum, b) => sum + b.totalAmount, 0);
  const platformFees = collected * env.feePercentage / 100;
  const organizerNet = collected - platformFees;
  const totalRefunds = refunded.reduce((sum, r) => sum + r.amount, 0);
  const refundFeeReversed = totalRefunds * env.feePercentage / 100;
  return {
    totalConfirmedBookings: confirmed.length,
    totalTicketsSold: confirmed.reduce((sum, b) => sum + b.quantity, 0),
    vipTicketsSold: confirmed.filter(b => b.ticketType === "VIP").reduce((sum, b) => sum + b.quantity, 0),
    regularTicketsSold: confirmed.filter(b => b.ticketType === "REGULAR").reduce((sum, b) => sum + b.quantity, 0),
    grossTicketSubtotal,
    totalDiscounts,
    totalCollectedPayments: collected,
    platformFees,
    organizerNetEarnings: organizerNet,
    totalRefunds,
    netEarningsAfterRefunds: organizerNet - (totalRefunds - refundFeeReversed),
    bookings: confirmed.map(booking => ({
      _id: booking._id,
      bookingReference: booking.bookingReference,
      ticketType: booking.ticketType,
      quantity: booking.quantity,
      subtotal: booking.subtotal,
      discountAmount: booking.discountAmount,
      totalAmount: booking.totalAmount,
      status: booking.status,
      createdAt: booking.createdAt
    }))
  };
}

export async function organizerEventReport(eventId: string, userId: string, role: string) {
  const event = await Event.findById(eventId);
  if (!event) throw new AppError(404, "Event not found", "NOT_FOUND");
  if (role !== "ADMIN" && event.organizerId.toString() !== userId) throw new AppError(403, "Forbidden", "FORBIDDEN");
  return calculate([eventId]);
}
export async function adminReport() { return calculate(); }
