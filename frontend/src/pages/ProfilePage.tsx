import { useState } from "react";
import { useNavigate, useOutletContext } from "react-router";
import {
    Calendar,
    Camera,
    Gamepad2,
    Mail,
    Medal,
    Pencil,
    Swords,
    Trophy,
    Users,
} from "lucide-react";
import type { AuthUser } from "../components/RoleGuard";

type ProfileTab = "matches" | "teams" | "tournaments" | "achievements";

/* ---------------------------------------------------------------------------
   Placeholder data – replace with your API responses.
   --------------------------------------------------------------------------- */
const PROFILE_EXTRAS = {
    gamerTag: "Mercer",
    email: "alex@esportsarena.com",
    mainGame: "Valorant",
    team: "Nova Squad",
    joined: "10/1/2024",
};

const STATS = [
    { label: "Matches played", value: "128" },
    { label: "Win rate", value: "64%" },
    { label: "Tournaments", value: "17" },
    { label: "Global rank", value: "#312" },
];

const MATCHES = [
    { id: 1, date: "Nov 2026", opponent: "Crimson Wolves", event: "Winter Clash Qualifier", result: "Win", score: "2 – 0" },
    { id: 2, date: "Nov 2026", opponent: "Pixel Reapers", event: "Winter Clash Qualifier", result: "Win", score: "2 – 1" },
    { id: 3, date: "Oct 2026", opponent: "Zero Latency", event: "Arena Open #14", result: "Loss", score: "0 – 2" },
];

const TEAMS = [
    { id: 1, name: "Nova Squad", role: "Captain", period: "Mar 2025 – Present" },
    { id: 2, name: "Static Bloom", role: "Entry Fragger", period: "Jan 2024 – Feb 2025" },
];

const TOURNAMENTS = [
    { id: 1, name: "Winter Clash 2026", placement: "Semi-finalist", date: "Nov 2026" },
    { id: 2, name: "Arena Open #14", placement: "Top 8", date: "Oct 2026" },
    { id: 3, name: "Summer Cup 2026", placement: "Champion", date: "Jul 2026" },
];

const ACHIEVEMENTS = [
    { id: 1, title: "Summer Cup Champion", detail: "Won the 2026 Summer Cup with Nova Squad." },
    { id: 2, title: "Ten-win streak", detail: "Won ten official matches in a row." },
];

function getInitials(name: string): string {
    const parts = name.trim().split(/[\s_]+/).filter(Boolean);
    if (parts.length === 0) return "?";
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[1][0]).toUpperCase();
}

