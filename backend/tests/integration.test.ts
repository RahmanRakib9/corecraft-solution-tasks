import { afterAll, beforeAll, describe, expect, it } from "vitest";
import request from "supertest";
import mongoose from "mongoose";
import bcrypt from "bcryptjs";
import { app } from "../src/app";
import { User } from "../src/models/User";
import { Event } from "../src/models/Event";
import { Booking } from "../src/models/Booking";
import { Refund } from "../src/models/Refund";
import { PromoCode } from "../src/models/PromoCode";
import { expirePendingBookings } from "../src/modules/bookings/booking.service";
import { organizerEventReport } from "../src/modules/reports/report.service";
import { connectTestDatabase } from "./testDatabase";

beforeAll(async () => {
  await connectTestDatabase();
  await Promise.all([User.deleteMany({}), Event.deleteMany({}), Booking.deleteMany({}), Refund.deleteMany({}), PromoCode.deleteMany({})]);
});
afterAll(async () => { await mongoose.disconnect(); });

describe("authentication and events", () => {
  it("registers and logs in a customer", async () => {
    const registered = await request(app).post("/api/auth/register").send({ name: "Test Customer", email: "test@example.com", password: "Password123!" });
    expect(registered.status).toBe(201);
    expect(registered.body.data.user.email).toBe("test@example.com");
    expect(registered.body.data.token).toBeTypeOf("string");
    const login = await request(app).post("/api/auth/login").send({ email: "test@example.com", password: "Password123!" });
    expect(login.status).toBe(200);
  });

  it("requires organizer role to create an event", async () => {
    const password = await bcrypt.hash("Password123!", 12);
    const customer = await User.create({ name: "Customer", email: "customer@example.com", password, role: "CUSTOMER" });
    const login = await request(app).post("/api/auth/login").send({ email: customer.email, password: "Password123!" });
    const response = await request(app).post("/api/events").set("Authorization", `Bearer ${login.body.data.token}`).send({
      title: "Forbidden Event", description: "This event has enough description.", venue: "Dhaka",
      eventDate: new Date(Date.now() + 86400000).toISOString(), totalCapacity: 10,
      ticketTypes: [{ name: "REGULAR", price: 100, totalQuantity: 10 }]
    });
    expect(response.status).toBe(403);
  });
});

