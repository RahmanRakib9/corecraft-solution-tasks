import { afterAll, describe, expect, it } from "vitest";
import axios from "axios";
import bcrypt from "bcryptjs";
import mongoose from "mongoose";
import { env } from "../src/config/env";
import { Booking } from "../src/models/Booking";
import { Event } from "../src/models/Event";
import { PromoCode } from "../src/models/PromoCode";
import { Refund } from "../src/models/Refund";
import { User } from "../src/models/User";

const requestCount = 50;
const ticketsPerRequest = 3;
const initialInventory = 100;
const testPrefix = "corecraft-test-concurrent";
const organizerEmail = `${testPrefix}-organizer@corecraft.test`;
const customerEmails = Array.from(
  { length: requestCount },
  (_, index) => `${testPrefix}-customer-${String(index + 1).padStart(2, "0")}@corecraft.test`
);
const eventTitle = "CoreCraft [test:concurrent] 100 Regular ticket inventory";
const password = "ConcurrentTestOnly123!";
const apiBaseUrl = (process.env.CONCURRENT_API_URL ?? `http://127.0.0.1:${env.port}/api`).replace(/\/+$/, "");
const api = axios.create({ baseURL: apiBaseUrl });

interface ApiEnvelope<T> {
  success: boolean;
  data?: T;
  error?: { code: string; message: string };
}

interface AuthData {
  user: { id: string; email: string; role: string };
  token: string;
}

interface BookingData {
  _id: string;
  customerId: string;
  eventId: string;
  ticketType: string;
  quantity: number;
  status: string;
}

function databaseName(uri: string): string {
  const parsed = new URL(uri);
  return decodeURIComponent(parsed.pathname.replace(/^\/+/, ""));
}

async function resetOwnedTestData(): Promise<void> {
  const ownedEmails = [organizerEmail, ...customerEmails];
  const users = await User.find({ email: { $in: ownedEmails } }).select("_id email");
  const userIds = users.map(user => user._id);
  const organizer = users.find(user => user.email === organizerEmail);
  const events = organizer
    ? await Event.find({ organizerId: organizer._id, title: eventTitle }).select("_id")
    : [];
  const eventIds = events.map(event => event._id);
  const bookingFilters = [];
  if (eventIds.length) bookingFilters.push({ eventId: { $in: eventIds } });
  if (userIds.length) bookingFilters.push({ customerId: { $in: userIds } });
  const bookings = bookingFilters.length
    ? await Booking.find({ $or: bookingFilters }).select("_id")
    : [];
  const bookingIds = bookings.map(booking => booking._id);

  if (eventIds.length) {
    await Promise.all([
      PromoCode.deleteMany({ eventId: { $in: eventIds } }),
      Refund.deleteMany({
        $or: [
          { eventId: { $in: eventIds } },
          ...(userIds.length ? [{ customerId: { $in: userIds } }] : []),
          ...(bookingIds.length ? [{ bookingId: { $in: bookingIds } }] : [])
        ]
      }),
      Booking.deleteMany({ _id: { $in: bookingIds } }),
      Event.deleteMany({ _id: { $in: eventIds }, organizerId: organizer?._id, title: eventTitle })
    ]);
  } else if (userIds.length) {
    await Promise.all([
      Refund.deleteMany({ customerId: { $in: userIds } }),
      Booking.deleteMany({ customerId: { $in: userIds } })
    ]);
  }

  await User.deleteMany({ email: { $in: ownedEmails } });
}

