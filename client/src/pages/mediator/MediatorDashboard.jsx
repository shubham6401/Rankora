import { useState, useEffect, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import MediatorOrderSummary from "../../component/mediator/MediatorOrderSummary";
import PipelineStepper from "../../component/layout/PipelineStepper";
import DashboardChatWidget from "../../component/common/DashboardChatWidget";
import { fetchMyDailyChecklist, toggleMyChecklistTask } from "../../services/checklist";
import { fetchOrderPlans } from "../../services/planning";
import {
    PlusIcon,
    PackageIcon,
    SendIcon,
    RefreshIcon,
    ClockIcon,
    CheckCircleIcon,
    WalletIcon,
    AnalyticsIcon,
    ScaleIcon,
    ClipboardCheckIcon,
    TargetIcon,
    ArrowUpRightIcon,
} from "../../component/common/Icons";
import "../../styles/dashboard.css";
import "../../styles/appLayout.css";

export default function MediatorDashboard() {
    const navigate = useNavigate();
    const user = JSON.parse(localStorage.getItem("user") || "{}");

    const [checklist, setChecklist] = useState(null);
    const [activePlans, setActivePlans] = useState([]);
    const [toggling, setToggling] = useState(null);

    const loadQuickOps = useCallback(async () => {
        try {
            const [clRes, plRes] = await Promise.all([
                fetchMyDailyChecklist().catch(() => null),
                fetchOrderPlans("active").catch(() => null),
            ]);
            if (clRes?.data?.success) setChecklist(clRes.data.checklist);
            if (plRes?.data?.success) setActivePlans(plRes.data.plans || []);
        } catch (err) {
            console.error(err);
        }
    }, []);

    useEffect(() => {
        loadQuickOps();
    }, [loadQuickOps]);

    const handleQuickToggle = async (task) => {
        try {
            setToggling(task.key);
            const res = await toggleMyChecklistTask(task.key, {
                completed: !task.completed,
                dateKey: checklist?.dateKey,
            });
            if (res.data?.success) {
                setChecklist(res.data.checklist);
            }
        } catch (err) {
            console.error(err);
        } finally {
            setToggling(null);
        }
    };

    const rate = checklist?.completionRate || 0;

    return (
        <div className="dashboard-container" style={{ padding: 0 }}>
            {/* HEADER */}
            <div
                className="dashboard-header-card"
                style={{
                    marginBottom: "18px",
                    background: "linear-gradient(135deg, #ffffff 0%, #eff6ff 60%, #ecfdf5 100%)",
                    border: "1px solid #dbeafe",
                }}
            >
                <div>
                    <div style={{ display: "inline-flex", alignItems: "center", gap: "6px", fontSize: "11px", fontWeight: 700, color: "#047857", background: "#ecfdf5", border: "1px solid #a7f3d0", padding: "2px 9px", borderRadius: "999px", marginBottom: "6px" }}>
                        Universal Nexus · Fulfillment Workspace
                    </div>
                    <h1 className="dashboard-header-title">Mediator Command Center</h1>
                    <div className="dashboard-meta-bar">
                        <span>Partner: <b>{user.name || "Mediator"}</b></span>
                        <span style={{ color: "#cbd5e1" }}>•</span>
                        <span>Team: <b>{user.teamCode || "N/A"}</b></span>
                        <span style={{ color: "#cbd5e1" }}>•</span>
                        <span>Code: <b className="dashboard-meta-pill" style={{ background: "#eff6ff", color: "#1d4ed8", borderColor: "#bfdbfe" }}>{user.mediatorCode || "N/A"}</b></span>
                    </div>
                </div>

                <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                    <button
                        type="button"
                        onClick={() => navigate("/mediator-checklist")}
                        className="app-btn app-btn-outline"
                        style={{ fontWeight: "700", borderColor: "#a7f3d0", color: "#047857", background: "#ecfdf5" }}
                    >
                        <ClipboardCheckIcon size={14} /> Daily Checklist ({rate}%)
                    </button>
                    <button
                        type="button"
                        onClick={() => navigate("/mediator-planning")}
                        className="app-btn app-btn-outline"
                        style={{ fontWeight: "700", borderColor: "#bfdbfe", color: "#1d4ed8" }}
                    >
                        <TargetIcon size={14} /> Order Plans ({activePlans.length})
                    </button>
                    <button
                        type="button"
                        onClick={() => navigate("/mediator-neworders")}
                        className="app-btn"
                        style={{ background: "#2563eb", color: "#ffffff", fontWeight: "700", padding: "9px 16px" }}
                    >
                        <PlusIcon size={14} /> New Offers
                    </button>
                </div>
            </div>

            {/* METRICS SUMMARY */}
            <MediatorOrderSummary />

            {/* PIPELINE STEPPER */}
            <PipelineStepper role="mediator" />

            {/* FRONT DASHBOARD COLLABORATION & DAILY CHECKLIST ROW */}
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 340px), 1fr))", gap: "18px", marginBottom: "18px" }}>
                {/* Daily Auto Checklist Quick Widget */}
                <div className="saas-card" style={{ padding: "18px 20px", display: "flex", flexDirection: "column", justifyContent: "space-between", background: "#ffffff", border: "1px solid #e2e8f0" }}>
                    <div>
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "10px", gap: "8px" }}>
                            <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                                <div style={{ width: "30px", height: "30px", borderRadius: "8px", background: "#059669", color: "#ffffff", display: "flex", alignItems: "center", justifyContent: "center" }}>
                                    <ClipboardCheckIcon size={15} />
                                </div>
                                <div>
                                    <h3 style={{ margin: 0, fontSize: "14.5px", fontWeight: 800, color: "#0f172a" }}>Today&apos;s Auto Daily Checklist</h3>
                                    <span style={{ fontSize: "11px", color: "#64748b" }}>
                                        {checklist ? `${checklist.completedCount}/${checklist.totalCount} done • ${checklist.dateKey}` : "Syncing checklist..."}
                                    </span>
                                </div>
                            </div>
                            <button
                                type="button"
                                onClick={() => navigate("/mediator-checklist")}
                                style={{ border: "1px solid #a7f3d0", background: "#ecfdf5", color: "#047857", borderRadius: "7px", padding: "5px 10px", fontSize: "11.5px", fontWeight: 700, cursor: "pointer", display: "inline-flex", alignItems: "center", gap: "4px" }}
                            >
                                Full History <ArrowUpRightIcon size={12} />
                            </button>
                        </div>

                        <div style={{ height: "6px", background: "#f1f5f9", borderRadius: "999px", overflow: "hidden", marginBottom: "12px" }}>
                            <div style={{ width: `${rate}%`, height: "100%", background: "#059669", transition: "width 0.3s ease" }} />
                        </div>

                        <div style={{ display: "flex", flexDirection: "column", gap: "7px", maxHeight: "205px", overflowY: "auto" }}>
                            {(checklist?.tasks || []).map((t) => (
                                <div
                                    key={t.key}
                                    style={{
                                        display: "flex",
                                        alignItems: "center",
                                        justifyContent: "space-between",
                                        gap: "8px",
                                        padding: "7px 10px",
                                        borderRadius: "8px",
                                        background: t.completed ? "#f0fdf9" : "#f8fafc",
                                        border: t.completed ? "1px solid #a7f3d0" : "1px solid #e2e8f0",
                                    }}
                                >
                                    <label style={{ display: "flex", alignItems: "center", gap: "8px", fontSize: "12.5px", fontWeight: 600, color: t.completed ? "#065f46" : "#1e293b", cursor: "pointer", flex: 1 }}>
                                        <input
                                            type="checkbox"
                                            checked={Boolean(t.completed)}
                                            disabled={toggling === t.key}
                                            onChange={() => handleQuickToggle(t)}
                                            style={{ width: "16px", height: "16px", accentColor: "#059669" }}
                                        />
                                        <span style={{ textDecoration: t.completed ? "line-through" : "none" }}>{t.title}</span>
                                    </label>
                                    {t.linkPath && (
                                        <button
                                            type="button"
                                            onClick={() => navigate(t.linkPath)}
                                            style={{ border: "none", background: "transparent", color: "#2563eb", fontSize: "11px", fontWeight: 700, cursor: "pointer" }}
                                        >
                                            Go →
                                        </button>
                                    )}
                                </div>
                            ))}
                        </div>
                    </div>

                    {activePlans.length > 0 && (
                        <div
                            onClick={() => navigate("/mediator-planning")}
                            style={{
                                marginTop: "12px",
                                padding: "9px 12px",
                                background: "#eff6ff",
                                border: "1px solid #bfdbfe",
                                borderRadius: "8px",
                                cursor: "pointer",
                                display: "flex",
                                justifyContent: "space-between",
                                alignItems: "center",
                            }}
                        >
                            <div style={{ fontSize: "12px", color: "#1e40af" }}>
                                <b>Active Plan:</b> {activePlans[0].title} {activePlans.length > 1 ? `(+${activePlans.length - 1} more)` : ""}
                            </div>
                            <span style={{ fontSize: "11.5px", fontWeight: 700, color: "#2563eb" }}>View Plan →</span>
                        </div>
                    )}
                </div>

                {/* Front-Page Executive Chat Widget */}
                <DashboardChatWidget compact />
            </div>

            {/* ACTION HUBS */}
            <div className="action-hubs-container" style={{ marginBottom: "24px" }}>
                {/* STAGES */}
                <div className="action-hub-section">
                    <div className="action-hub-header" style={{ marginBottom: "14px", paddingBottom: "10px" }}>
                        <h2 className="action-hub-title">
                            <PackageIcon size={16} style={{ color: "#2563eb" }} /> Order Pipeline Stages
                        </h2>
                    </div>

                    <div className="action-cards-grid">
                        {[
                            { stage: "Stage 1", title: "New Offers", path: "/mediator-neworders", cta: "Review", icon: <PackageIcon size={16} />, tone: "#2563eb" },
                            { stage: "Stage 2", title: "In Progress", path: "/mediator-pending-orders", cta: "Manage", icon: <SendIcon size={16} />, tone: "#0284c7" },
                            { stage: "Stage 3", title: "Pending Refund", path: "/mediator-refund_pending-orders", cta: "Upload Proofs", icon: <RefreshIcon size={16} />, tone: "#2563eb" },
                            { stage: "Stage 4", title: "Pending Verification", path: "/mediator-pending-verification", cta: "Track & Resubmit", icon: <ClockIcon size={16} />, tone: "#4f46e5" },
                            { stage: "Stage 5", title: "Completed", path: "/mediator-completed-orders", cta: "View", icon: <CheckCircleIcon size={16} />, tone: "#059669" },
                            { stage: "Stage 6", title: "Settled Orders", path: "/mediator-settled-orders", cta: "Archive", icon: <WalletIcon size={16} />, tone: "#059669" },
                        ].map((card) => (
                            <div key={card.path} className="action-card" onClick={() => navigate(card.path)}>
                                <div className="action-card-top">
                                    <div className="action-card-icon" style={{ color: card.tone, background: "#f8fafc" }}>{card.icon}</div>
                                    <div>
                                        <span style={{ fontSize: "11px", fontWeight: "700", color: card.tone }}>{card.stage}</span>
                                        <h3 className="action-card-title">{card.title}</h3>
                                    </div>
                                </div>
                                <div className="action-card-footer">
                                    <span>{card.cta}</span>
                                    <span>→</span>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>

                {/* FINANCE */}
                <div className="action-hub-section">
                    <div className="action-hub-header" style={{ marginBottom: "14px", paddingBottom: "10px" }}>
                        <h2 className="action-hub-title">
                            <WalletIcon size={16} style={{ color: "#059669" }} /> Finance, Ledger &amp; Settlement
                        </h2>
                    </div>

                    <div className="action-cards-grid">
                        <div className="action-card" onClick={() => navigate("/mediator-pending-payment")}>
                            <div className="action-card-top">
                                <div className="action-card-icon" style={{ color: "#0284c7" }}><RefreshIcon size={16} /></div>
                                <div><h3 className="action-card-title">Return Refunds</h3></div>
                            </div>
                            <div className="action-card-footer"><span>Upload Return Proof</span><span>→</span></div>
                        </div>

                        <div className="action-card" onClick={() => navigate("/mediator-earnings")}>
                            <div className="action-card-top">
                                <div className="action-card-icon" style={{ color: "#059669" }}><AnalyticsIcon size={16} /></div>
                                <div><h3 className="action-card-title">Earnings &amp; Reconciliation</h3></div>
                            </div>
                            <div className="action-card-footer"><span>Open Full Ledger</span><span>→</span></div>
                        </div>

                        <div className="action-card" onClick={() => navigate("/mediator-balance")}>
                            <div className="action-card-top">
                                <div className="action-card-icon" style={{ color: "#2563eb" }}><ScaleIcon size={16} /></div>
                                <div><h3 className="action-card-title">Balance Settlement</h3></div>
                            </div>
                            <div className="action-card-footer"><span>Manage Balances</span><span>→</span></div>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}
