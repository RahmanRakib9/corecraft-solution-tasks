import { Response } from "express";
import { AuthRequest } from "../../middlewares/auth";
import { ok } from "../../utils/response";
import { Booking } from "../../models/Booking";
import { createBooking, bookingSchema, expireCustomerPendingBookings, getBooking, payBooking } from "./booking.service";

export async function createBookingController(req: AuthRequest, res: Response) {
  ok(res, await createBooking(req.user!.id, bookingSchema.parse(req.body)), 201);
}
export async function myBookingsController(req: AuthRequest, res: Response) {
  await expireCustomerPendingBookings(req.user!.id);
  ok(res, await Booking.find({ customerId: req.user!.id }).populate("eventId").sort({ createdAt: -1 }));
}
export async function getBookingController(req: AuthRequest, res: Response) {
  ok(res, await getBooking(String(req.params.id), req.user!.id));
}
export async function payBookingController(req: AuthRequest, res: Response) {
  ok(res, await payBooking(String(req.params.id), req.user!.id));
}
