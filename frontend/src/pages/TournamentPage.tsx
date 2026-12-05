import { useEffect, useState } from "react";
import { useOutletContext } from "react-router";
import { api } from "../lib/apiClient";
import type { AuthUser } from "../components/RoleGuard";

const PAGE = 10;

export default function TournamentsPage() {
  const user = useOutletContext<AuthUser | null>();
  const [rows, setRows] = useState<any[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(0);
  const [status, setStatus] = useState("");
  const [msg, setMsg] = useState<{ text: string; error: boolean } | null>(null);

  const load = () =>
    api
      .list("/tournaments", {
        _start: page * PAGE,
        _end: (page + 1) * PAGE,
        _sort: "startDate",
        _order: "asc",
        status,
      })
      .then((r) => {
        setRows(r.rows);
        setTotal(r.total);
      })
      .catch((e) => setMsg({ text: e.message, error: true }));

  useEffect(() => {
    load();
  }, [page, status]);

  const register = (id: number) =>
    api
      .post("/leader/registrations", { tournamentId: id })
      .then(() => {
        setMsg({
          text: "Registration sent, waiting for the organizer.",
          error: false,
        });
        load();
      })
      .catch((e) => setMsg({ text: e.message, error: true }));

  return (
    <div>
      {msg && (
        <div
          className={`auth-alert auth-alert--${msg.error ? "error" : "success"}`}
        >
          {msg.text}
        </div>
      )}
      <select
        value={status}
        onChange={(e) => {
          setPage(0);
          setStatus(e.target.value);
        }}
      >
        <option value="">All</option>
        <option value="upcoming">Upcoming</option>
        <option value="ongoing">Ongoing</option>
        <option value="completed">Completed</option>
      </select>
      <table>
        <thead>
          <tr>
            <th>Name</th>
            <th>Type</th>
            <th>Games</th>
            <th>Dates</th>
            <th>Status</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {rows.map((t) => (
            <tr key={t.id}>
              <td>{t.tournamentName}</td>
              <td>{t.type}</td>
              <td>{t.games}</td>
              <td>
                {t.startDate} → {t.endDate}
              </td>
              <td>{t.status}</td>
              <td>
                {user?.role === "Leader" &&
                  t.status === "upcoming" &&
                  !t.hasPrerequisites && (
                    <button onClick={() => register(t.id)}>Register</button>
                  )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <button disabled={page === 0} onClick={() => setPage(page - 1)}>
        Prev
      </button>
      <span>
        {" "}
        {page + 1} / {Math.max(1, Math.ceil(total / PAGE))}{" "}
      </span>
      <button
        disabled={(page + 1) * PAGE >= total}
        onClick={() => setPage(page + 1)}
      >
        Next
      </button>
    </div>
  );
}
