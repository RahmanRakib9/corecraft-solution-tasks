import mongoose, { InferSchemaType } from "mongoose";

const ticketTypeSchema = new mongoose.Schema({
  name: { type: String, enum: ["VIP", "REGULAR"], required: true },
  price: { type: Number, required: true, min: 0 },
  totalQuantity: { type: Number, required: true, min: 1 },
  availableQuantity: { type: Number, required: true, min: 0 }
}, { _id: false });

const eventSchema = new mongoose.Schema({
  title: { type: String, required: true, trim: true },
  description: { type: String, required: true },
  venue: { type: String, required: true },
  eventDate: { type: Date, required: true },
  organizerId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
  totalCapacity: { type: Number, required: true, min: 1 },
  availableCapacity: { type: Number, required: true, min: 0 },
  ticketTypes: { type: [ticketTypeSchema], required: true },
  status: { type: String, enum: ["DRAFT", "PUBLISHED", "CANCELLED", "COMPLETED"], default: "DRAFT", index: true }
}, { timestamps: true });

export type EventDocument = InferSchemaType<typeof eventSchema> & { _id: mongoose.Types.ObjectId };
export const Event = mongoose.model("Event", eventSchema);
