import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  ChevronDown,
  LogOut,
  Menu,
  Moon,
  Search,
  Settings,
  Sun,
  User,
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
  onProfileClick?: () => void;
  onSettingsClick?: () => void;
  onSignOut?: () => void;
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
  onProfileClick,
  onSettingsClick,
  onSignOut,
  accountLabel = "Account",
  accountRole,
  actions,
}: HeaderProps) {
  const isDark = theme === "dark";
  const initials = getInitials(accountLabel);

  const [menuOpen, setMenuOpen] = useState(false);
  const accountRef = useRef<HTMLDivElement>(null);

  // Close the dropdown on outside click or Escape
  useEffect(() => {
    if (!menuOpen) return;

    const handleMouseDown = (e: MouseEvent) => {
      if (accountRef.current && !accountRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMenuOpen(false);
    };

    document.addEventListener("mousedown", handleMouseDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleMouseDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [menuOpen]);

  const choose = (action?: () => void) => () => {
    setMenuOpen(false);
    action?.();
  };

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

        <div className="header__account" ref={accountRef}>
          <button
            type="button"
            className="header__profile-btn"
            onClick={() => setMenuOpen((open) => !open)}
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            aria-label={`Account menu for ${accountLabel}`}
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
            <span
              className={`header__profile-chevron ${menuOpen ? "header__profile-chevron--open" : ""
                }`}
              aria-hidden="true"
            >
              <ChevronDown size={15} strokeWidth={2} />
            </span>
          </button>

          {menuOpen && (
            <div className="header__menu" role="menu" aria-label="Account">
              <div className="header__menu-head">
                <span className="header__avatar" aria-hidden="true">
                  {initials}
                </span>
                <span className="header__profile-info">
                  <span className="header__profile-label">{accountLabel}</span>
                  {accountRole ? (
                    <span className="header__profile-role">{accountRole}</span>
                  ) : null}
                </span>
              </div>

              <div className="header__menu-group">
                <button
                  type="button"
                  role="menuitem"
                  className="header__menu-item"
                  onClick={choose(onProfileClick)}
                >
                  <User size={17} strokeWidth={1.85} aria-hidden="true" />
                  Profile
                </button>
                <button
                  type="button"
                  role="menuitem"
                  className="header__menu-item"
                  onClick={choose(onSettingsClick)}
                >
                  <Settings size={17} strokeWidth={1.85} aria-hidden="true" />
                  Settings
                </button>
              </div>

              <div className="header__menu-group">
                <button
                  type="button"
                  role="menuitem"
                  className="header__menu-item header__menu-item--danger"
                  onClick={choose(onSignOut)}
                >
                  <LogOut size={17} strokeWidth={1.85} aria-hidden="true" />
                  Sign out
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}