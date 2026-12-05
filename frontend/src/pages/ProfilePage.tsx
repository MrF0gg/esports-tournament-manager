import { useEffect, useState } from "react";
import { useNavigate, useOutletContext } from "react-router";
import {
  Building2,
  Calendar,
  Mail,
  Pencil,
  Shield,
  Swords,
  Trophy,
  Users,
} from "lucide-react";
import type { AuthUser } from "../components/RoleGuard";
import { api } from "../lib/apiClient";

type ProfileTab = "matches" | "team" | "tournaments";

/* ---------- shapes returned by the backend ---------- */
interface Me {
  username: string;
  email: string;
  role: "player" | "organizer" | "admin";
  dateCreated: string;
  organizationName?: string;
  appointedDate?: string;
  points?: number;
  rankName?: string;
  team?: { name: string; status: string } | null;
  alliance?: { name: string; status: string } | null;
  isTeamLeader?: boolean;
  isAllianceLeader?: boolean;
}

interface Stats {
  points: number;
  rankName: string;
  matchesPlayed: number;
  matchesWon: number;
  winRatePct: number;
}

interface MatchRow {
  id: number;
  matchName: string;
  scheduledTime: string;
  tournamentName: string;
  game: string;
  team1: string;
  team2: string;
  winner: string | null;
  status: "upcoming" | "awaiting result" | "played";
  inLineup: boolean;
}

interface TeamInfo {
  name: string;
  status: string;
  isLeader: boolean;
  leader: string;
  points: number;
  rankName: string;
}

interface HistoryRow {
  tournamentId: number;
  tournamentName: string;
  startDate: string;
  registrationStatus: string | null;
  placement: number | null;
  matchesPlayed: number;
  matchesWon: number;
  matchesLost: number;
}

