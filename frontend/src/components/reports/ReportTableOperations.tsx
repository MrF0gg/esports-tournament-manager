import { useState } from "react";
import { useSearchParams } from "react-router";
import { Download } from "lucide-react";
import { Search, SortBy, TableOperations } from "../ui/TableOperations";
import { columnTitle, detailedReports } from "./reportsConfig";
import { api } from "../../lib/apiClient";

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

function ReportTableOperations({ name }: { name: string }) {
  const report = detailedReports[name];
  const [searchParams] = useSearchParams();
  const [isExporting, setIsExporting] = useState(false);

  const sortOptions = [
    { value: report.defaultSort, label: "Default order" },
    ...report.columns.flatMap((c) => report.numeric.includes(c)
      ? [{ value: `${c}-desc`, label: `Sort by ${columnTitle(c).toLowerCase()} (high first)` }]
      : [{ value: `${c}-asc`, label: `Sort by ${columnTitle(c).toLowerCase()} (A-Z)` }])
      .filter((o) => o.value !== report.defaultSort),
  ];

  async function exportAll() {
    setIsExporting(true);
    try {
      const search = searchParams.get("search");
      const [field, direction] = (searchParams.get("sortBy") || report.defaultSort).split("-");
      const { rows } = await api.list(`/reports/${name}`, {
        _start: 0, _end: 500, _sort: field, _order: direction, [`${report.searchIn}_like`]: search || undefined,
      });
      downloadCsv(name, rows);
    } finally {
      setIsExporting(false);
    }
  }

  return (
    <TableOperations>
      <Search field="search" placeholder={`Search by ${columnTitle(report.searchIn).toLowerCase()}`} />
      <SortBy options={sortOptions} />
      <button type="button" className="pg-btn pg-btn--ghost" disabled={isExporting} onClick={exportAll}>
        <Download size={16} /> {isExporting ? "Exporting…" : "Download CSV"}
      </button>
    </TableOperations>
  );
}

export default ReportTableOperations;
