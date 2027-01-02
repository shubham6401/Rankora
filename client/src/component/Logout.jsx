import { useNavigate } from "react-router-dom";
import { clearSession } from "../utils/authSession";
import { clearApiReadCache } from "../services/api";
import "../styles/appLayout.css";

export default function Logout({ className }) {
    const navigate = useNavigate();
    const handleLogout = () => {
        clearApiReadCache();
        clearSession({ clearAllLocalStorage: true });
        navigate("/role-selection", { replace: true });
    };

    return (
        <button
            type="button"
            onClick={handleLogout}
            className={className || "topbar-logout-btn"}
            title="Sign out of Universal Nexus"
            aria-label="Sign out"
        >
            <svg
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.85"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
            >
                <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                <polyline points="16 17 21 12 16 7" />
                <line x1="21" x2="9" y1="12" y2="12" />
            </svg>
            <span>Sign out</span>
        </button>
    );
}
