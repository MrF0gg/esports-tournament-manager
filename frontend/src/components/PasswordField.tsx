import { useState } from "react";

interface PasswordFieldProps {
    id: string;
    label: string;
    value: string;
    onChange: (value: string) => void;
    placeholder?: string;
    autoComplete?: string;
    error?: string;
    showStrength?: boolean;
    rightLabelSlot?: React.ReactNode;
}

function getPasswordStrength(password: string): {
    score: number;
    label: string;
    level: "weak" | "fair" | "good" | "strong";
} {
    let score = 0;
    if (password.length >= 8) score++;
    if (/[A-Z]/.test(password) && /[a-z]/.test(password)) score++;
    if (/\d/.test(password)) score++;
    if (/[^A-Za-z0-9]/.test(password)) score++;

    if (score <= 1) return { score: 1, label: "Weak", level: "weak" };
    if (score === 2) return { score: 2, label: "Fair", level: "fair" };
    if (score === 3) return { score: 3, label: "Good", level: "good" };
    return { score: 4, label: "Strong", level: "strong" };
}

export function PasswordField({
    id,
    label,
    value,
    onChange,
    placeholder = "",
    autoComplete,
    error,
    showStrength = false,
    rightLabelSlot,
}: PasswordFieldProps) {
    const strength = getPasswordStrength(value);

    return (
        <div className="auth-field">
            <div className="auth-field__label-row">
                <label className="auth-field__label" htmlFor={id}>
                    {label}
                </label>
                {rightLabelSlot}
            </div>

            <input
                id={id}
                type="password"
                className={`auth-input ${error ? "auth-input--error" : ""}`}
                value={value}
                onChange={(e) => onChange(e.target.value)}
                placeholder={placeholder}
                autoComplete={autoComplete}
            />

            {showStrength && value.length > 0 && (
                <div className="auth-strength">
                    <div className="auth-strength__bars">
                        {[1, 2, 3, 4].map((step) => (
                            <span
                                key={step}
                                className={`auth-strength__bar ${step <= strength.score
                                        ? `auth-strength__bar--${strength.level}`
                                        : ""
                                    }`}
                            />
                        ))}
                    </div>
                    <span className="auth-strength__text">
                        Strength: {strength.label} (use 8+ chars, uppercase, number & symbol)
                    </span>
                </div>
            )}

            {error && <p className="auth-field__error">{error}</p>}
        </div>
    );
}