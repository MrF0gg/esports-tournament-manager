import { useState, FormEvent } from "react";
import { Link, useNavigate } from "react-router";
import { PasswordField } from "../components/PasswordField";
import "../styles/auth.css";

type AccountType = "Player" | "Organizer";

interface FormErrors {
    username?: string;
    email?: string;
    organizationName?: string;
    password?: string;
    confirmPassword?: string;
}

export default function SignUpPage() {
    const navigate = useNavigate();

    const [accountType, setAccountType] = useState<AccountType>("Player");
    const [username, setUsername] = useState("");
    const [email, setEmail] = useState("");
    const [organizationName, setOrganizationName] = useState("");
    const [password, setPassword] = useState("");
    const [confirmPassword, setConfirmPassword] = useState("");

    const [errors, setErrors] = useState<FormErrors>({});
    const [serverError, setServerError] = useState<string | null>(null);
    const [isSubmitting, setIsSubmitting] = useState(false);

    const validate = (): boolean => {
        const nextErrors: FormErrors = {};
        const trimmedUser = username.trim();
        const trimmedEmail = email.trim();
        const trimmedOrg = organizationName.trim();

        if (!trimmedUser) {
            nextErrors.username = "Username is required.";
        } else if (!/^[a-zA-Z0-9_]{3,50}$/.test(trimmedUser)) {
            nextErrors.username =
                "3–50 characters using letters, numbers, or underscores only.";
        }

        if (!trimmedEmail) {
            nextErrors.email = "Email address is required.";
        } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
            nextErrors.email = "Enter a valid email address.";
        }

        if (accountType === "Organizer") {
            if (!trimmedOrg) {
                nextErrors.organizationName =
                    "Organization name is required for organizers.";
            } else if (trimmedOrg.length > 100) {
                nextErrors.organizationName =
                    "Organization name must be 100 characters or fewer.";
            }
        }

        if (password.length < 8) {
            nextErrors.password = "Password must be at least 8 characters.";
        }

        if (confirmPassword !== password) {
            nextErrors.confirmPassword = "Passwords do not match.";
        }

        setErrors(nextErrors);
        return Object.keys(nextErrors).length === 0;
    };

    const handleSubmit = async (e: FormEvent) => {
        e.preventDefault();
        setServerError(null);

        if (!validate()) return;

        setIsSubmitting(true);
        try {
            const response = await fetch("/api/auth/signup", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    username: username.trim(),
                    email: email.trim(),
                    password,
                    accountType,
                    organizationName:
                        accountType === "Organizer" ? organizationName.trim() : null,
                }),
            });

            const data = await response.json();
            if (!response.ok) {
                throw new Error(data.message || "Unable to create account.");
            }

            navigate("/login", {
                state: {
                    registeredMessage:
                        "Account created successfully. Sign in to continue.",
                },
            });
        } catch (err) {
            setServerError(
                err instanceof Error ? err.message : "Something went wrong."
            );
        } finally {
            setIsSubmitting(false);
        }
    };

    return (
        <div className="auth-split-layout">
            <div className="auth-split-layout__media">
                <img
                    src="/public/images/esports-arena.jpg"
                    alt="Esports Tournament Arena"
                    className="auth-split-layout__image"
                />
                <div className="auth-split-layout__overlay">
                    <span className="auth-badge">Tournament HQ</span>
                    <h2 className="auth-split-layout__headline">
                        Build your team. Take the stage.
                    </h2>
                    <p className="auth-split-layout__caption">
                        Create an account to join tournaments as a player or captain, or to
                        run your own events as an organizer.
                    </p>
                </div>
            </div>

            <div className="auth-split-layout__content">
                <div className="auth-card auth-card--wide">
                    <div className="auth-card__header">
                        <h1 className="auth-card__title">Create an Account</h1>
                        <p className="auth-card__subtitle">
                            Join E-Sports Tournament Manager as a competitor or event
                            organizer
                        </p>
                    </div>

                    <div
                        className="auth-role-switch"
                        role="tablist"
                        aria-label="Account type"
                    >
                        <button
                            type="button"
                            role="tab"
                            aria-selected={accountType === "Player"}
                            className={`auth-role-btn ${accountType === "Player" ? "auth-role-btn--active" : ""
                                }`}
                            onClick={() => {
                                setAccountType("Player");
                                setErrors((prev) => ({
                                    ...prev,
                                    organizationName: undefined,
                                }));
                            }}
                        >
                            Player
                        </button>
                        <button
                            type="button"
                            role="tab"
                            aria-selected={accountType === "Organizer"}
                            className={`auth-role-btn ${accountType === "Organizer" ? "auth-role-btn--active" : ""
                                }`}
                            onClick={() => setAccountType("Organizer")}
                        >
                            Tournament Organizer
                        </button>
                    </div>

                    <form className="auth-form" onSubmit={handleSubmit} noValidate>
                        {serverError && (
                            <div className="auth-alert auth-alert--error" role="alert">
                                {serverError}
                            </div>
                        )}

                        <div className="auth-field">
                            <div className="auth-field__label-row">
                                <label className="auth-field__label" htmlFor="signup-username">
                                    Username
                                </label>
                                <span className="auth-field__hint">Unique handle (max 50)</span>
                            </div>
                            <input
                                id="signup-username"
                                type="text"
                                className={`auth-input ${errors.username ? "auth-input--error" : ""
                                    }`}
                                value={username}
                                onChange={(e) => setUsername(e.target.value)}
                                autoComplete="username"
                                maxLength={50}
                            />
                            {errors.username && (
                                <p className="auth-field__error">{errors.username}</p>
                            )}
                        </div>

                        <div className="auth-field">
                            <label className="auth-field__label" htmlFor="signup-email">
                                Email Address
                            </label>
                            <input
                                id="signup-email"
                                type="email"
                                className={`auth-input ${errors.email ? "auth-input--error" : ""
                                    }`}
                                value={email}
                                onChange={(e) => setEmail(e.target.value)}
                                autoComplete="email"
                                maxLength={100}
                            />
                            {errors.email && (
                                <p className="auth-field__error">{errors.email}</p>
                            )}
                        </div>

                        {accountType === "Organizer" && (
                            <div className="auth-field">
                                <div className="auth-field__label-row">
                                    <label className="auth-field__label" htmlFor="signup-org">
                                        Organization Name
                                    </label>
                                    <span className="auth-field__hint">
                                        Required for Organizers
                                    </span>
                                </div>
                                <input
                                    id="signup-org"
                                    type="text"
                                    className={`auth-input ${errors.organizationName ? "auth-input--error" : ""
                                        }`}
                                    value={organizationName}
                                    onChange={(e) => setOrganizationName(e.target.value)}
                                    maxLength={100}
                                />
                                {errors.organizationName && (
                                    <p className="auth-field__error">
                                        {errors.organizationName}
                                    </p>
                                )}
                            </div>
                        )}

                        <PasswordField
                            id="signup-password"
                            label="Password"
                            value={password}
                            onChange={setPassword}
                            autoComplete="new-password"
                            error={errors.password}
                            showStrength
                        />

                        <PasswordField
                            id="signup-confirm-password"
                            label="Confirm Password"
                            value={confirmPassword}
                            onChange={setConfirmPassword}
                            autoComplete="new-password"
                            error={errors.confirmPassword}
                        />

                        <button
                            type="submit"
                            className="auth-submit-btn"
                            disabled={isSubmitting}
                        >
                            {isSubmitting
                                ? "Creating Account..."
                                : `Sign Up as ${accountType}`}
                        </button>
                    </form>

                    <div className="auth-card__footer">
                        Already have an account?{" "}
                        <Link to="/login" className="auth-link">
                            Log in
                        </Link>
                    </div>
                </div>
            </div>
        </div>
    );
}