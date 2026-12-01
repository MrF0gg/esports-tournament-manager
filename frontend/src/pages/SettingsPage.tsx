import { useState } from "react";
import ChangePasswordPage from "./ChangePassword";

type SettingsTab =
    | "profile"
    | "security"
    | "appearance"
    | "notifications"
    | "role"
    | "danger";

type ThemeMode = "dark" | "light";

export default function SettingsPage() {
    const [activeTab, setActiveTab] = useState<SettingsTab>("profile");
    const [role, setRole] = useState<"player" | "organizer">("player");
    const [savedMessage, setSavedMessage] = useState("");

    // Profile state
    const [displayName, setDisplayName] = useState("Alex Mercer");
    const [username, setUsername] = useState("alex_mercer");
    const [bio, setBio] = useState("Competitive FPS captain & bracket grinder.");
    const [discordTag, setDiscordTag] = useState("alexmercer#0001");
    const [riotId, setRiotId] = useState("Mercer#EUW");
    const [steamId, setSteamId] = useState("76561198000000000");



    // Notifications state
    const [matchAlerts, setMatchAlerts] = useState(true);
    const [rosterUpdates, setRosterUpdates] = useState(true);
    const [emailAlerts, setEmailAlerts] = useState(true);
    const [discordAlerts, setDiscordAlerts] = useState(false);



    // Danger zone state
    const [deleteConfirmText, setDeleteConfirmText] = useState("");

    function showSavedToast(text = "Settings saved successfully.") {
        setSavedMessage(text);
        setTimeout(() => setSavedMessage(""), 3000);
    }



    function handleFormSave(e: React.FormEvent) {
        e.preventDefault();
        showSavedToast();
    }

    const tabs: { id: SettingsTab; label: string }[] = [
        { id: "profile", label: "Account & Profile" },
        { id: "security", label: "Security & Login" },
        { id: "notifications", label: "Notifications" },
        { id: "danger", label: "Danger Zone" },
    ];

    return (
        <div className="settings-page">
            <div className="settings-header">
                <div>
                    <h2 className="settings-header__title">Settings</h2>
                    <p className="settings-header__subtitle">
                        Manage your esports profile, security, appearance, and tournament preferences.
                    </p>
                </div>


            </div>

            {savedMessage && (
                <div className="auth-alert auth-alert--success settings-toast">
                    {savedMessage}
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
                            className={`settings-nav__item ${activeTab === tab.id ? "settings-nav__item--active" : ""
                                } ${tab.id === "danger" ? "settings-nav__item--danger" : ""}`}
                        >
                            {tab.label}
                        </button>
                    ))}
                </nav>

                {/* Right Content Area */}
                <div className="settings-panel">
                    {activeTab === "profile" && (
                        <form className="settings-card" onSubmit={handleFormSave}>
                            <div className="settings-card__header">
                                <h3>Account & Profile</h3>
                                <p>Update your public gamer identity and linked game accounts.</p>
                            </div>

                            <div className="settings-grid">
                                <div className="auth-field">
                                    <label className="auth-field__label">Display Name / Gamer Tag</label>
                                    <input
                                        className="auth-input"
                                        value={displayName}
                                        onChange={(e) => setDisplayName(e.target.value)}
                                    />
                                </div>

                                <div className="auth-field">
                                    <label className="auth-field__label">Username</label>
                                    <input
                                        className="auth-input"
                                        value={username}
                                        onChange={(e) => setUsername(e.target.value)}
                                    />
                                </div>
                            </div>

                            <div className="auth-field">
                                <label className="auth-field__label">Bio</label>
                                <input
                                    className="auth-input"
                                    value={bio}
                                    onChange={(e) => setBio(e.target.value)}
                                />
                            </div>

                            <div className="settings-divider" />

                            <div className="settings-card__header">
                                <h3>Linked Game Accounts</h3>
                                <p>Used for automated lobby invites and tournament check-in verification.</p>
                            </div>

                            <div className="settings-grid">
                                <div className="auth-field">
                                    <label className="auth-field__label">Discord Handle</label>
                                    <input
                                        className="auth-input"
                                        value={discordTag}
                                        onChange={(e) => setDiscordTag(e.target.value)}
                                    />
                                </div>

                                <div className="auth-field">
                                    <label className="auth-field__label">Riot ID</label>
                                    <input
                                        className="auth-input"
                                        value={riotId}
                                        onChange={(e) => setRiotId(e.target.value)}
                                    />
                                </div>

                                <div className="auth-field">
                                    <label className="auth-field__label">Steam ID64</label>
                                    <input
                                        className="auth-input"
                                        value={steamId}
                                        onChange={(e) => setSteamId(e.target.value)}
                                    />
                                </div>
                            </div>

                            <div className="settings-actions">
                                <button type="submit" className="auth-submit-btn settings-save-btn">
                                    Save Profile
                                </button>
                            </div>
                        </form>
                    )}

                    {activeTab === "security" && (
                        <div className="settings-stack">
                            <div className="settings-card">
                                <div className="settings-card__header">
                                    <h3>Change Password</h3>
                                    <p>Keep your tournament account protected with a strong password.</p>
                                </div>
                                <ChangePasswordPage embedded={true} />
                            </div>


                        </div>
                    )}


                    {activeTab === "notifications" && (
                        <form className="settings-card" onSubmit={handleFormSave}>
                            <div className="settings-card__header">
                                <h3>Notifications</h3>
                                <p>Choose when and how you receive match and bracket updates.</p>
                            </div>

                            <div className="settings-toggle-list">
                                <label className="settings-toggle-row">
                                    <div>
                                        <strong>Match & Bracket Alerts</strong>
                                        <p className="settings-muted">
                                            Notify 15 minutes before check-in opens or when brackets update.
                                        </p>
                                    </div>
                                    <input
                                        type="checkbox"
                                        checked={matchAlerts}
                                        onChange={(e) => setMatchAlerts(e.target.checked)}
                                    />
                                </label>

                                <label className="settings-toggle-row">
                                    <div>
                                        <strong>Team & Roster Updates</strong>
                                        <p className="settings-muted">
                                            Team invites, captain transfers, and registration approvals.
                                        </p>
                                    </div>
                                    <input
                                        type="checkbox"
                                        checked={rosterUpdates}
                                        onChange={(e) => setRosterUpdates(e.target.checked)}
                                    />
                                </label>

                                <label className="settings-toggle-row">
                                    <div>
                                        <strong>Email Notifications</strong>
                                        <p className="settings-muted">
                                            Receive tournament receipts and match schedules via email.
                                        </p>
                                    </div>
                                    <input
                                        type="checkbox"
                                        checked={emailAlerts}
                                        onChange={(e) => setEmailAlerts(e.target.checked)}
                                    />
                                </label>

                                <label className="settings-toggle-row">
                                    <div>
                                        <strong>Discord DM Pings</strong>
                                        <p className="settings-muted">
                                            Send instant match lobby codes to your linked Discord account.
                                        </p>
                                    </div>
                                    <input
                                        type="checkbox"
                                        checked={discordAlerts}
                                        onChange={(e) => setDiscordAlerts(e.target.checked)}
                                    />
                                </label>
                            </div>

                            <div className="settings-actions">
                                <button type="submit" className="auth-submit-btn settings-save-btn">
                                    Save Notifications
                                </button>
                            </div>
                        </form>
                    )}


                    {activeTab === "danger" && (
                        <div className="settings-card settings-card--danger">
                            <div className="settings-card__header">
                                <h3>Danger Zone</h3>
                                <p>
                                    Permanently delete your account, match history, and team memberships. This cannot be undone.
                                </p>
                            </div>

                            <div className="auth-field">
                                <label className="auth-field__label">
                                    Type <strong>DELETE</strong> to confirm
                                </label>
                                <input
                                    className="auth-input"
                                    placeholder="DELETE"
                                    value={deleteConfirmText}
                                    onChange={(e) => setDeleteConfirmText(e.target.value)}
                                />
                            </div>

                            <div className="settings-actions">
                                <button
                                    type="button"
                                    disabled={deleteConfirmText !== "DELETE"}
                                    className="settings-danger-btn"
                                    onClick={() => alert("Account deletion triggered.")}
                                >
                                    Delete Account Permanently
                                </button>
                            </div>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}