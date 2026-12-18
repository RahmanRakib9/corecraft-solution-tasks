import { FormEvent, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../contexts/AuthContext";

export default function AuthPage({ register = false }: { register?: boolean }) {
  const { login, register: registerUser } = useAuth();
  const navigate = useNavigate();
  const [name, setName] = useState(""); const [email, setEmail] = useState(""); const [password, setPassword] = useState("");
  const [role, setRole] = useState<"CUSTOMER" | "ORGANIZER">("CUSTOMER"); const [error, setError] = useState("");
  async function submit(e: FormEvent) {
    e.preventDefault(); setError("");
    try {
      const authenticatedUser = register
        ? await registerUser(name, email, password, role)
        : await login(email, password);
      navigate(authenticatedUser.role === "ORGANIZER" ? "/organizer" : "/");
    } catch (e: unknown) {
      setError((e as { response?: { data?: { error?: { message?: string } } } }).response?.data?.error?.message ?? "Authentication failed");
    }
  }
  return <form onSubmit={submit} className="card mx-auto max-w-md space-y-4">
    <h1 className="text-2xl font-bold">{register ? "Create account" : "Login"}</h1>
    {register && <label className="block">Name<input className="input mt-1" autoComplete="name" value={name} onChange={e => setName(e.target.value)} required /></label>}
    <label className="block">Email<input className="input mt-1" type="email" autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} required /></label>
    <label className="block">Password<input className="input mt-1" type="password" autoComplete={register ? "new-password" : "current-password"} value={password} onChange={e => setPassword(e.target.value)} minLength={register ? 8 : undefined} required /></label>
    {register && <label className="block">Account type<select className="input mt-1" value={role} onChange={e => setRole(e.target.value as "CUSTOMER" | "ORGANIZER")}><option value="CUSTOMER">Customer</option><option value="ORGANIZER">Organizer</option></select></label>}
    {error && <p className="text-red-600" role="alert">{error}</p>}
    <button className="btn w-full">{register ? "Register" : "Login"}</button>
    <p>{register ? "Already have an account?" : "New customer?"} <Link className="text-blue-600 underline" to={register ? "/login" : "/register"}>{register ? "Login" : "Register"}</Link></p>
    {register && <p className="text-sm text-slate-600">Admin accounts are not supported.</p>}
  </form>;
}
