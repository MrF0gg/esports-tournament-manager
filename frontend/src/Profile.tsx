import { useEffect, useState } from "react";
import { api, RequestError, type Message, type Session } from "./api";

/** Shows GET /me and edits it with PUT /me. */
export function Profile({ session, onSessionEnded }: { session: Session; onSessionEnded: (why: string) => void }) {
  const [me, setMe] = useState<any>(null);
  const [email, setEmail] = useState("");
  const [organizationName, setOrganizationName] = useState("");
  const [msg, setMsg] = useState<Message>(null);

  const show = (profile: any) => {
    setMe(profile);
    setEmail(profile.email);
    setOrganizationName(profile.organizationName ?? "");
  };

  // 401 or a ban: the token is no longer usable
  const fail = (err: any) => {
    if (err instanceof RequestError && (err.status === 401 || /banned/.test(err.message))) onSessionEnded(err.message);
    else setMsg({ text: err.message, error: true });
  };

  useEffect(() => {
    api("GET", "/me", undefined, session.token).then(show).catch(fail);
  }, [session.token]);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    try {
      const changes = me.role === "organizer" ? { email, organizationName } : { email };
      show(await api("PUT", "/me", changes, session.token));
      setMsg({ text: "Profile saved.", error: false });
    } catch (err) {
      fail(err);
    }
  }

  if (!me) return <p style={{ color: msg ? "crimson" : undefined }}>{msg?.text ?? "Loading profile..."}</p>;

  const rows: [string, string][] = [
    ["Username", me.username],
    ["Email", me.email],
    ["Role", me.role],
    ["Created", new Date(me.dateCreated).toLocaleString()],
  ];
  if (me.role === "player") {
    rows.push(
      ["Points", String(me.points)],
      ["Rank", me.rankName],
      ["Team", me.team ? `${me.team.name} (${me.team.status})` : "none"],
      ["Alliance", me.alliance ? `${me.alliance.name} (${me.alliance.status})` : "none"],
      ["Team leader", me.isTeamLeader ? "yes" : "no"],
      ["Alliance leader", me.isAllianceLeader ? "yes" : "no"],
    );
  }
  if (me.role === "organizer") rows.push(["Organization", me.organizationName]);
  if (me.role === "admin") rows.push(["Admin since", me.appointedDate]);

  return (
    <div style={{ display: "grid", gap: 8, maxWidth: 360 }}>
      <h3>Profile</h3>
      <table>
        <tbody>
          {rows.map(([label, value]) => (
            <tr key={label}><th style={{ textAlign: "left", paddingRight: 12 }}>{label}</th><td>{value}</td></tr>
          ))}
        </tbody>
      </table>
      <form onSubmit={save} style={{ display: "grid", gap: 8 }}>
        <h3>Edit profile</h3>
        <label>Email <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required /></label>
        {me.role === "organizer" && (
          <label>Organization name <input value={organizationName} onChange={(e) => setOrganizationName(e.target.value)} required /></label>
        )}
        <button type="submit">Save</button>
        {msg && <p style={{ color: msg.error ? "crimson" : "green" }}>{msg.text}</p>}
      </form>
    </div>
  );
}
