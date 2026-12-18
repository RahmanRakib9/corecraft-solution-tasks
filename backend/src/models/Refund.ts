import mongoose, { InferSchemaType } from "mongoose";

const refundSchema = new mongoose.Schema({
  bookingId: { type: mongoose.Schema.Types.ObjectId, ref: "Booking", required: true, index: true, unique: true },
  customerId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
  eventId: { type: mongoose.Schema.Types.ObjectId, ref: "Event", required: true },
  amount: { type: Number, required: true, min: 0 },
  reason: { type: String, required: true, trim: true },
  status: { type: String, enum: ["PENDING", "APPROVED", "REJECTED", "PROCESSED"], default: "PENDING" },
  requestedAt: { type: Date, default: Date.now },
  processedAt: Date
}, { timestamps: true });

export type RefundDocument = InferSchemaType<typeof refundSchema> & { _id: mongoose.Types.ObjectId };
export const Refund = mongoose.model("Refund", refundSchema);
