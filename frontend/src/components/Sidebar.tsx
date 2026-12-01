import type { ComponentType, ReactNode } from "react";
import {
  Award,
  Ban,
  BarChart3,
  Clipboard,
  Flag,
  Gamepad2,
  LayoutDashboard,
  LogOut,
  MapPin,
  Minus,
  PanelLeftClose,
  PanelLeftOpen,
  Shield,
  Swords,
  Trophy,
  UserCheck,
  Users,
  X,
} from "lucide-react";

export type UserRole = "Player" | "Member" | "Leader" | "Organizer" | "Admin";

export interface SidebarNavItem {
  id: string;
  label: string;
  path: string;
  icon: ReactNode;
  roles?: UserRole[];
}

export interface SidebarSection {
  id: string;
  label: string;
  items: SidebarNavItem[];
}

export interface SidebarProps {
  sections?: SidebarSection[];
  activeItemId?: string;
  onSelectItem?: (item: SidebarNavItem) => void;
  onSignOut?: () => void;
  collapsed?: boolean;
  onToggleCollapse?: () => void;
  mobileOpen?: boolean;
  onCloseMobile?: () => void;
}

const NAV_ICON_SIZE = 18;
const NAV_ICON_STROKE = 1.85;

type IconComponent = ComponentType<{
  size?: number;
  strokeWidth?: number;
  "aria-hidden"?: boolean | "true" | "false";
}>;

const navIcon = (Icon: IconComponent) => (
  <Icon size={NAV_ICON_SIZE} strokeWidth={NAV_ICON_STROKE} aria-hidden="true" />
);

export const DEFAULT_SIDEBAR_SECTIONS: SidebarSection[] = [
  {
    id: "general",
    label: "General",
    items: [
      {
        id: "dashboard",
        label: "Dashboard",
        path: "/dashboard",
        roles: ["Player", "Member", "Leader", "Organizer", "Admin"],
        icon: navIcon(LayoutDashboard),
      },
      {
        id: "tournaments",
        label: "Tournaments",
        path: "/tournaments",
        roles: ["Player", "Member", "Leader", "Organizer"],
        icon: navIcon(Trophy),
      },
      {
        id: "matches",
        label: "Matches",
        path: "/matches",
        roles: ["Player", "Member", "Leader", "Organizer"],
        icon: navIcon(Swords),
      },
    ],
  },
  {
    id: "competitors",
    label: "Competitors",
    items: [
      {
        id: "teams",
        label: "Teams",
        path: "/teams",
        roles: ["Player", "Member", "Leader"],
        icon: navIcon(Users),
      },
      {
        id: "alliances",
        label: "Alliances",
        path: "/alliances",
        roles: ["Leader"],
        icon: navIcon(Shield),
      },
      {
        id: "players",
        label: "Players & Rankings",
        path: "/players",
        roles: ["Player", "Member", "Leader"],
        icon: navIcon(BarChart3),
      },
    ],
  },
  {
    id: "operations",
    label: "Operations",
    items: [
      {
        id: "games",
        label: "Games",
        path: "/games",
        roles: ["Organizer", "Admin"],
        icon: navIcon(Gamepad2),
      },
      {
        id: "venues",
        label: "Venues",
        path: "/venues",
        roles: ["Organizer", "Admin"],
        icon: navIcon(MapPin),
      },
      {
        id: "referees",
        label: "Referees",
        path: "/referees",
        roles: ["Organizer"],
        icon: navIcon(UserCheck),
      },
      {
        id: "sponsors",
        label: "Sponsors & Prizes",
        path: "/sponsors",
        roles: ["Organizer", "Admin"],
        icon: navIcon(Award),
      },
    ],
  },
  {
    id: "governance",
    label: "Governance",
    items: [
      {
        id: "disputes",
        label: "Disputes",
        path: "/disputes",
        roles: ["Leader", "Organizer"],
        icon: navIcon(Flag),
      },
      {
        id: "moderation",
        label: "Moderation & Bans",
        path: "/moderation",
        roles: ["Admin"],
        icon: navIcon(Ban),
      },
      {
        id: "reports",
        label: "Reports",
        path: "/reports",
        roles: ["Admin"],
        icon: navIcon(Clipboard),
      },
    ],
  },
];

