import { Response } from "express";
import { AuthRequest } from "../../middlewares/auth";
import { ok } from "../../utils/response";
import { organizerEventReport } from "./report.service";

export async function organizerReportController(req: AuthRequest, res: Response) {
  ok(res, await organizerEventReport(String(req.params.eventId), req.user!.id));
}
