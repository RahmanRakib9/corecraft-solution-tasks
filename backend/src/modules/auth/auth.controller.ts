import { Response } from "express";
import { registerSchema, loginSchema, register, login, me } from "./auth.service";
import { AuthRequest } from "../../middlewares/auth";
import { ok } from "../../utils/response";

export async function registerController(req: AuthRequest, res: Response): Promise<void> {
  ok(res, await register(registerSchema.parse(req.body)), 201);
}
export async function loginController(req: AuthRequest, res: Response): Promise<void> {
  ok(res, await login(loginSchema.parse(req.body)));
}
export async function meController(req: AuthRequest, res: Response): Promise<void> {
  ok(res, await me(req.user!.id));
}