export default function ProfilePage() {
    const navigate = useNavigate();
    const currentUser = useOutletContext<AuthUser | null>();
    const [activeTab, setActiveTab] = useState<ProfileTab>("matches");

    const username = currentUser?.username ?? "player";
    const role = currentUser?.role ?? "Player";

    const tabs: { id: ProfileTab; label: string; count: number; icon: React.ReactNode }[] = [
        { id: "matches", label: "Match History", count: MATCHES.length, icon: <Swords size={16} aria-hidden="true" /> },
        { id: "teams", label: "Teams", count: TEAMS.length, icon: <Users size={16} aria-hidden="true" /> },
        { id: "tournaments", label: "Tournaments", count: TOURNAMENTS.length, icon: <Trophy size={16} aria-hidden="true" /> },
        { id: "achievements", label: "Achievements", count: ACHIEVEMENTS.length, icon: <Medal size={16} aria-hidden="true" /> },
    ];

    return (
        <div className="profile-page">
            {/* ---------- Identity card ---------- */}
            <section className="profile-hero">
                <div className="profile-hero__avatar-wrap">
                    <div className="profile-hero__avatar" aria-hidden="true">
                        {getInitials(username)}
                    </div>
                    <button type="button" className="profile-hero__camera" aria-label="Change profile photo">
                        <Camera size={14} aria-hidden="true" />
                    </button>
                </div>

                <div className="profile-hero__body">
                    <div className="profile-hero__name-row">
                        <h2 className="profile-hero__name">{username}</h2>
                        <span className="profile-chip profile-chip--role">{role}</span>
                        <span className="profile-chip profile-chip--you">You</span>
                    </div>
                    <p className="profile-hero__handle">@{username.toLowerCase()}</p>

                    <ul className="profile-hero__meta">
                        <li><Gamepad2 size={15} aria-hidden="true" /> {PROFILE_EXTRAS.mainGame}</li>
                        <li><Users size={15} aria-hidden="true" /> {PROFILE_EXTRAS.team}</li>
                        <li><Calendar size={15} aria-hidden="true" /> Joined {PROFILE_EXTRAS.joined}</li>
                        <li><Mail size={15} aria-hidden="true" /> {PROFILE_EXTRAS.email}</li>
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

            {/* ---------- Stats ---------- */}
            <section className="profile-stats" aria-label="Player stats">
                {STATS.map((stat) => (
                    <div key={stat.label} className="profile-stat">
                        <span className="profile-stat__value">{stat.value}</span>
                        <span className="profile-stat__label">{stat.label}</span>
                    </div>
                ))}
            </section>

            {/* ---------- Tabs ---------- */}
            <div className="profile-tabs" role="tablist" aria-label="Profile sections">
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
                            <h3>Match History</h3>
                            <p>Recent results across official tournaments.</p>
                        </header>
                        <div className="profile-list">
                            {MATCHES.map((m) => (
                                <article key={m.id} className="profile-item">
                                    <div>
                                        <p className="profile-item__title">
                                            vs {m.opponent}
                                            <span className="profile-item__meta">{m.date} • {m.event}</span>
                                        </p>
                                    </div>
                                    <div className="profile-item__right">
                                        <span className="profile-item__score">{m.score}</span>
                                        <span className={`profile-pill ${m.result === "Win" ? "profile-pill--win" : "profile-pill--loss"}`}>
                                            {m.result}
                                        </span>
                                    </div>
                                </article>
                            ))}
                        </div>
                    </>
                )}

                {activeTab === "teams" && (
                    <>
                        <header className="profile-panel__header">
                            <h3>Teams</h3>
                            <p>Rosters you play or have played for.</p>
                        </header>
                        <div className="profile-list">
                            {TEAMS.map((t) => (
                                <article key={t.id} className="profile-item">
                                    <div>
                                        <p className="profile-item__title">{t.name}</p>
                                        <p className="profile-item__desc">{t.period}</p>
                                    </div>
                                    <span className="profile-pill">{t.role}</span>
                                </article>
                            ))}
                        </div>
                    </>
                )}

                {activeTab === "tournaments" && (
                    <>
                        <header className="profile-panel__header">
                            <h3>Tournaments</h3>
                            <p>Events you have registered for and how you placed.</p>
                        </header>
                        <div className="profile-list">
                            {TOURNAMENTS.map((t) => (
                                <article key={t.id} className="profile-item">
                                    <div>
                                        <p className="profile-item__title">{t.name}</p>
                                        <p className="profile-item__desc">{t.date}</p>
                                    </div>
                                    <span className="profile-pill">{t.placement}</span>
                                </article>
                            ))}
                        </div>
                    </>
                )}

                {activeTab === "achievements" && (
                    <>
                        <header className="profile-panel__header">
                            <h3>Achievements</h3>
                            <p>Titles and milestones you have earned.</p>
                        </header>
                        <div className="profile-list">
                            {ACHIEVEMENTS.map((a) => (
                                <article key={a.id} className="profile-item">
                                    <div>
                                        <p className="profile-item__title">{a.title}</p>
                                        <p className="profile-item__desc">{a.detail}</p>
                                    </div>
                                    <Medal size={20} className="profile-item__icon" aria-hidden="true" />
                                </article>
                            ))}
                        </div>
                    </>
                )}
            </section>
        </div>
    );
}