/* ---------- helpers ---------- */
function getInitials(name: string): string {
  const parts = name
    .trim()
    .split(/[\s_.-]+/)
    .filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

const formatDate = (value?: string | null) =>
  value ? new Date(value).toLocaleDateString() : "-";

const placementLabel = (p: number) =>
  p === 1
    ? "Champion"
    : p === 2
      ? "Runner-up"
      : p === 3
        ? "3rd place"
        : `#${p}`;

export default function ProfilePage() {
  const navigate = useNavigate();
  const currentUser = useOutletContext<AuthUser | null>();

  const [me, setMe] = useState<Me | null>(null);
  const [stats, setStats] = useState<Stats | null>(null);
  const [matches, setMatches] = useState<MatchRow[]>([]);
  const [team, setTeam] = useState<TeamInfo | null>(null);
  const [history, setHistory] = useState<HistoryRow[]>([]);
  const [activeTab, setActiveTab] = useState<ProfileTab>("matches");
  const [error, setError] = useState("");

  useEffect(() => {
    (async () => {
      try {
        const profile = await api.get<Me>("/me");
        setMe(profile);
        if (profile.role !== "player") return;

        const [playerStats, matchList, teamResult] = await Promise.all([
          api.get<Stats>("/player/stats"),
          api.list<MatchRow>("/player/matches", {
            _start: 0,
            _end: 20,
            _sort: "scheduledTime",
            _order: "desc",
          }),
          api.get<{ team: TeamInfo | null }>("/player/team"),
        ]);
        setStats(playerStats);
        setMatches(matchList.rows);
        setTeam(teamResult.team);

        if (teamResult.team?.status === "accepted") {
          const h = await api.get<{ tournaments: HistoryRow[] }>(
            `/teams/${encodeURIComponent(teamResult.team.name)}/history`,
          );
          setHistory(h.tournaments);
        }
      } catch (e: any) {
        setError(e.message);
      }
    })();
  }, []);

  if (error)
    return (
      <div className="auth-alert auth-alert--error" role="alert">
        {error}
      </div>
    );
  if (!me) return <p>Loading…</p>;

  const isPlayer = me.role === "player";
  const roleLabel = currentUser?.role ?? me.role;
  const myTeam = team?.status === "accepted" ? team.name : null;

  /* result of a match from the player's point of view */
  const matchResult = (m: MatchRow) => {
    if (!m.winner)
      return {
        text: m.status === "upcoming" ? "Upcoming" : "Awaiting result",
        cls: "",
      };
    if (myTeam && (m.team1 === myTeam || m.team2 === myTeam)) {
      return m.winner === myTeam
        ? { text: "Win", cls: "profile-pill--win" }
        : { text: "Loss", cls: "profile-pill--loss" };
    }
    return { text: `${m.winner} won`, cls: "" };
  };

  const matchTitle = (m: MatchRow) => {
    if (myTeam && m.team1 === myTeam) return `vs ${m.team2}`;
    if (myTeam && m.team2 === myTeam) return `vs ${m.team1}`;
    return `${m.team1} vs ${m.team2}`;
  };

  const statCards = stats
    ? [
        { label: "Matches played", value: stats.matchesPlayed },
        { label: "Matches won", value: stats.matchesWon },
        { label: "Win rate", value: `${stats.winRatePct}%` },
        { label: "Points", value: stats.points },
      ]
    : [];

  const tabs: {
    id: ProfileTab;
    label: string;
    count: number;
    icon: React.ReactNode;
  }[] = [
    {
      id: "matches",
      label: "Matches",
      count: matches.length,
      icon: <Swords size={16} aria-hidden="true" />,
    },
    {
      id: "team",
      label: "Team",
      count: team ? 1 : 0,
      icon: <Users size={16} aria-hidden="true" />,
    },
    {
      id: "tournaments",
      label: "Tournaments",
      count: history.length,
      icon: <Trophy size={16} aria-hidden="true" />,
    },
  ];

  return (
    <div className="profile-page">
      {/* ---------- Identity card ---------- */}
      <section className="profile-hero">
        <div className="profile-hero__avatar-wrap">
          <div className="profile-hero__avatar" aria-hidden="true">
            {getInitials(me.username)}
          </div>
        </div>

        <div className="profile-hero__body">
          <div className="profile-hero__name-row">
            <h2 className="profile-hero__name">{me.username}</h2>
            <span className="profile-chip profile-chip--role">{roleLabel}</span>
            <span className="profile-chip profile-chip--you">You</span>
          </div>
          <p className="profile-hero__handle">@{me.username.toLowerCase()}</p>

          <ul className="profile-hero__meta">
            {isPlayer && (
              <>
                <li>
                  <Trophy size={15} aria-hidden="true" /> {me.rankName ?? "-"} (
                  {me.points ?? 0} pts)
                </li>
                <li>
                  <Users size={15} aria-hidden="true" />{" "}
                  {me.team
                    ? `${me.team.name}${me.team.status === "pending" ? " (request pending)" : ""}`
                    : "No team"}
                </li>
                {me.alliance && (
                  <li>
                    <Shield size={15} aria-hidden="true" /> {me.alliance.name}
                    {me.alliance.status === "pending"
                      ? " (request pending)"
                      : ""}
                  </li>
                )}
              </>
            )}
            {me.role === "organizer" && (
              <li>
                <Building2 size={15} aria-hidden="true" /> {me.organizationName}
              </li>
            )}
            {me.role === "admin" && (
              <li>
                <Shield size={15} aria-hidden="true" /> Admin since{" "}
                {formatDate(me.appointedDate)}
              </li>
            )}
            <li>
              <Calendar size={15} aria-hidden="true" /> Joined{" "}
              {formatDate(me.dateCreated)}
            </li>
            <li>
              <Mail size={15} aria-hidden="true" /> {me.email}
            </li>
          </ul>
        </div>

        <button
          type="button"
          className="profile-hero__edit"
          onClick={() => navigate("/settings")}
        >
          <Pencil size={14} aria-hidden="true" />
          Edit profile
        </button>
      </section>

      {/* stats and tabs are for players only; organizers and admins have none */}
      {isPlayer && (
        <>
          {/* ---------- Stats ---------- */}
          <section className="profile-stats" aria-label="Player stats">
            {statCards.map((stat) => (
              <div key={stat.label} className="profile-stat">
                <span className="profile-stat__value">{stat.value}</span>
                <span className="profile-stat__label">{stat.label}</span>
              </div>
            ))}
          </section>

          {/* ---------- Tabs ---------- */}
          <div
            className="profile-tabs"
            role="tablist"
            aria-label="Profile sections"
          >
            {tabs.map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={activeTab === tab.id}
                className={`profile-tab ${activeTab === tab.id ? "profile-tab--active" : ""}`}
                onClick={() => setActiveTab(tab.id)}
              >
                {tab.icon}
                {tab.label} ({tab.count})
              </button>
            ))}
          </div>

          {/* ---------- Panels ---------- */}
          <section className="profile-panel" role="tabpanel">
            {activeTab === "matches" && (
              <>
                <header className="profile-panel__header">
                  <h3>Matches</h3>
                  <p>
                    Your team's matches and the ones you played in, newest
                    first.
                  </p>
                </header>
                <div className="profile-list">
                  {matches.length === 0 && (
                    <p className="profile-item__desc">No matches yet.</p>
                  )}
                  {matches.map((m) => {
                    const result = matchResult(m);
                    return (
                      <article key={m.id} className="profile-item">
                        <div>
                          <p className="profile-item__title">
                            {matchTitle(m)}
                            <span className="profile-item__meta">
                              {formatDate(m.scheduledTime)} • {m.tournamentName}{" "}
                              • {m.game}
                            </span>
                          </p>
                          {m.inLineup && (
                            <p className="profile-item__desc">
                              You are in the lineup
                            </p>
                          )}
                        </div>
                        <div className="profile-item__right">
                          <span className={`profile-pill ${result.cls}`}>
                            {result.text}
                          </span>
                        </div>
                      </article>
                    );
                  })}
                </div>
              </>
            )}

            {activeTab === "team" && (
              <>
                <header className="profile-panel__header">
                  <h3>Team</h3>
                  <p>The team you play for.</p>
                </header>
                <div className="profile-list">
                  {!team && (
                    <p className="profile-item__desc">
                      You are not in a team yet.
                    </p>
                  )}
                  {team && (
                    <article className="profile-item">
                      <div>
                        <p className="profile-item__title">{team.name}</p>
                        <p className="profile-item__desc">
                          {team.status === "pending"
                            ? "Waiting for the leader to accept your request"
                            : `Leader: ${team.leader} • ${team.rankName} • ${team.points} pts`}
                        </p>
                      </div>
                      <span className="profile-pill">
                        {team.isLeader
                          ? "Leader"
                          : team.status === "pending"
                            ? "Pending"
                            : "Member"}
                      </span>
                    </article>
                  )}
                </div>
              </>
            )}

            {activeTab === "tournaments" && (
              <>
                <header className="profile-panel__header">
                  <h3>Tournaments</h3>
                  <p>Tournaments your team registered for and how it placed.</p>
                </header>
                <div className="profile-list">
                  {history.length === 0 && (
                    <p className="profile-item__desc">No tournaments yet.</p>
                  )}
                  {history.map((t) => (
                    <article key={t.tournamentId} className="profile-item">
                      <div>
                        <p className="profile-item__title">
                          {t.tournamentName}
                        </p>
                        <p className="profile-item__desc">
                          {formatDate(t.startDate)} • {t.matchesWon}W –{" "}
                          {t.matchesLost}L
                        </p>
                      </div>
                      <span className="profile-pill">
                        {t.placement
                          ? placementLabel(t.placement)
                          : (t.registrationStatus ?? "-")}
                      </span>
                    </article>
                  ))}
                </div>
              </>
            )}
          </section>
        </>
      )}
    </div>
  );
}
