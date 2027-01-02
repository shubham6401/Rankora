import { Navigate } from "react-router-dom";

function parseJwtPayload(token) {
    try {
        const parts = String(token || "").split(".");
        if (parts.length !== 3) return null;
        const base64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
        const json = decodeURIComponent(
            atob(base64)
                .split("")
                .map((c) => "%" + ("00" + c.charCodeAt(0).toString(16)).slice(-2))
                .join("")
        );
        return JSON.parse(json);
    } catch {
        return null;
    }
}

function isJwtExpired(payload) {
    return Boolean(payload && payload.exp && payload.exp * 1000 < Date.now());
}

function getHomePathForRole(role) {
    if (role === "executive") return "/dashboard-executive";
    if (role === "mediator") return "/panel-mediator";
    if (role === "brand") return "/dashboard-brand";
    if (role === "admin") return "/admin/dashboard";
    return "/role-selection";
}

export default function ProtectedRoutes({ children, allowedRoles = null }) {
    const token = localStorage.getItem("token");
    if (!token) {
        return <Navigate to="/role-selection" replace />;
    }

    const payload = parseJwtPayload(token);
    if (isJwtExpired(payload)) {
        localStorage.removeItem("token");
        localStorage.removeItem("user");
        return <Navigate to="/role-selection" replace />;
    }

    let storedUser;
    try {
        storedUser = JSON.parse(localStorage.getItem("user") || "{}");
    } catch {
        storedUser = {};
    }

    const activeRole = payload?.role || storedUser?.role;
    if (!activeRole) {
        localStorage.removeItem("token");
        localStorage.removeItem("user");
        return <Navigate to="/role-selection" replace />;
    }

    if (Array.isArray(allowedRoles) && allowedRoles.length > 0) {
        const isAllowed = allowedRoles.includes(activeRole) || (activeRole === "admin" && allowedRoles.includes("admin"));
        if (!isAllowed) {
            return <Navigate to={getHomePathForRole(activeRole)} replace />;
        }
    }

    return children;
}
