// Shared building blocks for the app pages: loading data, tables, tabs, forms and messages.
import { useEffect, useState, type ReactNode } from "react";
import { Link, useOutletContext, useSearchParams } from "react-router";
import type { AuthUser } from "../components/RoleGuard";
import { api } from "./apiClient";
import Modal from "../components/ui/Modal";
import ConfirmAction from "../components/ui/ConfirmAction";
import "../styles/pages.css";

export const enc = encodeURIComponent;

/* ---------- formatting ---------- */
/** "2026-03-10" stays as it is; full timestamps are shown in local time. */
export const fmtDay = (v?: string | null) => (v ? v.slice(0, 10) : "-");
export const fmtTime = (v?: string | null) =>
  v ? new Date(v).toLocaleString([], { dateStyle: "medium", timeStyle: "short" }) : "-";
export const fmtMoney = (v?: string | number | null) =>
  v === null || v === undefined || v === "" ? "-" : `$${Number(v).toLocaleString()}`;
export const placeLabel = (p?: number | null) =>
  !p ? "-" : p === 1 ? "1st" : p === 2 ? "2nd" : p === 3 ? "3rd" : `${p}th`;
export const prizeText = (p: any) =>
  !p
    ? "-"
    : `${p.type === "Cash" ? fmtMoney(p.amount) : p.description ?? p.type}${p.status === "distributed" ? " (distributed)" : ""}`;
export const todayIso = () => new Date().toISOString().slice(0, 10);
/** A date in the local style. A calendar date ("2026-03-10") is shown as that same day everywhere: read as
 *  a moment, it is midnight UTC, which west of UTC falls on the day before. Timestamps are shown in local time. */
export const fmtDate = (v?: string | null) =>
  !v ? "-" : /^\d{4}-\d{2}-\d{2}$/.test(v)
    ? new Date(`${v}T00:00:00Z`).toLocaleDateString(undefined, { timeZone: "UTC" })
    : new Date(v).toLocaleDateString();
/** The first day a new tournament may start: tomorrow (UTC), as registration closes on the start date. */
/** what a cash amount field keeps of the typed text: digits and one decimal point with at most two decimals
 *  (a number input would also take "e", "+" and "-", as in 1e5) */
export const cashValue = (v: string) => {
  const [whole, ...rest] = v.replace(/[^0-9.]/g, "").split(".");
  return rest.length ? `${whole}.${rest.join("").slice(0, 2)}` : whole;
};
export const firstStartDay = () => new Date(Date.now() + 86400000).toISOString().slice(0, 10);

/* ---------- current user ---------- */
export const useUser = () => useOutletContext<AuthUser | null>();
export const isCompetitor = (u: AuthUser | null) =>
  u?.role === "Player" || u?.role === "Member" || u?.role === "Leader";

/** GET /me */
export interface Me {
  username: string;
  email: string;
  role: "player" | "organizer" | "admin";
  organizationName?: string;
  points?: number;
  rankName?: string;
  team?: { name: string; status: string } | null;
  alliance?: { name: string; status: string } | null;
  isTeamLeader?: boolean;
  isAllianceLeader?: boolean;
}
export const useMe = () => useData<Me>("/me");

/* ---------- data ---------- */
export interface Loaded<T> {
  data?: T;
  error?: string;
  loading: boolean;
  reload: () => void;
}

/** GET a path; pass null to skip. Reloads when the path changes or reload() is called. */
export function useData<T = any>(path: string | null): Loaded<T> {
  const [state, setState] = useState<{ data?: T; error?: string; loading: boolean }>({ loading: !!path });
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (!path) {
      setState({ loading: false });
      return;
    }
    let live = true;
    setState((s) => ({ ...s, loading: true, error: undefined }));
    api
      .get<T>(path)
      .then((data) => live && setState({ data, loading: false }))
      .catch((e) => live && setState({ error: e.message, loading: false }));
    return () => {
      live = false;
    };
  }, [path, tick]);
  return { ...state, reload: () => setTick((t) => t + 1) };
}

export interface ListState {
  page: number;
  sort?: { field: string; order: "asc" | "desc" };
  filters: Record<string, string>;
}

