import { Router } from "express";
import { authenticate, authorize } from "../../middlewares/auth";
import { createBookingController, myBookingsController, getBookingController, payBookingController } from "./booking.controller";

export const bookingRoutes = Router();
bookingRoutes.use(authenticate);
bookingRoutes.post("/", authorize("CUSTOMER"), createBookingController);
bookingRoutes.get("/my", authorize("CUSTOMER", "ADMIN"), myBookingsController);
bookingRoutes.get("/:id", getBookingController);
bookingRoutes.post("/:id/pay", authorize("CUSTOMER"), payBookingController);
