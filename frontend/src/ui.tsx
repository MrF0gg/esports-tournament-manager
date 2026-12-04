// Small shared pieces for the test pages
import { useEffect, useState, type ReactNode } from "react";
import { useList } from "@refinedev/core";
import { call } from "./actions";

export const link = (path: string, text: ReactNode) => <a href={`#/${path}`}>{text}</a>;
export const teamLink = (name: string) => link(`teams/${encodeURIComponent(name)}`, name);
export const allianceLink = (name: string) => link(`alliances/${encodeURIComponent(name)}`, name);
export const playerLink = (name: string) => link(`players/${encodeURIComponent(name)}`, name);
export const when = (iso: string) => new Date(iso).toLocaleString();

export interface Column {
  key: string;
  title: string;
  render?: (row: any) => ReactNode;
  sortable?: boolean;
}

const cell: React.CSSProperties = { border: "1px solid #ccc", padding: "4px 8px", textAlign: "left" };

export function Table({ rows, columns, onSort }: { rows: any[]; columns: Column[]; onSort?: (key: string) => void }) {
  if (!rows.length) return <p><i>Nothing to show.</i></p>;
  return (
    <table style={{ borderCollapse: "collapse", margin: "8px 0" }}>
      <thead>
        <tr>
          {columns.map((c) => (
            <th key={c.key} style={{ ...cell, cursor: onSort && c.sortable ? "pointer" : undefined }}
              onClick={() => c.sortable && onSort?.(c.key)}>
              {c.title}{onSort && c.sortable ? " ↕" : ""}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((row, i) => (
          <tr key={i}>
            {columns.map((c) => <td key={c.key} style={cell}>{c.render ? c.render(row) : row[c.key] ?? "-"}</td>)}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export interface Filter {
  field: string;
  label: string;
  options?: string[];
  type?: "date";
  /** match part of the text instead of the whole value */
  contains?: boolean;
}

const PAGE = 10;

/** A list route with filters, sorting (click a header) and paging. */
export function ListTable({ resource, columns, filters = [] }: { resource: string; columns: Column[]; filters?: Filter[] }) {
  const [page, setPage] = useState(1);
  const [values, setValues] = useState<Record<string, string>>({});
  const [sort, setSort] = useState<{ field: string; order: "asc" | "desc" }>();

  const { data, isLoading, error } = useList({
    resource,
    pagination: { current: page, pageSize: PAGE },
    sorters: sort ? [sort] : [],
    filters: filters.filter((f) => values[f.field]).map((f) => ({
      field: f.field,
      operator: f.contains ? ("contains" as const) : ("eq" as const),
      value: values[f.field],
    })),
  });

  const change = (field: string, value: string) => { setPage(1); setValues({ ...values, [field]: value }); };
  const onSort = (field: string) =>
    setSort({ field, order: sort?.field === field && sort.order === "asc" ? "desc" : "asc" });
  const total = data?.total ?? 0;
  const pages = Math.max(1, Math.ceil(total / PAGE));

  return (
    <div>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        {filters.map((f) => f.options ? (
          <label key={f.field}>{f.label}{" "}
            <select value={values[f.field] ?? ""} onChange={(e) => change(f.field, e.target.value)}>
              <option value="">any</option>
              {f.options.map((o) => <option key={o}>{o}</option>)}
            </select>
          </label>
        ) : (
          <label key={f.field}>{f.label}{" "}
            <input type={f.type ?? "text"} value={values[f.field] ?? ""} onChange={(e) => change(f.field, e.target.value)} />
          </label>
        ))}
      </div>
      {error && <p style={{ color: "crimson" }}>{error.message}</p>}
      {isLoading ? <p>Loading...</p> : <Table rows={data?.data ?? []} columns={columns} onSort={onSort} />}
      <button disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</button>{" "}
      page {page} of {pages} ({total} rows){" "}
      <button disabled={page >= pages} onClick={() => setPage(page + 1)}>Next</button>
    </div>
  );
}

/** GET a path and render the result, or the error. */
export function Get({ path, children }: { path: string; children: (data: any) => ReactNode }) {
  const [state, setState] = useState<{ path: string; data?: any; error?: string }>({ path });
  useEffect(() => {
    let current = true;
    setState({ path });
    call("GET", path)
      .then((data) => current && setState({ path, data }))
      .catch((e) => current && setState({ path, error: e.message }));
    return () => { current = false; };
  }, [path]);

  if (state.error) return <p style={{ color: "crimson" }}>{state.error}</p>;
  if (state.path !== path || state.data === undefined) return <p>Loading...</p>;
  return <>{children(state.data)}</>;
}
