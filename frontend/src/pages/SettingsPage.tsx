import { useEffect, useState } from "react";
import { useNavigate } from "react-router";
import ChangePasswordPage from "./ChangePassword";
import { api, clearSession, renameStoredUser } from "../lib/apiClient";
import { fmtDate } from "../lib/pageKit";

type SettingsTab = "profile" | "security";

/** GET /me */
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

type Message = { text: string; error: boolean } | null;

const roleLabel = (me: Me) => {
    if (me.role === "admin") return "Admin";
    if (me.role === "organizer") return "Organizer";
    if (me.isAllianceLeader) return "Team & alliance leader";
    if (me.isTeamLeader) return "Team leader";
    return "Player";
};

/** A player deletes their own account (DELETE /me): they leave their team and every match not played yet. */
function DeleteAccount({ me }: { me: Me }) {
    const navigate = useNavigate();
    const [password, setPassword] = useState("");
    const [confirming, setConfirming] = useState(false);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");

    async function remove(e: React.FormEvent) {
        e.preventDefault();
        setBusy(true);
        setError("");
        try {
            await api.del("/me", { password });
            clearSession();
            navigate("/login", { replace: true, state: { registeredMessage: "Your account was deleted." } });
        } catch (err: any) {
            setError(err.message);
            setBusy(false);
        }
    }

    return (
        <div className="settings-card settings-card--danger">
            <div className="settings-card__header">
                <h3>Delete Account</h3>
                <p>You leave {me.team?.status === "accepted" ? `${me.team.name}` : "your team"} and every match that has not been played yet,
                    and you can no longer log in. Your past results keep your name. This cannot be undone.</p>
            </div>
            {me.isTeamLeader ? (
                <p className="auth-field__hint">You lead {me.team?.name ?? "a team"}. Make another player its leader before deleting your account.</p>
            ) : !confirming ? (
                <div><button type="button" className="settings-danger-btn" onClick={() => setConfirming(true)}>Delete my account</button></div>
            ) : (
                <form onSubmit={remove} className="settings-stack">
                    {error && <div className="auth-alert auth-alert--error" role="alert">{error}</div>}
                    <div className="auth-field">
                        <label className="auth-field__label" htmlFor="delete-password">Enter your password to confirm</label>
                        <input id="delete-password" type="password" className="auth-input" required autoComplete="current-password"
                            value={password} onChange={(e) => setPassword(e.target.value)} />
                    </div>
                    <div className="settings-actions">
                        <button type="button" className="auth-secondary-btn" disabled={busy}
                            onClick={() => { setConfirming(false); setPassword(""); setError(""); }}>Cancel</button>
                        <button type="submit" className="settings-danger-btn" disabled={busy || !password}>
                            {busy ? "Deleting…" : "Delete account for good"}
                        </button>
                    </div>
                </form>
            )}
        </div>
    );
}

