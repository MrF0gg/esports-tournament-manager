import React, { useState } from "react";
import ReactDOM from "react-dom/client";
import { Refine, useList } from "@refinedev/core";
import dataProvider from "@refinedev/simple-rest";
import { AuthPage, ChangePassword, type Session } from "./Auth";

const API_URL = "http://localhost:4000";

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

  const login = (s: Session) => { localStorage.setItem("session", JSON.stringify(s)); setSession(s); };
  const logout = () => { localStorage.removeItem("session"); setSession(null); };

  if (!session) return <AuthPage onLogin={login} />;

  return (
    <div style={{ fontFamily: "sans-serif", maxWidth: 720, margin: "24px auto" }}>
      <h1>Esports Tournament Manager</h1>
      <p>Logged in as <b>{session.username}</b> ({session.role}) <button onClick={logout}>Log out</button></p>
      <h3>Tournaments</h3>
      <Tournaments />
      <ChangePassword session={session} />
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
