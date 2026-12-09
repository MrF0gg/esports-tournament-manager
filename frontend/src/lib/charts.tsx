// Small SVG charts for the dashboard (no chart library needed)
import type { ReactNode } from "react";

export interface Segment {
  label: string;
  value: number;
  color: string;
}

export const chartColors = {
  win: "#23a55a",
  loss: "#f23f43",
  accent: "var(--accent-primary)",
  accent2: "var(--accent-secondary)",
  muted: "var(--border-default)",
  warn: "#f0b232",
  violet: "#9b84ee",
};

/** A ring split into segments, with a label in the middle. */
export function Donut({ segments, center, sub, size = 170, thickness = 20, legend = true }: {
  segments: Segment[]; center: ReactNode; sub?: ReactNode; size?: number; thickness?: number; legend?: boolean;
}) {
  const total = segments.reduce((n, s) => n + Math.max(0, s.value), 0);
  const r = (size - thickness) / 2;
  const c = 2 * Math.PI * r;
  let offset = 0;
  return (
    <div className="ch-donut">
      <div className="ch-donut__ring" style={{ width: size, height: size }}>
        <svg viewBox={`0 0 ${size} ${size}`} width={size} height={size} role="img"
          aria-label={segments.map((s) => `${s.label}: ${s.value}`).join(", ")}>
          <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--bg-surface-elevated)" strokeWidth={thickness} />
          {total > 0 && segments.map((s) => {
            const len = (Math.max(0, s.value) / total) * c;
            const el = (
              <circle key={s.label} cx={size / 2} cy={size / 2} r={r} fill="none" stroke={s.color} strokeWidth={thickness}
                strokeDasharray={`${len} ${c - len}`} strokeDashoffset={-offset}
                transform={`rotate(-90 ${size / 2} ${size / 2})`} className="ch-arc">
                <title>{`${s.label}: ${s.value}`}</title>
              </circle>
            );
            offset += len;
            return el;
          })}
        </svg>
        <div className="ch-donut__center">
          <span className="ch-donut__value">{center}</span>
          {sub && <span className="ch-donut__sub">{sub}</span>}
        </div>
      </div>
      {legend && (
        <ul className="ch-legend">
          {segments.map((s) => (
            <li key={s.label}>
              <i style={{ background: s.color }} />
              <span>{s.label}</span>
              <b>{s.value}</b>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** A ring that fills up to `pct` percent (e.g. progress to the next rank). */
export function Wheel({ pct, center, sub, caption, size = 170 }: {
  pct: number; center: ReactNode; sub?: ReactNode; caption?: ReactNode; size?: number;
}) {
  const p = Math.max(0, Math.min(100, pct));
  return (
    <div className="ch-donut">
      <Donut size={size} legend={false} center={center} sub={sub}
        segments={[{ label: "Done", value: p, color: chartColors.accent }, { label: "Left", value: 100 - p, color: "transparent" }]} />
      {caption && <div className="ch-caption">{caption}</div>}
    </div>
  );
}

/** Horizontal bars; each row can be split into parts (e.g. wins and losses). */
export function Bars({ rows, parts, empty = "No data yet." }: {
  rows: { label: ReactNode; values: number[] }[]; parts: { label: string; color: string }[]; empty?: ReactNode;
}) {
  const max = Math.max(1, ...rows.map((r) => r.values.reduce((a, b) => a + b, 0)));
  if (!rows.length) return <p className="pg-empty">{empty}</p>;
  return (
    <div className="ch-bars">
      <ul className="ch-legend ch-legend--row">
        {parts.map((p) => <li key={p.label}><i style={{ background: p.color }} /><span>{p.label}</span></li>)}
      </ul>
      {rows.map((r, i) => {
        const total = r.values.reduce((a, b) => a + b, 0);
        return (
          <div key={i} className="ch-bar">
            <span className="ch-bar__label">{r.label}</span>
            <div className="ch-bar__track">
              {r.values.map((v, k) => v > 0 && (
                <span key={k} className="ch-bar__fill" style={{ width: `${(v / max) * 100}%`, background: parts[k].color }}
                  title={`${parts[k].label}: ${v}`} />
              ))}
            </div>
            <span className="ch-bar__total">{total}</span>
          </div>
        );
      })}
    </div>
  );
}

/** Last results as W / L chips, oldest on the left. */
export function Form({ results }: { results: ("W" | "L")[] }) {
  if (!results.length) return <p className="pg-empty">No finished matches yet.</p>;
  return (
    <div className="ch-form">
      {results.map((r, i) => (
        <span key={i} className={`ch-form__chip ${r === "W" ? "ch-form__chip--w" : "ch-form__chip--l"}`}>{r}</span>
      ))}
    </div>
  );
}
