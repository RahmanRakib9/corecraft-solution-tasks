import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../services/api";
import type { Event } from "../types";

export default function Home() {
  const [events, setEvents] = useState<Event[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  useEffect(() => { api.get("/events").then(r => setEvents(r.data.data)).catch(e => setError(e.response?.data?.error?.message ?? "Failed to load events")).finally(() => setLoading(false)); }, []);
  if (loading) return <p>Loading events...</p>;
  if (error) return <p className="text-red-600">{error}</p>;
  return <div>
    <h1 className="mb-6 text-3xl font-bold">Upcoming events</h1>
    {events.length === 0
      ? <p className="card">There are no published upcoming events yet.</p>
      : <div className="grid gap-5 md:grid-cols-2">{events.map(event => <Link key={event._id} to={`/events/${event._id}`} className="card transition hover:border-blue-400">
        <h2 className="text-xl font-bold">{event.title}</h2>
        <p className="mt-2 text-slate-600">{event.venue}</p>
        <p className="mt-1">{new Date(event.eventDate).toLocaleString()} · {event.availableCapacity} seats left</p>
        <p className="mt-3 text-sm text-blue-700">View tickets</p>
      </Link>)}</div>}
  </div>;
}