/** A list route with paging, sorting and filters (the backend's _start/_end/_sort/_order format). */
export function useList<T = any>(path: string | null, pageSize = 10, initial: Partial<ListState> = {}) {
  const [state, setState] = useState<ListState>({ page: 0, filters: {}, ...initial });
  const [result, setResult] = useState<{ rows: T[]; total: number; error?: string; loading: boolean }>({
    rows: [],
    total: 0,
    loading: !!path,
  });
  const [tick, setTick] = useState(0);
  const key = JSON.stringify(state);
  useEffect(() => {
    if (!path) return;
    let live = true;
    setResult((r) => ({ ...r, loading: true, error: undefined }));
    api
      .list<T>(path, {
        _start: state.page * pageSize,
        _end: (state.page + 1) * pageSize,
        _sort: state.sort?.field,
        _order: state.sort?.order,
        ...state.filters,
      })
      .then((r) => live && setResult({ ...r, loading: false }))
      .catch((e) => live && setResult({ rows: [], total: 0, error: e.message, loading: false }));
    return () => {
      live = false;
    };
  }, [path, key, tick, pageSize]);

  return {
    ...result,
    state,
    pageSize,
    reload: () => setTick((t) => t + 1),
    setPage: (page: number) => setState((s) => ({ ...s, page })),
    setFilter: (field: string, value: string) =>
      setState((s) => ({ ...s, page: 0, filters: { ...s.filters, [field]: value } })),
    toggleSort: (field: string) =>
      setState((s) => ({
        ...s,
        sort: { field, order: s.sort?.field === field && s.sort.order === "asc" ? "desc" : "asc" },
      })),
  };
}