describe("refund, promo, expiration, and revenue workflows", () => {
  it("approves and processes a refund once while restoring inventory", async () => {
    const password = await bcrypt.hash("Password123!", 12);
    const organizer = await User.create({ name: "Refund Organizer", email: "refund-organizer@example.com", password, role: "ORGANIZER" });
    const customer = await User.create({ name: "Refund Customer", email: "refund-customer@example.com", password, role: "CUSTOMER" });
    const event = await Event.create({
      title: "Refund workflow event", description: "Refund workflow event description",
      venue: "Dhaka", eventDate: new Date(Date.now() + 7 * 86400000),
      organizerId: organizer._id, totalCapacity: 10, availableCapacity: 10, status: "PUBLISHED",
      ticketTypes: [{ name: "REGULAR", price: 1000, totalQuantity: 10, availableQuantity: 10 }]
    });
    const organizerLogin = await request(app).post("/api/auth/login").send({ email: organizer.email, password: "Password123!" });
    const customerLogin = await request(app).post("/api/auth/login").send({ email: customer.email, password: "Password123!" });
    const organizerToken = organizerLogin.body.data.token;
    const customerToken = customerLogin.body.data.token;

    const promo = await PromoCode.create({
      code: "SAVE100", eventId: event._id, discountType: "FIXED", discountValue: 100,
      maxUsage: 10, usedCount: 0, expiresAt: new Date(Date.now() + 86400000)
    });
    const bookingResponse = await request(app).post("/api/bookings")
      .set("Authorization", `Bearer ${customerToken}`)
      .send({ eventId: event._id.toString(), ticketType: "REGULAR", quantity: 1, promoCode: promo.code });
    expect(bookingResponse.status).toBe(201);
    const bookingId = bookingResponse.body.data._id;
    expect(bookingResponse.body.data.totalAmount).toBe(900);

    const payResponse = await request(app).post(`/api/bookings/${bookingId}/pay`).set("Authorization", `Bearer ${customerToken}`);
    expect(payResponse.status).toBe(200);
    const paidReport = await organizerEventReport(event._id.toString(), organizer._id.toString());
    expect(paidReport.platformFees).toBe(90);
    expect(paidReport.netEarningsAfterRefunds).toBe(810);

    const refundResponse = await request(app).post(`/api/bookings/${bookingId}/refunds`)
      .set("Authorization", `Bearer ${customerToken}`).send({ reason: "I cannot attend this event" });
    expect(refundResponse.status).toBe(201);
    const refundId = refundResponse.body.data._id;

    const duplicate = await request(app).post(`/api/bookings/${bookingId}/refunds`)
      .set("Authorization", `Bearer ${customerToken}`).send({ reason: "Duplicate request" });
    expect(duplicate.status).toBe(409);

    const forbidden = await request(app).patch(`/api/refunds/${refundId}/process`)
      .set("Authorization", `Bearer ${customerToken}`).send({ action: "APPROVE" });
    expect(forbidden.status).toBe(403);

    const approve = await request(app).patch(`/api/refunds/${refundId}/process`)
      .set("Authorization", `Bearer ${organizerToken}`).send({ action: "APPROVE" });
    expect(approve.status).toBe(200);
    expect(approve.body.data.status).toBe("APPROVED");

    const process = await request(app).patch(`/api/refunds/${refundId}/process`)
      .set("Authorization", `Bearer ${organizerToken}`).send({ action: "PROCESS" });
    expect(process.status).toBe(200);
    expect(process.body.data.status).toBe("PROCESSED");

    const duplicateProcess = await request(app).patch(`/api/refunds/${refundId}/process`)
      .set("Authorization", `Bearer ${organizerToken}`).send({ action: "PROCESS" });
    expect(duplicateProcess.status).toBe(409);

    const restored = await Event.findById(event._id);
    expect(restored?.availableCapacity).toBe(10);
    expect(restored?.ticketTypes[0].availableQuantity).toBe(10);
    const refundedBooking = await Booking.findById(bookingId);
    expect(refundedBooking?.status).toBe("REFUNDED");
    const promoAfterRefund = await PromoCode.findById(promo._id);
    expect(promoAfterRefund?.usedCount).toBe(1);

    const report = await organizerEventReport(event._id.toString(), organizer._id.toString());
    expect(report.totalConfirmedBookings).toBe(0);
    expect(report.totalCollectedPayments).toBe(0);
    expect(report.platformFees).toBe(0);
    expect(report.totalRefunds).toBe(900);
    expect(report.netEarningsAfterRefunds).toBe(0);
  }, 60_000);

  it("restores promo usage only for unpaid expiration", async () => {
    const password = await bcrypt.hash("Password123!", 12);
    const organizer = await User.create({ name: "Promo Organizer", email: "promo-organizer@example.com", password, role: "ORGANIZER" });
    const customer = await User.create({ name: "Promo Customer", email: "promo-customer@example.com", password, role: "CUSTOMER" });
    const event = await Event.create({
      title: "Promo expiration event", description: "Promo expiration event description",
      venue: "Dhaka", eventDate: new Date(Date.now() + 86400000),
      organizerId: organizer._id, totalCapacity: 2, availableCapacity: 2, status: "PUBLISHED",
      ticketTypes: [{ name: "REGULAR", price: 500, totalQuantity: 2, availableQuantity: 2 }]
    });
    const promo = await PromoCode.create({
      code: "ONCE", eventId: event._id, discountType: "PERCENTAGE", discountValue: 10,
      maxUsage: 1, usedCount: 0, expiresAt: new Date(Date.now() + 86400000)
    });
    const customerLogin = await request(app).post("/api/auth/login").send({ email: customer.email, password: "Password123!" });
    const token = customerLogin.body.data.token;
    const booking = await request(app).post("/api/bookings")
      .set("Authorization", `Bearer ${token}`)
      .send({ eventId: event._id.toString(), ticketType: "REGULAR", quantity: 1, promoCode: "ONCE" });
    expect(booking.status).toBe(201);
    await Booking.updateOne({ _id: booking.body.data._id }, { $set: { expiresAt: new Date(Date.now() - 1000) } });
    const expired = await expirePendingBookings();
    expect(expired).toBeGreaterThanOrEqual(1);
    const restoredPromo = await PromoCode.findById(promo._id);
    expect(restoredPromo?.usedCount).toBe(0);
    const second = await request(app).post("/api/bookings")
      .set("Authorization", `Bearer ${token}`)
      .send({ eventId: event._id.toString(), ticketType: "REGULAR", quantity: 1, promoCode: "ONCE" });
    expect(second.status).toBe(201);
  }, 60_000);
});
