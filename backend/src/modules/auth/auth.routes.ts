import { Router } from "express";
import { authenticate } from "../../middlewares/auth";
import { registerController, loginController, meController } from "./auth.controller";

export const authRoutes = Router();
authRoutes.post("/register", registerController);
authRoutes.post("/login", loginController);
authRoutes.get("/me", authenticate, meController);
