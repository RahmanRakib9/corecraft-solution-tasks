import { Link, Navigate, Route, Routes } from "react-router-dom";
import { useAuth } from "./contexts/AuthContext";
import Home from "./pages/Home";
import EventDetails from "./pages/EventDetails";
import AuthPage from "./pages/AuthPage";
import Bookings from "./pages/Bookings";
import Organizer from "./pages/Organizer";

type Role = "CUSTOMER" | "ORGANIZER";

function Layout({ children }: { children: React.ReactNode }) {
  const { user, logout } = useAuth();
  return <div>
    <nav className="border-b bg-white">
      <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3">
        <Link to="/" className="text-xl font-bold text-blue-700">CoreCraft Tickets</Link>
        <div className="flex items-center gap-4">
          <Link to="/">Events</Link>
          {user?.role === "CUSTOMER" && <Link to="/bookings">My bookings</Link>}
          {user?.role === "ORGANIZER" && <Link to="/organizer">Organizer</Link>}
          {user ? <button className="btn" onClick={logout}>Logout</button> : <Link className="btn" to="/login">Login</Link>}
        </div>
      </div>
    </nav>
    <main className="mx-auto max-w-6xl px-4 py-8">{children}</main>
  </div>;
}

function Protected({ roles, children }: { roles: Role[]; children: React.ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) return <p role="status">Loading account...</p>;
  if (!user) return <Navigate to="/login" replace />;
  if (!roles.includes(user.role)) {
    return <section className="card mx-auto max-w-xl" role="alert">
      <h1 className="text-2xl font-bold">Access denied</h1>
      <p className="mt-2">Your account does not have permission to view this page.</p>
      <Link className="mt-4 inline-block text-blue-700 underline" to="/">Return to events</Link>
    </section>;
  }
  return <>{children}</>;
}

function AdminUnavailable() {
  return <section className="card mx-auto max-w-xl" role="alert">
    <h1 className="text-2xl font-bold">Admin access unavailable</h1>
    <p className="mt-2">This application supports customer and organizer accounts only.</p>
    <Link className="mt-4 inline-block text-blue-700 underline" to="/">Return to events</Link>
  </section>;
}

function NotFound() {
  return <section className="card mx-auto max-w-xl">
    <h1 className="text-2xl font-bold">Page not found</h1>
    <Link className="mt-4 inline-block text-blue-700 underline" to="/">Return to events</Link>
  </section>;
}

export default function App() {
  return <Layout><Routes>
    <Route path="/" element={<Home />} />
    <Route path="/events/:id" element={<EventDetails />} />
    <Route path="/login" element={<AuthPage />} />
    <Route path="/register" element={<AuthPage register />} />
    <Route path="/bookings" element={<Protected roles={["CUSTOMER"]}><Bookings /></Protected>} />
    <Route path="/organizer" element={<Protected roles={["ORGANIZER"]}><Organizer /></Protected>} />
    <Route path="/admin/*" element={<AdminUnavailable />} />
    <Route path="*" element={<NotFound />} />
  </Routes></Layout>;
}
