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
import { connectTestDatabase } from "./testDatabase";

async function createCustomers(count: number) {
  const password = await bcrypt.hash("Password123!", 12);
  return Promise.all(Array.from({ length: count }, (_, i) => User.create({
    name: `Customer ${i}`, email: `concurrency${i}@example.com`, password, role: "CUSTOMER"
  })));
}

async function tokens(users: Array<{ email: string }>) {
  return Promise.all(users.map(async user => {
    const response = await request(app).post("/api/auth/login").send({ email: user.email, password: "Password123!" });
    return response.body.data.token as string;
  }));
}

beforeAll(async () => { await connectTestDatabase(); }, 60_000);
afterAll(async () => { await mongoose.disconnect(); });

describe("real concurrent booking inventory", () => {
  it("allows only inventory-backed 3-ticket reservations", async () => {
    await Promise.all([User.deleteMany({}), Event.deleteMany({}), Booking.deleteMany({}), Refund.deleteMany({}), PromoCode.deleteMany({})]);
    const password = await bcrypt.hash("Password123!", 12);
    const organizer = await User.create({ name: "Organizer", email: "organizer-concurrency@example.com", password, role: "ORGANIZER" });
    const event = await Event.create({
      title: "100 seat concurrency event", description: "Concurrency test event description",
      venue: "Test Venue", eventDate: new Date(Date.now() + 86400000),
      organizerId: organizer._id, totalCapacity: 100, availableCapacity: 100, status: "PUBLISHED",
      ticketTypes: [{ name: "REGULAR", price: 100, totalQuantity: 100, availableQuantity: 100 }]
    });
    const customers = await createCustomers(50);
    const authTokens = await tokens(customers);
    const responses = await Promise.all(authTokens.map(token => request(app).post("/api/bookings")
      .set("Authorization", `Bearer ${token}`)
      .send({ eventId: event._id.toString(), ticketType: "REGULAR", quantity: 3 })));
    const successful = responses.filter(r => r.status === 201).length;
    const failed = responses.length - successful;
    const updated = await Event.findById(event._id);
    const reserved = await Booking.find({ eventId: event._id, status: "PENDING" });
    const reservedTickets = reserved.reduce((sum, booking) => sum + booking.quantity, 0);
    console.log(`\nConcurrency summary: requests=50, successful=${successful}, failed=${failed}, reserved=${reservedTickets}, remaining=${updated?.availableCapacity}, overbooking=${updated!.availableCapacity < 0 ? "YES" : "NO"}`);
    expect(successful).toBe(33);
    expect(failed).toBe(17);
    expect(reservedTickets).toBe(99);
    expect(updated?.availableCapacity).toBe(1);
    expect(updated!.availableCapacity).toBeGreaterThanOrEqual(0);
  }, 60_000);

  it("allows exactly 20 of 50 one-ticket reservations", async () => {
    await Promise.all([User.deleteMany({}), Event.deleteMany({}), Booking.deleteMany({}), Refund.deleteMany({}), PromoCode.deleteMany({})]);
    const password = await bcrypt.hash("Password123!", 12);
    const organizer = await User.create({ name: "Organizer 2", email: "organizer2@example.com", password, role: "ORGANIZER" });
    const event = await Event.create({
      title: "20 seat concurrency event", description: "Second concurrency test event",
      venue: "Test Venue", eventDate: new Date(Date.now() + 86400000),
      organizerId: organizer._id, totalCapacity: 20, availableCapacity: 20, status: "PUBLISHED",
      ticketTypes: [{ name: "REGULAR", price: 100, totalQuantity: 20, availableQuantity: 20 }]
    });
    const customers = await createCustomers(50);
    const authTokens = await tokens(customers);
    const responses = await Promise.all(authTokens.map(token => request(app).post("/api/bookings")
      .set("Authorization", `Bearer ${token}`)
      .send({ eventId: event._id.toString(), ticketType: "REGULAR", quantity: 1 })));
    const successful = responses.filter(r => r.status === 201).length;
    const updated = await Event.findById(event._id);
    console.log(`Concurrency summary: requests=50, successful=${successful}, failed=${50 - successful}, reserved=${20 - updated!.availableCapacity}, remaining=${updated?.availableCapacity}, overbooking=${updated!.availableCapacity < 0 ? "YES" : "NO"}`);
    expect(successful).toBe(20);
    expect(updated?.availableCapacity).toBe(0);
  }, 60_000);
});