export default function SettingsPage() {
    const [activeTab, setActiveTab] = useState<SettingsTab>("profile");
    const [me, setMe] = useState<Me | null>(null);
    const [loadError, setLoadError] = useState("");

    // editable fields (the backend only lets these change)
    const [username, setUsername] = useState("");
    const [email, setEmail] = useState("");
    const [organizationName, setOrganizationName] = useState("");
    const [message, setMessage] = useState<Message>(null);
    const [isSaving, setIsSaving] = useState(false);

    const fillForm = (profile: Me) => {
        setMe(profile);
        setUsername(profile.username);
        setEmail(profile.email);
        setOrganizationName(profile.organizationName ?? "");
    };

    useEffect(() => {
        api.get<Me>("/me").then(fillForm).catch((e) => setLoadError(e.message));
    }, []);

    function showMessage(text: string, error = false) {
        setMessage({ text, error });
        if (!error) setTimeout(() => setMessage(null), 3000);
    }

    async function handleSave(e: React.FormEvent) {
        e.preventDefault();
        if (!me) return;

        // send only what changed; the backend answers 400 "Nothing to change" otherwise
        const changes: { username?: string; email?: string; organizationName?: string } = {};
        if (username.trim() !== me.username) changes.username = username.trim();
        if (email.trim() !== me.email) changes.email = email.trim();
        if (me.role === "organizer" && organizationName.trim() !== (me.organizationName ?? "")) {
            changes.organizationName = organizationName.trim();
        }
        if (Object.keys(changes).length === 0) {
            showMessage("Nothing to change.", true);
            return;
        }

        setIsSaving(true);
        setMessage(null);
        try {
            // PUT /me returns the updated profile, plus a new token when the username changed
            const updated = await api.put<Me & { token?: string }>("/me", changes);
            if (updated.token) renameStoredUser(updated.token, updated.username);
            fillForm(updated);
            showMessage("Your account was updated.");
        } catch (err: any) {
            showMessage(err.message, true); // e.g. "Email already in use" or "Username already in use"
        } finally {
            setIsSaving(false);
        }
    }

    const resetForm = () => {
        if (me) fillForm(me);
        setMessage(null);
    };

    const tabs: { id: SettingsTab; label: string }[] = [
        { id: "profile", label: "Account & Profile" },
        { id: "security", label: "Security & Login" },
    ];

    if (loadError) return <div className="auth-alert auth-alert--error" role="alert">{loadError}</div>;
    if (!me) return <p>Loading…</p>;
    // an admin's username and email are fixed
    const locked = me.role === "admin";

    return (
        <div className="settings-page">
            <div className="settings-header">
                <div>
                    <h2 className="settings-header__title">Settings</h2>
                    <p className="settings-header__subtitle">Manage your account details and password.</p>
                </div>
            </div>

            {message && (
                <div
                    className={`auth-alert ${message.error ? "auth-alert--error" : "auth-alert--success"} settings-toast`}
                    role={message.error ? "alert" : "status"}
                >
                    {message.text}
                </div>
            )}

            <div className="settings-layout">
                {/* Left Navigation */}
                <nav className="settings-nav" aria-label="Settings sections">
                    {tabs.map((tab) => (
                        <button
                            key={tab.id}
                            type="button"
                            onClick={() => setActiveTab(tab.id)}
                            className={`settings-nav__item ${activeTab === tab.id ? "settings-nav__item--active" : ""}`}
                        >
                            {tab.label}
                        </button>
                    ))}
                </nav>

                {/* Right Content Area */}
                <div className="settings-panel">
                    {activeTab === "profile" && (
                        <form className="settings-card" onSubmit={handleSave} noValidate>
                            <div className="settings-card__header">
                                <h3>Account & Profile</h3>
                                <p>{locked
                                    ? "Admin usernames and emails cannot be changed. You can still change your password under Security & Login."
                                    : <>You can change your username and email{me.role === "organizer" ? " and organization name" : ""}. Your role is fixed.</>}</p>
                            </div>

                            <div className="settings-grid">
                                <div className="auth-field">
                                    <label className="auth-field__label" htmlFor="settings-username">Username</label>
                                    <input
                                        id="settings-username"
                                        className="auth-input"
                                        value={username}
                                        onChange={(e) => setUsername(e.target.value)}
                                        autoComplete="username"
                                        minLength={3}
                                        maxLength={50}
                                        readOnly={locked}
                                        disabled={locked}
                                    />
                                    {!locked && <span className="auth-field__hint">3-50 letters, digits, _ . or -. Your other sessions sign out when it changes.</span>}
                                </div>

                                <div className="auth-field">
                                    <label className="auth-field__label" htmlFor="settings-role">Role</label>
                                    <input id="settings-role" className="auth-input" value={roleLabel(me)} readOnly disabled />
                                </div>
                            </div>

                            <div className="auth-field">
                                <label className="auth-field__label" htmlFor="settings-email">Email</label>
                                <input
                                    id="settings-email"
                                    type="email"
                                    className="auth-input"
                                    value={email}
                                    onChange={(e) => setEmail(e.target.value)}
                                    autoComplete="email"
                                    readOnly={locked}
                                    disabled={locked}
                                />
                            </div>

                            {me.role === "organizer" && (
                                <div className="auth-field">
                                    <label className="auth-field__label" htmlFor="settings-org">Organization Name</label>
                                    <input
                                        id="settings-org"
                                        className="auth-input"
                                        value={organizationName}
                                        onChange={(e) => setOrganizationName(e.target.value)}
                                        maxLength={100}
                                    />
                                </div>
                            )}

                            {/* read-only details from the database */}
                            <div className="settings-divider" />
                            <div className="settings-card__header">
                                <h3>Account Details</h3>
                                <p>These come from your activity and cannot be edited here.</p>
                            </div>

                            <div className="settings-grid">
                                <div className="auth-field">
                                    <label className="auth-field__label">Member since</label>
                                    <input className="auth-input" value={fmtDate(me.dateCreated)} readOnly disabled />
                                </div>

                                {me.role === "admin" && me.appointedDate && (
                                    <div className="auth-field">
                                        <label className="auth-field__label">Admin since</label>
                                        <input className="auth-input" value={fmtDate(me.appointedDate)} readOnly disabled />
                                    </div>
                                )}

                                {me.role === "player" && (
                                    <>
                                        <div className="auth-field">
                                            <label className="auth-field__label">Rank</label>
                                            <input className="auth-input" value={`${me.rankName ?? "-"} (${me.points ?? 0} pts)`} readOnly disabled />
                                        </div>
                                        <div className="auth-field">
                                            <label className="auth-field__label">Team</label>
                                            <input
                                                className="auth-input"
                                                value={me.team ? `${me.team.name}${me.team.status === "pending" ? " (request pending)" : ""}` : "No team"}
                                                readOnly
                                                disabled
                                            />
                                        </div>
                                        <div className="auth-field">
                                            <label className="auth-field__label">Alliance</label>
                                            <input
                                                className="auth-input"
                                                value={me.alliance ? `${me.alliance.name}${me.alliance.status === "pending" ? " (request pending)" : ""}` : "No alliance"}
                                                readOnly
                                                disabled
                                            />
                                        </div>
                                    </>
                                )}
                            </div>

                            {!locked && <div className="settings-actions">
                                <button type="button" className="auth-secondary-btn" onClick={resetForm} disabled={isSaving}>
                                    Reset
                                </button>
                                <button type="submit" className="auth-submit-btn settings-save-btn" disabled={isSaving}>
                                    {isSaving ? "Saving…" : "Save Changes"}
                                </button>
                            </div>}
                        </form>
                    )}

                    {activeTab === "security" && (
                        <div className="settings-stack">
                            <div className="settings-card">
                                <div className="settings-card__header">
                                    <h3>Change Password</h3>
                                    <p>Changing it signs you out on your other devices and tabs.</p>
                                </div>
                                <ChangePasswordPage embedded={true} />
                            </div>
                            {me.role === "player" && <DeleteAccount me={me} />}
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}
