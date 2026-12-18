import { FormEvent, useEffect, useState } from "react";
import { api } from "../services/api";
import type { Event, Report } from "../types";

export default function Organizer() {
  const [events, setEvents] = useState<Event[]>([]); const [message, setMessage] = useState("");
  const [selectedEventId, setSelectedEventId] = useState("");
  const [report, setReport] = useState<Report | null>(null);
  const [reportLoading, setReportLoading] = useState(false);
  const [reportError, setReportError] = useState("");
  const [refunds, setRefunds] = useState<Array<{ _id: string; status: string; amount: number; reason: string; requestedAt: string; bookingId?: { bookingReference?: string } }>>([]);
  const [title, setTitle] = useState(""); const [description, setDescription] = useState(""); const [venue, setVenue] = useState(""); const [eventDate, setEventDate] = useState(""); const [capacity, setCapacity] = useState(100);
  async function load() {
    const response = await api.get("/organizer/events");
    const ownedEvents = response.data.data as Event[];
    setEvents(ownedEvents);
    if (!selectedEventId && ownedEvents.length) setSelectedEventId(ownedEvents[0]._id);
  }
  async function loadRefunds() {
    const response = await api.get("/organizer/refunds");
    setRefunds(response.data.data);
  }
  async function loadReport(eventId: string) {
    if (!eventId) return;
    setReportLoading(true); setReportError("");
    try {
      const response = await api.get(`/organizer/reports/${eventId}`);
      setReport(response.data.data);
    } catch (error: unknown) {
      setReportError((error as { response?: { data?: { error?: { message?: string } } } }).response?.data?.error?.message ?? "Failed to load revenue");
    } finally { setReportLoading(false); }
  }
  async function processRefund(id: string, action: "APPROVE" | "REJECT" | "PROCESS") {
    try {
      await api.patch(`/refunds/${id}/process`, { action });
      setMessage(action === "PROCESS" ? "Refund processed" : `Refund ${action.toLowerCase()}d`);
      await loadRefunds();
      await loadReport(selectedEventId);
    } catch (error: unknown) {
      setMessage((error as { response?: { data?: { error?: { message?: string } } } }).response?.data?.error?.message ?? "Refund action failed");
    }
  }
  useEffect(() => { void load(); }, []);
  useEffect(() => { void loadRefunds(); }, []);
  useEffect(() => { void loadReport(selectedEventId); }, [selectedEventId]);
  async function create(e: FormEvent) {
    e.preventDefault();
    try {
      const vipQuantity = Math.max(1, Math.floor(capacity * 0.2));
      const regularQuantity = capacity - vipQuantity;
      await api.post("/events", {
        title, description, venue, eventDate, totalCapacity: capacity, status: "PUBLISHED",
        ticketTypes: [
          { name: "REGULAR", price: 800, totalQuantity: regularQuantity },
          { name: "VIP", price: 2500, totalQuantity: vipQuantity }
        ]
      });
      setMessage("Event created");
      await load();
    } catch (error: unknown) {
      setMessage((error as { response?: { data?: { error?: { message?: string } } } }).response?.data?.error?.message ?? "Failed");
    }
  }
  const currency = (value: number) => `BDT ${value.toLocaleString("en-BD", { maximumFractionDigits: 2 })}`;
  return <div className="space-y-6">
    <h1 className="text-3xl font-bold">Organizer dashboard</h1>{message && <p className="rounded bg-blue-50 p-3">{message}</p>}
    <div className="grid gap-6 md:grid-cols-3">
      <div className="md:col-span-2 space-y-4">
        <div className="card">
          <label className="mb-2 block text-sm font-semibold">Event</label>
          <select className="input" value={selectedEventId} onChange={e => setSelectedEventId(e.target.value)}>
            {events.map(event => <option key={event._id} value={event._id}>{event.title}</option>)}
          </select>
        </div>
        {reportLoading && <p className="card">Loading revenue...</p>}
        {reportError && <p className="card text-red-600">{reportError}</p>}
        {report && !reportLoading && <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            {[
              ["Confirmed bookings", report.totalConfirmedBookings],
              ["Tickets sold", report.totalTicketsSold],
              ["VIP tickets", report.vipTicketsSold],
              ["Regular tickets", report.regularTicketsSold],
              ["Gross subtotal", currency(report.grossTicketSubtotal)],
              ["Discounts", currency(report.totalDiscounts)],
              ["Customer payments", currency(report.totalCollectedPayments)],
              ["Platform fee (10%)", currency(report.platformFees)],
              ["Organizer earnings", currency(report.organizerNetEarnings)],
              ["Refunds", currency(report.totalRefunds)],
              ["Net after refunds", currency(report.netEarningsAfterRefunds)]
            ].map(([label, value]) => <div key={String(label)} className="card"><p className="text-sm text-slate-500">{label}</p><p className="font-bold">{value}</p></div>)}
          </div>
          <div className="card overflow-x-auto"><h2 className="mb-3 text-xl font-bold">Bookings</h2>
            <table className="w-full text-left"><thead><tr><th>Reference</th><th>Ticket</th><th>Subtotal</th><th>Discount</th><th>Paid</th><th>Status</th></tr></thead>
            <tbody>{report.bookings.map(b => <tr key={b._id}><td>{b.bookingReference}</td><td>{b.ticketType} × {b.quantity}</td><td>{currency(b.subtotal)}</td><td>{currency(b.discountAmount)}</td><td>{currency(b.totalAmount)}</td><td>{b.status}</td></tr>)}</tbody></table>
          </div>
        </>}
        <div className="card"><h2 className="mb-3 text-xl font-bold">Refund requests</h2>
          {refunds.length === 0 && <p>No refund requests</p>}
          {refunds.map(refund => <div key={refund._id} className="mb-3 flex items-center justify-between border-b pb-3"><div><p className="font-bold">{refund.bookingId?.bookingReference ?? refund._id}</p><p>{currency(refund.amount)} · {refund.status}</p><p className="text-sm">{refund.reason}</p></div><div className="flex gap-2">{refund.status === "PENDING" && <><button className="btn" onClick={() => void processRefund(refund._id, "APPROVE")}>Approve</button><button className="btn" onClick={() => void processRefund(refund._id, "REJECT")}>Reject</button></>}{refund.status === "APPROVED" && <button className="btn" onClick={() => void processRefund(refund._id, "PROCESS")}>Process refund</button>}</div></div>)}
        </div>
      </div>
      <form onSubmit={create} className="card h-fit space-y-3"><h2 className="text-xl font-bold">Create event</h2><input className="input" placeholder="Title" value={title} onChange={e => setTitle(e.target.value)} required/><textarea className="input" placeholder="Description" value={description} onChange={e => setDescription(e.target.value)} required/><input className="input" placeholder="Venue" value={venue} onChange={e => setVenue(e.target.value)} required/><input className="input" type="datetime-local" value={eventDate} onChange={e => setEventDate(e.target.value)} required/><input className="input" type="number" min="1" value={capacity} onChange={e => setCapacity(Number(e.target.value))}/><button className="btn">Create published event</button></form>
    </div>
  </div>;
}
