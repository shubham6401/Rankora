import { Navigate } from "react-router-dom";
import {
    clearSession,
    getHomePathForRole,
    isJwtExpired,
    parseJwtPayload,
    restoreSessionIfNeeded,
} from "../utils/authSession";

export default function ProtectedRoutes({ children, allowedRoles = null }) {
    restoreSessionIfNeeded();

    const token = localStorage.getItem("token");
    if (!token) {
        return <Navigate to="/role-selection" replace />;
    }

    const payload = parseJwtPayload(token);
    if (!payload || isJwtExpired(payload)) {
        clearSession();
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
        clearSession();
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
