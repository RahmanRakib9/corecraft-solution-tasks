export type TicketType = { name: "VIP" | "REGULAR"; price: number; totalQuantity: number; availableQuantity: number };
export type Event = { _id: string; title: string; description: string; venue: string; eventDate: string; totalCapacity: number; availableCapacity: number; ticketTypes: TicketType[]; status: string };
export type Booking = { _id: string; bookingReference: string; ticketType: "VIP" | "REGULAR"; quantity: number; totalAmount: number; status: string; expiresAt: string; eventId: Event | string };
export type Report = {
  totalConfirmedBookings: number; totalTicketsSold: number; vipTicketsSold: number; regularTicketsSold: number;
  grossTicketSubtotal: number; totalDiscounts: number; totalCollectedPayments: number;
  platformFees: number; organizerNetEarnings: number; totalRefunds: number; netEarningsAfterRefunds: number;
  bookings: Array<{ _id: string; bookingReference: string; ticketType: "VIP" | "REGULAR"; quantity: number; subtotal: number; discountAmount: number; totalAmount: number; status: string; createdAt: string }>;
};
