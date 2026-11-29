import { createBrowserRouter, Navigate, Outlet } from "react-router";
import { useState } from "react";
import { AppLayout } from "../components/AppLayout";
import {
    DEFAULT_SIDEBAR_SECTIONS,
    type SidebarNavItem,
} from "../components/Sidebar";
import LoginPage from "../pages/LoginPage";
import SignUpPage from "../pages/SignupPage";
import ChangePasswordPage from "../pages/ChangePassword";

function ShellLayout() {
    const [activeItem, setActiveItem] = useState<SidebarNavItem>(
        DEFAULT_SIDEBAR_SECTIONS[0].items[0]
    );

    return (
        <AppLayout
            title={activeItem.label}
            activeItemId={activeItem.id}
            onSelectItem={setActiveItem}
        >
            <Outlet />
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
        path: "/signup",
        element: <SignUpPage />,
    },
    {
        element: <ShellLayout />,
        children: [
            {
                path: "/change-password",
                element: <ChangePasswordPage embedded={true} />,
            },
        ],
    },
]);