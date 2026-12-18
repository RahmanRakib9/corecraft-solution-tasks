import { FormEvent, useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useAuth } from "../contexts/AuthContext";
import { api } from "../services/api";
import { getErrorMessage } from "../services/errors";
import type { Event } from "../types";

type Reservation = { _id: string; bookingReference: string; subtotal: number; discountAmount: number; totalAmount: number; expiresAt: string };

export default function EventDetails() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [event, setEvent] = useState<Event | null>(null);
  const [ticketType, setTicketType] = useState<"VIP" | "REGULAR">("REGULAR");
  const [quantity, setQuantity] = useState(1);
  const [promoCode, setPromoCode] = useState("");
  const [reservation, setReservation] = useState<Reservation | null>(null);
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    api.get(`/events/${id}`)
      .then(response => {
        const loadedEvent = response.data.data as Event;
        setEvent(loadedEvent);
        const firstAvailable = loadedEvent.ticketTypes.find(ticket => ticket.availableQuantity > 0);
        if (firstAvailable) setTicketType(firstAvailable.name);
      })
      .catch(error => setMessage(getErrorMessage(error, "Failed to load event")))
      .finally(() => setLoading(false));
  }, [id]);

  const selectedTicket = event?.ticketTypes.find(ticket => ticket.name === ticketType);
  const currency = (amount: number) => `BDT ${amount.toLocaleString("en-BD", { maximumFractionDigits: 2 })}`;

  async function reserve(e: FormEvent) {
    e.preventDefault();
    setMessage("");
    setReservation(null);
    if (!user) {
      navigate("/login");
      return;
    }
    setSubmitting(true);
    try {
      const response = await api.post("/bookings", {
        eventId: id,
        ticketType,
        quantity,
        promoCode: promoCode.trim() || undefined
      });
      setReservation(response.data.data as Reservation);
      setMessage("Reservation created. Pay before it expires to confirm your tickets.");
    } catch (error: unknown) {
      setMessage(getErrorMessage(error, "Booking failed"));
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) return <p role="status">Loading event...</p>;
  if (!event) return <section className="card" role="alert">{message || "Event not found."}<p className="mt-4"><Link className="text-blue-700 underline" to="/">Browse events</Link></p></section>;

  return <div className="grid gap-6 md:grid-cols-3">
    <section className="card md:col-span-2">
      <p className="text-sm font-semibold uppercase text-blue-700">{event.status}</p>
      <h1 className="mt-2 text-3xl font-bold">{event.title}</h1>
      <p className="mt-3 whitespace-pre-wrap">{event.description}</p>
      <p className="mt-4 font-semibold">{event.venue}</p>
      <p>{new Date(event.eventDate).toLocaleString()}</p>
      <p className="mt-2">{event.availableCapacity} seats available</p>
      <h2 className="mt-6 text-xl font-bold">Ticket availability</h2>
      <ul className="mt-2 space-y-2">
        {event.ticketTypes.map(ticket => <li key={ticket.name} className="flex justify-between border-b py-2">
          <span>{ticket.name} · {ticket.availableQuantity} available</span>
          <span>{currency(ticket.price)}</span>
        </li>)}
      </ul>
    </section>

    <form onSubmit={reserve} className="card h-fit space-y-4">
      <h2 className="text-xl font-bold">Reserve tickets</h2>
      {!user && <p className="text-sm text-slate-600">Log in or <Link className="text-blue-700 underline" to="/register">create a customer account</Link> to book.</p>}
      {user?.role === "ORGANIZER" && <p className="text-sm text-amber-700">Organizer accounts cannot reserve customer tickets.</p>}
      <label className="block">Ticket type
        <select className="input mt-1" value={ticketType} onChange={e => {
          setTicketType(e.target.value as "VIP" | "REGULAR");
          setQuantity(1);
        }}>
          {event.ticketTypes.map(ticket => <option key={ticket.name} value={ticket.name} disabled={ticket.availableQuantity === 0}>
            {ticket.name} · {currency(ticket.price)} · {ticket.availableQuantity} left
          </option>)}
        </select>
      </label>
      <label className="block">Quantity
        <input className="input mt-1" type="number" min="1" max={Math.min(20, selectedTicket?.availableQuantity ?? 20)} value={quantity}
          onChange={e => setQuantity(Number(e.target.value))} required />
      </label>
      <label className="block">Promo code (optional)
        <input className="input mt-1 uppercase" value={promoCode} onChange={e => setPromoCode(e.target.value)} autoComplete="off" />
      </label>
      <p className="text-xs text-slate-500">The promo code is checked when you reserve. Invalid or expired codes will not create a booking.</p>
      <button className="btn w-full" disabled={event.status !== "PUBLISHED" || user?.role !== "CUSTOMER" || !selectedTicket?.availableQuantity || quantity > selectedTicket.availableQuantity || submitting}>
        {submitting ? "Reserving..." : "Reserve"}
      </button>
      {message && <p className="text-sm" role="status">{message}</p>}
      {reservation && <div className="rounded-lg bg-green-50 p-3 text-sm">
        <p className="font-semibold">Booking reference: {reservation.bookingReference}</p>
        <p>Subtotal: {currency(reservation.subtotal)}</p>
        <p>Discount: {currency(reservation.discountAmount)}</p>
        <p>Total due: {currency(reservation.totalAmount)}</p>
        <p>Pay by: {new Date(reservation.expiresAt).toLocaleString()}</p>
        <Link className="mt-2 inline-block text-blue-700 underline" to="/bookings">View and pay in My Bookings</Link>
      </div>}
    </form>
  </div>;
}
