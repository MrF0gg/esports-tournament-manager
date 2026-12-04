import React, { useEffect, useState } from "react";
import ReactDOM from "react-dom/client";
import { Refine } from "@refinedev/core";
import dataProvider from "@refinedev/simple-rest";
import { AuthPage, ChangePassword } from "./Auth";
import { Profile } from "./Profile";
import { API_URL, type Session } from "./api";
import * as pages from "./pages";
import { Leader, MyTeam } from "./playerPages";
import { Admin, Organizer, Reports } from "./staffPages";
import { link } from "./ui";

// pages live in the URL after "#", for example #/teams/Nile%20Vipers
function useRoute() {
  const read = () => window.location.hash.replace(/^#\/?/, "").split("/").map(decodeURIComponent);
  const [route, setRoute] = useState(read);
  useEffect(() => {
    const update = () => { setRoute(read()); window.scrollTo(0, 0); };
    window.addEventListener("hashchange", update);
    return () => window.removeEventListener("hashchange", update);
  }, []);
  return route;
}

function Account({ session, setSession }: { session: Session | null; setSession: (s: Session | null) => void }) {
  const [notice, setNotice] = useState("");
  if (!session) return <AuthPage notice={notice} onLogin={(s) => { setNotice(""); setSession(s); }} />;
  return (
    <>
      <p>Logged in as <b>{session.username}</b> ({session.role}) <button onClick={() => setSession(null)}>Log out</button></p>
      <Profile session={session} onSessionEnded={(why) => { setNotice(why); setSession(null); }} />
      <ChangePassword session={session} onNewSession={setSession} />
    </>
  );
}

function App() {
  const [page, arg] = useRoute();
  // the login lives in sessionStorage, so every tab can be logged in as a different user
  const [session, setState] = useState<Session | null>(() => {
    localStorage.removeItem("session");   // shared login from older versions
    const raw = sessionStorage.getItem("session");
    return raw ? JSON.parse(raw) : null;
  });
  const setSession = (s: Session | null) => {
    if (s) sessionStorage.setItem("session", JSON.stringify(s));
    else sessionStorage.removeItem("session");
    setState(s);
  };

  const content = () => {
    switch (page) {
      case "": case "tournaments": return arg ? <pages.Tournament key={arg} id={arg} /> : <pages.Tournaments />;
      case "matches": return arg ? <pages.Match key={arg} id={arg} /> : <pages.Matches />;
      case "teams": return arg ? <pages.Team key={arg} name={arg} /> : <pages.Teams />;
      case "alliances": return arg ? <pages.Alliance key={arg} name={arg} /> : <pages.Alliances />;
      case "players": return arg ? <pages.Player key={arg} name={arg} /> : <pages.Leaderboards />;
      case "leaderboards": return <pages.Leaderboards />;
      case "lookups": return <pages.Lookups />;
      // the logged-in pages; the server checks the role again on every request
      case "my-team": return <MyTeam />;
      case "leader": return <Leader />;
      case "organizer": return <Organizer />;
      case "admin": return <Admin />;
      case "reports": return <Reports />;
      case "account": return <Account session={session} setSession={setSession} />;
      default: return <p>Page not found.</p>;
    }
  };

  return (
    <div style={{ fontFamily: "sans-serif", maxWidth: 1100, margin: "16px auto", padding: "0 16px" }}>
      <nav style={{ display: "flex", gap: 16, borderBottom: "1px solid #ccc", paddingBottom: 8, flexWrap: "wrap" }}>
        {link("tournaments", "Tournaments")}
        {link("matches", "Matches")}
        {link("teams", "Teams")}
        {link("alliances", "Alliances")}
        {link("leaderboards", "Leaderboards")}
        {link("lookups", "Lookups")}
        {session?.role === "player" && <>{link("my-team", "My team")}{link("leader", "Leader")}</>}
        {session?.role === "organizer" && link("organizer", "Organizer")}
        {session?.role === "admin" && <>{link("admin", "Admin")}{link("reports", "Reports")}</>}
        <span style={{ marginLeft: "auto" }}>{link("account", session ? `Account (${session.username})` : "Log in / Sign up")}</span>
      </nav>
      {content()}
    </div>
  );
}

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <Refine dataProvider={dataProvider(API_URL)}>
      <App />
    </Refine>
  </React.StrictMode>
);
