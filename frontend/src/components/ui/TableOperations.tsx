// Filter, sort, search and paging controls that keep their state in the URL (?status=...&sortBy=...&page=...)
import { useEffect, useState } from "react";
import { useSearchParams } from "react-router";

type Option = { value: string; label: string };

/** Changes one URL parameter and goes back to page 1. */
function useSetParam() {
  const [searchParams, setSearchParams] = useSearchParams();
  return (field: string, value: string) => {
    const next = new URLSearchParams(searchParams);
    if (value) next.set(field, value);
    else next.delete(field);
    next.delete("page");
    setSearchParams(next);
  };
}

export function TableOperations({ children }: { children: React.ReactNode }) {
  return <div className="ui-ops">{children}</div>;
}

export function Filter({
  filterField,
  options,
}: {
  filterField: string;
  options: Option[];
}) {
  const [searchParams] = useSearchParams();
  const setParam = useSetParam();
  const current = searchParams.get(filterField) || options[0].value;

  return (
    <div className="ui-filter" role="group">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          className={`ui-filter__button ${o.value === current ? "ui-filter__button--active" : ""}`}
          disabled={o.value === current}
          onClick={() =>
            setParam(filterField, o.value === options[0].value ? "" : o.value)
          }
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function SortBy({ options }: { options: Option[] }) {
  const [searchParams] = useSearchParams();
  const setParam = useSetParam();
  return (
    <select
      className="pg-input"
      value={searchParams.get("sortBy") || options[0].value}
      onChange={(e) =>
        setParam(
          "sortBy",
          e.target.value === options[0].value ? "" : e.target.value,
        )
      }
    >
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  );
}

/** Text search; waits until the user stops typing before changing the URL. */
export function Search({
  field,
  placeholder,
}: {
  field: string;
  placeholder: string;
}) {
  const [searchParams] = useSearchParams();
  const setParam = useSetParam();
  const [value, setValue] = useState(searchParams.get(field) ?? "");

  useEffect(() => {
    if (value === (searchParams.get(field) ?? "")) return;
    const timer = setTimeout(() => setParam(field, value.trim()), 400);
    return () => clearTimeout(timer);
  }, [value]);

  return (
    <input
      className="pg-input ui-ops__search"
      placeholder={placeholder}
      value={value}
      onChange={(e) => setValue(e.target.value)}
    />
  );
}

export function Pagination({
  count,
  pageSize,
}: {
  count: number;
  pageSize: number;
}) {
  const [searchParams, setSearchParams] = useSearchParams();
  const page = Number(searchParams.get("page") || 1);
  const pages = Math.ceil(count / pageSize);
  if (pages <= 1) return null;

  const go = (p: number) => {
    const next = new URLSearchParams(searchParams);
    next.set("page", String(p));
    setSearchParams(next);
  };

  return (
    <div className="ui-pagination">
      <p>
        Showing <b>{(page - 1) * pageSize + 1}</b> to{" "}
        <b>{Math.min(page * pageSize, count)}</b> of <b>{count}</b> results
      </p>
      <div className="pg-btn-row">
        <button
          type="button"
          className="pg-btn pg-btn--ghost pg-btn--sm"
          disabled={page <= 1}
          onClick={() => go(page - 1)}
        >
          Previous
        </button>
        <button
          type="button"
          className="pg-btn pg-btn--ghost pg-btn--sm"
          disabled={page >= pages}
          onClick={() => go(page + 1)}
        >
          Next
        </button>
      </div>
    </div>
  );
}
