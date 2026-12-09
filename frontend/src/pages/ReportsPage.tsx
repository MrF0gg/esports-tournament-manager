// Reports (admin): managerial summaries and detailed statistical reports
import { useState } from "react";
import { useSearchParams } from "react-router";

import {
  Btn, Page, Panel, Pill, Show, Stats, useData,
} from "../lib/pageKit";
import ReportTable from "../components/reports/ReportTable";
import ReportTableOperations from "../components/reports/ReportTableOperations";

const title = (key: string) => key.replaceAll("_", " ").replace(/^\w/, (c) => c.toUpperCase());
const cell = (v: unknown) =>
  v === null || v === undefined ? "-" : typeof v === "boolean" ? (v ? "Yes" : "No")
    : typeof v === "number" ? v.toLocaleString(undefined, { maximumFractionDigits: 2 }) : String(v);

function downloadCsv(name: string, rows: any[]) {
  if (!rows.length) return;
  const keys = Object.keys(rows[0]);
  const esc = (v: unknown) => `"${String(v ?? "").replaceAll('"', '""')}"`;
  const csv = [keys.map(esc).join(","), ...rows.map((r) => keys.map((k) => esc(r[k])).join(","))].join("\n");
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = `${name}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

/** A simple report is one row of totals. */
function SimpleReport({ report }: { report: any }) {
  const data = useData<any[]>(`/reports/${report.name}`);
  return (
    <Panel title={report.title} desc="Managerial summary" actions={
      <Btn small onClick={() => downloadCsv(report.name, data.data ?? [])} disabled={!data.data?.length}>Download CSV</Btn>}>
      <Show from={data}>{(rows) => rows.length ? (
        <Stats items={Object.entries(rows[0]).map(([k, v]) => ({ label: title(k), value: cell(v) }))} />
      ) : <p className="pg-empty">No data yet.</p>}</Show>
    </Panel>
  );
}

/** A complex report is a table: filter, sort and page it. */
function DetailedReport({ report }: { report: any }) {
  return (
    <Panel title={report.title} desc="Detailed statistical report">
      <ReportTableOperations name={report.name} />
      <ReportTable name={report.name} />
    </Panel>
  );
}

export default function ReportsPage() {
  const reports = useData<any[]>("/reports");
  const [chosen, setChosenState] = useState<string>("");
  const [searchParams, setSearchParams] = useSearchParams();
  const setChosen = (name: string) => {
    setChosenState(name);
    if (searchParams.toString()) setSearchParams(new URLSearchParams(), { replace: true });
  };
  return (
    <Page title="Reports" intro="Managerial reports give overall statistics; detailed reports break them down per tournament, player and organizer.">
      <Show from={reports}>{(list) => {
        const current = list.find((r) => r.name === chosen);
        return (
          <>
            <div className="pg-grid">
              {(["simple", "complex"] as const).map((type) => (
                <Panel key={type} title={type === "simple" ? "Managerial reports" : "Detailed reports"}>
                  <div className="pg-list">
                    {list.filter((r) => r.type === type).map((r) => (
                      <button key={r.name} type="button" className="pg-item" style={{ textAlign: "left", cursor: "pointer",
                        borderColor: r.name === chosen ? "var(--border-accent)" : undefined }} onClick={() => setChosen(r.name)}>
                        <span className="pg-item__title">{r.title}</span>
                        <Pill tone={r.name === chosen ? "info" : undefined}>{r.name === chosen ? "Showing" : "Open"}</Pill>
                      </button>
                    ))}
                  </div>
                </Panel>
              ))}
            </div>
            {current && (current.type === "simple"
              ? <SimpleReport key={current.name} report={current} />
              : <DetailedReport key={current.name} report={current} />)}
            {!current && <p className="pg-empty">Choose a report above.</p>}
          </>
        );
      }}</Show>
    </Page>
  );
}
