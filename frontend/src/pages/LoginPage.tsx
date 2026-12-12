import { useState, FormEvent } from "react";
import { Link, useLocation, useNavigate } from "react-router";
import { PasswordField } from "../components/PasswordField";
import "../styles/auth.css";
import { api, loadUiRole, saveSession } from "../lib/apiClient";

interface LocationState {
  registeredMessage?: string;
  from?: { pathname: string };
}
export default function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const state = (location.state as LocationState) || {};

  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [rememberMe, setRememberMe] = useState(false);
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
      const s = await api.post("/auth/login", {
        username: identifier.trim(),
        password,
      });
      saveSession(
        s.token,
        { username: s.username, role: "Player" },
        rememberMe,
      ); // token first, /me needs it
      const role = await loadUiRole();
      saveSession(s.token, { username: s.username, role }, rememberMe);
      // full reload so ShellLayout reads the new user
      window.location.href = state.from?.pathname || "/dashboard";
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Unable to sign in.",
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="auth-split-layout">
      <div className="auth-split-layout__media">
        <img
          src="/images/arena-finals.webp"
          alt="A packed esports arena cheering a championship win"
          className="auth-split-layout__image"
        />
        <div className="auth-split-layout__overlay">
          <span className="auth-badge">Tournament HQ</span>
          <h2 className="auth-split-layout__headline">
            Compete, organize, and run live brackets.
          </h2>
          <p className="auth-split-layout__caption">
            Sign in to manage rosters, tournament schedules, and match results.
          </p>
        </div>
      </div>

      <div className="auth-split-layout__content">
        <div className="auth-card">
          <div className="auth-card__header">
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
                Username or email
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

            <div className="auth-options-row">
              <label className="auth-checkbox">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                />
                <span>Remember me</span>
              </label>
            </div>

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
    </div>
  );
}
