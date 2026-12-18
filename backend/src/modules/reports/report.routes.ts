import { Router } from "express";
import { authenticate, authorize } from "../../middlewares/auth";
import { organizerReportController, adminReportController } from "./report.controller";

export const reportRoutes = Router();
reportRoutes.get("/organizer/reports/:eventId", authenticate, authorize("ORGANIZER", "ADMIN"), organizerReportController);
reportRoutes.get("/admin/reports", authenticate, authorize("ADMIN"), adminReportController);
