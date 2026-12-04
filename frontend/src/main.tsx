import React, { useState } from "react";
import ReactDOM from "react-dom/client";
import { Refine, useList } from "@refinedev/core";
import dataProvider from "@refinedev/simple-rest";
import { AuthPage, ChangePassword } from "./Auth";
import { Profile } from "./Profile";
import { API_URL, type Session } from "./api";

function Tournaments() {
  const { data, isLoading } = useList({ resource: "tournaments" });
  if (isLoading) return <p>Loading...</p>;
  return (
    <ul>
      {data?.data.map((t: any) => (
        <li key={t.id}>{t.tournamentName} ({t.country}, {t.startDate})</li>
      ))}
    </ul>
  );
}

function App() {
  const [session, setSession] = useState<Session | null>(() => {
    const raw = localStorage.getItem("session");
    return raw ? JSON.parse(raw) : null;
  });

  const [notice, setNotice] = useState("");

  const login = (s: Session) => { localStorage.setItem("session", JSON.stringify(s)); setNotice(""); setSession(s); };
  const logout = (why = "") => { localStorage.removeItem("session"); setNotice(why); setSession(null); };

  if (!session) return <AuthPage onLogin={login} notice={notice} />;

  return (
    <div style={{ fontFamily: "sans-serif", maxWidth: 720, margin: "24px auto" }}>
      <h1>Esports Tournament Manager</h1>
      <p>Logged in as <b>{session.username}</b> ({session.role}) <button onClick={() => logout()}>Log out</button></p>
      <Profile session={session} onSessionEnded={logout} />
      <ChangePassword session={session} onNewSession={login} />
      <h3>Tournaments</h3>
      <Tournaments />
    </div>
  );
}

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <Refine dataProvider={dataProvider(API_URL)} resources={[{ name: "tournaments" }]}>
      <App />
    </Refine>
  </React.StrictMode>
);
