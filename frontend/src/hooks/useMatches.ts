import { useEffect, useState } from "react";
import { useSearchParams } from "react-router";
import { api } from "../lib/apiClient";

export const MATCHES_PAGE_SIZE = 15;

/** Matches for the table: every match ("/matches") or the player's own ("/player/matches").
 *  Filters, sorting and page come from the URL. */
export function useMatches(endpoint: "/matches" | "/player/matches") {
  const [searchParams] = useSearchParams();
  const [state, setState] = useState<{ isLoading: boolean; error: string; matches: any[]; count: number }>({
    isLoading: true, error: "", matches: [], count: 0,
  });

  const status = searchParams.get("status") || "";
  const search = searchParams.get("search") || "";
  const game = searchParams.get("game") || "";
  const [field, direction] = (searchParams.get("sortBy") || "scheduledTime-desc").split("-");
  const page = Number(searchParams.get("page") || 1);

  useEffect(() => {
    let live = true;
    setState((s) => ({ ...s, isLoading: true, error: "" }));
    api
      .list(endpoint, {
        _start: (page - 1) * MATCHES_PAGE_SIZE,
        _end: page * MATCHES_PAGE_SIZE,
        _sort: field,
        _order: direction,
        status: status || undefined,
        tournamentName_like: search || undefined,
        game_like: game || undefined,
      })
      .then(({ rows, total }) => live && setState({ isLoading: false, error: "", matches: rows, count: total }))
      .catch((e) => live && setState({ isLoading: false, error: e.message, matches: [], count: 0 }));
    return () => {
      live = false;
    };
  }, [endpoint, status, search, game, field, direction, page]);

  return state;
}
