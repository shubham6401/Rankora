import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
    APK_DOWNLOAD_URL,
    APK_RELEASE_PAGE_URL,
    LIVE_WEB_URL,
    isRunningInsideAndroidApp,
} from "../config/appLinks";
import {
    DownloadIcon,
    SmartphoneIcon,
    CheckCircleIcon,
    RefreshIcon,
    CopyIcon,
    ArrowUpRightIcon,
} from "../component/common/Icons";
import "../styles/theme.css";

export default function AppDownloadPage() {
    const navigate = useNavigate();
    const insideApk = isRunningInsideAndroidApp();
    const [copied, setCopied] = useState(false);

    const handleCopyLink = async () => {
        try {
            await navigator.clipboard.writeText(APK_DOWNLOAD_URL);
            setCopied(true);
            setTimeout(() => setCopied(false), 2500);
        } catch {
            // Fallback ignore
        }
    };

    return (
        <div style={{ minHeight: "100dvh", background: "linear-gradient(135deg, #f8fafc 0%, #eff6ff 55%, #ecfdf5 100%)", padding: "20px 14px 48px" }}>
            <div style={{ maxWidth: "760px", margin: "0 auto" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "10px", marginBottom: "18px" }}>
                    <Link to="/" style={{ display: "inline-flex", alignItems: "center", gap: "9px", textDecoration: "none", color: "#0f172a" }}>
                        <div style={{
                            width: "34px",
                            height: "34px",
                            borderRadius: "9px",
                            background: "linear-gradient(135deg, #2563eb 0%, #059669 100%)",
                            color: "#ffffff",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            fontWeight: 800,
                            fontSize: "13px",
                        }}>
                            UN
                        </div>
                        <span style={{ fontWeight: 800, fontSize: "17px", letterSpacing: "-0.02em" }}>Universal Nexus Mobile</span>
                    </Link>

                    <button
                        type="button"
                        onClick={() => navigate("/role-selection")}
                        className="saas-btn saas-btn-outline"
                        style={{ fontSize: "12.5px", padding: "7px 13px" }}
                    >
                        Open Web Portals <ArrowUpRightIcon size={13} />
                    </button>
                </div>

                <div className="saas-card" style={{ padding: "26px 24px", borderTop: "4px solid #2563eb" }}>
                    <div style={{ display: "inline-flex", alignItems: "center", gap: "6px", padding: "4px 11px", borderRadius: "999px", background: "#eff6ff", color: "#1d4ed8", border: "1px solid #bfdbfe", fontSize: "11.5px", fontWeight: 700, marginBottom: "12px" }}>
                        <SmartphoneIcon size={13} />
                        <span>Android Mobile Application (.APK)</span>
                    </div>

                    <h1 style={{ margin: "0 0 8px", fontSize: "clamp(22px, 5vw, 30px)", fontWeight: 800, color: "#0f172a", letterSpacing: "-0.025em" }}>
                        Download Universal Nexus for Android
                    </h1>

                    <p style={{ margin: "0 0 20px", fontSize: "14px", color: "#475569", lineHeight: 1.6 }}>
                        Run Executive, Mediator, Brand, and Admin operations right from your phone. All website updates sync automatically whenever you open or resume the app — zero manual re-downloads needed for feature or UI updates.
                    </p>

                    {insideApk ? (
                        <div style={{ padding: "14px 16px", background: "#ecfdf5", border: "1px solid #a7f3d0", borderRadius: "10px", color: "#065f46", fontSize: "13px", fontWeight: 700, display: "flex", alignItems: "center", gap: "8px", marginBottom: "18px" }}>
                            <CheckCircleIcon size={16} />
                            <span>You are currently using the Universal Nexus Android App. Live web updates sync automatically!</span>
                        </div>
                    ) : null}

                    <div style={{ display: "flex", flexWrap: "wrap", gap: "10px", marginBottom: "22px" }}>
                        <a
                            href={APK_DOWNLOAD_URL}
                            download="Universal-Nexus.apk"
                            className="saas-btn"
                            style={{
                                background: "#059669",
                                color: "#ffffff",
                                padding: "12px 20px",
                                fontSize: "14px",
                                borderRadius: "10px",
                                boxShadow: "0 4px 14px rgba(5, 150, 105, 0.25)",
                                flex: "1 1 240px",
                            }}
                        >
                            <DownloadIcon size={16} />
                            <span>Download Android APK (Latest)</span>
                        </a>

                        <button
                            type="button"
                            onClick={handleCopyLink}
                            className="saas-btn saas-btn-outline"
                            style={{ padding: "12px 16px", fontSize: "13px", borderRadius: "10px" }}
                        >
                            <CopyIcon size={14} />
                            <span>{copied ? "Copied APK Link!" : "Copy Direct APK Link"}</span>
                        </button>
                    </div>

                    <div style={{ padding: "12px 14px", background: "#f8fafc", border: "1px solid #e2e8f0", borderRadius: "9px", fontSize: "12px", color: "#334155", marginBottom: "20px", wordBreak: "break-all" }}>
                        <div style={{ fontWeight: 700, color: "#0f172a", marginBottom: "4px" }}>Direct Mobile Download Link:</div>
                        <a href={APK_DOWNLOAD_URL} style={{ color: "#2563eb", fontWeight: 600 }}>
                            {APK_DOWNLOAD_URL}
                        </a>
                        <div style={{ marginTop: "6px", color: "#64748b" }}>
                            Release Archive:{" "}
                            <a href={APK_RELEASE_PAGE_URL} target="_blank" rel="noreferrer" style={{ color: "#059669", fontWeight: 600 }}>
                                GitHub Releases (apk-latest)
                            </a>
                        </div>
                    </div>

                    <div className="unx-form-grid-3" style={{ gap: "12px", marginBottom: "20px" }}>
                        <div style={{ background: "#eff6ff", border: "1px solid #dbeafe", borderRadius: "10px", padding: "13px 14px" }}>
                            <div style={{ display: "flex", alignItems: "center", gap: "6px", fontSize: "12.5px", fontWeight: 800, color: "#1e40af", marginBottom: "4px" }}>
                                <RefreshIcon size={14} /> Auto Live Sync
                            </div>
                            <div style={{ fontSize: "12px", color: "#334155", lineHeight: 1.5 }}>
                                Connected live to {LIVE_WEB_URL}. New website updates load cleanly every time you launch or resume the app.
                            </div>
                        </div>

                        <div style={{ background: "#ecfdf5", border: "1px solid #d1fae5", borderRadius: "10px", padding: "13px 14px" }}>
                            <div style={{ display: "flex", alignItems: "center", gap: "6px", fontSize: "12.5px", fontWeight: 800, color: "#065f46", marginBottom: "4px" }}>
                                <CheckCircleIcon size={14} /> Proofs &amp; Exports Ready
                            </div>
                            <div style={{ fontSize: "12px", color: "#334155", lineHeight: 1.5 }}>
                                Supports camera/gallery screenshot uploads and saving Excel (.xlsx), PDF, and CSV reports directly to Android Downloads.
                            </div>
                        </div>

                        <div style={{ background: "#f8fafc", border: "1px solid #e2e8f0", borderRadius: "10px", padding: "13px 14px" }}>
                            <div style={{ display: "flex", alignItems: "center", gap: "6px", fontSize: "12.5px", fontWeight: 800, color: "#0f172a", marginBottom: "4px" }}>
                                <SmartphoneIcon size={14} /> Quick Install Steps
                            </div>
                            <div style={{ fontSize: "12px", color: "#334155", lineHeight: 1.5 }}>
                                1. Tap <b>Download Android APK</b>.<br />
                                2. Open file &amp; allow browser install.<br />
                                3. Sign in with your role credentials.
                            </div>
                        </div>
                    </div>

                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "10px", paddingTop: "12px", borderTop: "1px solid #e2e8f0", fontSize: "12px", color: "#64748b" }}>
                        <span>Universal Nexus • Android 8.0+ (API 26+)</span>
                        <Link to="/" style={{ color: "#2563eb", fontWeight: 700, textDecoration: "none" }}>
                            ← Back to Home
                        </Link>
                    </div>
                </div>
            </div>
        </div>
    );
}
