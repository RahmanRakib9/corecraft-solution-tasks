import { expirePendingBookings } from "../modules/bookings/booking.service";

export function startReservationExpirationJob(): NodeJS.Timeout {
  return setInterval(() => {
    expirePendingBookings().catch(error => console.error("Reservation expiration failed", error));
  }, 30 * 1000);
}
