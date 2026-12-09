import { useEffect, useState } from "react";
import { useSearchParams } from "react-router";
import { api } from "../lib/apiClient";

/** Loads one page of a list route. Filters, sorting (?sortBy=field-asc) and page (?page=2) come from the URL.
 *  `params` maps a URL parameter to the API filter it sets, e.g. { search: "name_like", role: "role" }. */
export function useTableQuery<T = any>(endpoint: string | null, { pageSize = 15, defaultSort, params = {}, fixed = {}, defaults = {} }: {
  pageSize?: number;
  defaultSort: string;
  params?: Record<string, string>;
  /** filters that are always sent */
  fixed?: Record<string, string>;
  /** value used when the URL parameter is missing; the value "all" sends no filter */
  defaults?: Record<string, string>;
}) {
  const [searchParams] = useSearchParams();
  const [state, setState] = useState<{ isLoading: boolean; error: string; rows: T[]; count: number }>({
    isLoading: !!endpoint, error: "", rows: [], count: 0,
  });
  const [version, setVersion] = useState(0);

  const [field, direction] = (searchParams.get("sortBy") || defaultSort).split("-");
  const page = Number(searchParams.get("page") || 1);
  const filters: Record<string, string | undefined> = { ...fixed };
  for (const [urlName, apiName] of Object.entries(params)) {
    const value = searchParams.get(urlName) || defaults[urlName];
    filters[apiName] = value && value !== "all" ? value : undefined;
  }
  const key = JSON.stringify(filters);

  useEffect(() => {
    if (!endpoint) return;
    let live = true;
    setState((s) => ({ ...s, isLoading: true, error: "" }));
    api
      .list<T>(endpoint, { _start: (page - 1) * pageSize, _end: page * pageSize, _sort: field, _order: direction, ...filters })
      .then(({ rows, total }) => live && setState({ isLoading: false, error: "", rows, count: total }))
      .catch((e) => live && setState({ isLoading: false, error: e.message, rows: [], count: 0 }));
    return () => {
      live = false;
    };
  }, [endpoint, key, field, direction, page, pageSize, version]);

  return { ...state, pageSize, reload: () => setVersion((v) => v + 1) };
}
