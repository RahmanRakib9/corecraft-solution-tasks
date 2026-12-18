import { Router } from "express";
import { authenticate, authorize } from "../../middlewares/auth";
import { organizerReportController } from "./report.controller";

export const reportRoutes = Router();
reportRoutes.get("/organizer/reports/:eventId", authenticate, authorize("ORGANIZER"), organizerReportController);
