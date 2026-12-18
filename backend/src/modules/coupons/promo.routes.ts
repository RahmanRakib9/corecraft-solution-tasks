import { Router } from "express";
import { authenticate, authorize } from "../../middlewares/auth";
import { createPromo, listPromos, updatePromo } from "./promo.controller";

export const promoRoutes = Router();
promoRoutes.post("/events/:eventId/promos", authenticate, authorize("ORGANIZER"), createPromo);
promoRoutes.get("/events/:eventId/promos", authenticate, authorize("ORGANIZER"), listPromos);
promoRoutes.patch("/promos/:id", authenticate, authorize("ORGANIZER"), updatePromo);
