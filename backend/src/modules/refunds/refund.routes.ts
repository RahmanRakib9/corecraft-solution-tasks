import { Router } from "express";
import { authenticate, authorize } from "../../middlewares/auth";
import { requestRefundController, myRefundsController, organizerRefundsController, processRefundController } from "./refund.controller";

export const refundRoutes = Router();
refundRoutes.post("/bookings/:id/refunds", authenticate, authorize("CUSTOMER"), requestRefundController);
refundRoutes.get("/refunds/my", authenticate, authorize("CUSTOMER"), myRefundsController);
refundRoutes.get("/organizer/refunds", authenticate, authorize("ORGANIZER", "ADMIN"), organizerRefundsController);
refundRoutes.patch("/refunds/:id/process", authenticate, authorize("ORGANIZER", "ADMIN"), processRefundController);
