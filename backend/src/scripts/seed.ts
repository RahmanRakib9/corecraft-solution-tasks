import bcrypt from "bcryptjs";
import mongoose from "mongoose";
import { connectDatabase } from "../config/database";
import { User } from "../models/User";
import { Event } from "../models/Event";
import { PromoCode } from "../models/PromoCode";

async function seed() {
  await connectDatabase();
  await Promise.all([User.deleteMany({}), Event.deleteMany({}), PromoCode.deleteMany({})]);
  const password = await bcrypt.hash("Password123!", 12);
  const [admin, organizer, customer1, customer2] = await User.create([
    { name: "Admin User", email: "admin@corecraft.test", password, role: "ADMIN" },
    { name: "Demo Organizer", email: "organizer@corecraft.test", password, role: "ORGANIZER" },
    { name: "Ayesha Rahman", email: "customer1@corecraft.test", password, role: "CUSTOMER" },
    { name: "Tanvir Hasan", email: "customer2@corecraft.test", password, role: "CUSTOMER" }
  ]);
  const eventData = [
    { title: "Dhaka Music Night", description: "An evening of live music with local artists.", venue: "Army Stadium, Dhaka", eventDate: new Date(Date.now() + 30 * 86400000), vip: 50, regular: 150 },
    { title: "CoreCraft Tech Summit", description: "A full-day conference for engineers and founders.", venue: "BICC, Dhaka", eventDate: new Date(Date.now() + 45 * 86400000), vip: 100, regular: 400 }
  ];
  for (const item of eventData) {
    const event = await Event.create({
      title: item.title, description: item.description, venue: item.venue, eventDate: item.eventDate,
      organizerId: organizer._id, totalCapacity: item.vip + item.regular, availableCapacity: item.vip + item.regular,
      status: "PUBLISHED",
      ticketTypes: [
        { name: "VIP", price: item.vip === 50 ? 2500 : 3500, totalQuantity: item.vip, availableQuantity: item.vip },
        { name: "REGULAR", price: item.regular === 150 ? 800 : 1200, totalQuantity: item.regular, availableQuantity: item.regular }
      ]
    });
    await PromoCode.create([
      { code: "WELCOME10", eventId: event._id, discountType: "PERCENTAGE", discountValue: 10, maxUsage: 100, usedCount: 0, expiresAt: new Date(Date.now() + 60 * 86400000), isActive: true },
      { code: "SAVE500", eventId: event._id, discountType: "FIXED", discountValue: 500, maxUsage: 50, usedCount: 0, expiresAt: new Date(Date.now() + 60 * 86400000), isActive: true }
    ]);
  }
  console.log("Seed complete");
  console.log("admin@corecraft.test / Password123!");
  console.log("organizer@corecraft.test / Password123!");
  console.log("customer1@corecraft.test / Password123!");
  await mongoose.disconnect();
}
seed().catch(error => { console.error(error); process.exit(1); });
