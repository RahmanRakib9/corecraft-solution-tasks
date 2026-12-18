import { Router } from "express";
import { authenticate, authorize } from "../../middlewares/auth";
import { createEventController, updateEventController, listEventsController, getEventController } from "./event.controller";

export const eventRoutes = Router();
eventRoutes.get("/", listEventsController);
eventRoutes.get("/:id", getEventController);
eventRoutes.post("/", authenticate, authorize("ORGANIZER"), createEventController);
eventRoutes.patch("/:id", authenticate, authorize("ORGANIZER"), updateEventController);
