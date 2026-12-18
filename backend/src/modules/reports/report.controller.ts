import { Response } from "express";
import { AuthRequest } from "../../middlewares/auth";
import { ok } from "../../utils/response";
import { organizerEventReport, adminReport } from "./report.service";

export async function organizerReportController(req: AuthRequest, res: Response) {
  ok(res, await organizerEventReport(String(req.params.eventId), req.user!.id, req.user!.role));
}
export async function adminReportController(_req: AuthRequest, res: Response) {
  ok(res, await adminReport());
}
