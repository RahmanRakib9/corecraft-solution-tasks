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
    try { if (register) await registerUser(name, email, password, role); else await login(email, password); navigate("/"); } catch (e: unknown) { setError((e as { response?: { data?: { error?: { message?: string } } } }).response?.data?.error?.message ?? "Authentication failed"); }
  }
  return <form onSubmit={submit} className="card mx-auto max-w-md space-y-4"><h1 className="text-2xl font-bold">{register ? "Create account" : "Login"}</h1>{register && <input className="input" placeholder="Name" value={name} onChange={e => setName(e.target.value)} required />}<input className="input" type="email" placeholder="Email" value={email} onChange={e => setEmail(e.target.value)} required /><input className="input" type="password" placeholder="Password" value={password} onChange={e => setPassword(e.target.value)} required />{register && <select className="input" value={role} onChange={e => setRole(e.target.value as "CUSTOMER" | "ORGANIZER")}><option>CUSTOMER</option><option>ORGANIZER</option></select>}{error && <p className="text-red-600">{error}</p>}<button className="btn w-full">{register ? "Register" : "Login"}</button><p>{register ? "Already have an account?" : "New customer?"} <Link className="text-blue-600" to={register ? "/login" : "/register"}>{register ? "Login" : "Register"}</Link></p></form>;
}
