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
    expect(login.body.data.user.role).toBe("CUSTOMER");
  });

  it("does not allow admin registration or customer access to organizer routes", async () => {
    const adminRegistration = await request(app).post("/api/auth/register").send({
      name: "Admin Attempt", email: "admin-attempt@example.com", password: "Password123!", role: "ADMIN"
    });
    expect(adminRegistration.status).toBe(400);

    const customer = await request(app).post("/api/auth/register").send({
      name: "Restricted Customer", email: "restricted@example.com", password: "Password123!"
    });
    const response = await request(app).get("/api/organizer/events")
      .set("Authorization", `Bearer ${customer.body.data.token}`);
    expect(response.status).toBe(403);
    const adminArea = await request(app).get("/api/admin")
      .set("Authorization", `Bearer ${customer.body.data.token}`);
    expect(adminArea.status).toBe(403);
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

  it("allows organizers to edit ticket inventory without breaking capacity totals", async () => {
    const password = await bcrypt.hash("Password123!", 12);
    const organizer = await User.create({
      name: "Event Organizer", email: "event-organizer@example.com", password, role: "ORGANIZER"
    });
    const login = await request(app).post("/api/auth/login")
      .send({ email: organizer.email, password: "Password123!" });
    const token = login.body.data.token as string;
    const created = await request(app).post("/api/events").set("Authorization", `Bearer ${token}`).send({
      title: "Editable Event", description: "An event that can be edited by its organizer.",
      venue: "Dhaka", eventDate: new Date(Date.now() + 86400000).toISOString(),
      totalCapacity: 10,
      ticketTypes: [
        { name: "REGULAR", price: 800, totalQuantity: 8 },
        { name: "VIP", price: 2500, totalQuantity: 2 }
      ],
      status: "PUBLISHED"
    });
    expect(created.status).toBe(201);
    const customer = await request(app).post("/api/auth/register").send({
      name: "Inventory Customer", email: "inventory-customer@example.com", password: "Password123!"
    });
    const reserved = await request(app).post("/api/bookings")
      .set("Authorization", `Bearer ${customer.body.data.token}`)
      .send({ eventId: created.body.data._id, ticketType: "REGULAR", quantity: 1 });
    expect(reserved.status).toBe(201);

    const updated = await request(app).patch(`/api/events/${created.body.data._id}`)
      .set("Authorization", `Bearer ${token}`)
      .send({
        title: "Updated Editable Event",
        totalCapacity: 12,
        ticketTypes: [
          { name: "REGULAR", price: 900, totalQuantity: 9 },
          { name: "VIP", price: 3000, totalQuantity: 3 }
        ]
      });
    expect(updated.status).toBe(200);
    expect(updated.body.data.title).toBe("Updated Editable Event");
    expect(updated.body.data.availableCapacity).toBe(11);
    expect(updated.body.data.ticketTypes.reduce((sum: number, ticket: { availableQuantity: number }) => sum + ticket.availableQuantity, 0)).toBe(11);

    const invalidCapacity = await request(app).patch(`/api/events/${created.body.data._id}`)
      .set("Authorization", `Bearer ${token}`).send({ totalCapacity: 13 });
    expect(invalidCapacity.status).toBe(400);

    const removedSoldTicketType = await request(app).patch(`/api/events/${created.body.data._id}`)
      .set("Authorization", `Bearer ${token}`)
      .send({ totalCapacity: 12, ticketTypes: [{ name: "VIP", price: 3000, totalQuantity: 12 }] });
    expect(removedSoldTicketType.status).toBe(400);

    await request(app).patch(`/api/events/${created.body.data._id}`)
      .set("Authorization", `Bearer ${token}`).send({ status: "DRAFT" });
    const hiddenDraft = await request(app).get(`/api/events/${created.body.data._id}`);
    expect(hiddenDraft.status).toBe(404);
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
    const invalidPromo = await request(app).post("/api/bookings")
      .set("Authorization", `Bearer ${customerToken}`)
      .send({ eventId: event._id.toString(), ticketType: "REGULAR", quantity: 1, promoCode: "NOT-A-CODE" });
    expect(invalidPromo.status).toBe(404);
    expect((await Event.findById(event._id))?.availableCapacity).toBe(10);

    const bookingResponse = await request(app).post("/api/bookings")
      .set("Authorization", `Bearer ${customerToken}`)
      .send({ eventId: event._id.toString(), ticketType: "REGULAR", quantity: 1, promoCode: promo.code });
    expect(bookingResponse.status).toBe(201);
    const bookingId = bookingResponse.body.data._id;
    expect(bookingResponse.body.data.totalAmount).toBe(900);
    expect((await PromoCode.findById(promo._id))?.usedCount).toBe(0);

    const payResponse = await request(app).post(`/api/bookings/${bookingId}/pay`).set("Authorization", `Bearer ${customerToken}`);
    expect(payResponse.status).toBe(200);
    expect((await PromoCode.findById(promo._id))?.usedCount).toBe(1);
    const duplicatePayment = await request(app).post(`/api/bookings/${bookingId}/pay`)
      .set("Authorization", `Bearer ${customerToken}`);
    expect(duplicatePayment.status).toBe(409);
    expect((await PromoCode.findById(promo._id))?.usedCount).toBe(1);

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
    expect(report.platformFeePercentage).toBe(10);

    const secondBooking = await request(app).post("/api/bookings")
      .set("Authorization", `Bearer ${customerToken}`)
      .send({ eventId: event._id.toString(), ticketType: "REGULAR", quantity: 1 });
    const secondBookingId = secondBooking.body.data._id;
    await request(app).post(`/api/bookings/${secondBookingId}/pay`).set("Authorization", `Bearer ${customerToken}`);
    const secondRefund = await request(app).post(`/api/bookings/${secondBookingId}/refunds`)
      .set("Authorization", `Bearer ${customerToken}`).send({ reason: "Plans have changed" });
    const rejected = await request(app).patch(`/api/refunds/${secondRefund.body.data._id}/process`)
      .set("Authorization", `Bearer ${organizerToken}`).send({ action: "REJECT" });
    expect(rejected.status).toBe(200);
    expect(rejected.body.data.status).toBe("REJECTED");
    expect((await Booking.findById(secondBookingId))?.status).toBe("CONFIRMED");

  }, 60_000);

  it("does not count unpaid reservations or change promo usage when they expire", async () => {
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
    expect((await PromoCode.findById(promo._id))?.usedCount).toBe(0);
    await Booking.updateOne({ _id: booking.body.data._id }, { $set: { expiresAt: new Date(Date.now() - 1000) } });
    const expired = await expirePendingBookings();
    expect(expired).toBeGreaterThanOrEqual(1);
    expect((await PromoCode.findById(promo._id))?.usedCount).toBe(0);
    const failedPayment = await request(app).post(`/api/bookings/${booking.body.data._id}/pay`)
      .set("Authorization", `Bearer ${token}`);
    expect(failedPayment.status).toBe(409);
    expect((await PromoCode.findById(promo._id))?.usedCount).toBe(0);
    const second = await request(app).post("/api/bookings")
      .set("Authorization", `Bearer ${token}`)
      .send({ eventId: event._id.toString(), ticketType: "REGULAR", quantity: 1, promoCode: "ONCE" });
    expect(second.status).toBe(201);

    await Booking.updateOne({ _id: second.body.data._id }, { $set: { expiresAt: new Date(Date.now() - 1000) } });
    const myBookings = await request(app).get("/api/bookings/my").set("Authorization", `Bearer ${token}`);
    const expiredBooking = myBookings.body.data.find((booking: { _id: string }) => booking._id === second.body.data._id);
    expect(expiredBooking.status).toBe("EXPIRED");
    expect((await Event.findById(event._id))?.availableCapacity).toBe(2);
    expect((await PromoCode.findById(promo._id))?.usedCount).toBe(0);
  }, 60_000);

  it("counts concurrent promo payments only up to the usage limit", async () => {
    const password = await bcrypt.hash("Password123!", 12);
    const organizer = await User.create({ name: "Limit Organizer", email: "limit-organizer@example.com", password, role: "ORGANIZER" });
    const customer = await User.create({ name: "Limit Customer", email: "limit-customer@example.com", password, role: "CUSTOMER" });
    const event = await Event.create({
      title: "Concurrent promo event", description: "Concurrent promo event description",
      venue: "Dhaka", eventDate: new Date(Date.now() + 86400000),
      organizerId: organizer._id, totalCapacity: 5, availableCapacity: 5, status: "PUBLISHED",
      ticketTypes: [{ name: "REGULAR", price: 500, totalQuantity: 5, availableQuantity: 5 }]
    });
    const promo = await PromoCode.create({
      code: "LIMIT2", eventId: event._id, discountType: "PERCENTAGE", discountValue: 10,
      maxUsage: 2, usedCount: 0, expiresAt: new Date(Date.now() + 86400000)
    });
    const customerLogin = await request(app).post("/api/auth/login").send({ email: customer.email, password: "Password123!" });
    const token = customerLogin.body.data.token;
    const reservations = await Promise.all(Array.from({ length: 5 }, () =>
      request(app).post("/api/bookings").set("Authorization", `Bearer ${token}`)
        .send({ eventId: event._id.toString(), ticketType: "REGULAR", quantity: 1, promoCode: promo.code })
    ));
    expect(reservations.every(response => response.status === 201)).toBe(true);
    expect((await PromoCode.findById(promo._id))?.usedCount).toBe(0);

    const payments = await Promise.all(reservations.map(reservation =>
      request(app).post(`/api/bookings/${reservation.body.data._id}/pay`).set("Authorization", `Bearer ${token}`)
    ));
    expect(payments.filter(response => response.status === 200)).toHaveLength(2);
    expect(payments.filter(response => response.status === 409)).toHaveLength(3);
    expect((await PromoCode.findById(promo._id))?.usedCount).toBe(2);
    expect(await Booking.countDocuments({ eventId: event._id, status: "CONFIRMED" })).toBe(2);
    expect(await Booking.countDocuments({ eventId: event._id, status: "PENDING" })).toBe(3);
  }, 60_000);

  it("does not restore promo usage when a cancelled event booking is refunded", async () => {
    const password = await bcrypt.hash("Password123!", 12);
    const organizer = await User.create({ name: "Cancellation Organizer", email: "cancel-organizer@example.com", password, role: "ORGANIZER" });
    const customer = await User.create({ name: "Cancellation Customer", email: "cancel-customer@example.com", password, role: "CUSTOMER" });
    const event = await Event.create({
      title: "Cancelled promo event", description: "Cancelled promo event description",
      venue: "Dhaka", eventDate: new Date(Date.now() + 7 * 86400000),
      organizerId: organizer._id, totalCapacity: 1, availableCapacity: 1, status: "PUBLISHED",
      ticketTypes: [{ name: "REGULAR", price: 500, totalQuantity: 1, availableQuantity: 1 }]
    });
    const promo = await PromoCode.create({
      code: "CANCEL10", eventId: event._id, discountType: "PERCENTAGE", discountValue: 10,
      maxUsage: 1, usedCount: 0, expiresAt: new Date(Date.now() + 86400000)
    });
    const organizerLogin = await request(app).post("/api/auth/login").send({ email: organizer.email, password: "Password123!" });
    const customerLogin = await request(app).post("/api/auth/login").send({ email: customer.email, password: "Password123!" });
    const organizerToken = organizerLogin.body.data.token;
    const customerToken = customerLogin.body.data.token;
    const booking = await request(app).post("/api/bookings").set("Authorization", `Bearer ${customerToken}`)
      .send({ eventId: event._id.toString(), ticketType: "REGULAR", quantity: 1, promoCode: promo.code });
    expect(booking.status).toBe(201);
    const bookingId = booking.body.data._id;
    expect((await request(app).post(`/api/bookings/${bookingId}/pay`).set("Authorization", `Bearer ${customerToken}`)).status).toBe(200);
    expect((await PromoCode.findById(promo._id))?.usedCount).toBe(1);

    const refund = await request(app).post(`/api/bookings/${bookingId}/refunds`)
      .set("Authorization", `Bearer ${customerToken}`).send({ reason: "Event cancellation refund" });
    expect(refund.status).toBe(201);
    const approved = await request(app).patch(`/api/refunds/${refund.body.data._id}/process`)
      .set("Authorization", `Bearer ${organizerToken}`).send({ action: "APPROVE" });
    expect(approved.status).toBe(200);

    const cancelled = await request(app).patch(`/api/events/${event._id}`)
      .set("Authorization", `Bearer ${organizerToken}`).send({ status: "CANCELLED" });
    expect(cancelled.status).toBe(200);
    const processed = await request(app).patch(`/api/refunds/${refund.body.data._id}/process`)
      .set("Authorization", `Bearer ${organizerToken}`).send({ action: "PROCESS" });
    expect(processed.status).toBe(200);
    expect((await Event.findById(event._id))?.status).toBe("CANCELLED");
    expect((await Booking.findById(bookingId))?.status).toBe("REFUNDED");
    expect((await PromoCode.findById(promo._id))?.usedCount).toBe(1);
  }, 60_000);
});
