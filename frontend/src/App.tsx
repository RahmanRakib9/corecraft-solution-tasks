import { Link, Navigate, Route, Routes, useNavigate } from "react-router-dom";
import { useAuth } from "./contexts/AuthContext";
import Home from "./pages/Home";
import EventDetails from "./pages/EventDetails";
import AuthPage from "./pages/AuthPage";
import Bookings from "./pages/Bookings";
import Organizer from "./pages/Organizer";
function Layout({ children }: { children: React.ReactNode }) {
  const { user, logout } = useAuth();
  return <div><nav className="border-b bg-white"><div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3"><Link to="/" className="text-xl font-bold text-blue-700">CoreCraft Tickets</Link>  <div className="flex gap-4 items-center"><Link to="/">Events</Link>{user?.role === "CUSTOMER" && <Link to="/bookings">My bookings</Link>} {user?.role === "ORGANIZER" && <Link to="/organizer">Organizer</Link>} {user ? <button className="btn" onClick={logout}>Logout</button> : <Link className="btn" to="/login">Login</Link>}</div></div></nav><main className="mx-auto max-w-6xl px-4 py-8">{children}</main></div>;
}
function Protected({ roles, children }: { roles: Array<"CUSTOMER" | "ORGANIZER" | "ADMIN">; children: React.ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) return <p>Loading...</p>;
  if (!user) return <Navigate to="/login" replace />;
  if (!roles.includes(user.role)) return <Navigate to="/" replace />;
  return <>{children}</>;
}
export default function App() {
  return <Layout><Routes>
    <Route path="/" element={<Home />} />
    <Route path="/events/:id" element={<EventDetails />} />
    <Route path="/login" element={<AuthPage />} />
    <Route path="/register" element={<AuthPage register />} />
    <Route path="/bookings" element={<Protected roles={["CUSTOMER"]}><Bookings /></Protected>} />
    <Route path="/organizer" element={<Protected roles={["ORGANIZER"]}><Organizer /></Protected>} />
  </Routes></Layout>;
}
