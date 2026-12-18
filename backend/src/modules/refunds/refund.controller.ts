import { Response } from "express";
import { AuthRequest } from "../../middlewares/auth";
import { Refund } from "../../models/Refund";
import { Event } from "../../models/Event";
import { ok } from "../../utils/response";
import { requestRefund, refundSchema, refundActionSchema, processRefund } from "./refund.service";

export async function requestRefundController(req: AuthRequest, res: Response) {
  const input = refundSchema.parse(req.body);
  ok(res, await requestRefund(String(req.params.id), req.user!.id, input.reason), 201);
}
export async function myRefundsController(req: AuthRequest, res: Response) {
  ok(res, await Refund.find({ customerId: req.user!.id }).populate("bookingId eventId").sort({ requestedAt: -1 }));
}
export async function organizerRefundsController(req: AuthRequest, res: Response) {
  const events = await Event.find({ organizerId: req.user!.id }).select("_id");
  const eventIds = events.map(event => event._id);
  ok(res, await Refund.find({ eventId: { $in: eventIds } }).populate("bookingId").populate("eventId").sort({ requestedAt: -1 }));
}
export async function processRefundController(req: AuthRequest, res: Response) {
  const input = refundActionSchema.parse(req.body);
  ok(res, await processRefund(String(req.params.id), input.action, req.user!.id));
}
