import { useState } from "react";
import { loginExecutiveUser } from "../../services/authService";
import { useNavigate, Link, Navigate } from "react-router-dom";
import { isRunningInsideAndroidApp } from "../../config/appLinks";
import { getValidActiveSession, persistSession } from "../../utils/authSession";
import { KeyIcon } from "../../component/common/Icons";
import "../../styles/auth.css";

export default function ExecutiveLogin() {
    const navigate = useNavigate();
    const [formData, setFormData] = useState({
        password: "",
        teamCode: "",
    });
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");
    const insideAndroidApp = isRunningInsideAndroidApp();
    const activeSession = insideAndroidApp ? getValidActiveSession() : null;

    if (insideAndroidApp && activeSession?.homePath) {
        return <Navigate to={activeSession.homePath} replace />;
    }

    const handleSubmit = async (e) => {
        e.preventDefault();
        setError("");
        setLoading(true);
        try {
            const loginResponse = await loginExecutiveUser(formData);
            persistSession({
                token: loginResponse.data.token,
                user: loginResponse.data.user,
                adminBackupSession: null,
            });
            navigate("/dashboard-executive", { replace: true });
        } catch (err) {
            console.error("Executive login error:", err);
            setError(err.response?.data?.message || "Invalid executive credentials. Please check your details.");
        } finally {
            setLoading(false);
        }
    };

    const handleFillDemo = () => {
        setFormData({
            teamCode: "DEMO_EXEC",
            password: "demo1234",
        });
    };

    return (
        <div className="auth-page-container">
            <div className="auth-card">
                <div className="auth-header">
                    <div style={{ display: "inline-flex", alignItems: "center", gap: "8px", marginBottom: "10px", padding: "5px 12px", borderRadius: "999px", background: "#eff6ff", border: "1px solid #bfdbfe", color: "#1d4ed8", fontSize: "11.5px", fontWeight: 700 }}>
                        <KeyIcon size={13} /> Universal Nexus · Executive
                    </div>
                    <h1 className="auth-title">Executive Sign In</h1>
                    <p className="auth-subtitle">Access executive operations, planning, and fulfillment pipelines</p>
                </div>

                {/* DEMO CREDENTIALS QUICK FILL */}
                <div className="auth-demo-box">
                    <div className="auth-demo-header">
                        <span className="auth-demo-badge">Try Demo Account</span>
                        <button 
                            type="button" 
                            className="auth-demo-btn auth-demo-btn-executive"
                            onClick={handleFillDemo}
                        >
                            Fill Demo Details
                        </button>
                    </div>
                    <div className="auth-demo-details">
                        <div><b>Team Code:</b> <code>DEMO_EXEC</code></div>
                        <div><b>Password:</b> <code>demo1234</code></div>
                    </div>
                </div>

                {error && <div className="auth-error-alert">{error}</div>}

                <form className="auth-form" onSubmit={handleSubmit}>

                    <div className="form-group">
                        <label className="form-label" htmlFor="exec-teamCode">Team Code</label>
                        <input 
                            id="exec-teamCode"
                            className="form-input"
                            value={formData.teamCode} 
                            type="text" 
                            placeholder="Enter team authorization code"
                            required
                            onChange={(e) => setFormData({ ...formData, teamCode: e.target.value })} 
                        />
                    </div>

                    <div className="form-group">
                        <label className="form-label" htmlFor="exec-password">Password</label>
                        <input 
                            id="exec-password"
                            className="form-input"
                            value={formData.password} 
                            type="password" 
                            placeholder="Enter secret password"
                            required
                            onChange={(e) => setFormData({ ...formData, password: e.target.value })} 
                        />
                    </div>

                    <button 
                        id="exec-submit-btn"
                        className="auth-submit-btn auth-btn-executive" 
                        type="submit" 
                        disabled={loading}
                    >
                        {loading ? "Authenticating..." : "Sign In as Executive"}
                    </button>
                </form>

                <div className="auth-footer">
                    <div>
                        Don't have an executive account?{" "}
                        <Link to="/signup-executive" className="auth-link">Sign Up</Link>
                    </div>
                    <Link to="/role-selection" className="auth-back-link">
                        ← Back to Role Selection
                    </Link>
                </div>
            </div>
        </div>
    );
}