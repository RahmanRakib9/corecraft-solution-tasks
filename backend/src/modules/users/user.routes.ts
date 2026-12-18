import { Router } from "express";
import { z } from "zod";
import { authenticate, authorize, AuthRequest } from "../../middlewares/auth";
import { User } from "../../models/User";
import { ok } from "../../utils/response";
import { AppError } from "../../utils/errors";

export const userRoutes = Router();
userRoutes.use(authenticate, authorize("ADMIN"));
userRoutes.get("/", async (_req: AuthRequest, res) => {
  ok(res, await User.find().select("-password").sort({ createdAt: -1 }));
});
const updateSchema = z.object({ name: z.string().min(2).optional(), role: z.enum(["CUSTOMER", "ORGANIZER", "ADMIN"]).optional(), isActive: z.boolean().optional() });
userRoutes.patch("/:id", async (req: AuthRequest, res) => {
  const user = await User.findByIdAndUpdate(req.params.id, updateSchema.parse(req.body), { new: true, runValidators: true }).select("-password");
  if (!user) throw new AppError(404, "User not found", "NOT_FOUND");
  ok(res, user);
});
