// Wheels and rings shared by the Teams, Alliances and Players & Rankings pages
import type { ReactNode } from "react";
import { Bars, chartColors, Donut, Wheel, type Segment } from "../../lib/charts";
import { useData } from "../../lib/pageKit";

/** Colors for charts with many slices (one per team, one per rank...). */
export const palette = ["#6e74ff", "#d6b370", "#22c3a6", "#a78bfa", "#f472b6", "#38bdf8", "#ef5168", "#34d399", "#f59e0b", "#818cf8"];

/** How far `points` are between the current rank and the next one. */
export function rankProgress(ranks: any[], points: number) {
  const sorted = [...ranks].sort((a, b) => a.requiredPoints - b.requiredPoints);
  const current = [...sorted].reverse().find((r) => points >= r.requiredPoints) ?? sorted[0];
  const next = sorted.find((r) => r.requiredPoints > points);
  if (!next || !current) return { pct: 100, next: null as any };
  return { pct: Math.round(((points - current.requiredPoints) / (next.requiredPoints - current.requiredPoints)) * 100), next };
}

/** A wheel that fills up toward the next rank. */
export function RankWheel({ points, rankName }: { points: number; rankName: ReactNode }) {
  const ranks = useData<any[]>("/ranks");
  if (!ranks.data) return <p className="pg-empty">Loading…</p>;
  const { pct, next } = rankProgress(ranks.data, points);
  return (
    <Wheel pct={pct} center={rankName} sub={`${points} pts`}
      caption={next ? <><b>{next.requiredPoints - points}</b> points to reach <b>{next.name}</b></> : "Top rank reached."} />
  );
}

/** Ring of wins and losses with the win rate in the middle. */
export function WinLossDonut({ won, lost }: { won: number; lost: number }) {
  const played = won + lost;
  return (
    <Donut center={played ? `${Math.round((won / played) * 100)}%` : "–"} sub={played ? "win rate" : "no matches yet"} segments={[
      { label: "Won", value: won, color: chartColors.win },
      { label: "Lost", value: lost, color: chartColors.loss },
    ]} />
  );
}

/** Ring split into named parts, e.g. points per team or players per rank. */
export function ShareDonut({ items, center, sub }: { items: { label: string; value: number }[]; center: ReactNode; sub?: ReactNode }) {
  const segments: Segment[] = items.map((it, i) => ({ ...it, color: palette[i % palette.length] }));
  return <Donut center={center} sub={sub} segments={segments} />;
}

/** Wins and losses per item (tournament, game...) as stacked bars. */
export function WinLossBars({ rows, empty }: { rows: { label: ReactNode; won: number; lost: number }[]; empty?: ReactNode }) {
  return (
    <Bars rows={rows.map((r) => ({ label: r.label, values: [r.won, r.lost] }))}
      parts={[{ label: "Won", color: chartColors.win }, { label: "Lost", color: chartColors.loss }]} empty={empty} />
  );
}

/** Counts how many items fall in each group, e.g. players per rank. */
export function countBy<T>(items: T[], key: (item: T) => string) {
  const map = new Map<string, number>();
  for (const it of items) map.set(key(it), (map.get(key(it)) ?? 0) + 1);
  return [...map.entries()].map(([label, value]) => ({ label, value }));
}
