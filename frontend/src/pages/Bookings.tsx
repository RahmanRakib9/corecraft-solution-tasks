import { useEffect, useState } from "react";
import { api } from "../services/api";
import type { Booking } from "../types";

export default function Bookings() {
  const [bookings, setBookings] = useState<Booking[]>([]); const [message, setMessage] = useState("");
  const [refunds, setRefunds] = useState<Array<{ _id: string; bookingId: string | { _id: string }; status: string }>>([]);
  const [refundReason, setRefundReason] = useState("Customer requested a refund");
  async function load() {
    try {
      setBookings((await api.get("/bookings/my")).data.data);
      setRefunds((await api.get("/refunds/my")).data.data);
    } catch (e: unknown) { setMessage((e as { response?: { data?: { error?: { message?: string } } } }).response?.data?.error?.message ?? "Failed"); }
  }
  useEffect(() => { void load(); }, []);
  async function pay(id: string) { try { await api.post(`/bookings/${id}/pay`); setMessage("Simulated payment successful."); await load(); } catch (e: unknown) { setMessage((e as { response?: { data?: { error?: { message?: string } } } }).response?.data?.error?.message ?? "Payment failed"); } }
  async function refund(id: string) { try { await api.post(`/bookings/${id}/refunds`, { reason: refundReason }); setMessage("Refund request submitted."); await load(); } catch (e: unknown) { setMessage((e as { response?: { data?: { error?: { message?: string } } } }).response?.data?.error?.message ?? "Refund failed"); } }
  const refundStatus = (bookingId: string) => {
    const refund = refunds.find(item => (typeof item.bookingId === "string" ? item.bookingId : item.bookingId._id) === bookingId);
    return refund?.status;
  };
  return <div><h1 className="mb-6 text-3xl font-bold">My bookings</h1>{message && <p className="mb-4 rounded bg-blue-50 p-3">{message}</p>}<div className="space-y-4">{bookings.map(b => <div key={b._id} className="card"><div className="flex justify-between gap-4"><div><p className="font-bold">{b.bookingReference}</p><p>{b.ticketType} × {b.quantity} · BDT {b.totalAmount}</p><p>Status: {b.status}</p>{refundStatus(b._id) && <p>Refund status: {refundStatus(b._id)}</p>}</div><div className="space-y-2">{b.status === "PENDING" && <button className="btn" onClick={() => void pay(b._id)}>Simulated payment</button>} {b.status === "CONFIRMED" && <><textarea className="input" value={refundReason} onChange={e => setRefundReason(e.target.value)} minLength={5} maxLength={500} /><button className="btn" onClick={() => void refund(b._id)}>Request refund</button></>}</div></div></div>)}</div></div>;
}
