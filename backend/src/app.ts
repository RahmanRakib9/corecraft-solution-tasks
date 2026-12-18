import express from "express";
import cors from "cors";
import swaggerUi from "swagger-ui-express";
import { authRoutes } from "./modules/auth/auth.routes";
import { eventRoutes } from "./modules/events/event.routes";
import { bookingRoutes } from "./modules/bookings/booking.routes";
import { promoRoutes } from "./modules/coupons/promo.routes";
import { refundRoutes } from "./modules/refunds/refund.routes";
import { reportRoutes } from "./modules/reports/report.routes";
import { errorMiddleware } from "./middlewares/error";
import { env } from "./config/env";
import { authenticate, authorize, AuthRequest } from "./middlewares/auth";
import { Event } from "./models/Event";
import { ok } from "./utils/response";
import { AppError } from "./utils/errors";
import { connectDatabase } from "./config/database";
import { expirePendingBookings } from "./modules/bookings/booking.service";

export const app = express();
app.use(cors({ origin: env.clientUrl }));
app.use(express.json());

app.get(["/", "/api/health"], (_req, res) => {
  res.json({
    status: "alive",
    service: "corecraft-event-ticketing",
    configurationComplete: env.missingProductionSettings.length === 0,
    missingConfiguration: env.missingProductionSettings,
    timestamp: new Date().toISOString()
  });
});
app.use(async (_req, _res, next) => {
  if (env.missingProductionSettings.length > 0) {
    next(new AppError(503, "Backend production configuration is incomplete", "CONFIGURATION_MISSING"));
    return;
  }
  await connectDatabase();
  next();
});
app.get("/api/cron/expire-reservations", async (req, res) => {
  if (!env.cronSecret || req.header("authorization") !== `Bearer ${env.cronSecret}`) {
    throw new AppError(401, "Unauthorized", "UNAUTHORIZED");
  }
  ok(res, { expired: await expirePendingBookings() });
});
app.use("/api/auth", authRoutes);
app.use("/api/events", eventRoutes);
app.use("/api/bookings", bookingRoutes);
app.use("/api", promoRoutes);
app.use("/api", refundRoutes);
app.use("/api", reportRoutes);
app.use("/api/admin", authenticate, (_req, _res, next) => {
  next(new AppError(403, "Admin access is not available", "FORBIDDEN"));
});
app.get("/api/organizer/events", authenticate, authorize("ORGANIZER"), async (req: AuthRequest, res) => {
  ok(res, await Event.find({ organizerId: req.user!.id }).sort({ createdAt: -1 }));
});

const openApi = {
  openapi: "3.0.0",
  info: { title: "CoreCraft Event Ticketing API", version: "1.0.0" },
  servers: [{ url: "/api" }],
  components: {
    securitySchemes: { bearerAuth: { type: "http", scheme: "bearer", bearerFormat: "JWT" } }
  },
  security: [{ bearerAuth: [] }],
  paths: {
    "/health": { get: { responses: { "200": { description: "Healthy" } } } },
    "/cron/expire-reservations": { get: { security: [], description: "Vercel Cron endpoint; requires the configured CRON_SECRET bearer token.", responses: { "200": { description: "Expired reservations processed" }, "401": { description: "Unauthorized" } } } },
    "/auth/register": { post: { security: [], responses: { "201": { description: "Registered" } } } },
    "/auth/login": { post: { security: [], responses: { "200": { description: "Authenticated" } } } },
    "/auth/me": { get: { responses: { "200": { description: "Current user" } } } },
    "/events": { get: { security: [], responses: { "200": { description: "Published events" } } }, post: { responses: { "201": { description: "Event created" } } } },
    "/events/{id}": { get: { security: [], parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }], responses: { "200": { description: "Event" } } }, patch: { parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }], responses: { "200": { description: "Event updated" } } } },
    "/organizer/events": { get: { responses: { "200": { description: "Organizer's events" } } } },
    "/bookings": { post: { responses: { "201": { description: "Pending booking reserved" } } } },
    "/bookings/my": { get: { responses: { "200": { description: "Customer bookings" } } } },
    "/bookings/{id}": { get: { parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }], responses: { "200": { description: "Booking details" } } } },
    "/bookings/{id}/pay": { post: { parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }], responses: { "200": { description: "Simulated payment confirmed" } } } },
    "/events/{eventId}/promos": {
      get: { parameters: [{ name: "eventId", in: "path", required: true, schema: { type: "string" } }], responses: { "200": { description: "Event promo codes" } } },
      post: { parameters: [{ name: "eventId", in: "path", required: true, schema: { type: "string" } }], responses: { "201": { description: "Promo code created" } } }
    },
    "/promos/{id}": { patch: { parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }], responses: { "200": { description: "Promo code updated" } } } },
    "/bookings/{id}/refunds": { post: { parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }], responses: { "201": { description: "Refund requested" } } } },
    "/refunds/my": { get: { responses: { "200": { description: "Customer refund requests" } } } },
    "/organizer/refunds": { get: { responses: { "200": { description: "Refunds for organizer events" } } } },
    "/refunds/{id}/process": { patch: { parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }], responses: { "200": { description: "Refund status updated" } } } },
    "/organizer/reports/{eventId}": { get: { parameters: [{ name: "eventId", in: "path", required: true, schema: { type: "string" } }], responses: { "200": { description: "Event sales and revenue report" } } } }
  }
};
app.use("/api/docs", swaggerUi.serve, swaggerUi.setup(openApi));
app.use(errorMiddleware);

export default app;
