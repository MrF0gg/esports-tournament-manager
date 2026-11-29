import { useState, FormEvent } from "react";
import { useNavigate } from "react-router";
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

    const handleSubmit = async (e: FormEvent) => {
        e.preventDefault();
        setServerError(null);
        setSuccessMessage(null);

        if (!validate()) return;

        setIsSubmitting(true);
        try {
            const token = localStorage.getItem("token");
            const response = await fetch("/api/auth/change-password", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    ...(token ? { Authorization: `Bearer ${token}` } : {}),
                },
                body: JSON.stringify({
                    currentPassword,
                    newPassword,
                }),
            });

            const data = await response.json();
            if (!response.ok) {
                throw new Error(data.message || "Failed to update password.");
            }

            setSuccessMessage("Your password has been updated.");
            setCurrentPassword("");
            setNewPassword("");
            setConfirmPassword("");
            setErrors({});
        } catch (err) {
            setServerError(
                err instanceof Error ? err.message : "Something went wrong."
            );
        } finally {
            setIsSubmitting(false);
        }
    };

    return (
        <div className={`auth-page ${embedded ? "auth-page--embedded" : ""}`}>
            <div className="auth-card">
                <div className="auth-card__header">
                    <div className="auth-card__logo">ET</div>
                    <h1 className="auth-card__title">Change Password</h1>
                    <p className="auth-card__subtitle">
                        Update the password associated with your account
                    </p>
                </div>

                <form className="auth-form" onSubmit={handleSubmit} noValidate>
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
                        label="Current Password"
                        value={currentPassword}
                        onChange={setCurrentPassword}
                        autoComplete="current-password"
                        error={errors.currentPassword}
                    />

                    <PasswordField
                        id="new-password"
                        label="New Password"
                        value={newPassword}
                        onChange={setNewPassword}
                        autoComplete="new-password"
                        error={errors.newPassword}
                        showStrength
                    />

                    <PasswordField
                        id="confirm-new-password"
                        label="Confirm New Password"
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
                        {isSubmitting ? "Updating Password..." : "Update Password"}
                    </button>

                    <button
                        type="button"
                        className="auth-secondary-btn"
                        onClick={() => navigate(-1)}
                    >
                        Cancel
                    </button>
                </form>
            </div>
        </div>
    );
}