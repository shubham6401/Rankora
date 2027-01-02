import { useState } from "react";
import { useNavigate, Link, Navigate } from "react-router-dom";
import { loginExecutiveUser, loginUser, loginBrandUser } from "../services/authService";
import { APK_DOWNLOAD_URL, isRunningInsideAndroidApp } from "../config/appLinks";
import { getValidActiveSession, persistSession } from "../utils/authSession";
import { ShieldIcon, UsersIcon, BuildingIcon, KeyIcon, ArrowUpRightIcon, DownloadIcon, SmartphoneIcon } from "../component/common/Icons";
import "../styles/roleSelection.css";

export default function RoleSelection() {
    const navigate = useNavigate();
    const [loggingInRole, setLoggingInRole] = useState(null);
    const insideAndroidApp = isRunningInsideAndroidApp();
    const activeSession = insideAndroidApp ? getValidActiveSession() : null;

    if (insideAndroidApp && activeSession?.homePath) {
        return <Navigate to={activeSession.homePath} replace />;
    }

    const handleInstantDemo = async (role) => {
        try {
            setLoggingInRole(role);
            if (role === "executive") {
                const res = await loginExecutiveUser({ teamCode: "DEMO_EXEC", password: "demo1234" });
                persistSession({ token: res.data.token, user: res.data.user, adminBackupSession: null });
                navigate("/dashboard-executive", { replace: true });
            } else if (role === "mediator") {
                const res = await loginUser({ mediatorCode: "DEMO_MED", password: "demo1234" });
                persistSession({ token: res.data.token, user: res.data.user, adminBackupSession: null });
                navigate("/panel-mediator", { replace: true });
            } else if (role === "brand") {
                const res = await loginBrandUser({ brand: "DEMO_BRAND", password: "demo1234" });
                persistSession({ token: res.data.token, user: res.data.user, adminBackupSession: null });
                navigate("/dashboard-brand", { replace: true });
            }
        } catch (err) {
            console.error("Instant demo login error:", err);
            if (role === "executive") navigate("/login-executive");
            else if (role === "mediator") navigate("/login-mediator");
            else if (role === "brand") navigate("/login-brand");
        } finally {
            setLoggingInRole(null);
        }
    };

    return (
        <div className="role-page-container">
            <div className="role-selection-wrapper">
                <div className="role-hero-badge dash-eyebrow">
                    <span className="badge-dot"></span>
                    <span>Universal Nexus</span>
                </div>

                <div className="role-demo-banner">
                    <span className="demo-banner-badge">Live Demo</span>
                    <span className="demo-banner-text">
                        Try <b>Instant Demo</b> on any portal below.
                    </span>
                    {!insideAndroidApp && (
                        <Link
                            to="/download-apk"
                            style={{
                                marginLeft: "auto",
                                display: "inline-flex",
                                alignItems: "center",
                                gap: "6px",
                                padding: "5px 11px",
                                borderRadius: "999px",
                                background: "#ecfdf5",
                                color: "#047857",
                                border: "1px solid #a7f3d0",
                                fontSize: "12px",
                                fontWeight: 700,
                                textDecoration: "none",
                                whiteSpace: "nowrap",
                            }}
                        >
                            <SmartphoneIcon size={13} />
                            <span>Android App (.apk)</span>
                            <DownloadIcon size={12} />
                        </Link>
                    )}
                </div>

                <h1 className="role-hero-title">
                    Select Portal
                </h1>
                <p className="role-hero-subtitle">
                    Choose your workspace to manage orders, reviews, and settlements.
                </p>

                <div className="role-cards-grid">
                    {/* EXECUTIVE */}
                    <div className="role-card role-card-executive">
                        <div>
                            <div className="role-card-top">
                                <div className="role-icon-box"><KeyIcon size={24} /></div>
                                <span className="role-pill-badge">Operations Lead</span>
                            </div>
                            <h2 className="role-title">Executive Portal</h2>
                            <p className="role-description">
                                Build batch carts, plan team campaigns, track mediator checklists, verify proofs, and settle balances.
                            </p>
                            <ul className="role-features-list">
                                <li><span className="check-icon">✓</span><span>Cart Batch Creation &amp; Assignment</span></li>
                                <li><span className="check-icon">✓</span><span>Planning &amp; Daily Checklist Tracking</span></li>
                                <li><span className="check-icon">✓</span><span>Delivery &amp; Live Review Verification</span></li>
                                <li><span className="check-icon">✓</span><span>Mediator &amp; Brand Settlement</span></li>
                            </ul>
                        </div>
                        <div className="role-card-actions">
                            <button
                                id="role-btn-executive"
                                className="role-action-btn"
                                onClick={() => navigate("/login-executive")}
                            >
                                <span>Enter Executive Workspace</span>
                                <ArrowUpRightIcon size={15} />
                            </button>
                            <button
                                type="button"
                                className="role-demo-action-btn"
                                disabled={loggingInRole === "executive"}
                                onClick={() => handleInstantDemo("executive")}
                            >
                                {loggingInRole === "executive" ? "Launching Demo..." : "Instant Demo Preview (1-Click)"}
                            </button>
                        </div>
                    </div>

                    {/* MEDIATOR */}
                    <div className="role-card role-card-mediator">
                        <div>
                            <div className="role-card-top">
                                <div className="role-icon-box"><UsersIcon size={24} /></div>
                                <span className="role-pill-badge">Fulfillment Network</span>
                            </div>
                            <h2 className="role-title">Mediator Portal</h2>
                            <p className="role-description">
                                Execute daily checklists, follow executive plans, chat live, manage buyer IDs, and track reconciled earnings.
                            </p>
                            <ul className="role-features-list">
                                <li><span className="check-icon">✓</span><span>Auto Daily Checklist &amp; Order Tracker</span></li>
                                <li><span className="check-icon">✓</span><span>Tabular Buyer Platform ID Manager</span></li>
                                <li><span className="check-icon">✓</span><span>Delivery &amp; Review Proof Resubmission</span></li>
                                <li><span className="check-icon">✓</span><span>Grouped Earnings &amp; Balance Ledger</span></li>
                            </ul>
                        </div>
                        <div className="role-card-actions">
                            <button
                                id="role-btn-mediator"
                                className="role-action-btn"
                                onClick={() => navigate("/login-mediator")}
                            >
                                <span>Enter Mediator Workspace</span>
                                <ArrowUpRightIcon size={15} />
                            </button>
                            <button
                                type="button"
                                className="role-demo-action-btn"
                                disabled={loggingInRole === "mediator"}
                                onClick={() => handleInstantDemo("mediator")}
                            >
                                {loggingInRole === "mediator" ? "Launching Demo..." : "Instant Demo Preview (1-Click)"}
                            </button>
                        </div>
                    </div>

                    {/* BRAND */}
                    <div className="role-card role-card-brand">
                        <div>
                            <div className="role-card-top">
                                <div className="role-icon-box"><BuildingIcon size={24} /></div>
                                <span className="role-pill-badge">Enterprise Partner</span>
                            </div>
                            <h2 className="role-title">Brand Portal</h2>
                            <p className="role-description">
                                Monitor live vs pending reviews, campaign financials, batch payments, and executive balance settlements.
                            </p>
                            <ul className="role-features-list">
                                <li><span className="check-icon">✓</span><span>Live Review &amp; Spend Metrics</span></li>
                                <li><span className="check-icon">✓</span><span>Select &amp; Pay Combined Batches</span></li>
                                <li><span className="check-icon">✓</span><span>Brand ↔ Executive Balance Payments</span></li>
                                <li><span className="check-icon">✓</span><span>Seller Excel &amp; Verified PDFs</span></li>
                            </ul>
                        </div>
                        <div className="role-card-actions">
                            <button
                                id="role-btn-brand"
                                className="role-action-btn"
                                onClick={() => navigate("/login-brand")}
                            >
                                <span>Enter Brand Workspace</span>
                                <ArrowUpRightIcon size={15} />
                            </button>
                            <button
                                type="button"
                                className="role-demo-action-btn"
                                disabled={loggingInRole === "brand"}
                                onClick={() => handleInstantDemo("brand")}
                            >
                                {loggingInRole === "brand" ? "Launching Demo..." : "Instant Demo Preview (1-Click)"}
                            </button>
                        </div>
                    </div>

                    {/* ADMIN */}
                    <div className="role-card role-card-admin">
                        <div>
                            <div className="role-card-top">
                                <div className="role-icon-box"><ShieldIcon size={24} /></div>
                                <span className="role-pill-badge">System Administration</span>
                            </div>
                            <h2 className="role-title">Admin Portal</h2>
                            <p className="role-description">
                                Oversee cross-team operations, create executive teams, inspect mediators, and audit master exports.
                            </p>
                            <ul className="role-features-list">
                                <li><span className="check-icon">✓</span><span>Executive Team Allocation</span></li>
                                <li><span className="check-icon">✓</span><span>Cross-Organization Volume Audit</span></li>
                                <li><span className="check-icon">✓</span><span>Unified Brand &amp; Mediator Directory</span></li>
                                <li><span className="check-icon">✓</span><span>Master Operations Excel Reports</span></li>
                            </ul>
                        </div>
                        <div className="role-card-actions">
                            <button
                                id="role-btn-admin"
                                className="role-action-btn"
                                onClick={() => navigate("/admin/login")}
                            >
                                <span>Enter Admin Workspace</span>
                                <ArrowUpRightIcon size={15} />
                            </button>
                        </div>
                    </div>
                </div>

                <div className="role-portal-footer">
                    <span>Universal Nexus Enterprise Architecture</span>
                    <span>•</span>
                    <span>Role-Based Encrypted Sessions</span>
                    <span>•</span>
                    {!insideAndroidApp ? (
                        <a href={APK_DOWNLOAD_URL} download="Universal-Nexus.apk" style={{ color: "#047857", fontWeight: 700, textDecoration: "none" }}>
                            Download Android APK
                        </a>
                    ) : (
                        <span>Multi-Role Fulfillment Pipeline</span>
                    )}
                </div>
            </div>
        </div>
    );
}
