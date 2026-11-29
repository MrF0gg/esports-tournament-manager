import { useEffect, useState, type ReactNode } from "react";
import { Header, type HeaderProps, type ThemeMode } from "./Header";
import {
  Sidebar,
  type SidebarNavItem,
  type SidebarSection,
} from "./Sidebar";

const THEME_STORAGE_KEY = "esports-arena-theme";

function getInitialTheme(): ThemeMode {
  if (typeof window === "undefined") return "light";
  const stored = window.localStorage.getItem(THEME_STORAGE_KEY);
  return stored === "dark" ? "dark" : "light";
}

export interface AppLayoutProps {
  children?: ReactNode;
  title?: string;
  subtitle?: string;
  sections?: SidebarSection[];
  activeItemId?: string;
  onSelectItem?: (item: SidebarNavItem) => void;
  headerProps?: Omit<
    HeaderProps,
    "title" | "subtitle" | "onOpenMobileMenu" | "theme" | "onToggleTheme"
  >;
}

export function AppLayout({
  children,
  title,
  subtitle,
  sections,
  activeItemId,
  onSelectItem,
  headerProps,
}: AppLayoutProps) {
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [theme, setTheme] = useState<ThemeMode>(getInitialTheme);

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    window.localStorage.setItem(THEME_STORAGE_KEY, theme);
  }, [theme]);

  useEffect(() => {
    if (!mobileMenuOpen) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setMobileMenuOpen(false);
      }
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
        sections={sections}
        activeItemId={activeItemId}
        onSelectItem={onSelectItem}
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
          {...headerProps}
        />

        <main className="app-content">
          {children ?? <div className="app-content-slot" />}
        </main>
      </div>
    </div>
  );
}
