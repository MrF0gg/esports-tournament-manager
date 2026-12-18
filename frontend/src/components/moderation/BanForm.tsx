import { useEffect, useRef, useState } from "react";
import { api } from "../../lib/apiClient";
import { enc } from "../../lib/pageKit";

/** "2026-12-10T14:30" in local time, `days` from now */
const localDateTime = (days = 0) => {
  const d = new Date(Date.now() + days * 86400000);
  d.setSeconds(0, 0);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
};

interface BanOptions {
  leadsTeam: string | null;
  leadsAlliance: string | null;
  candidates: { username: string; points: number }[];
}

interface BanResult {
  removedFromMatches: number;
  stillShort: number;
  newLeader: string | null;
}

/**
 * Ban form shown inside Modal.Window. With `username` the player is fixed; otherwise the admin types it.
 * A team leader's team is handed to the chosen member (the best one is preselected). After the ban the
 * form shows what changed instead of closing.
 */
function BanForm({ username: fixed, onDone, onCloseModal }: {
  username?: string;
  onDone: () => void;
  onCloseModal?: () => void;
}) {
  const [username, setUsername] = useState(fixed ?? "");
  const [start, setStart] = useState(localDateTime(0));
  const [end, setEnd] = useState(localDateTime(7));
  const [options, setOptions] = useState<BanOptions | null>(null);
  const [newLeader, setNewLeader] = useState("");
  const [isWorking, setIsWorking] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<BanResult | null>(null);

  // the list behind the modal is reloaded once the modal closes, so the summary stays on screen until then
  const banned = useRef(false);
  const done = useRef(onDone);
  done.current = onDone;
  useEffect(() => () => {
    if (banned.current) done.current();
  }, []);

  // what banning this player changes: the team they lead and who could take it over
  useEffect(() => {
    const name = username.trim();
    setOptions(null);
    setNewLeader("");
    if (!name) return;
    let live = true;
    const timer = setTimeout(() => {
      api.get<BanOptions>(`/admin/ban-options/${enc(name)}`)
        .then((o) => {
          if (!live) return;
          setOptions(o);
          setNewLeader(o.candidates[0]?.username ?? "");
        })
        .catch(() => {});
    }, fixed ? 0 : 400);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [username, fixed]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setIsWorking(true);
    setError("");
    try {
      // local date-times become UTC for the API
      const body = {
        username: username.trim(),
        start: new Date(start).toISOString(),
        end: new Date(end).toISOString(),
        ...(newLeader ? { newLeader } : {}),
      };
      const out = await api.post<BanResult>("/admin/ban", body);
      banned.current = true;
      setResult(out);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setIsWorking(false);
    }
  }

  if (result) {
    const lines = [
      result.newLeader && `${result.newLeader} now leads ${options?.leadsTeam ?? "the team"}${options?.leadsAlliance ? ` and the alliance ${options.leadsAlliance}` : ""}. They stay leader after the ban.`,
      result.removedFromMatches
        ? `Taken out of ${result.removedFromMatches} lineup${result.removedFromMatches === 1 ? "" : "s"}; ${result.removedFromMatches - result.stillShort} refilled automatically.`
        : "They were not in any lineup waiting for a result.",
      result.stillShort > 0 &&
        `${result.stillShort} lineup${result.stillShort === 1 ? " is" : "s are"} still short: the team has no free player left. Its leader can complete ${result.stillShort === 1 ? "it" : "them"}; otherwise the team forfeits.`,
    ].filter(Boolean) as string[];
    return (
      <div className="ui-form">
        <h3>{username.trim()} is banned</h3>
        {lines.map((l) => <p key={l} className="ui-confirm__text">{l}</p>)}
        <div className="ui-confirm__actions">
          <button type="button" className="pg-btn pg-btn--primary" onClick={onCloseModal}>Close</button>
        </div>
      </div>
    );
  }

  return (
    <form className="ui-form" onSubmit={handleSubmit}>
      <h3>{fixed ? `Ban ${fixed}` : "Ban or suspend a player"}</h3>
      <p className="ui-confirm__text">
        A banned player cannot log in. They are taken out of every match and friendly lineup that has no result
        yet, and their places are refilled from the team's other players.
      </p>
      {!fixed && (
        <label className="pg-field">
          <span className="pg-field__label">Player username</span>
          <input className="pg-input" required value={username} onChange={(e) => setUsername(e.target.value)} />
        </label>
      )}
      <label className="pg-field">
        <span className="pg-field__label">From</span>
        <input className="pg-input" type="datetime-local" required value={start} onChange={(e) => setStart(e.target.value)} />
      </label>
      <label className="pg-field">
        <span className="pg-field__label">Until</span>
        <input className="pg-input" type="datetime-local" required value={end} onChange={(e) => setEnd(e.target.value)} />
      </label>
      {options?.leadsTeam && (options.candidates.length ? (
        <label className="pg-field">
          <span className="pg-field__label">
            New leader of {options.leadsTeam}{options.leadsAlliance ? ` (also leads ${options.leadsAlliance})` : ""}
          </span>
          <select className="pg-input" required value={newLeader} onChange={(e) => setNewLeader(e.target.value)}>
            {options.candidates.map((c) => <option key={c.username} value={c.username}>{c.username} ({c.points} points)</option>)}
          </select>
        </label>
      ) : (
        <p className="ui-confirm__text">
          {username.trim()} leads {options.leadsTeam}, but no member can take it over, so they stay its leader.
        </p>
      ))}
      {error && <p className="ui-confirm__error" role="alert">{error}</p>}
      <div className="ui-confirm__actions">
        <button type="button" className="pg-btn pg-btn--ghost" disabled={isWorking} onClick={onCloseModal}>Cancel</button>
        <button type="submit" className="pg-btn pg-btn--danger" disabled={isWorking}>{isWorking ? "Please wait…" : "Ban player"}</button>
      </div>
    </form>
  );
}

export default BanForm;
