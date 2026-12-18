import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../services/api";
import { getErrorMessage } from "../services/errors";
import type { Booking, Refund } from "../types";

export default function Bookings() {
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [refunds, setRefunds] = useState<Refund[]>([]);
  const [message, setMessage] = useState("");
  const [refundReason, setRefundReason] = useState("Customer requested a refund");
  const [loading, setLoading] = useState(true);
  const [activeBookingId, setActiveBookingId] = useState("");

  async function load() {
    try {
      const [bookingResponse, refundResponse] = await Promise.all([
        api.get("/bookings/my"),
        api.get("/refunds/my")
      ]);
      setBookings(bookingResponse.data.data as Booking[]);
      setRefunds(refundResponse.data.data as Refund[]);
    } catch (error: unknown) {
      setMessage(getErrorMessage(error, "Failed to load your bookings"));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
    const interval = window.setInterval(() => void load(), 30_000);
    return () => window.clearInterval(interval);
  }, []);

  async function pay(id: string) {
    setActiveBookingId(id);
    setMessage("");
    try {
      await api.post(`/bookings/${id}/pay`);
      setMessage("Simulated payment successful. Your booking is confirmed.");
      await load();
    } catch (error: unknown) {
      setMessage(getErrorMessage(error, "Payment failed"));
    } finally {
      setActiveBookingId("");
    }
  }

  async function requestRefund(id: string) {
    setActiveBookingId(id);
    setMessage("");
    try {
      await api.post(`/bookings/${id}/refunds`, { reason: refundReason });
      setMessage("Refund request submitted to the event organizer.");
      await load();
    } catch (error: unknown) {
      setMessage(getErrorMessage(error, "Refund request failed"));
    } finally {
      setActiveBookingId("");
    }
  }

  function refundFor(bookingId: string) {
    return refunds.find(refund =>
      (typeof refund.bookingId === "string" ? refund.bookingId : refund.bookingId._id) === bookingId
    );
  }

  if (loading) return <p role="status">Loading your bookings...</p>;

  return <div>
    <h1 className="mb-6 text-3xl font-bold">My bookings</h1>
    {message && <p className="mb-4 rounded bg-blue-50 p-3" role="status">{message}</p>}
    {bookings.length === 0
      ? <section className="card">
        <p>You do not have any bookings yet.</p>
        <Link className="mt-3 inline-block text-blue-700 underline" to="/">Browse events</Link>
      </section>
      : <div className="space-y-4">{bookings.map(booking => {
        const event = typeof booking.eventId === "string" ? null : booking.eventId;
        const refund = refundFor(booking._id);
        const busy = activeBookingId === booking._id;
        return <article key={booking._id} className="card">
          <div className="grid gap-4 md:grid-cols-[1fr_auto]">
            <div>
              <p className="font-bold">{event?.title ?? "Event"}</p>
              {event && <p className="text-sm text-slate-600">{event.venue} · {new Date(event.eventDate).toLocaleString()}</p>}
              <p className="mt-2">Booking reference: <span className="font-semibold">{booking.bookingReference}</span></p>
              <p>{booking.ticketType} × {booking.quantity} · {`BDT ${booking.totalAmount.toLocaleString("en-BD", { maximumFractionDigits: 2 })}`}</p>
              {booking.discountAmount > 0 && <p className="text-sm text-slate-600">Promo discount: BDT {booking.discountAmount.toLocaleString("en-BD", { maximumFractionDigits: 2 })}</p>}
              <p className="mt-1">Status: <span className="font-semibold">{booking.status.replaceAll("_", " ")}</span></p>
              {booking.status === "PENDING" && <p className="text-sm text-amber-700">Payment due by {new Date(booking.expiresAt).toLocaleString()}</p>}
              {refund && <p className="mt-1">Refund status: <span className="font-semibold">{refund.status}</span></p>}
            </div>
            <div className="space-y-2 md:min-w-64">
              {booking.status === "PENDING" && <button className="btn w-full" disabled={busy} onClick={() => void pay(booking._id)}>
                {busy ? "Processing..." : "Pay now"}
              </button>}
              {booking.status === "CONFIRMED" && !refund && <>
                <label className="block text-sm">Refund reason
                  <textarea className="input mt-1" value={refundReason} onChange={e => setRefundReason(e.target.value)} minLength={5} maxLength={500} required />
                </label>
                <button className="btn w-full" disabled={busy || refundReason.trim().length < 5} onClick={() => void requestRefund(booking._id)}>
                  {busy ? "Submitting..." : "Request refund"}
                </button>
                <p className="text-xs text-slate-500">Refund requests must be made at least 24 hours before the event.</p>
              </>}
              {booking.status === "EXPIRED" && <p className="text-sm text-red-700">This unpaid reservation expired. Choose the event to book again.</p>}
              {event && booking.status === "EXPIRED" && <Link className="text-sm text-blue-700 underline" to={`/events/${event._id}`}>Book again</Link>}
            </div>
          </div>
        </article>;
      })}</div>}
  </div>;
}
