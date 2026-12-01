import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router";
import { Check, Circle, ShieldCheck } from "lucide-react";
import { PasswordField } from "../components/PasswordField";
import "../styles/auth.css";

interface ChangePasswordPageProps {
    embedded?: boolean;
}

interface FieldErrors {
    currentPassword?: string;
    newPassword?: string;
    confirmPassword?: string;
}

const REQUIREMENTS: {
    id: string;
    label: string;
    test: (next: string, current: string) => boolean;
}[] = [
        { id: "length", label: "At least 8 characters", test: (n) => n.length >= 8 },
        { id: "case", label: "Uppercase and lowercase letters", test: (n) => /[A-Z]/.test(n) && /[a-z]/.test(n) },
        { id: "number", label: "At least one number", test: (n) => /\d/.test(n) },
        { id: "symbol", label: "At least one symbol", test: (n) => /[^A-Za-z0-9]/.test(n) },
        { id: "different", label: "Different from current password", test: (n, c) => n.length > 0 && n !== c },
    ];

export default function ChangePasswordPage({
    embedded = true,
}: ChangePasswordPageProps) {
    const navigate = useNavigate();

    const [currentPassword, setCurrentPassword] = useState("");
    const [newPassword, setNewPassword] = useState("");
    const [confirmPassword, setConfirmPassword] = useState("");

    const [errors, setErrors] = useState<FieldErrors>({});
    const [serverError, setServerError] = useState<string | null>(null);
    const [successMessage, setSuccessMessage] = useState<string | null>(null);
    const [isSubmitting, setIsSubmitting] = useState(false);

    const passwordsMatch = confirmPassword.length > 0 && confirmPassword === newPassword;

    const validate = (): boolean => {
        const nextErrors: FieldErrors = {};

        if (!currentPassword) {
            nextErrors.currentPassword = "Enter your current password.";
        }

        if (newPassword.length < 8) {
            nextErrors.newPassword = "New password must be at least 8 characters.";
        } else if (newPassword === currentPassword) {
            nextErrors.newPassword =
                "New password must be different from your current password.";
        }

        if (confirmPassword !== newPassword) {
            nextErrors.confirmPassword = "New passwords do not match.";
        }

        setErrors(nextErrors);
        return Object.keys(nextErrors).length === 0;
    };

    const resetForm = () => {
        setCurrentPassword("");
        setNewPassword("");
        setConfirmPassword("");
        setErrors({});
        setServerError(null);
    };

    const handleSubmit = async (e: FormEvent) => {
        e.preventDefault();
        setServerError(null);
        setSuccessMessage(null);

        if (!validate()) return;

        setIsSubmitting(true);
        try {
            const token =
                localStorage.getItem("token") ?? sessionStorage.getItem("token");
            const response = await fetch("/api/auth/change-password", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    ...(token ? { Authorization: `Bearer ${token}` } : {}),
                },
                body: JSON.stringify({ currentPassword, newPassword }),
            });

            const data = await response.json();
            if (!response.ok) {
                throw new Error(data.message || "Failed to update password.");
            }

            resetForm();
            setSuccessMessage("Your password has been updated.");
        } catch (err) {
            setServerError(
                err instanceof Error ? err.message : "Something went wrong."
            );
        } finally {
            setIsSubmitting(false);
        }
    };

    const form = (
        <form className="cp-layout" onSubmit={handleSubmit} noValidate>
            <div className="cp-fields">
                {serverError && (
                    <div className="auth-alert auth-alert--error" role="alert">
                        {serverError}
                    </div>
                )}

                {successMessage && (
                    <div className="auth-alert auth-alert--success" role="status">
                        {successMessage}
                    </div>
                )}

                <PasswordField
                    id="current-password"
                    label="Current password"
                    value={currentPassword}
                    onChange={setCurrentPassword}
                    autoComplete="current-password"
                    error={errors.currentPassword}
                />

                <div className="cp-divider" />

                <PasswordField
                    id="new-password"
                    label="New password"
                    value={newPassword}
                    onChange={setNewPassword}
                    autoComplete="new-password"
                    error={errors.newPassword}
                    showStrength
                    hideStrengthHint
                />

                <PasswordField
                    id="confirm-new-password"
                    label="Confirm new password"
                    value={confirmPassword}
                    onChange={setConfirmPassword}
                    autoComplete="new-password"
                    error={errors.confirmPassword}
                />

                <div className="cp-actions">
                    <button
                        type="button"
                        className="auth-secondary-btn cp-actions__secondary"
                        onClick={embedded ? resetForm : () => navigate(-1)}
                    >
                        {embedded ? "Clear" : "Cancel"}
                    </button>
                    <button
                        type="submit"
                        className="auth-submit-btn cp-actions__primary"
                        disabled={isSubmitting}
                    >
                        {isSubmitting ? "Updating..." : "Update password"}
                    </button>
                </div>
            </div>

            <aside className="cp-requirements" aria-label="Password requirements">
                <div className="cp-requirements__head">
                    <ShieldCheck size={18} strokeWidth={1.85} aria-hidden="true" />
                    <h4>Password requirements</h4>
                </div>

                <ul className="cp-requirements__list">
                    {REQUIREMENTS.map((req) => {
                        const met = req.test(newPassword, currentPassword);
                        return (
                            <li
                                key={req.id}
                                className={`cp-req ${met ? "cp-req--met" : ""}`}
                            >
                                <span className="cp-req__icon" aria-hidden="true">
                                    {met ? (
                                        <Check size={12} strokeWidth={3} />
                                    ) : (
                                        <Circle size={8} strokeWidth={3} />
                                    )}
                                </span>
                                <span>
                                    {req.label}
                                    <span className="sr-only">{met ? " (met)" : " (not met)"}</span>
                                </span>
                            </li>
                        );
                    })}
                    <li className={`cp-req ${passwordsMatch ? "cp-req--met" : ""}`}>
                        <span className="cp-req__icon" aria-hidden="true">
                            {passwordsMatch ? (
                                <Check size={12} strokeWidth={3} />
                            ) : (
                                <Circle size={8} strokeWidth={3} />
                            )}
                        </span>
                        <span>
                            Both passwords match
                            <span className="sr-only">{passwordsMatch ? " (met)" : " (not met)"}</span>
                        </span>
                    </li>
                </ul>

                <p className="cp-requirements__note">
                    Tip: a passphrase of several unrelated words is easy to remember and hard to guess.
                </p>
            </aside>
        </form>
    );

    if (embedded) {
        return <div className="cp-embedded">{form}</div>;
    }

    return (
        <div className="auth-page">
            <div className="auth-card cp-card">
                <div className="auth-card__header">
                    <h1 className="auth-card__title">Change password</h1>
                    <p className="auth-card__subtitle">
                        Choose a strong password you don't use anywhere else.
                    </p>
                </div>
                {form}
            </div>
        </div>
    );
}