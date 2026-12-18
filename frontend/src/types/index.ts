export type TicketType = { name: "VIP" | "REGULAR"; price: number; totalQuantity: number; availableQuantity: number };
export type Event = { _id: string; title: string; description: string; venue: string; eventDate: string; totalCapacity: number; availableCapacity: number; ticketTypes: TicketType[]; status: "DRAFT" | "PUBLISHED" | "CANCELLED" | "COMPLETED" };
export type Booking = { _id: string; bookingReference: string; ticketType: "VIP" | "REGULAR"; quantity: number; subtotal: number; discountAmount: number; totalAmount: number; status: "PENDING" | "CONFIRMED" | "EXPIRED" | "REFUND_REQUESTED" | "REFUNDED"; expiresAt: string; eventId: Event | string };
export type Refund = { _id: string; bookingId: string | { _id: string; bookingReference?: string }; eventId?: Event | string; status: "PENDING" | "APPROVED" | "REJECTED" | "PROCESSED"; amount: number; reason: string; requestedAt: string };
export type Report = {
  totalConfirmedBookings: number; totalTicketsSold: number; vipTicketsSold: number; regularTicketsSold: number;
  grossTicketSubtotal: number; totalDiscounts: number; totalCollectedPayments: number;
  platformFeePercentage: number; platformFees: number; totalRefunds: number; netEarningsAfterRefunds: number;
  bookings: Array<{ _id: string; bookingReference: string; ticketType: "VIP" | "REGULAR"; quantity: number; subtotal: number; discountAmount: number; totalAmount: number; status: string; createdAt: string }>;
};
