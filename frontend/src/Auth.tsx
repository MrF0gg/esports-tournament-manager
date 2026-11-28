import { useState } from "react";

const API_URL = "http://localhost:4000";

export interface Session { token: string; username: string; role: string }

async function post(path: string, body: unknown, token?: string) {
  const res = await fetch(API_URL + path, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? "Request failed");
  return data;
}

const box: React.CSSProperties = { maxWidth: 360, margin: "40px auto", fontFamily: "sans-serif", display: "grid", gap: 8 };

export function AuthPage({ onLogin }: { onLogin: (s: Session) => void }) {
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [f, setF] = useState({ username: "", email: "", password: "", role: "player", organizationName: "" });
  const [msg, setMsg] = useState<{ text: string; error: boolean } | null>(null);
  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    try {
      if (mode === "signup") {
        await post("/auth/signup", f);
        setMode("login");
        setMsg({ text: "Account created. You can log in now.", error: false });
      } else {
        onLogin(await post("/auth/login", { username: f.username, password: f.password }));
      }
    } catch (err: any) {
      setMsg({ text: err.message, error: true });
    }
  }

  return (
    <form onSubmit={submit} style={box}>
      <h2>{mode === "login" ? "Log in" : "Sign up"}</h2>
      <input placeholder="Username" value={f.username} onChange={set("username")} required />
      {mode === "signup" && <input type="email" placeholder="Email" value={f.email} onChange={set("email")} required />}
      <input type="password" placeholder="Password (min 8 characters)" value={f.password} onChange={set("password")} required />
      {mode === "signup" && (
        <>
          <select value={f.role} onChange={set("role")}>
            <option value="player">Player</option>
            <option value="organizer">Organizer</option>
          </select>
          {f.role === "organizer" && (
            <input placeholder="Organization name" value={f.organizationName} onChange={set("organizationName")} required />
          )}
        </>
      )}
      <button type="submit">{mode === "login" ? "Log in" : "Create account"}</button>
      {msg && <p style={{ color: msg.error ? "crimson" : "green" }}>{msg.text}</p>}
      <button type="button" onClick={() => { setMode(mode === "login" ? "signup" : "login"); setMsg(null); }}>
        {mode === "login" ? "Need an account? Sign up" : "Have an account? Log in"}
      </button>
    </form>
  );
}

export function ChangePassword({ session }: { session: Session }) {
  const [currentPassword, setCurrent] = useState("");
  const [newPassword, setNew] = useState("");
  const [msg, setMsg] = useState<{ text: string; error: boolean } | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    try {
      await post("/auth/change-password", { currentPassword, newPassword }, session.token);
      setCurrent(""); setNew("");
      setMsg({ text: "Password changed.", error: false });
    } catch (err: any) {
      setMsg({ text: err.message, error: true });
    }
  }

  return (
    <form onSubmit={submit} style={{ display: "grid", gap: 8, maxWidth: 360 }}>
      <h3>Change password</h3>
      <input type="password" placeholder="Current password" value={currentPassword} onChange={(e) => setCurrent(e.target.value)} required />
      <input type="password" placeholder="New password (min 8 characters)" value={newPassword} onChange={(e) => setNew(e.target.value)} required />
      <button type="submit">Change password</button>
      {msg && <p style={{ color: msg.error ? "crimson" : "green" }}>{msg.text}</p>}
    </form>
  );
}
