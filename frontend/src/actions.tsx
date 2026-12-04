// Small pieces for the logged-in pages: run an action, show its outcome, reload the page's data
import { useState, type ReactNode } from "react";
import { api, type Message, type Session } from "./api";

export const token = () => (JSON.parse(sessionStorage.getItem("session") ?? "null") as Session | null)?.token;
export const call = (method: string, path: string, body?: unknown) => api(method, path, body, token());
export const enc = encodeURIComponent;

export type Run = (method: string, path: string, body?: unknown) => Promise<void>;

/** `run` performs a request, shows the result and bumps `version` so lists reload. */
export function useRun() {
  const [message, setMessage] = useState<Message>(null);
  const [version, setVersion] = useState(0);
  const run: Run = async (method, path, body) => {
    setMessage(null);
    try {
      const result = await call(method, path, body ?? (method === "GET" || method === "DELETE" ? undefined : {}));
      const extra = result && !result.ok ? ` ${JSON.stringify(result)}` : "";
      setMessage({ text: `Done.${extra.slice(0, 200)}`, error: false });
      setVersion((v) => v + 1);
    } catch (e: any) {
      setMessage({ text: e.message, error: true });
    }
  };
  const banner = message && (
    <p style={{ position: "sticky", top: 0, padding: 8, background: message.error ? "#fde8e8" : "#e8f6e8" }}>{message.text}</p>
  );
  return { run, version, banner };
}

export const Button = ({ label, onClick }: { label: string; onClick: () => void }) => (
  <button type="button" onClick={onClick} style={{ marginRight: 4 }}>{label}</button>
);

export interface Field {
  name: string;
  label: string;
  type?: "text" | "number" | "date" | "datetime-local" | "password" | "email" | "checkbox";
  options?: (string | { value: string | number; label: string })[];
}

/** Empty fields are left out. Numbers become numbers and local times are sent as UTC. */
export function Form({ title, fields, submit, onSubmit, derive, children }: {
  title?: string; fields: Field[]; submit: string;
  onSubmit: (values: Record<string, any>) => void;
  /** fills other fields from the one just changed; the user can still overwrite them */
  derive?: (values: Record<string, any>, changed: string) => Record<string, any>;
  children?: ReactNode;
}) {
  const [values, setValues] = useState<Record<string, any>>({});
  const set = (name: string, value: any) => setValues((v) => {
    const next = { ...v, [name]: value };
    return derive ? { ...next, ...derive(next, name) } : next;
  });

  const send = (e: React.FormEvent) => {
    e.preventDefault();
    const out: Record<string, any> = {};
    for (const f of fields) {
      const v = values[f.name];
      if (f.type === "checkbox") out[f.name] = Boolean(v);
      else if (v === undefined || v === "") continue;
      else if (f.type === "number") out[f.name] = Number(v);
      else if (f.type === "datetime-local") out[f.name] = new Date(v).toISOString();
      else out[f.name] = v;
    }
    onSubmit(out);
  };

  return (
    <form onSubmit={send} style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", margin: "8px 0" }}>
      {title && <b>{title}</b>}
      {fields.map((f) => (
        <label key={f.name}>
          {f.label}{" "}
          {f.options ? (
            <select value={values[f.name] ?? ""} onChange={(e) => set(f.name, e.target.value)}>
              <option value="">-</option>
              {f.options.map((o) => typeof o === "string"
                ? <option key={o} value={o}>{o}</option>
                : <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          ) : f.type === "checkbox" ? (
            <input type="checkbox" checked={Boolean(values[f.name])} onChange={(e) => set(f.name, e.target.checked)} />
          ) : (
            <input type={f.type ?? "text"} value={values[f.name] ?? ""} onChange={(e) => set(f.name, e.target.value)} />
          )}
        </label>
      ))}
      {children}
      <button type="submit">{submit}</button>
    </form>
  );
}
