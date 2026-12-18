import { Response } from "express";
import { z } from "zod";
import { AuthRequest } from "../../middlewares/auth";
import { Event } from "../../models/Event";
import { PromoCode } from "../../models/PromoCode";
import { AppError } from "../../utils/errors";
import { ok } from "../../utils/response";

const promoSchema = z.object({
  code: z.string().min(3).max(30),
  discountType: z.enum(["PERCENTAGE", "FIXED"]),
  discountValue: z.number().positive(),
  maxUsage: z.number().int().positive(),
  expiresAt: z.coerce.date(),
  isActive: z.boolean().optional()
});
const promoUpdateSchema = promoSchema.partial();

async function ownsEvent(eventId: string, req: AuthRequest) {
  const event = await Event.findById(eventId);
  if (!event) throw new AppError(404, "Event not found", "NOT_FOUND");
  if (req.user!.role !== "ADMIN" && event.organizerId.toString() !== req.user!.id) throw new AppError(403, "Forbidden", "FORBIDDEN");
  return event;
}
export async function createPromo(req: AuthRequest, res: Response) {
  await ownsEvent(String(req.params.eventId), req);
  const input = promoSchema.parse(req.body);
  ok(res, await PromoCode.create({ ...input, code: input.code.toUpperCase(), eventId: String(req.params.eventId) }), 201);
}
export async function listPromos(req: AuthRequest, res: Response) {
  await ownsEvent(String(req.params.eventId), req);
  ok(res, await PromoCode.find({ eventId: String(req.params.eventId) }).sort({ createdAt: -1 }));
}
export async function updatePromo(req: AuthRequest, res: Response) {
  const promo = await PromoCode.findById(String(req.params.id));
  if (!promo) throw new AppError(404, "Promo code not found", "NOT_FOUND");
  await ownsEvent(promo.eventId.toString(), req);
  const input = promoUpdateSchema.parse(req.body);
  if (input.code) input.code = input.code.toUpperCase();
  Object.assign(promo, input);
  await promo.save();
  ok(res, promo);
}