describe("concurrent bookings through the running API", () => {
  afterAll(async () => {
    await mongoose.disconnect();
  });

  it("reserves no more than 100 tickets for 50 concurrent customers", async () => {
    const explicitTestMongoUri = process.env.TEST_MONGODB_URI;
    const testMongoUri = explicitTestMongoUri || env.mongoUri;
    if (!testMongoUri) {
      throw new Error("Set MONGODB_URI to a dedicated MongoDB replica-set database.");
    }
    if (env.mongoUri !== testMongoUri) {
      throw new Error("MONGODB_URI and TEST_MONGODB_URI must be identical so the API and direct checks use the same test database.");
    }
    const testDatabaseName = databaseName(testMongoUri);
    if (!explicitTestMongoUri && !/test|concurrent/i.test(testDatabaseName)) {
      throw new Error("Set TEST_MONGODB_URI explicitly for a dedicated test database whose name does not include 'test' or 'concurrent'.");
    }

    const health = await api.get<{ status: string }>("/health", {
      validateStatus: () => true
    });
    expect(health.status).toBe(200);
    expect(health.data.status).toBe("alive");

    await mongoose.connect(testMongoUri);
    const db = mongoose.connection.db;
    if (!db) throw new Error("Connected MongoDB database handle is unavailable.");
    const hello = await db.admin().command({ hello: 1 });
    expect(hello.setName).toBeTypeOf("string");
    expect(hello.isWritablePrimary).toBe(true);

    await resetOwnedTestData();

    const organizer = await User.create({
      name: "Concurrent Test Organizer",
      email: organizerEmail,
      password: await bcrypt.hash(password, 12),
      role: "ORGANIZER"
    });
    const event = await Event.create({
      title: eventTitle,
      description: "Dedicated event for the real concurrent booking API test.",
      venue: "Concurrency Test Venue",
      eventDate: new Date(Date.now() + 2 * 24 * 60 * 60 * 1000),
      organizerId: organizer._id,
      totalCapacity: initialInventory,
      availableCapacity: initialInventory,
      status: "PUBLISHED",
      ticketTypes: [{
        name: "REGULAR",
        price: 100,
        totalQuantity: initialInventory,
        availableQuantity: initialInventory
      }]
    });
    const startingEvent = await Event.findById(event._id);
    const startingRegular = startingEvent?.ticketTypes.find(ticket => ticket.name === "REGULAR");
    const startingInventory = startingRegular?.availableQuantity ?? -1;
    expect(startingEvent?.availableCapacity).toBe(initialInventory);
    expect(startingInventory).toBe(initialInventory);

    const visibleEvent = await api.get<ApiEnvelope<{ _id: string }>>(`/events/${event._id}`, {
      validateStatus: () => true
    });
    expect(visibleEvent.status).toBe(200);
    expect(visibleEvent.data.data?._id).toBe(event._id.toString());

    const registrations = await Promise.all(customerEmails.map(async (email, index) => {
      const response = await api.post<ApiEnvelope<AuthData>>("/auth/register", {
        name: `Concurrent Test Customer ${index + 1}`,
        email,
        password
      }, { validateStatus: () => true });
      return { email, response };
    }));
    expect(registrations.every(({ response }) => response.status === 201)).toBe(true);
    const customers = registrations.map(({ email, response }) => {
      const account = response.data.data;
      if (!account?.token || !account.user?.id) {
        throw new Error(`Customer registration did not return an authenticated account for ${email}.`);
      }
      return { email, id: account.user.id, token: account.token };
    });
    expect(new Set(customers.map(customer => customer.id)).size).toBe(requestCount);

    const responses = await Promise.all(customers.map(async customer => {
      try {
        const response = await api.post<ApiEnvelope<BookingData>>("/bookings", {
          eventId: event._id.toString(),
          ticketType: "REGULAR",
          quantity: ticketsPerRequest
        }, {
          headers: { Authorization: `Bearer ${customer.token}` },
          validateStatus: () => true
        });
        return { customerId: customer.id, status: response.status, body: response.data };
      } catch (error) {
        return {
          customerId: customer.id,
          status: 0,
          transportError: error instanceof Error ? error.message : String(error)
        };
      }
    }));

    const successfulResponses = responses.filter(response => response.status === 201);
    const failedResponses = responses.filter(response => response.status !== 201);
    const customerIds = customers.map(customer => new mongoose.Types.ObjectId(customer.id));
    const persistedBookings = await Booking.find({
      $or: [
        { eventId: event._id },
        { customerId: { $in: customerIds } }
      ]
    });
    const persistedEvent = await Event.findById(event._id);
    const persistedRegular = persistedEvent?.ticketTypes.find(ticket => ticket.name === "REGULAR");
    const reservedTickets = persistedBookings.reduce((sum, booking) => sum + booking.quantity, 0);
    const remainingInventory = persistedEvent?.availableCapacity ?? null;
    const regularRemaining = persistedRegular?.availableQuantity ?? null;
    const overbooked = remainingInventory === null || regularRemaining === null
      ? null
      : remainingInventory < 0 || regularRemaining < 0 || reservedTickets > initialInventory;

    console.log([
      "\nConcurrent booking test summary:",
      `Initial inventory: ${startingInventory}`,
      `Request count: ${responses.length}`,
      `Successful requests: ${successfulResponses.length}`,
      `Failed requests: ${failedResponses.length}`,
      `Reserved tickets: ${reservedTickets}`,
      `Remaining inventory: ${remainingInventory ?? "unavailable"}`,
      `Overbooking: ${overbooked === null ? "unknown" : overbooked ? "YES" : "NO"}`
    ].join("\n"));

    const successBookingIds = successfulResponses
      .map(response => response.body?.data?._id)
      .filter((id): id is string => typeof id === "string");
    const failedCustomerIds = new Set(failedResponses.map(response => response.customerId));
    const successfulBookingCustomers = new Map<string, string>();
    for (const response of successfulResponses) {
      const bookingId = response.body?.data?._id;
      if (bookingId) successfulBookingCustomers.set(bookingId, response.customerId);
    }
    const transportErrors = responses.filter(response => response.status === 0);
    for (const response of transportErrors) {
      console.error(`Booking request failed without an API response: ${response.transportError}`);
    }
    const responsePayloadsAreValid = successfulResponses.every(response => {
      const booking = response.body?.data;
      return response.body?.success === true
        && booking?.customerId === response.customerId
        && booking.eventId === event._id.toString()
        && booking.ticketType === "REGULAR"
        && booking.quantity === ticketsPerRequest
        && booking.status === "PENDING";
    });
    const failuresAreInventoryConflicts = failedResponses.every(response =>
      response.status === 409
      && response.body?.success === false
      && response.body.error?.code === "INSUFFICIENT_INVENTORY"
    );
    const persistedBookingsAreComplete = persistedBookings.every(booking =>
      booking.eventId.toString() === event._id.toString()
      && booking.status === "PENDING"
      && booking.quantity === ticketsPerRequest
      && !failedCustomerIds.has(booking.customerId.toString())
      && successfulBookingCustomers.get(booking._id.toString()) === booking.customerId.toString()
      && successBookingIds.includes(booking._id.toString())
    );

    expect(responses).toHaveLength(requestCount);
    expect(transportErrors).toHaveLength(0);
    expect(successfulResponses).toHaveLength(33);
    expect(failedResponses).toHaveLength(17);
    expect(successBookingIds).toHaveLength(successfulResponses.length);
    expect(new Set(successBookingIds).size).toBe(successfulResponses.length);
    expect(responsePayloadsAreValid).toBe(true);
    expect(failuresAreInventoryConflicts).toBe(true);
    expect(persistedBookings).toHaveLength(successfulResponses.length);
    expect(persistedBookingsAreComplete).toBe(true);
    expect(reservedTickets).toBe(99);
    expect(remainingInventory).toBe(1);
    expect(regularRemaining).toBe(1);
    expect(overbooked).toBe(false);
  }, 120_000);
});
