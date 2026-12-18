import { Response } from "express";
import { AuthRequest } from "../../middlewares/auth";
import { ok } from "../../utils/response";
import { Event } from "../../models/Event";
import { AppError } from "../../utils/errors";
import { createEvent, updateEvent, eventCreateSchema, eventUpdateSchema, listEvents } from "./event.service";

export async function createEventController(req: AuthRequest, res: Response) {
  ok(res, await createEvent(eventCreateSchema.parse(req.body), req.user!.id), 201);
}
export async function updateEventController(req: AuthRequest, res: Response) {
  ok(res, await updateEvent(String(req.params.id), eventUpdateSchema.parse(req.body), req.user!.id, req.user!.role));
}
export async function listEventsController(_req: AuthRequest, res: Response) {
  ok(res, await listEvents());
}
export async function getEventController(req: AuthRequest, res: Response) {
  const event = await Event.findById(String(req.params.id));
  if (!event) throw new AppError(404, "Event not found", "NOT_FOUND");
  ok(res, event);
}
export async function organizerEventsController(req: AuthRequest, res: Response) {
  ok(res, await Event.find(req.user!.role === "ADMIN" ? {} : { organizerId: req.user!.id }).sort({ createdAt: -1 }));
}
