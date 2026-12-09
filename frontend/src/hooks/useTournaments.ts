import { useEffect, useState } from "react";
import { useSearchParams } from "react-router";
import { api } from "../lib/apiClient";

export const PAGE_SIZE = 10;

/** Tournaments for the table. Filters, sorting and page come from the URL. */
export function useTournaments() {
  const [searchParams] = useSearchParams();
  const [state, setState] = useState<{
    isLoading: boolean;
    error: string;
    tournaments: any[];
    count: number;
  }>({
    isLoading: true,
    error: "",
    tournaments: [],
    count: 0,
  });
  const [version, setVersion] = useState(0);

  const status = searchParams.get("status") || "";
  const type = searchParams.get("type") || "";
  const search = searchParams.get("search") || "";
  const [field, direction] = (
    searchParams.get("sortBy") || "startDate-asc"
  ).split("-");
  const page = Number(searchParams.get("page") || 1);

  useEffect(() => {
    let live = true;
    setState((s) => ({ ...s, isLoading: true, error: "" }));
    api
      .list("/tournaments", {
        _start: (page - 1) * PAGE_SIZE,
        _end: page * PAGE_SIZE,
        _sort: field,
        _order: direction,
        status: status || undefined,
        type: type || undefined,
        tournamentName_like: search || undefined,
      })
      .then(
        ({ rows, total }) =>
          live &&
          setState({
            isLoading: false,
            error: "",
            tournaments: rows,
            count: total,
          }),
      )
      .catch(
        (e) =>
          live &&
          setState({
            isLoading: false,
            error: e.message,
            tournaments: [],
            count: 0,
          }),
      );
    return () => {
      live = false;
    };
  }, [status, type, search, field, direction, page, version]);

  return { ...state, reload: () => setVersion((v) => v + 1) };
}
