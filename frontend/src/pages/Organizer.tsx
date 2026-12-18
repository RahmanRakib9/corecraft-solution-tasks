import { FormEvent, useEffect, useState } from "react";
import { api } from "../services/api";
import { getErrorMessage } from "../services/errors";
import type { Event, Refund, Report } from "../types";

type Promo = {
  _id: string;
  code: string;
  discountType: "PERCENTAGE" | "FIXED";
  discountValue: number;
  maxUsage: number;
  usedCount: number;
  expiresAt: string;
  isActive: boolean;
};

function localDateTime(value: string | number) {
  const date = new Date(value);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

function defaultEventDate() {
  return localDateTime(Date.now() + 7 * 24 * 60 * 60 * 1000);
}

function defaultPromoExpiry() {
  return localDateTime(Date.now() + 30 * 24 * 60 * 60 * 1000);
}

export default function Organizer() {
  const [events, setEvents] = useState<Event[]>([]);
  const [message, setMessage] = useState("");
  const [selectedEventId, setSelectedEventId] = useState("");
  const [report, setReport] = useState<Report | null>(null);
  const [reportLoading, setReportLoading] = useState(false);
  const [reportError, setReportError] = useState("");
  const [refunds, setRefunds] = useState<Refund[]>([]);
  const [promos, setPromos] = useState<Promo[]>([]);
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingEventId, setEditingEventId] = useState("");

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [venue, setVenue] = useState("");
  const [eventDate, setEventDate] = useState(defaultEventDate);
  const [vipPrice, setVipPrice] = useState(2500);
  const [vipQuantity, setVipQuantity] = useState(10);
  const [regularPrice, setRegularPrice] = useState(800);
  const [regularQuantity, setRegularQuantity] = useState(40);
  const [eventStatus, setEventStatus] = useState<Event["status"]>("PUBLISHED");

  const [promoCode, setPromoCode] = useState("");
  const [discountType, setDiscountType] = useState<"PERCENTAGE" | "FIXED">("PERCENTAGE");
  const [discountValue, setDiscountValue] = useState(10);
  const [maxUsage, setMaxUsage] = useState(50);
  const [promoExpiry, setPromoExpiry] = useState(defaultPromoExpiry);

  const selectedEvent = events.find(event => event._id === selectedEventId);
  const currency = (value: number) => `BDT ${value.toLocaleString("en-BD", { maximumFractionDigits: 2 })}`;

  async function loadEvents() {
    try {
      const response = await api.get("/organizer/events");
      const ownedEvents = response.data.data as Event[];
      setEvents(ownedEvents);
      if (!selectedEventId && ownedEvents.length) setSelectedEventId(ownedEvents[0]._id);
    } catch (error: unknown) {
      setMessage(getErrorMessage(error, "Failed to load organizer events"));
    }
  }

  async function loadRefunds() {
    try {
      const response = await api.get("/organizer/refunds");
      setRefunds(response.data.data as Refund[]);
    } catch (error: unknown) {
      setMessage(getErrorMessage(error, "Failed to load refund requests"));
    }
  }

  async function loadReport(eventId: string) {
    if (!eventId) {
      setReport(null);
      return;
    }
    setReportLoading(true);
    setReportError("");
    try {
      const response = await api.get(`/organizer/reports/${eventId}`);
      setReport(response.data.data as Report);
    } catch (error: unknown) {
      setReport(null);
      setReportError(getErrorMessage(error, "Failed to load revenue"));
    } finally {
      setReportLoading(false);
    }
  }

  async function loadPromos(eventId: string) {
    if (!eventId) {
      setPromos([]);
      return;
    }
    try {
      const response = await api.get(`/events/${eventId}/promos`);
      setPromos(response.data.data as Promo[]);
    } catch (error: unknown) {
      setMessage(getErrorMessage(error, "Failed to load promo codes"));
    }
  }

  useEffect(() => {
    void loadEvents();
    void loadRefunds();
  }, []);

  useEffect(() => {
    void loadReport(selectedEventId);
    void loadPromos(selectedEventId);
  }, [selectedEventId]);

  useEffect(() => {
    const interval = window.setInterval(() => {
      void loadRefunds();
      if (selectedEventId) void loadReport(selectedEventId);
    }, 30_000);
    return () => window.clearInterval(interval);
  }, [selectedEventId]);

  function startNewEvent() {
    setEditingEventId("");
    setTitle("");
    setDescription("");
    setVenue("");
    setEventDate(defaultEventDate());
    setVipPrice(2500);
    setVipQuantity(10);
    setRegularPrice(800);
    setRegularQuantity(40);
    setEventStatus("PUBLISHED");
    setEditorOpen(true);
    setMessage("");
  }

  function startEditingEvent() {
    if (!selectedEvent) return;
    const vip = selectedEvent.ticketTypes.find(ticket => ticket.name === "VIP");
    const regular = selectedEvent.ticketTypes.find(ticket => ticket.name === "REGULAR");
    setEditingEventId(selectedEvent._id);
    setTitle(selectedEvent.title);
    setDescription(selectedEvent.description);
    setVenue(selectedEvent.venue);
    setEventDate(localDateTime(selectedEvent.eventDate));
    setVipPrice(vip?.price ?? 0);
    setVipQuantity(vip?.totalQuantity ?? 1);
    setRegularPrice(regular?.price ?? 0);
    setRegularQuantity(regular?.totalQuantity ?? 1);
    setEventStatus(selectedEvent.status);
    setEditorOpen(true);
    setMessage("");
  }

  async function saveEvent(event: FormEvent) {
    event.preventDefault();
    setMessage("");
    const data = {
      title,
      description,
      venue,
      eventDate: new Date(eventDate).toISOString(),
      totalCapacity: vipQuantity + regularQuantity,
      ticketTypes: [
        { name: "VIP", price: vipPrice, totalQuantity: vipQuantity },
        { name: "REGULAR", price: regularPrice, totalQuantity: regularQuantity }
      ],
      status: editingEventId ? eventStatus : "PUBLISHED"
    };
    try {
      const response = editingEventId
        ? await api.patch(`/events/${editingEventId}`, data)
        : await api.post("/events", data);
      const savedEvent = response.data.data as Event;
      setSelectedEventId(savedEvent._id);
      setMessage(editingEventId ? "Event updated." : "Event created and published.");
      setEditorOpen(false);
      setEditingEventId("");
      await loadEvents();
    } catch (error: unknown) {
      setMessage(getErrorMessage(error, "Failed to save event"));
    }
  }

  async function createPromo(event: FormEvent) {
    event.preventDefault();
    if (!selectedEventId) return;
    setMessage("");
    try {
      await api.post(`/events/${selectedEventId}/promos`, {
        code: promoCode.trim().toUpperCase(),
        discountType,
        discountValue,
        maxUsage,
        expiresAt: new Date(promoExpiry).toISOString(),
        isActive: true
      });
      setPromoCode("");
      setMessage("Promo code created.");
      await loadPromos(selectedEventId);
    } catch (error: unknown) {
      setMessage(getErrorMessage(error, "Failed to create promo code"));
    }
  }

  async function processRefund(id: string, action: "APPROVE" | "REJECT" | "PROCESS") {
    setMessage("");
    try {
      await api.patch(`/refunds/${id}/process`, { action });
      setMessage(action === "PROCESS" ? "Refund processed." : `Refund ${action.toLowerCase()}d.`);
      await Promise.all([loadRefunds(), loadReport(selectedEventId)]);
    } catch (error: unknown) {
      setMessage(getErrorMessage(error, "Refund action failed"));
    }
  }

  const refundEventTitle = (refund: Refund) =>
    typeof refund.eventId === "string" ? "Event" : refund.eventId?.title ?? "Event";

  return <div className="space-y-6">
    <h1 className="text-3xl font-bold">Organizer dashboard</h1>
    {message && <p className="rounded bg-blue-50 p-3" role="status">{message}</p>}

    <section className="card flex flex-wrap items-end gap-3">
      <label className="min-w-64 flex-1">Event
        <select className="input mt-1" value={selectedEventId} onChange={e => setSelectedEventId(e.target.value)}>
          {events.map(event => <option key={event._id} value={event._id}>{event.title}</option>)}
        </select>
      </label>
      <button className="btn" type="button" onClick={startNewEvent}>Create event</button>
      {selectedEvent && <button className="btn" type="button" onClick={startEditingEvent}>Edit selected event</button>}
    </section>

    {editorOpen && <form onSubmit={saveEvent} className="card space-y-4">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-xl font-bold">{editingEventId ? "Edit event" : "Create event"}</h2>
        <button className="text-sm text-slate-600 underline" type="button" onClick={() => setEditorOpen(false)}>Cancel</button>
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        <label>Event title<input className="input mt-1" value={title} onChange={e => setTitle(e.target.value)} minLength={3} required /></label>
        <label>Venue<input className="input mt-1" value={venue} onChange={e => setVenue(e.target.value)} minLength={2} required /></label>
        <label className="md:col-span-2">Description<textarea className="input mt-1" value={description} onChange={e => setDescription(e.target.value)} minLength={10} required /></label>
        <label>Event date and time<input className="input mt-1" type="datetime-local" value={eventDate} onChange={e => setEventDate(e.target.value)} required /></label>
        {editingEventId && <label>Event status
          <select className="input mt-1" value={eventStatus} onChange={e => setEventStatus(e.target.value as Event["status"])}>
            <option value="DRAFT">Draft</option><option value="PUBLISHED">Published</option><option value="CANCELLED">Cancelled</option><option value="COMPLETED">Completed</option>
          </select>
        </label>}
      </div>
      <h3 className="text-lg font-semibold">Ticket types and inventory</h3>
      <div className="grid gap-4 md:grid-cols-2">
        <fieldset className="rounded-lg border border-slate-200 p-4">
          <legend className="px-1 font-semibold">VIP tickets</legend>
          <label>Price (BDT)<input className="input mt-1" type="number" min="0" step="0.01" value={vipPrice} onChange={e => setVipPrice(Number(e.target.value))} required /></label>
          <label className="mt-3 block">Quantity<input className="input mt-1" type="number" min="1" step="1" value={vipQuantity} onChange={e => setVipQuantity(Number(e.target.value))} required /></label>
        </fieldset>
        <fieldset className="rounded-lg border border-slate-200 p-4">
          <legend className="px-1 font-semibold">Regular tickets</legend>
          <label>Price (BDT)<input className="input mt-1" type="number" min="0" step="0.01" value={regularPrice} onChange={e => setRegularPrice(Number(e.target.value))} required /></label>
          <label className="mt-3 block">Quantity<input className="input mt-1" type="number" min="1" step="1" value={regularQuantity} onChange={e => setRegularQuantity(Number(e.target.value))} required /></label>
        </fieldset>
      </div>
      <p className="text-sm text-slate-600">Total capacity: {vipQuantity + regularQuantity}</p>
      <button className="btn">{editingEventId ? "Save event changes" : "Create and publish event"}</button>
    </form>}

    {selectedEvent && <section className="card space-y-4">
      <div>
        <h2 className="text-xl font-bold">Promo codes for {selectedEvent.title}</h2>
        <p className="text-sm text-slate-600">Customers enter these codes when reserving tickets.</p>
      </div>
      <form onSubmit={createPromo} className="grid gap-3 md:grid-cols-6">
        <label className="md:col-span-2">Code<input className="input mt-1 uppercase" value={promoCode} onChange={e => setPromoCode(e.target.value)} minLength={3} maxLength={30} required /></label>
        <label>Discount type<select className="input mt-1" value={discountType} onChange={e => setDiscountType(e.target.value as "PERCENTAGE" | "FIXED")}><option value="PERCENTAGE">Percent</option><option value="FIXED">Fixed BDT</option></select></label>
        <label>Discount value<input className="input mt-1" type="number" min="0.01" step="0.01" value={discountValue} onChange={e => setDiscountValue(Number(e.target.value))} required /></label>
        <label>Usage limit<input className="input mt-1" type="number" min="1" step="1" value={maxUsage} onChange={e => setMaxUsage(Number(e.target.value))} required /></label>
        <label>Expires at<input className="input mt-1" type="datetime-local" value={promoExpiry} onChange={e => setPromoExpiry(e.target.value)} required /></label>
        <div className="md:col-span-6"><button className="btn">Create promo code</button></div>
      </form>
      {promos.length === 0
        ? <p className="text-sm text-slate-600">No promo codes created for this event.</p>
        : <div className="overflow-x-auto"><table className="w-full text-left text-sm">
          <thead><tr><th>Code</th><th>Discount</th><th>Uses</th><th>Expires</th><th>Status</th></tr></thead>
          <tbody>{promos.map(promo => <tr key={promo._id}>
            <td className="font-semibold">{promo.code}</td>
            <td>{promo.discountType === "PERCENTAGE" ? `${promo.discountValue}%` : currency(promo.discountValue)}</td>
            <td>{promo.usedCount}/{promo.maxUsage}</td>
            <td>{new Date(promo.expiresAt).toLocaleString()}</td>
            <td>{promo.isActive ? "Active" : "Inactive"}</td>
          </tr>)}</tbody>
        </table></div>}
    </section>}

    <div className="grid gap-6 md:grid-cols-3">
      <div className="space-y-4 md:col-span-2">
        <section className="card">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-xl font-bold">Revenue report</h2>
            {selectedEvent && <button className="text-sm text-blue-700 underline" type="button" onClick={() => void loadReport(selectedEventId)}>Refresh report</button>}
          </div>
        </section>
        {reportLoading && <p className="card" role="status">Loading revenue...</p>}
        {reportError && <p className="card text-red-600" role="alert">{reportError}</p>}
        {!selectedEvent && !reportLoading && <p className="card">Create an event to view its report.</p>}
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
              [`Platform fee (${report.platformFeePercentage}%)`, currency(report.platformFees)],
              ["Refunds", currency(report.totalRefunds)],
              ["Net after refunds", currency(report.netEarningsAfterRefunds)]
            ].map(([label, value]) => <div key={String(label)} className="card"><p className="text-sm text-slate-500">{label}</p><p className="font-bold">{value}</p></div>)}
          </div>
          <div className="card overflow-x-auto">
            <h2 className="mb-3 text-xl font-bold">Bookings in report</h2>
            {report.bookings.length === 0
              ? <p>No paid bookings yet.</p>
              : <table className="w-full text-left"><thead><tr><th>Reference</th><th>Ticket</th><th>Subtotal</th><th>Discount</th><th>Paid</th><th>Status</th></tr></thead>
                <tbody>{report.bookings.map(booking => <tr key={booking._id}>
                  <td>{booking.bookingReference}</td><td>{booking.ticketType} × {booking.quantity}</td><td>{currency(booking.subtotal)}</td><td>{currency(booking.discountAmount)}</td><td>{currency(booking.totalAmount)}</td><td>{booking.status.replaceAll("_", " ")}</td>
                </tr>)}</tbody></table>}
          </div>
        </>}
        <section className="card">
          <h2 className="mb-3 text-xl font-bold">Refund requests</h2>
          {refunds.length === 0 && <p>No refund requests</p>}
          {refunds.map(refund => {
            const bookingReference = typeof refund.bookingId === "string" ? refund.bookingId : refund.bookingId.bookingReference ?? refund.bookingId._id;
            return <div key={refund._id} className="mb-3 flex flex-wrap items-center justify-between gap-3 border-b pb-3 last:border-0">
              <div>
                <p className="font-bold">{refundEventTitle(refund)} · {bookingReference}</p>
                <p>{currency(refund.amount)} · {refund.status}</p>
                <p className="text-sm">{refund.reason}</p>
                <p className="text-xs text-slate-500">Requested {new Date(refund.requestedAt).toLocaleString()}</p>
              </div>
              <div className="flex gap-2">
                {refund.status === "PENDING" && <>
                  <button className="btn" onClick={() => void processRefund(refund._id, "APPROVE")}>Approve</button>
                  <button className="btn bg-slate-600 hover:bg-slate-700" onClick={() => void processRefund(refund._id, "REJECT")}>Reject</button>
                </>}
                {refund.status === "APPROVED" && <button className="btn" onClick={() => void processRefund(refund._id, "PROCESS")}>Process refund</button>}
              </div>
            </div>;
          })}
        </section>
      </div>
      <section className="card h-fit">
        <h2 className="mb-3 text-xl font-bold">Events you manage</h2>
        {events.length === 0
          ? <p>No events yet. Create one to publish it.</p>
          : <ul className="space-y-3">{events.map(event => <li key={event._id} className="border-b pb-3 last:border-0">
            <button type="button" className="text-left font-semibold text-blue-700 underline" onClick={() => setSelectedEventId(event._id)}>{event.title}</button>
            <p className="text-sm">{event.status} · {event.availableCapacity}/{event.totalCapacity} seats available</p>
          </li>)}</ul>}
      </section>
    </div>
  </div>;
}
