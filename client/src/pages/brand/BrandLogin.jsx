import { useState } from "react";
import { loginBrandUser } from "../../services/authService";
import { useNavigate, Link, Navigate } from "react-router-dom";
import { isRunningInsideAndroidApp } from "../../config/appLinks";
import { getValidActiveSession, persistSession } from "../../utils/authSession";
import { BuildingIcon } from "../../component/common/Icons";
import "../../styles/auth.css";

export default function BrandLogin() {
    const navigate = useNavigate();
    const [formData, setFormData] = useState({
        password: "",
        brand: "",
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
        try {
            setLoading(true);
            const loginResponse = await loginBrandUser(formData);
            persistSession({
                token: loginResponse.data.token,
                user: loginResponse.data.user,
                adminBackupSession: null,
            });
            navigate("/dashboard-brand", { replace: true });
        } catch (err) {
            console.error("Brand login error:", err);
            setError(err.response?.data?.message || "Invalid brand credentials. Please check your brand key and details.");
        } finally {
            setLoading(false);
        }
    };

    const handleFillDemo = () => {
        setFormData({
            brand: "DEMO_BRAND",
            password: "demo1234",
        });
    };

    return (
        <div className="auth-page-container">
            <div className="auth-card">
                <div className="auth-header">
                    <div style={{ display: "inline-flex", alignItems: "center", gap: "8px", marginBottom: "10px", padding: "5px 12px", borderRadius: "999px", background: "#eff6ff", border: "1px solid #bfdbfe", color: "#0284c7", fontSize: "11.5px", fontWeight: 700 }}>
                        <BuildingIcon size={13} /> Universal Nexus · Brand Partner
                    </div>
                    <h1 className="auth-title">Brand Sign In</h1>
                    <p className="auth-subtitle">Monitor live reviews, batch payments, and campaign analytics</p>
                </div>

                {/* DEMO CREDENTIALS QUICK FILL */}
                <div className="auth-demo-box">
                    <div className="auth-demo-header">
                        <span className="auth-demo-badge">Try Demo Account</span>
                        <button 
                            type="button" 
                            className="auth-demo-btn auth-demo-btn-brand"
                            onClick={handleFillDemo}
                        >
                            Fill Demo Details
                        </button>
                    </div>
                    <div className="auth-demo-details">
                        <div><b>Brand Name:</b> <code>DEMO_BRAND</code></div>
                        <div><b>Password:</b> <code>demo1234</code></div>
                    </div>
                </div>

                {error && <div className="auth-error-alert">{error}</div>}

                <form className="auth-form" onSubmit={handleSubmit}>

                    <div className="form-group">
                        <label className="form-label" htmlFor="brand-title">Brand / Company Name</label>
                        <input 
                            id="brand-title"
                            className="form-input"
                            value={formData.brand} 
                            type="text" 
                            placeholder="e.g. Nike, Apple, Puma"
                            required
                            onChange={(e) => setFormData({ ...formData, brand: e.target.value })} 
                        />
                    </div>

                    <div className="form-group">
                        <label className="form-label" htmlFor="brand-password">Password</label>
                        <input 
                            id="brand-password"
                            className="form-input"
                            value={formData.password} 
                            type="password" 
                            placeholder="Enter password"
                            required
                            onChange={(e) => setFormData({ ...formData, password: e.target.value })} 
                        />
                    </div>

                    <button 
                        id="brand-login-btn"
                        className="auth-submit-btn auth-btn-brand" 
                        type="submit" 
                        disabled={loading}
                    >
                        {loading ? "Authenticating..." : "Sign In to Brand Portal"}
                    </button>
                </form>

                <div className="auth-footer">
                    <div>
                        New brand partner?{" "}
                        <Link to="/signup-brand" className="auth-link">Register Brand</Link>
                    </div>
                    <Link to="/role-selection" className="auth-back-link">
                        ← Back to Role Selection
                    </Link>
                </div>
            </div>
        </div>
    );
}