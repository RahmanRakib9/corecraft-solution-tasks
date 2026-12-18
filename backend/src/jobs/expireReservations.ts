import cron from "node-cron";
import { expirePendingBookings } from "../modules/bookings/booking.service";

export function startReservationExpirationJob() {
  return cron.schedule("* * * * *", async () => {
    try {
      await expirePendingBookings();
    } catch (error) {
      console.error("Reservation expiration failed", error);
    }
  });
}
