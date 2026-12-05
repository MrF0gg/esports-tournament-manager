import { useState } from "react";
import { api, type Message, type Session } from "./api";

const box: React.CSSProperties = { maxWidth: 360, margin: "40px auto", fontFamily: "sans-serif", display: "grid", gap: 8 };

export function AuthPage({ onLogin, notice }: { onLogin: (s: Session) => void; notice?: string }) {
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [f, setF] = useState({ username: "", email: "", password: "", role: "player", organizationName: "" });
  const [msg, setMsg] = useState<Message>(notice ? { text: notice, error: true } : null);
  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    try {
      if (mode === "signup") {
        const { organizationName, ...account } = f;
        await api("POST", "/auth/signup", f.role === "organizer" ? f : account);
        setMode("login");
        setMsg({ text: "Account created. You can log in now.", error: false });
      } else {
        onLogin(await api("POST", "/auth/login", { username: f.username, password: f.password }));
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

export function ChangePassword({ session, onNewSession }: { session: Session; onNewSession: (s: Session) => void }) {
  const [currentPassword, setCurrent] = useState("");
  const [newPassword, setNew] = useState("");
  const [msg, setMsg] = useState<Message>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    try {
      // the old token stops working, so keep the new one
      onNewSession(await api("POST", "/auth/change-password", { currentPassword, newPassword }, session.token));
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
