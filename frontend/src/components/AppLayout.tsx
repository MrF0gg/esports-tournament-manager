import { useEffect, useState, type ReactNode } from "react";
import { Header, type HeaderProps, type ThemeMode } from "./Header";
import {
  Sidebar,
  getSidebarSectionsByRole,
  type SidebarNavItem,
  type SidebarSection,
  type UserRole,
} from "./Sidebar";

const THEME_STORAGE_KEY = "esports-arena-theme";

/** The user's last choice; on a first visit, the computer's light/dark setting. */
function getInitialTheme(): ThemeMode {
  if (typeof window === "undefined") return "dark";
  const stored = window.localStorage.getItem(THEME_STORAGE_KEY);
  if (stored === "dark" || stored === "light") return stored;
  return window.matchMedia?.("(prefers-color-scheme: light)").matches ? "light" : "dark";
}

export interface AppLayoutProps {
  children?: ReactNode;
  title?: string;
  subtitle?: string;
  userRole?: UserRole;
  sections?: SidebarSection[];
  activeItemId?: string;
  onSelectItem?: (item: SidebarNavItem) => void;
  onSignOut?: () => void;
  headerProps?: Omit<
    HeaderProps,
    "title" | "subtitle" | "onOpenMobileMenu" | "theme" | "onToggleTheme" | "onSignOut"
  >;
}

export function AppLayout({
  children,
  title,
  subtitle,
  userRole,
  sections,
  activeItemId,
  onSelectItem,
  onSignOut,
  headerProps,
}: AppLayoutProps) {
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [theme, setTheme] = useState<ThemeMode>(getInitialTheme);

  const visibleSections = sections ?? getSidebarSectionsByRole(userRole);

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    window.localStorage.setItem(THEME_STORAGE_KEY, theme);
  }, [theme]);

  useEffect(() => {
    if (!mobileMenuOpen) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMobileMenuOpen(false);
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [mobileMenuOpen]);

  return (
    <div
      className={`app-shell ${sidebarCollapsed ? "app-shell--collapsed" : ""}`}
      data-theme={theme}
    >
      <Sidebar
        sections={visibleSections}
        activeItemId={activeItemId}
        onSelectItem={onSelectItem}
        onSignOut={onSignOut}
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed((prev) => !prev)}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div className="app-main-wrapper">
        <Header
          title={title}
          subtitle={subtitle}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
          theme={theme}
          onToggleTheme={() =>
            setTheme((prev) => (prev === "light" ? "dark" : "light"))
          }
          onSignOut={onSignOut}
          accountRole={userRole}
          {...headerProps}
        />

        <main className="app-content">
          {children ?? <div className="app-content-slot" />}
        </main>
      </div>
    </div>
  );
}