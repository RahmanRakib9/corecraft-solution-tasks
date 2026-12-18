import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { z } from "zod";
import { User } from "../../models/User";
import { env } from "../../config/env";
import { AppError } from "../../utils/errors";

export const registerSchema = z.object({
  name: z.string().min(2).max(100),
  email: z.string().email(),
  password: z.string().min(8),
  role: z.enum(["CUSTOMER", "ORGANIZER"]).optional()
});
export const loginSchema = z.object({ email: z.string().email(), password: z.string().min(1) });

function publicUser(user: { _id: unknown; name: string; email: string; role: "CUSTOMER" | "ORGANIZER" | "ADMIN"; createdAt?: unknown } | null) {
  if (!user) return null;
  return { id: user._id, name: user.name, email: user.email, role: user.role, createdAt: user.createdAt };
}

export async function register(input: z.infer<typeof registerSchema>) {
  const existing = await User.findOne({ email: input.email.toLowerCase() });
  if (existing) throw new AppError(409, "Email already registered", "EMAIL_EXISTS");
  const password = await bcrypt.hash(input.password, 12);
  const user = await User.create({ ...input, email: input.email.toLowerCase(), password });
  return { user: publicUser(user), token: sign(user._id.toString(), user.role) };
}

export async function login(input: z.infer<typeof loginSchema>) {
  const user = await User.findOne({ email: input.email.toLowerCase() }).select("+password");
  if (!user || !(await bcrypt.compare(input.password, user.password))) {
    throw new AppError(401, "Invalid email or password", "INVALID_CREDENTIALS");
  }
  return { user: publicUser(user), token: sign(user._id.toString(), user.role) };
}

export async function me(id: string) {
  const user = await User.findById(id);
  if (!user) throw new AppError(404, "User not found", "NOT_FOUND");
  return publicUser(user);
}

function sign(id: string, role: "CUSTOMER" | "ORGANIZER" | "ADMIN") {
  return jwt.sign({ id, role }, env.jwtSecret, { expiresIn: "7d" });
}
