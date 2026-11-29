import type { ReactNode } from "react";
import {
  Bell,
  ChevronDown,
  Menu,
  Moon,
  Search,
  Sun,
} from "lucide-react";

export type ThemeMode = "light" | "dark";

export interface HeaderProps {
  title?: string;
  subtitle?: string;
  searchPlaceholder?: string;
  searchValue?: string;
  onSearchChange?: (value: string) => void;
  onOpenMobileMenu?: () => void;
  theme?: ThemeMode;
  onToggleTheme?: () => void;
  onNotificationsClick?: () => void;
  onAccountClick?: () => void;
  accountLabel?: string;
  accountRole?: string;
  actions?: ReactNode;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/[\s_]+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

export function Header({
  title = "Dashboard",
  subtitle,
  searchPlaceholder = "Search...",
  searchValue,
  onSearchChange,
  onOpenMobileMenu,
  theme = "light",
  onToggleTheme,
  onNotificationsClick,
  onAccountClick,
  accountLabel = "Account",
  accountRole,
  actions,
}: HeaderProps) {
  const isDark = theme === "dark";
  const initials = getInitials(accountLabel);

  return (
    <header className="header">
      <div className="header__left">
        <button
          type="button"
          className="header__menu-btn"
          onClick={onOpenMobileMenu}
          aria-label="Open navigation menu"
        >
          <Menu size={18} strokeWidth={2} aria-hidden="true" />
        </button>

        <div className="header__title-group">
          <h1 className="header__title">{title}</h1>
          {subtitle ? <p className="header__subtitle">{subtitle}</p> : null}
        </div>
      </div>

      <div className="header__right">
        <label className="header__search" aria-label="Search">
          <span className="header__search-icon" aria-hidden="true">
            <Search size={16} strokeWidth={2} />
          </span>
          <input
            type="search"
            className="header__search-input"
            placeholder={searchPlaceholder}
            value={searchValue}
            onChange={(e) => onSearchChange?.(e.target.value)}
          />
          <kbd className="header__search-kbd">Ctrl K</kbd>
        </label>

        {actions}

        <button
          type="button"
          className="header__icon-btn"
          onClick={onToggleTheme}
          aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
          title={isDark ? "Switch to light mode" : "Switch to dark mode"}
          aria-pressed={isDark}
        >
          {isDark ? (
            <Sun size={18} strokeWidth={1.85} aria-hidden="true" />
          ) : (
            <Moon size={18} strokeWidth={1.85} aria-hidden="true" />
          )}
        </button>

        <button
          type="button"
          className="header__icon-btn"
          onClick={onNotificationsClick}
          aria-label="Notifications"
          title="Notifications"
        >
          <Bell size={18} strokeWidth={1.85} aria-hidden="true" />
        </button>

        <button
          type="button"
          className="header__profile-btn"
          onClick={onAccountClick}
          aria-label={accountLabel}
        >
          <span className="header__avatar" aria-hidden="true">
            {initials}
          </span>
          <span className="header__profile-info">
            <span className="header__profile-label">{accountLabel}</span>
            {accountRole ? (
              <span className="header__profile-role">{accountRole}</span>
            ) : null}
          </span>
          <span className="header__profile-chevron" aria-hidden="true">
            <ChevronDown size={15} strokeWidth={2} />
          </span>
        </button>
      </div>
    </header>
  );
}