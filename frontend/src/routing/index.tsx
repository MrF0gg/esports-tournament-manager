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
import ForgotPasswordPage from "../pages/ForgetPassword";
import SettingsPage from "../pages/SettingsPage";
import ProfilePage from "../pages/ProfilePage";

const ALL_ROLES: UserRole[] = ["Player", "Member", "Leader", "Organizer", "Admin"];

/** Pages that live in the header menu, not in the sidebar. */
const ACCOUNT_PAGE_TITLES: Record<string, string> = {
    "/profile": "My Profile",
    "/settings": "Settings",
    "/change-password": "Change Password",
};

function getRoleFromUrl(search: string): UserRole | null {
    if (!import.meta.env.DEV) return null;
    const param = new URLSearchParams(search).get("role");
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

    const activeItemId = getActiveItemIdFromPath(location.pathname);
    const activeLabel =
        ACCOUNT_PAGE_TITLES[location.pathname] ??
        DEFAULT_SIDEBAR_SECTIONS.flatMap((s) => s.items).find(
            (i) => i.id === activeItemId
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
        // LoginPage links to "/forgot-password", so the route has to match it
        path: "/forgot-password",
        element: <ForgotPasswordPage />,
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
                    { path: "/dashboard", element: <div className="app-content-slot">Dashboard</div> },
                    { path: "/profile", element: <ProfilePage /> },
                    { path: "/settings", element: <SettingsPage /> },
                    { path: "/change-password", element: <ChangePasswordPage embedded={false} /> },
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
                    { path: "/tournaments", element: <div className="app-content-slot">Tournaments</div> },
                    { path: "/matches", element: <div className="app-content-slot">Matches</div> },
                ],
            },

            // Competitors only (Players, Members, Leaders)
            {
                element: <RoleGuard allowedRoles={["Player", "Member", "Leader"]} />,
                children: [
                    { path: "/teams", element: <div className="app-content-slot">Teams</div> },
                    { path: "/players", element: <div className="app-content-slot">Players & Rankings</div> },
                ],
            },

            // Team / Alliance Leaders only
            {
                element: <RoleGuard allowedRoles={["Leader"]} />,
                children: [
                    { path: "/alliances", element: <div className="app-content-slot">Alliances</div> },
                ],
            },

            // Leaders & Organizers
            {
                element: <RoleGuard allowedRoles={["Leader", "Organizer"]} />,
                children: [
                    { path: "/disputes", element: <div className="app-content-slot">Disputes</div> },
                ],
            },

            // Organizers & Admins
            {
                element: <RoleGuard allowedRoles={["Organizer", "Admin"]} />,
                children: [
                    { path: "/games", element: <div className="app-content-slot">Games</div> },
                    { path: "/venues", element: <div className="app-content-slot">Venues</div> },
                    { path: "/sponsors", element: <div className="app-content-slot">Sponsors & Prizes</div> },
                ],
            },

            // Organizers only
            {
                element: <RoleGuard allowedRoles={["Organizer"]} />,
                children: [
                    { path: "/referees", element: <div className="app-content-slot">Referees</div> },
                ],
            },

            // Admins only
            {
                element: <RoleGuard allowedRoles={["Admin"]} />,
                children: [
                    { path: "/moderation", element: <div className="app-content-slot">Moderation & Bans</div> },
                    { path: "/reports", element: <div className="app-content-slot">Reports</div> },
                ],
            },
        ],
    },
    {
        path: "*",
        element: <Navigate to="/dashboard" replace />,
    },
]);