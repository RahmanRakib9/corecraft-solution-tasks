import { createContext, useContext, useEffect, useState, ReactNode } from "react";
import { api } from "../services/api";

export type User = { id: string; name: string; email: string; role: "CUSTOMER" | "ORGANIZER" };
type AuthContextType = { user: User | null; loading: boolean; login: (email: string, password: string) => Promise<User>; register: (name: string, email: string, password: string, role: "CUSTOMER" | "ORGANIZER") => Promise<User>; logout: () => void };
const AuthContext = createContext<AuthContextType | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    const token = localStorage.getItem("corecraft_token");
    if (!token) { setLoading(false); return; }
    api.get("/auth/me").then(r => setUser(r.data.data)).catch(() => localStorage.removeItem("corecraft_token")).finally(() => setLoading(false));
  }, []);
  const login = async (email: string, password: string) => {
    const r = await api.post("/auth/login", { email, password });
    const authenticatedUser = r.data.data.user as User;
    localStorage.setItem("corecraft_token", r.data.data.token);
    setUser(authenticatedUser);
    return authenticatedUser;
  };
  const register = async (name: string, email: string, password: string, role: "CUSTOMER" | "ORGANIZER") => {
    const r = await api.post("/auth/register", { name, email, password, role });
    const authenticatedUser = r.data.data.user as User;
    localStorage.setItem("corecraft_token", r.data.data.token);
    setUser(authenticatedUser);
    return authenticatedUser;
  };
  const logout = () => { localStorage.removeItem("corecraft_token"); setUser(null); };
  return <AuthContext.Provider value={{ user, loading, login, register, logout }}>{children}</AuthContext.Provider>;
}
export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used inside AuthProvider");
  return context;
}
