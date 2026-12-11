import {
  createBrowserRouter,
  Navigate,
  Outlet,
  useLocation,
  useNavigate,
  useSearchParams,
} from "react-router";
import { useEffect, useState } from "react";
import { AppLayout } from "../components/AppLayout";
import {
  DEFAULT_SIDEBAR_SECTIONS,
  type SidebarNavItem,
  type UserRole,
} from "../components/Sidebar";
import { RoleGuard, type AuthUser } from "../components/RoleGuard";
import LoginPage from "../pages/LoginPage";
import SignUpPage from "../pages/SignupPage";
import ChangePasswordPage from "../pages/ChangePassword";
import SettingsPage from "../pages/SettingsPage";
import ProfilePage from "../pages/ProfilePage";
import TournamentsPage from "../pages/TournamentPage";
import TournamentDetailPage from "../pages/TournamentDetailPage";
import DashboardPage from "../pages/DashboardPage";
import MatchesPage from "../pages/MatchesPage";
import MatchDetailPage from "../pages/MatchDetailPage";
import TeamsPage from "../pages/TeamsPage";
import PlayersPage from "../pages/PlayersPage";
import AlliancesPage from "../pages/AlliancesPage";
import DisputesPage from "../pages/DisputesPage";
import ModerationPage from "../pages/ModerationPage";
import ReportsPage from "../pages/ReportsPage";
import { GamesPage, RefereesPage, SponsorsPage, VenuesPage } from "../pages/CatalogPages";
import { AllianceDetailPage, PlayerDetailPage, TeamDetailPage } from "../pages/ProfilesPages";

const ALL_ROLES: UserRole[] = [
  "Player",
  "Member",
  "Leader",
  "Organizer",
  "Admin",
];

/** Pages that live in the header menu, not in the sidebar. */
const ACCOUNT_PAGE_TITLES: Record<string, string> = {
  "/profile": "My Profile",
  "/settings": "Settings",
  "/change-password": "Change Password",
};

function getRoleFromUrl(search: string): UserRole | null {
  if (!import.meta.env.DEV) return null;
  // "devRole", not "role": pages use ?role= as a table filter (Moderation's role filter)
  const param = new URLSearchParams(search).get("devRole");
  if (!param) return null;
  return (
    ALL_ROLES.find((r) => r.toLowerCase() === param.trim().toLowerCase()) ??
    null
  );
}

function getStoredUser(): AuthUser | null {
  const raw = localStorage.getItem("user") ?? sessionStorage.getItem("user");
  if (!raw) return null;
  try {
    return JSON.parse(raw) as AuthUser;
  } catch {
    return null;
  }
}

function getActiveItemIdFromPath(pathname: string): string {
  // Account pages are not sidebar items, so nothing is highlighted there.
  if (pathname in ACCOUNT_PAGE_TITLES) return "";
  for (const section of DEFAULT_SIDEBAR_SECTIONS) {
    const match = section.items.find((item) => item.path === pathname);
    if (match) return match.id;
  }
  // detail pages highlight the list they belong to, e.g. /tournaments/3 -> Tournaments
  for (const section of DEFAULT_SIDEBAR_SECTIONS) {
    const match = section.items.find((item) => pathname.startsWith(`${item.path}/`));
    if (match) return match.id;
  }
  return "dashboard";
}

function ShellLayout() {
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();

  const [currentUser, setCurrentUser] = useState<AuthUser | null>(() => {
    const urlRole = getRoleFromUrl(window.location.search);
    if (urlRole) {
      const devUser: AuthUser = { username: `Test_${urlRole}`, role: urlRole };
      localStorage.setItem("user", JSON.stringify(devUser));
      return devUser;
    }
    return getStoredUser();
  });

  useEffect(() => {
    const urlRole = getRoleFromUrl(searchParams.toString());
    if (urlRole && currentUser?.role !== urlRole) {
      const devUser: AuthUser = { username: `Test_${urlRole}`, role: urlRole };
      localStorage.setItem("user", JSON.stringify(devUser));
      setCurrentUser(devUser);
    }
  }, [searchParams, currentUser?.role]);

  // the role changes when the user creates, joins or leaves a team (see refreshStoredUser)
  useEffect(() => {
    const update = () => setCurrentUser(getStoredUser());
    window.addEventListener("auth-user-changed", update);
    return () => window.removeEventListener("auth-user-changed", update);
  }, []);

  const activeItemId = getActiveItemIdFromPath(location.pathname);
  const activeLabel =
    ACCOUNT_PAGE_TITLES[location.pathname] ??
    DEFAULT_SIDEBAR_SECTIONS.flatMap((s) => s.items).find(
      (i) => i.id === activeItemId,
    )?.label ??
    "Dashboard";

  const handleSelectItem = (item: SidebarNavItem) => {
    navigate(item.path);
  };

  const handleSignOut = () => {
    localStorage.removeItem("token");
    localStorage.removeItem("user");
    sessionStorage.removeItem("token");
    sessionStorage.removeItem("user");
    setCurrentUser(null);
    navigate("/login", { replace: true });
  };

  return (
    <AppLayout
      title={activeLabel}
      userRole={currentUser?.role}
      activeItemId={activeItemId}
      onSelectItem={handleSelectItem}
      onSignOut={handleSignOut}
      headerProps={{
        accountLabel: currentUser?.username ?? "Account",
        onProfileClick: () => navigate("/profile"),
        onSettingsClick: () => navigate("/settings"),
      }}
    >
      <Outlet context={currentUser} />
    </AppLayout>
  );
}