export function getSidebarSectionsByRole(
  role?: UserRole,
  sections: SidebarSection[] = DEFAULT_SIDEBAR_SECTIONS
): SidebarSection[] {
  if (!role) return sections;

  return sections
    .map((section) => ({
      ...section,
      items: section.items.filter(
        (item) => !item.roles || item.roles.includes(role)
      ),
    }))
    .filter((section) => section.items.length > 0);
}

export function Sidebar({
  sections = DEFAULT_SIDEBAR_SECTIONS,
  activeItemId = "dashboard",
  onSelectItem,
  onSignOut,
  collapsed = false,
  onToggleCollapse,
  mobileOpen = false,
  onCloseMobile,
}: SidebarProps) {
  const handleItemClick = (item: SidebarNavItem) => {
    onSelectItem?.(item);
    onCloseMobile?.();
  };

  const handleSignOut = () => {
    onCloseMobile?.();
    onSignOut?.();
  };

  return (
    <>
      <div
        className={`sidebar-backdrop ${mobileOpen ? "sidebar-backdrop--visible" : ""}`}
        onClick={onCloseMobile}
        aria-hidden="true"
      />

      <aside
        className={[
          "sidebar",
          collapsed ? "sidebar--collapsed" : "",
          mobileOpen ? "sidebar--mobile-open" : "",
        ]
          .filter(Boolean)
          .join(" ")}
        aria-label="Primary Sidebar"
      >
        {/* Brand Header */}
        <div className="sidebar__brand">
          <a
            href="#top"
            className="sidebar__brand-link"
            onClick={(e) => {
              e.preventDefault();
              const first = sections[0]?.items[0];
              if (first) handleItemClick(first);
            }}
          >
            <div className="sidebar__logo">
              <img
                src="/public/images/logo.png"
                alt="Esports Arena"
                className="sidebar__logo-img"
              />
            </div>
            <div className="sidebar__brand-text">
              <span className="sidebar__brand-title">Esports Arena</span>
              <span className="sidebar__brand-subtitle">Tournament Manager</span>
            </div>
          </a>

          <button
            type="button"
            className="sidebar__close-mobile"
            onClick={onCloseMobile}
            aria-label="Close navigation menu"
          >
            <X size={18} strokeWidth={2} aria-hidden="true" />
          </button>
        </div>

        {/* Navigation Sections */}
        <nav className="sidebar__nav" aria-label="Main Navigation">
          {sections.map((section) => (
            <div key={section.id} className="sidebar__section">
              <span className="sidebar__section-label">{section.label}</span>
              {section.items.map((item) => {
                const isActive = activeItemId === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    className={`sidebar__item ${isActive ? "sidebar__item--active" : ""}`}
                    onClick={() => handleItemClick(item)}
                    aria-current={isActive ? "page" : undefined}
                    title={collapsed ? item.label : undefined}
                  >
                    <span className="sidebar__item-icon">{item.icon}</span>
                    <span className="sidebar__item-label">{item.label}</span>
                  </button>
                );
              })}
            </div>
          ))}
        </nav>

        {/* Footer Controls */}
        <div className="sidebar__footer">
          <button
            type="button"
            className="sidebar__item sidebar__item--danger"
            onClick={handleSignOut}
            title={collapsed ? "Sign out" : undefined}
          >
            <span className="sidebar__item-icon">{navIcon(LogOut)}</span>
            <span className="sidebar__item-label">Sign out</span>
          </button>

          <button
            type="button"
            className="sidebar__collapse-btn"
            onClick={onToggleCollapse}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            aria-expanded={!collapsed}
          >
            <span className="sidebar__item-icon">
              {collapsed ? navIcon(PanelLeftOpen) : navIcon(PanelLeftClose)}
            </span>
            <span className="sidebar__collapse-text">Collapse sidebar</span>
          </button>
        </div>
      </aside>
    </>
  );
}