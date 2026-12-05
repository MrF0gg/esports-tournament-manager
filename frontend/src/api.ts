export const API_URL = "http://localhost:4000";

export interface Session { token: string; username: string; role: string }

export class RequestError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export async function api(method: string, path: string, body?: unknown, token?: string) {
  const res = await fetch(API_URL + path, {
    method,
    headers: {
      ...(body ? { "Content-Type": "application/json" } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new RequestError(res.status, data.error ?? "Request failed");
  return data;
}

export type Message = { text: string; error: boolean } | null;
