import { Router } from "express";
import { authenticate, authorize } from "../../middlewares/auth";
import { createEventController, updateEventController, listEventsController, getEventController, organizerEventsController } from "./event.controller";

export const eventRoutes = Router();
eventRoutes.get("/", listEventsController);
eventRoutes.get("/:id", getEventController);
eventRoutes.post("/", authenticate, authorize("ORGANIZER", "ADMIN"), createEventController);
eventRoutes.patch("/:id", authenticate, authorize("ORGANIZER", "ADMIN"), updateEventController);
eventRoutes.get("/organizer/events", authenticate, authorize("ORGANIZER", "ADMIN"), organizerEventsController);