/** Runs a request, shows its outcome and calls the reloads that follow it. */
export function useAction() {
  const [notice, setNotice] = useState<{ text: string; error: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const run = async (request: () => Promise<any>, success: string | ((result: any) => string), ...after: (() => void)[]) => {
    setNotice(null);
    setBusy(true);
    try {
      const result = await request();
      setNotice({ text: typeof success === "function" ? success(result) : success, error: false });
      after.forEach((f) => f());
      return true;
    } catch (e: any) {
      setNotice({ text: e.message, error: true });
      return false;
    } finally {
      setBusy(false);
    }
  };
  const banner = notice && <Notice error={notice.error} onClose={() => setNotice(null)}>{notice.text}</Notice>;
  return { run, busy, banner, setNotice };
}

/* ---------- layout ---------- */
export function Page({ title, intro, actions, children }: {
  title?: ReactNode; intro?: ReactNode; actions?: ReactNode; children: ReactNode;
}) {
  return (
    <div className="pg">
      {(title || intro || actions) && (
        <header className="pg-head">
          <div>
            {title && <h2 className="pg-title">{title}</h2>}
            {intro && <p className="pg-intro">{intro}</p>}
          </div>
          {actions && <div className="pg-actions">{actions}</div>}
        </header>
      )}
      {children}
    </div>
  );
}

export function Panel({ title, desc, actions, children, tone }: {
  title?: ReactNode; desc?: ReactNode; actions?: ReactNode; children?: ReactNode; tone?: "warn";
}) {
  return (
    <section className={`pg-panel ${tone === "warn" ? "pg-panel--warn" : ""}`}>
      {(title || actions) && (
        <header className="pg-panel__head">
          <div>
            {title && <h3>{title}</h3>}
            {desc && <p>{desc}</p>}
          </div>
          {actions && <div className="pg-actions">{actions}</div>}
        </header>
      )}
      {children}
    </section>
  );
}

export function Notice({ children, error, onClose }: { children: ReactNode; error?: boolean; onClose?: () => void }) {
  return (
    <div className={`pg-notice ${error ? "pg-notice--error" : "pg-notice--ok"}`} role={error ? "alert" : "status"}>
      <span>{children}</span>
      {onClose && (
        <button type="button" className="pg-notice__close" onClick={onClose} aria-label="Dismiss">
          ×
        </button>
      )}
    </div>
  );
}

export const Empty = ({ children }: { children: ReactNode }) => <p className="pg-empty">{children}</p>;
export const Loading = () => <p className="pg-empty">Loading…</p>;

/** Shows loading or error states, otherwise the content. */
export function Show<T>({ from, children }: { from: Loaded<T> | { data?: T; error?: string; loading: boolean }; children: (data: T) => ReactNode }) {
  if (from.error) return <Notice error>{from.error}</Notice>;
  if (from.data === undefined) return from.loading ? <Loading /> : null;
  return <>{children(from.data)}</>;
}

export function Stats({ items }: { items: { label: string; value: ReactNode; hint?: ReactNode }[] }) {
  return (
    <div className="pg-stats">
      {items.map((s) => (
        <div key={s.label} className="pg-stat">
          <span className="pg-stat__value">{s.value}</span>
          <span className="pg-stat__label">{s.label}</span>
          {s.hint && <span className="pg-stat__hint">{s.hint}</span>}
        </div>
      ))}
    </div>
  );
}

export function Tabs<K extends string>({ tabs, active, onChange }: {
  tabs: { id: K; label: ReactNode; hidden?: boolean }[]; active: K; onChange: (id: K) => void;
}) {
  return (
    <div className="pg-tabs" role="tablist">
      {tabs.filter((t) => !t.hidden).map((t) => (
        <button key={t.id} type="button" role="tab" aria-selected={active === t.id}
          className={`pg-tab ${active === t.id ? "pg-tab--active" : ""}`} onClick={() => onChange(t.id)}>
          {t.label}
        </button>
      ))}
    </div>
  );
}

/** The first visible tab is used when the chosen one is hidden for this user. */
export function useTab<K extends string>(tabs: { id: K; hidden?: boolean }[], first?: K) {
  const [tab, setTab] = useState<K | undefined>(first);
  const [searchParams, setSearchParams] = useSearchParams();
  const visible = tabs.filter((t) => !t.hidden);
  const active = visible.some((t) => t.id === tab) ? (tab as K) : visible[0]?.id;
  // each tab's table starts without the previous tab's search, filters, sorting and page
  const change = (id: K) => {
    setTab(id);
    if (searchParams.toString()) setSearchParams(new URLSearchParams(), { replace: true });
  };
  return [active, change] as const;
}

export function Pill({ children, tone }: { children: ReactNode; tone?: "ok" | "bad" | "warn" | "info" }) {
  return <span className={`pg-pill ${tone ? `pg-pill--${tone}` : ""}`}>{children}</span>;
}

/** A player of the leader's team (GET /leader/roster). A banned player counts as out of the team until the ban ends. */
export interface RosterPlayer {
  username: string;
  points: number;
  isLeader: boolean;
  banned: boolean;
  bannedUntil: string | null;
}

/** Tick boxes for a lineup: banned players are listed but cannot be picked. */
export function RosterChecks({ roster, chosen, toggle }: { roster: RosterPlayer[]; chosen: string[]; toggle: (u: string) => void }) {
  return (
    <div className="pg-checks">
      {roster.map((p) => (
        <label key={p.username}>
          <input type="checkbox" disabled={p.banned} checked={!p.banned && chosen.includes(p.username)}
            onChange={() => toggle(p.username)} />
          {p.username}
          {p.banned && <>{" "}<Pill tone="bad">banned until {fmtTime(p.bannedUntil)}</Pill></>}
        </label>
      ))}
    </div>
  );
}

const statusTone: Record<string, "ok" | "bad" | "warn" | "info"> = {
  played: "ok", completed: "ok", accepted: "ok", approved: "ok", distributed: "ok", upheld: "ok", active: "bad",
  upcoming: "info", ongoing: "warn", pending: "warn", "awaiting result": "warn", future: "info",
  rejected: "bad",
  // friendlies
  invited: "warn", "awaiting confirmation": "warn", declined: "bad", cancelled: "bad",
};
export const StatusPill = ({ value }: { value?: string | null }) =>
  value ? <Pill tone={statusTone[value]}>{value}</Pill> : <>-</>;

type HistoryRow = { placement?: number | null; registrationStatus?: string | null; stage?: string;
  pointsChange?: number | null; protectionUsed?: boolean; protectionEarned?: boolean };

/** Why a history row has no placement or points yet. */
const notYet = (row: HistoryRow) =>
  row.registrationStatus === "rejected" ? "Not entered"
    : row.registrationStatus === "pending" ? "Waiting for approval"
    : row.stage === "upcoming" ? "Not started"
    : row.stage === "ongoing" ? "In progress" : "-";

/** Placement in a tournament history, or why there is none yet. */
export const PlacementCell = ({ row }: { row: HistoryRow }) =>
  <>{row.placement ? placeLabel(row.placement) : <span className="pg-muted">{notYet(row)}</span>}</>;

/** Points a team or alliance got for a tournament placement, with its loss protection. */
export function TournamentPoints({ row }: { row: HistoryRow }) {
  return (
    <>
      {row.pointsChange == null
        ? <span className="pg-muted">{row.placement && row.stage !== "finished" ? "When prizes are given" : notYet(row)}</span>
        : row.pointsChange > 0 ? `+${row.pointsChange}` : row.pointsChange}
      {row.protectionUsed && <> <Pill tone="info">protected</Pill></>}
      {row.protectionEarned && <> <Pill tone="ok">+1 protection</Pill></>}
    </>
  );
}

/** "Loss protection: n", explained. */
export const protectionText = (n: number) => n > 0
  ? `Loss protection: ${n}. The next ${n === 1 ? "tournament" : `${n} tournaments`} where a placement would cost points cost${n === 1 ? "s" : ""} nothing.`
  : "No loss protection. A top-4 finish in a tournament with 8 or more places earns one.";

export function Btn({ children, onClick, kind = "ghost", disabled, type = "button", small, title }: {
  children: ReactNode; onClick?: () => void; kind?: "primary" | "ghost" | "danger"; disabled?: boolean;
  type?: "button" | "submit"; small?: boolean; title?: string;
}) {
  return (
    <button type={type} title={title} className={`pg-btn pg-btn--${kind} ${small ? "pg-btn--sm" : ""}`} onClick={onClick} disabled={disabled}>
      {children}
    </button>
  );
}

/** A button that asks first, in the app's own dialog (the same one as the table menus), before an action
 *  that cannot easily be undone. The page's notice shows how it went. */
export function ConfirmBtn({ title, question, confirmLabel = "Confirm", kind = "ghost", danger, disabled, onConfirm, children }: {
  title: string; question: ReactNode; confirmLabel?: string; kind?: "primary" | "ghost" | "danger"; danger?: boolean;
  disabled?: boolean; onConfirm: () => Promise<unknown>; children: ReactNode;
}) {
  return (
    <Modal>
      <Modal.Open opens="confirm"><Btn kind={kind} disabled={disabled}>{children}</Btn></Modal.Open>
      <Modal.Window name="confirm">
        <ConfirmAction title={title} confirmLabel={confirmLabel} danger={danger ?? kind === "danger"} onConfirm={onConfirm}>
          {question}
        </ConfirmAction>
      </Modal.Window>
    </Modal>
  );
}

/* ---------- tables ---------- */
export interface Column<T = any> {
  key: string;
  title: ReactNode;
  render?: (row: T) => ReactNode;
  sortable?: boolean;
  align?: "right";
}

export function Table<T = any>({ rows, columns, empty = "Nothing to show yet.", sort, onSort, rowKey }: {
  rows: T[]; columns: Column<T>[]; empty?: ReactNode;
  sort?: { field: string; order: "asc" | "desc" }; onSort?: (field: string) => void; rowKey?: (row: T, i: number) => string | number;
}) {
  if (!rows.length) return <Empty>{empty}</Empty>;
  return (
    <div className="pg-table-wrap">
      <table className="pg-table">
        <thead>
          <tr>
            {columns.map((c) => {
              const sortable = onSort && c.sortable;
              const arrow = sort?.field === c.key ? (sort.order === "asc" ? " ▲" : " ▼") : "";
              return (
                <th key={c.key} className={c.align === "right" ? "pg-right" : undefined}>
                  {sortable ? (
                    <button type="button" className="pg-sort" onClick={() => onSort!(c.key)}>
                      {c.title}{arrow}
                    </button>
                  ) : c.title}
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={rowKey ? rowKey(row, i) : i}>
              {columns.map((c) => (
                <td key={c.key} className={c.align === "right" ? "pg-right" : undefined}>
                  {c.render ? c.render(row) : ((row as any)[c.key] ?? "-")}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function Pager({ page, pageSize, total, onPage }: { page: number; pageSize: number; total: number; onPage: (p: number) => void }) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (total <= pageSize) return null;
  return (
    <div className="pg-pager">
      <Btn small disabled={page <= 0} onClick={() => onPage(page - 1)}>Previous</Btn>
      <span>Page {page + 1} of {pages} · {total} rows</span>
      <Btn small disabled={page + 1 >= pages} onClick={() => onPage(page + 1)}>Next</Btn>
    </div>
  );
}

/** A table fed by useList, with sorting, paging, loading and errors handled. */
export function ListTable<T = any>({ list, columns, empty }: {
  list: ReturnType<typeof useList<T>>; columns: Column<T>[]; empty?: ReactNode;
}) {
  return (
    <>
      {list.error && <Notice error>{list.error}</Notice>}
      {list.loading && !list.rows.length ? <Loading /> : (
        <Table rows={list.rows} columns={columns} empty={empty} sort={list.state.sort} onSort={list.toggleSort} />
      )}
      <Pager page={list.state.page} pageSize={list.pageSize} total={list.total} onPage={list.setPage} />
    </>
  );
}

/* ---------- filters and forms ---------- */
export function Toolbar({ children }: { children: ReactNode }) {
  return <div className="pg-toolbar">{children}</div>;
}

export function Field({ label, children, wide }: { label: ReactNode; children: ReactNode; wide?: boolean }) {
  return (
    <label className={`pg-field ${wide ? "pg-field--wide" : ""}`}>
      <span className="pg-field__label">{label}</span>
      {children}
    </label>
  );
}

export type Option = { value: string | number; label: string };
export const toOptions = (values: string[]): Option[] => values.map((v) => ({ value: v, label: v }));

export function Select({ value, onChange, options, placeholder = "Any", required }: {
  value: string | number; onChange: (v: string) => void; options: Option[]; placeholder?: string; required?: boolean;
}) {
  return (
    <select className="pg-input" value={value} onChange={(e) => onChange(e.target.value)} required={required}>
      <option value="">{placeholder}</option>
      {options.map((o) => (
        <option key={o.value} value={o.value}>{o.label}</option>
      ))}
    </select>
  );
}

export function Input(props: React.InputHTMLAttributes<HTMLInputElement>) {
  return <input className="pg-input" {...props} />;
}

export function FormRow({ children, onSubmit }: { children: ReactNode; onSubmit: () => void }) {
  return (
    <form className="pg-form" onSubmit={(e) => { e.preventDefault(); onSubmit(); }}>
      {children}
    </form>
  );
}

/* ---------- links between pages ---------- */
export const TournamentLink = ({ id, name }: { id: number; name: string }) => <Link className="pg-link" to={`/tournaments/${id}`}>{name}</Link>;
export const MatchLink = ({ id, name }: { id: number; name: string }) => <Link className="pg-link" to={`/matches/${id}`}>{name}</Link>;
export const TeamLink = ({ name }: { name?: string | null }) =>
  name ? <Link className="pg-link" to={`/teams/${enc(name)}`}>{name}</Link> : <>-</>;
export const AllianceLink = ({ name }: { name?: string | null }) =>
  name ? <Link className="pg-link" to={`/alliances/${enc(name)}`}>{name}</Link> : <>-</>;
export const PlayerLink = ({ name }: { name?: string | null }) =>
  name ? <Link className="pg-link" to={`/players/${enc(name)}`}>{name}</Link> : <>-</>;
export const SideLink = ({ type, name }: { type: string; name: string }) =>
  type === "alliance" ? <AllianceLink name={name} /> : <TeamLink name={name} />;
