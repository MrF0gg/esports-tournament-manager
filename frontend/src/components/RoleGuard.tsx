import { Navigate, Outlet, useLocation, useOutletContext } from "react-router";
import type { UserRole } from "./Sidebar";

export interface AuthUser {
    username: string;
    role: UserRole;
}

interface RoleGuardProps {
    allowedRoles?: UserRole[];
    redirectTo?: string;
}

export function RoleGuard({
    allowedRoles,
    redirectTo = "/dashboard",
}: RoleGuardProps) {
    const location = useLocation();
    const currentUser = useOutletContext<AuthUser | null>();

    if (!currentUser) {
        return <Navigate to="/login" state={{ from: location }} replace />;
    }

    if (allowedRoles && !allowedRoles.includes(currentUser.role)) {
        return <Navigate to={redirectTo} replace />;
    }

    return <Outlet context={currentUser} />;
}