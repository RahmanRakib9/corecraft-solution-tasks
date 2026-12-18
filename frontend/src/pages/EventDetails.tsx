import { FormEvent, useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { api } from "../services/api";
import { useAuth } from "../contexts/AuthContext";
import type { Event } from "../types";

export default function EventDetails() {
  const { id } = useParams(); const navigate = useNavigate(); const { user } = useAuth();
  const [event, setEvent] = useState<Event | null>(null); const [ticketType, setTicketType] = useState("REGULAR"); const [quantity, setQuantity] = useState(1); const [promoCode, setPromoCode] = useState(""); const [message, setMessage] = useState("");
  useEffect(() => { api.get(`/events/${id}`).then(r => setEvent(r.data.data)).catch(e => setMessage(e.response?.data?.error?.message ?? "Failed to load event")); }, [id]);
  async function reserve(e: FormEvent) {
    e.preventDefault(); setMessage("");
    if (!user) { navigate("/login"); return; }
    try { const r = await api.post("/bookings", { eventId: id, ticketType, quantity, promoCode: promoCode || undefined }); setMessage(`Reserved ${r.data.data.bookingReference}. Complete simulated payment from My Bookings.`); } catch (e: unknown) { setMessage((e as { response?: { data?: { error?: { message?: string } } } }).response?.data?.error?.message ?? "Booking failed"); }
  }
  if (!event) return <p>{message || "Loading event..."}</p>;
  return <div className="grid gap-6 md:grid-cols-3"><section className="card md:col-span-2"><h1 className="text-3xl font-bold">{event.title}</h1><p className="mt-3">{event.description}</p><p className="mt-4 font-semibold">{event.venue}</p><p>{new Date(event.eventDate).toLocaleString()}</p><p className="mt-2">{event.availableCapacity} seats available</p></section><form onSubmit={reserve} className="card space-y-4"><h2 className="text-xl font-bold">Reserve tickets</h2><label>Ticket type<select className="input" value={ticketType} onChange={e => setTicketType(e.target.value)}>{event.ticketTypes.map(t => <option key={t.name} value={t.name}>{t.name} - BDT {t.price}</option>)}</select></label><label>Quantity<input className="input" type="number" min="1" max="20" value={quantity} onChange={e => setQuantity(Number(e.target.value))} /></label><label>Promo code (optional)<input className="input" value={promoCode} onChange={e => setPromoCode(e.target.value)} /></label><button className="btn w-full" disabled={event.status !== "PUBLISHED"}>Reserve</button>{message && <p className="text-sm">{message}</p>}</form></div>;
}
