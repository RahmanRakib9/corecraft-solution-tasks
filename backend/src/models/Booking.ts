import mongoose, { InferSchemaType } from "mongoose";

const bookingSchema = new mongoose.Schema({
  bookingReference: { type: String, required: true, unique: true },
  customerId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
  eventId: { type: mongoose.Schema.Types.ObjectId, ref: "Event", required: true, index: true },
  ticketType: { type: String, enum: ["VIP", "REGULAR"], required: true },
  quantity: { type: Number, required: true, min: 1 },
  unitPrice: { type: Number, required: true, min: 0 },
  subtotal: { type: Number, required: true, min: 0 },
  discountAmount: { type: Number, required: true, min: 0, default: 0 },
  totalAmount: { type: Number, required: true, min: 0 },
  promoCodeId: { type: mongoose.Schema.Types.ObjectId, ref: "PromoCode" },
  status: { type: String, enum: ["PENDING", "CONFIRMED", "EXPIRED", "CANCELLED", "REFUND_REQUESTED", "REFUND_PROCESSED", "REFUNDED"], default: "PENDING", index: true },
  expiresAt: { type: Date, required: true },
  paidAt: Date,
  refundedAt: Date
}, { timestamps: true });

export type BookingDocument = InferSchemaType<typeof bookingSchema> & { _id: mongoose.Types.ObjectId };
export const Booking = mongoose.model("Booking", bookingSchema);
