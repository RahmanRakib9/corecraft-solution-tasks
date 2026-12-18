import { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";
import { env } from "../config/env";
import { AppError } from "../utils/errors";

export type Role = "CUSTOMER" | "ORGANIZER" | "ADMIN";
export interface AuthRequest extends Request { user?: { id: string; role: Role } }

export function authenticate(req: AuthRequest, _res: Response, next: NextFunction): void {
  const header = req.headers.authorization;
  if (!header?.startsWith("Bearer ")) throw new AppError(401, "Authentication required", "UNAUTHENTICATED");
  try {
    const payload = jwt.verify(header.slice(7), env.jwtSecret) as { id: string; role: Role };
    req.user = payload;
    next();
  } catch {
    next(new AppError(401, "Invalid or expired token", "UNAUTHENTICATED"));
  }
}

export function authorize(...roles: Role[]) {
  return (req: AuthRequest, _res: Response, next: NextFunction): void => {
    if (!req.user || !roles.includes(req.user.role)) return next(new AppError(403, "Forbidden", "FORBIDDEN"));
    next();
  };
}
