import { useState, FormEvent } from "react";
import { Link, useNavigate } from "react-router";
import { PasswordField } from "../components/PasswordField";
import "../styles/auth.css";

type Step = "request-email" | "verify-code";

export default function ForgotPasswordPage() {
    const navigate = useNavigate();

    const [step, setStep] = useState<Step>("request-email");
    const [email, setEmail] = useState("");
    const [resetCode, setResetCode] = useState("");
    const [newPassword, setNewPassword] = useState("");
    const [confirmPassword, setConfirmPassword] = useState("");

    const [errorMessage, setErrorMessage] = useState<string | null>(null);
    const [infoMessage, setInfoMessage] = useState<string | null>(null);
    const [isSubmitting, setIsSubmitting] = useState(false);

    const handleSendEmail = async (e: FormEvent) => {
        e.preventDefault();
        setErrorMessage(null);
        setInfoMessage(null);

        const trimmedEmail = email.trim();
        if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
            setErrorMessage("Please enter a valid email address.");
            return;
        }

        setIsSubmitting(true);
        try {
            const response = await fetch("/api/auth/forgot-password", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ email: trimmedEmail }),
            });

            const data = await response.json();
            if (!response.ok) {
                throw new Error(data.message || "Unable to send reset email.");
            }

            setInfoMessage(
                `We sent a verification code to ${trimmedEmail}. Enter it below to set a new password.`
            );
            setStep("verify-code");
        } catch (err) {
            setErrorMessage(
                err instanceof Error ? err.message : "Failed to send reset email."
            );
        } finally {
            setIsSubmitting(false);
        }
    };

    const handleResetPassword = async (e: FormEvent) => {
        e.preventDefault();
        setErrorMessage(null);

        if (!resetCode.trim()) {
            setErrorMessage("Enter the verification code sent to your email.");
            return;
        }
        if (newPassword.length < 8) {
            setErrorMessage("New password must be at least 8 characters.");
            return;
        }
        if (newPassword !== confirmPassword) {
            setErrorMessage("Passwords do not match.");
            return;
        }

        setIsSubmitting(true);
        try {
            const response = await fetch("/api/auth/reset-password", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    email: email.trim(),
                    code: resetCode.trim(),
                    newPassword,
                }),
            });

            const data = await response.json();
            if (!response.ok) {
                throw new Error(data.message || "Invalid or expired verification code.");
            }

            navigate("/login", {
                state: {
                    registeredMessage:
                        "Password reset successfully. Sign in with your new password.",
                },
            });
        } catch (err) {
            setErrorMessage(
                err instanceof Error ? err.message : "Unable to reset password."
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
                    <h1 className="auth-card__title">
                        {step === "request-email" ? "Forgot Password" : "Verify Code"}
                    </h1>
                    <p className="auth-card__subtitle">
                        {step === "request-email"
                            ? "Enter your email to receive a password reset code"
                            : "Enter the verification code from your email and choose a new password"}
                    </p>
                </div>

                {errorMessage && (
                    <div className="auth-alert auth-alert--error" role="alert">
                        {errorMessage}
                    </div>
                )}

                {infoMessage && (
                    <div className="auth-alert auth-alert--success" role="status">
                        {infoMessage}
                    </div>
                )}

                {step === "request-email" ? (
                    <form className="auth-form" onSubmit={handleSendEmail} noValidate>
                        <div className="auth-field">
                            <label className="auth-field__label" htmlFor="reset-email">
                                Email Address
                            </label>
                            <input
                                id="reset-email"
                                type="email"
                                className="auth-input"
                                value={email}
                                onChange={(e) => setEmail(e.target.value)}
                                autoComplete="email"
                            />
                        </div>

                        <button
                            type="submit"
                            className="auth-submit-btn"
                            disabled={isSubmitting}
                        >
                            {isSubmitting ? "Sending Code..." : "Send Reset Code"}
                        </button>
                    </form>
                ) : (
                    <form className="auth-form" onSubmit={handleResetPassword} noValidate>
                        <div className="auth-field">
                            <div className="auth-field__label-row">
                                <label className="auth-field__label" htmlFor="reset-code">
                                    Verification Code
                                </label>
                                <button
                                    type="button"
                                    className="auth-text-btn"
                                    onClick={() => {
                                        setStep("request-email");
                                        setInfoMessage(null);
                                        setErrorMessage(null);
                                    }}
                                >
                                    Change email
                                </button>
                            </div>
                            <input
                                id="reset-code"
                                type="text"
                                className="auth-input auth-input--code"
                                value={resetCode}
                                onChange={(e) => setResetCode(e.target.value)}
                                maxLength={10}
                            />
                        </div>

                        <PasswordField
                            id="reset-new-password"
                            label="New Password"
                            value={newPassword}
                            onChange={setNewPassword}
                            autoComplete="new-password"
                            showStrength
                        />

                        <PasswordField
                            id="reset-confirm-password"
                            label="Confirm New Password"
                            value={confirmPassword}
                            onChange={setConfirmPassword}
                            autoComplete="new-password"
                        />

                        <button
                            type="submit"
                            className="auth-submit-btn"
                            disabled={isSubmitting}
                        >
                            {isSubmitting ? "Resetting Password..." : "Reset Password"}
                        </button>
                    </form>
                )}

                <div className="auth-card__footer">
                    Remember your password?{" "}
                    <Link to="/login" className="auth-link">
                        Log in
                    </Link>
                </div>
            </div>
        </div>
    );
}