export const router = createBrowserRouter([
  {
    path: "/",
    element: <Navigate to="/login" replace />,
  },
  {
    path: "/login",
    element: <LoginPage />,
  },

  {
    path: "/forget-password",
    element: <Navigate to="/forgot-password" replace />,
  },
  {
    path: "/signup",
    element: <SignUpPage />,
  },
  {
    element: <ShellLayout />,
    children: [
      // All authenticated roles
      {
        element: <RoleGuard allowedRoles={ALL_ROLES} />,
        children: [
          { path: "/home", element: <Navigate to="/dashboard" replace /> },
          {
            path: "/dashboard",
            element: <DashboardPage />,
          },
          { path: "/profile", element: <ProfilePage /> },
          { path: "/settings", element: <SettingsPage /> },
          {
            path: "/change-password",
            element: <ChangePasswordPage embedded={false} />,
          },
          // detail pages reached from links (public information)
          { path: "/tournaments/:id", element: <TournamentDetailPage /> },
          { path: "/matches/:id", element: <MatchDetailPage /> },
          { path: "/teams/:name", element: <TeamDetailPage /> },
          { path: "/alliances/:name", element: <AllianceDetailPage /> },
          { path: "/players/:name", element: <PlayerDetailPage /> },
        ],
      },

      // Players, Members, Leaders, and Organizers
      {
        element: (
          <RoleGuard
            allowedRoles={["Player", "Member", "Leader", "Organizer"]}
          />
        ),
        children: [
          {
            path: "/tournaments",
            element: <TournamentsPage />,
          },
          {
            path: "/matches",
            element: <MatchesPage />,
          },
        ],
      },

      // Competitors only (Players, Members, Leaders)
      {
        element: <RoleGuard allowedRoles={["Player", "Member", "Leader"]} />,
        children: [
          {
            path: "/teams",
            element: <TeamsPage />,
          },
          {
            path: "/players",
            element: <PlayersPage />,
          },
        ],
      },

      // Team / Alliance Leaders only
      {
        element: <RoleGuard allowedRoles={["Leader"]} />,
        children: [
          {
            path: "/alliances",
            element: <AlliancesPage />,
          },
        ],
      },

      // Leaders & Organizers
      {
        element: <RoleGuard allowedRoles={["Leader", "Organizer"]} />,
        children: [
          {
            path: "/disputes",
            element: <DisputesPage />,
          },
        ],
      },

      // Organizers & Admins
      {
        element: <RoleGuard allowedRoles={["Organizer", "Admin"]} />,
        children: [
          {
            path: "/games",
            element: <GamesPage />,
          },
          {
            path: "/venues",
            element: <VenuesPage />,
          },
          {
            path: "/sponsors",
            element: <SponsorsPage />,
          },
        ],
      },

      // Organizers only
      {
        element: <RoleGuard allowedRoles={["Organizer"]} />,
        children: [
          {
            path: "/referees",
            element: <RefereesPage />,
          },
        ],
      },

      // Admins only
      {
        element: <RoleGuard allowedRoles={["Admin"]} />,
        children: [
          {
            path: "/moderation",
            element: <ModerationPage />,
          },
          {
            path: "/reports",
            element: <ReportsPage />,
          },
        ],
      },
    ],
  },
  {
    path: "*",
    element: <Navigate to="/dashboard" replace />,
  },
]);
