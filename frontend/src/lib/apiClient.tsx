import type { UserRole } from "../components/Sidebar";

export const API_URL = "http://localhost:4000";

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

const store = () =>
  localStorage.getItem("token") ? localStorage : sessionStorage;
export const getToken = () =>
  localStorage.getItem("token") ?? sessionStorage.getItem("token");

export function clearSession() {
  for (const s of [localStorage, sessionStorage]) {
    s.removeItem("token");
    s.removeItem("user");
  }
}

export function saveSession(
  token: string,
  user: { username: string; role: UserRole },
  remember?: boolean,
) {
  const s =
    remember === undefined ? store() : remember ? localStorage : sessionStorage;
  clearSession();
  s.setItem("token", token);
  s.setItem("user", JSON.stringify(user));
}

// ---------- requests ----------
/** The API writes times in UTC (e.g. "banned until 2027-01-15T00:00:00.000Z"); show them in the user's own time. */
const localTimes = (message: string) =>
  message.replace(/\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})/g, (iso) => {
    const at = new Date(iso);
    return isNaN(at.getTime()) ? iso : at.toLocaleString([], { dateStyle: "medium", timeStyle: "short" });
  });

async function send(method: string, path: string, body?: unknown) {
  const token = getToken();
  const res = await fetch(API_URL + path, {
    method,
    headers: {
      ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && token) {
    // token expired / password changed / account gone
    clearSession();
    window.location.href = "/login";
  }
  if (!res.ok) throw new ApiError(res.status, localTimes(data.error ?? "Request failed"));
  return { data, res };
}

export const api = {
  get: <T = any,>(p: string) => send("GET", p).then((r) => r.data as T),
  post: <T = any,>(p: string, b: unknown = {}) =>
    send("POST", p, b).then((r) => r.data as T),
  put: <T = any,>(p: string, b: unknown) =>
    send("PUT", p, b).then((r) => r.data as T),
  del: <T = any,>(p: string, body?: unknown) => send("DELETE", p, body).then((r) => r.data as T),
  /** list routes: ?_start&_end&_sort&_order&filters → rows + total */
  list: async <T = any,>(
    p: string,
    params: Record<string, string | number | undefined> = {},
  ) => {
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(params))
      if (v !== undefined && v !== "") qs.set(k, String(v));
    const { data, res } = await send("GET", `${p}${p.includes("?") ? "&" : "?"}${qs}`);
    return {
      rows: data as T[],
      total: Number(res.headers.get("x-total-count") ?? data.length),
    };
  },
};

// ---------- role used by the sidebar ----------
export async function loadUiRole(): Promise<UserRole> {
  const me = await api.get("/me");
  if (me.role === "admin") return "Admin";
  if (me.role === "organizer") return "Organizer";
  if (me.isTeamLeader || me.isAllianceLeader) return "Leader";
  return me.team?.status === "accepted" ? "Member" : "Player";
}

/** call after the username changed: the server sends a new token, as the old one names the old username */
export function renameStoredUser(token: string, username: string) {
  const user = JSON.parse(store().getItem("user") ?? "{}");
  saveSession(token, { ...user, username });
  window.dispatchEvent(new Event("auth-user-changed"));
}

/** call after creating/joining/leaving a team or transferring leadership */
export async function refreshStoredUser() {
  const token = getToken();
  if (!token) return;
  const user = JSON.parse(store().getItem("user") ?? "{}");
  saveSession(token, { ...user, role: await loadUiRole() });
  // lets the app shell update the sidebar for the new role
  window.dispatchEvent(new Event("auth-user-changed"));
}
