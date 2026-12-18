import mongoose, { InferSchemaType } from "mongoose";

const promoSchema = new mongoose.Schema({
  code: { type: String, required: true, trim: true, uppercase: true },
  eventId: { type: mongoose.Schema.Types.ObjectId, ref: "Event", required: true, index: true },
  discountType: { type: String, enum: ["PERCENTAGE", "FIXED"], required: true },
  discountValue: { type: Number, required: true, min: 0 },
  maxUsage: { type: Number, required: true, min: 1 },
  usedCount: { type: Number, required: true, min: 0, default: 0 },
  expiresAt: { type: Date, required: true },
  isActive: { type: Boolean, default: true }
}, { timestamps: true });

promoSchema.index({ eventId: 1, code: 1 }, { unique: true });
export type PromoCodeDocument = InferSchemaType<typeof promoSchema> & { _id: mongoose.Types.ObjectId };
export const PromoCode = mongoose.model("PromoCode", promoSchema);
