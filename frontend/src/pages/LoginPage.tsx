import { useState, FormEvent } from "react";
import { Link, useLocation, useNavigate } from "react-router";
import { PasswordField } from "../components/PasswordField";
import "../styles/auth.css";

interface LocationState {
    registeredMessage?: string;
}

export default function LoginPage() {
    const navigate = useNavigate();
    const location = useLocation();
    const state = (location.state as LocationState) || {};

    const [identifier, setIdentifier] = useState("");
    const [password, setPassword] = useState("");
    const [errorMessage, setErrorMessage] = useState<string | null>(null);
    const [isSubmitting, setIsSubmitting] = useState(false);

    const handleSubmit = async (e: FormEvent) => {
        e.preventDefault();
        setErrorMessage(null);

        if (!identifier.trim() || !password) {
            setErrorMessage("Please enter your username or email and password.");
            return;
        }

        setIsSubmitting(true);
        try {
            const response = await fetch("/api/auth/login", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    identifier: identifier.trim(), // Backend checks Users.Username OR Users.Email
                    password,
                }),
            });

            const data = await response.json();

            if (!response.ok) {
                throw new Error(data.message || "Invalid credentials.");
            }

            if (data.token) {
                localStorage.setItem("token", data.token);
            }

            navigate("/dashboard");
        } catch (err) {
            setErrorMessage(
                err instanceof Error ? err.message : "Unable to sign in."
            );
        } finally {
            setIsSubmitting(false);
        }
    };

    return (
        <div className="auth-page">
            <div className="auth-card">
                <div className="auth-card__header">
                    <div className="auth-card__logo">ET</div>
                    <h1 className="auth-card__title">Welcome Back</h1>
                    <p className="auth-card__subtitle">
                        Sign in to E-Sports Tournament Manager
                    </p>
                </div>

                <form className="auth-form" onSubmit={handleSubmit} noValidate>
                    {state.registeredMessage && !errorMessage && (
                        <div className="auth-alert auth-alert--success" role="status">
                            {state.registeredMessage}
                        </div>
                    )}

                    {errorMessage && (
                        <div className="auth-alert auth-alert--error" role="alert">
                            {errorMessage}
                        </div>
                    )}

                    <div className="auth-field">
                        <label className="auth-field__label" htmlFor="login-identifier">
                            Username or Email
                        </label>
                        <input
                            id="login-identifier"
                            type="text"
                            className="auth-input"
                            value={identifier}
                            onChange={(e) => setIdentifier(e.target.value)}
                            autoComplete="username"
                        />
                    </div>

                    <PasswordField
                        id="login-password"
                        label="Password"
                        value={password}
                        onChange={setPassword}
                        autoComplete="current-password"
                    />

                    <button
                        type="submit"
                        className="auth-submit-btn"
                        disabled={isSubmitting}
                    >
                        {isSubmitting ? "Signing In..." : "Log In"}
                    </button>
                </form>

                <div className="auth-card__footer">
                    New to the platform?{" "}
                    <Link to="/signup" className="auth-link">
                        Create an account
                    </Link>
                </div>
            </div>
        </div>
    );
}