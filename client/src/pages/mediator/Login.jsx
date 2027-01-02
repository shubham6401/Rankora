import { useState } from "react";
import { useNavigate, Link, Navigate } from "react-router-dom";
import { loginUser } from "../../services/authService";
import { isRunningInsideAndroidApp } from "../../config/appLinks";
import { getValidActiveSession, persistSession } from "../../utils/authSession";
import { UsersIcon } from "../../component/common/Icons";
import "../../styles/auth.css";

export default function Login() {
    const [loading, setLoading] = useState(false);
    const [formData, setFormData] = useState({
        mediatorCode: "",
        password: "",
    });
    const [error, setError] = useState("");
    const navigate = useNavigate();
    const insideAndroidApp = isRunningInsideAndroidApp();
    const activeSession = insideAndroidApp ? getValidActiveSession() : null;

    if (insideAndroidApp && activeSession?.homePath) {
        return <Navigate to={activeSession.homePath} replace />;
    }

    const handleSubmit = async (e) => {
        e.preventDefault();
        setError("");
        try {
            setLoading(true);
            const response = await loginUser(formData);
            persistSession({
                token: response.data.token,
                user: response.data.user,
                adminBackupSession: null,
            });
            navigate("/panel-mediator", { replace: true });
        } catch (err) {
            console.error("Mediator login error:", err);
            setError(err.response?.data?.message || "Invalid mediator credentials. Please verify your details.");
        } finally {
            setLoading(false);
        }
    };

    const handleFillDemo = () => {
        setFormData({
            mediatorCode: "DEMO_MED",
            password: "demo1234",
        });
    };

    return (
        <div className="auth-page-container">
            <div className="auth-card">
                <div className="auth-header">
                    <div style={{ display: "inline-flex", alignItems: "center", gap: "8px", marginBottom: "10px", padding: "5px 12px", borderRadius: "999px", background: "#ecfdf5", border: "1px solid #a7f3d0", color: "#047857", fontSize: "11.5px", fontWeight: 700 }}>
                        <UsersIcon size={13} /> Universal Nexus · Mediator
                    </div>
                    <h1 className="auth-title">Mediator Sign In</h1>
                    <p className="auth-subtitle">Access daily checklists, assigned orders, and reconciled settlements</p>
                </div>

                {/* DEMO CREDENTIALS QUICK FILL */}
                <div className="auth-demo-box">
                    <div className="auth-demo-header">
                        <span className="auth-demo-badge">Try Demo Account</span>
                        <button 
                            type="button" 
                            className="auth-demo-btn auth-demo-btn-mediator"
                            onClick={handleFillDemo}
                        >
                            Fill Demo Details
                        </button>
                    </div>
                    <div className="auth-demo-details">
                        <div><b>Mediator Code:</b> <code>DEMO_MED</code></div>
                        <div><b>Password:</b> <code>demo1234</code></div>
                    </div>
                </div>

                {error && <div className="auth-error-alert">{error}</div>}

                <form className="auth-form" onSubmit={handleSubmit}>

                    <div className="form-group">
                        <label className="form-label" htmlFor="med-code">Mediator Code</label>
                        <input 
                            id="med-code"
                            className="form-input"
                            value={formData.mediatorCode} 
                            type="text" 
                            placeholder="Enter your mediator code"
                            required
                            onChange={(e) => setFormData({ ...formData, mediatorCode: e.target.value })} 
                        />
                    </div>

                    <div className="form-group">
                        <label className="form-label" htmlFor="med-password">Password</label>
                        <input 
                            id="med-password"
                            className="form-input"
                            value={formData.password} 
                            type="password" 
                            placeholder="Enter account password"
                            required
                            onChange={(e) => setFormData({ ...formData, password: e.target.value })} 
                        />
                    </div>

                    <button 
                        id="med-login-btn"
                        className="auth-submit-btn auth-btn-mediator" 
                        type="submit" 
                        disabled={loading}
                    >
                        {loading ? "Authenticating..." : "Sign In as Mediator"}
                    </button>
                </form>

                <div className="auth-footer">
                    <div>
                        New mediator?{" "}
                        <Link to="/signup-mediator" className="auth-link">Register Account</Link>
                    </div>
                    <Link to="/role-selection" className="auth-back-link">
                        ← Back to Role Selection
                    </Link>
                </div>
            </div>
        </div>
    );
}