import { useState, useEffect, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { fetchExecutiveSummaryOrders } from "../../services/executive/order";
import { fetchTeamDailyChecklists } from "../../services/checklist";
import { fetchOrderPlans } from "../../services/planning";
import OrderSummary from "../../component/executive/OrderSummary";
import PipelineStepper from "../../component/layout/PipelineStepper";
import DashboardChatWidget from "../../component/common/DashboardChatWidget";
import {
    BuildingIcon,
    AnalyticsIcon,
    MapPinIcon,
    ShieldCheckIcon,
    PlusIcon,
    PackageIcon,
    CreditCardIcon,
    SendIcon,
    ClockIcon,
    RefreshIcon,
    SearchIcon,
    CheckCircleIcon,
    ScaleIcon,
    WalletIcon,
    UsersIcon,
    UserPlusIcon,
    TagIcon,
    ClipboardCheckIcon,
    TargetIcon,
    ArrowUpRightIcon,
} from "../../component/common/Icons";
import "../../styles/dashboard.css";
import "../../styles/appLayout.css";

export default function ExecutiveDashboard() {
    const [orders, setOrders] = useState([]);
    const [checklistSummary, setChecklistSummary] = useState(null);
    const [checklistEntries, setChecklistEntries] = useState([]);
    const [activePlansCount, setActivePlansCount] = useState(0);
    const navigate = useNavigate();
    const user = JSON.parse(localStorage.getItem("user") || "{}");
    const isVerifierExec = Boolean(
        user?.isVerifierExecutive ||
        user?.teamCode === "Am11" ||
        /^Anuj Kashyap$/i.test(user?.name || "")
    );

    const loadDashboard = useCallback(async () => {
        try {
            const [ordRes, clRes, plRes] = await Promise.all([
                fetchExecutiveSummaryOrders(),
                fetchTeamDailyChecklists().catch(() => null),
                fetchOrderPlans("active").catch(() => null),
            ]);
            setOrders(ordRes?.data?.orders || []);
            if (clRes?.data?.success) {
                setChecklistSummary(clRes.data.teamSummary || null);
                setChecklistEntries(clRes.data.entries || []);
            }
            if (plRes?.data?.success) {
                setActivePlansCount((plRes.data.plans || []).length);
            }
        } catch (err) {
            console.error("Failed to fetch executive dashboard:", err);
        }
    }, []);

    useEffect(() => {
        loadDashboard();
    }, [loadDashboard]);

    return (
        <div className="dashboard-container" style={{ padding: 0 }}>
            {/* HEADER */}
            <div
                className="dashboard-header-card"
                style={{
                    marginBottom: "18px",
                    background: "linear-gradient(135deg, #ffffff 0%, #eff6ff 65%, #ecfdf5 100%)",
                    border: "1px solid #dbeafe",
                }}
            >
                <div>
                    <div style={{ display: "inline-flex", alignItems: "center", gap: "6px", fontSize: "11px", fontWeight: 700, color: "#1d4ed8", background: "#eff6ff", border: "1px solid #bfdbfe", padding: "2px 9px", borderRadius: "999px", marginBottom: "6px" }}>
                        Universal Nexus · Operations Lead
                    </div>
                    <h1 className="dashboard-header-title">Executive Dashboard</h1>
                    <div className="dashboard-meta-bar">
                        <span>User: <b>{user.name || "Executive"}</b></span>
                        <span style={{ color: "#cbd5e1" }}>•</span>
                        <span>Team: <b className="dashboard-meta-pill" style={{ background: "#eff6ff", color: "#1d4ed8", borderColor: "#bfdbfe" }}>{user.teamCode || "N/A"}</b></span>
                        <span style={{ color: "#cbd5e1" }}>•</span>
                        <span>Batches: <b>{orders.length}</b></span>
                    </div>
                </div>

                <div style={{ display: "flex", gap: "8px", alignItems: "center", flexWrap: "wrap" }}>
                    <button
                        type="button"
                        onClick={() => navigate("/executive-planning")}
                        className="app-btn app-btn-outline"
                        style={{ fontWeight: "700", borderColor: "#bfdbfe", color: "#1d4ed8" }}
                    >
                        <TargetIcon size={14} /> Planning ({activePlansCount})
                    </button>
                    <button
                        type="button"
                        onClick={() => navigate("/executive-checklists")}
                        className="app-btn app-btn-outline"
                        style={{ fontWeight: "700", borderColor: "#a7f3d0", color: "#047857", background: "#ecfdf5" }}
                    >
                        <ClipboardCheckIcon size={14} /> Checklists ({checklistSummary?.teamCompletionRate ?? 0}%)
                    </button>
                    <button
                        type="button"
                        onClick={() => navigate("/executive-brands")}
                        className="app-btn app-btn-outline"
                        style={{ fontWeight: "700" }}
                    >
                        <BuildingIcon size={14} /> Brands
                    </button>
                    <button
                        type="button"
                        onClick={() => navigate("/executive-analytics")}
                        className="app-btn app-btn-outline"
                        style={{ fontWeight: "700" }}
                    >
                        <AnalyticsIcon size={14} /> Master Analytics
                    </button>
                    <button
                        type="button"
                        onClick={() => navigate("/executive-addresses")}
                        className="app-btn app-btn-outline"
                        style={{ fontWeight: "700" }}
                    >
                        <MapPinIcon size={14} /> Address Book
                    </button>
                    {isVerifierExec && (
                        <button
                            type="button"
                            onClick={() => navigate("/executive-brand-approvals")}
                            className="app-btn app-btn-outline"
                            style={{ fontWeight: "700", background: "#fffbeb", borderColor: "#fcd34d", color: "#92400e" }}
                        >
                            <ShieldCheckIcon size={14} /> Brand Approvals
                        </button>
                    )}
                    <button
                        type="button"
                        onClick={() => navigate("/executive-add-order")}
                        className="app-btn"
                        style={{ background: "#2563eb", color: "#ffffff", fontWeight: "700", padding: "9px 15px" }}
                    >
                        <PlusIcon size={14} /> New Order / Cart
                    </button>
                </div>
            </div>

            {/* METRICS SUMMARY */}
            <OrderSummary orders={orders} />

            {/* PIPELINE STEPPER */}
            <PipelineStepper role="executive" />

            {/* FRONT DASHBOARD COLLABORATION: DIRECT CHAT + TEAM CHECKLIST OVERSIGHT */}
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 340px), 1fr))", gap: "18px", marginBottom: "18px" }}>
                <DashboardChatWidget compact />

                <div className="saas-card" style={{ padding: "18px 20px", display: "flex", flexDirection: "column", justifyContent: "space-between", background: "#ffffff", border: "1px solid #e2e8f0" }}>
                    <div>
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "12px", gap: "8px" }}>
                            <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                                <div style={{ width: "30px", height: "30px", borderRadius: "8px", background: "#059669", color: "#ffffff", display: "flex", alignItems: "center", justifyContent: "center" }}>
                                    <ClipboardCheckIcon size={15} />
                                </div>
                                <div>
                                    <h3 style={{ margin: 0, fontSize: "14.5px", fontWeight: 800, color: "#0f172a" }}>Mediator Daily Checklists (Today)</h3>
                                    <span style={{ fontSize: "11px", color: "#64748b" }}>
                                        {checklistSummary
                                            ? `${checklistSummary.totalCompleted || 0}/${checklistSummary.totalTasks || 0} tasks done across ${checklistSummary.mediatorsCount || 0} mediators`
                                            : "Auto-synced daily tasks & compliance"}
                                    </span>
                                </div>
                            </div>
                            <button
                                type="button"
                                onClick={() => navigate("/executive-checklists")}
                                style={{ border: "1px solid #a7f3d0", background: "#ecfdf5", color: "#047857", borderRadius: "7px", padding: "5px 10px", fontSize: "11.5px", fontWeight: 700, cursor: "pointer", display: "inline-flex", alignItems: "center", gap: "4px" }}
                            >
                                All Checklists <ArrowUpRightIcon size={12} />
                            </button>
                        </div>

                        {checklistEntries.length === 0 ? (
                            <div style={{ padding: "28px 12px", textAlign: "center", color: "#94a3b8", fontSize: "12.5px" }}>
                                No mediator checklists tracked for today yet.
                            </div>
                        ) : (
                            <div style={{ display: "flex", flexDirection: "column", gap: "8px", maxHeight: "230px", overflowY: "auto" }}>
                                {checklistEntries.slice(0, 6).map((e) => {
                                    const pct = e.checklist?.completionRate || 0;
                                    return (
                                        <div
                                            key={e.mediator?._id}
                                            style={{ padding: "8px 11px", background: "#f8fafc", border: "1px solid #e2e8f0", borderRadius: "8px", display: "flex", alignItems: "center", justifyContent: "space-between", gap: "10px" }}
                                        >
                                            <div style={{ flex: 1, minWidth: 0 }}>
                                                <div style={{ display: "flex", justifyContent: "space-between", fontSize: "12.5px", fontWeight: 700, color: "#0f172a", marginBottom: "4px" }}>
                                                    <span>{e.mediator?.name} ({e.mediator?.mediatorCode})</span>
                                                    <span style={{ color: pct === 100 ? "#059669" : "#2563eb" }}>
                                                        {e.checklist?.completedCount || 0}/{e.checklist?.totalCount || 0} ({pct}%)
                                                    </span>
                                                </div>
                                                <div style={{ height: "5px", background: "#e2e8f0", borderRadius: "999px", overflow: "hidden" }}>
                                                    <div style={{ width: `${pct}%`, height: "100%", background: pct >= 80 ? "#059669" : "#2563eb" }} />
                                                </div>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        )}
                    </div>

                    <div
                        onClick={() => navigate("/executive-planning")}
                        style={{
                            marginTop: "12px",
                            padding: "10px 12px",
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
                            <b>Order Planning Section:</b> {activePlansCount} active execution plan(s) visible to team
                        </div>
                        <span style={{ fontSize: "11.5px", fontWeight: 700, color: "#2563eb" }}>Manage Plans →</span>
                    </div>
                </div>
            </div>

            {/* ACTION HUBS */}
            <div className="action-hubs-container">
                {/* STAGES */}
                <div className="action-hub-section">
                    <div className="action-hub-header" style={{ marginBottom: "14px", paddingBottom: "10px" }}>
                        <h2 className="action-hub-title">
                            <PackageIcon size={16} style={{ color: "#2563eb" }} /> Order Pipeline Stages
                        </h2>
                    </div>

                    <div className="action-cards-grid">
                        {[
                            { stage: "Stage 1", title: "Unassigned", path: "/executive-pending-order", cta: "Assign", icon: <PackageIcon size={15} /> },
                            { stage: "Stage 2", title: "Advance Payment", path: "/executive-pending-payment", cta: "Open", icon: <CreditCardIcon size={15} /> },
                            { stage: "Stage 3", title: "Assigned", path: "/executive-assigned-order", cta: "Open", icon: <SendIcon size={15} /> },
                            { stage: "Stage 4", title: "In Progress", path: "/executive-in_progress-order", cta: "Open", icon: <ClockIcon size={15} /> },
                            { stage: "Stage 5", title: "Pending Refund", path: "/executive-pending_refund-order", cta: "Open", icon: <RefreshIcon size={15} /> },
                            { stage: "Stage 6", title: "Verify Deliveries", path: "/executive-verify-orders", cta: "Inspect", icon: <SearchIcon size={15} /> },
                            { stage: "Stage 7", title: "Completed", path: "/executive-completed-order", cta: "Open", icon: <CheckCircleIcon size={15} /> },
                        ].map((c) => (
                            <div key={c.path} className="action-card" onClick={() => navigate(c.path)}>
                                <div className="action-card-top">
                                    <div className="action-card-icon">{c.icon}</div>
                                    <div>
                                        <span style={{ fontSize: "11px", fontWeight: "700", color: "#2563eb" }}>{c.stage}</span>
                                        <h3 className="action-card-title">{c.title}</h3>
                                    </div>
                                </div>
                                <div className="action-card-footer">
                                    <span>{c.cta}</span>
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
                            <ScaleIcon size={16} style={{ color: "#059669" }} /> Finance &amp; Balance Settlement
                        </h2>
                    </div>

                    <div className="action-cards-grid">
                        <div className="action-card" onClick={() => navigate("/executive-mediator-sent-payment")}>
                            <div className="action-card-top">
                                <div className="action-card-icon"><RefreshIcon size={15} /></div>
                                <div><h3 className="action-card-title">Verify Refunds</h3></div>
                            </div>
                            <div className="action-card-footer"><span>Review</span><span>→</span></div>
                        </div>

                        <div className="action-card" onClick={() => navigate("/executive-balance")}>
                            <div className="action-card-top">
                                <div className="action-card-icon"><ScaleIcon size={15} /></div>
                                <div><h3 className="action-card-title">Balance Settlement (Mediator &amp; Brand)</h3></div>
                            </div>
                            <div className="action-card-footer"><span>Manage</span><span>→</span></div>
                        </div>

                        <div className="action-card" onClick={() => navigate("/executive-mediator-earnings")}>
                            <div className="action-card-top">
                                <div className="action-card-icon"><WalletIcon size={15} /></div>
                                <div><h3 className="action-card-title">Mediator Earnings</h3></div>
                            </div>
                            <div className="action-card-footer"><span>Breakdown</span><span>→</span></div>
                        </div>
                    </div>
                </div>

                {/* TEAM & ACCOUNTS */}
                <div className="action-hub-section">
                    <div className="action-hub-header" style={{ marginBottom: "14px", paddingBottom: "10px" }}>
                        <h2 className="action-hub-title">
                            <UsersIcon size={16} style={{ color: "#2563eb" }} /> Team, Planning &amp; Accounts
                        </h2>
                    </div>

                    <div className="action-cards-grid">
                        <div className="action-card" onClick={() => navigate("/executive-planning")}>
                            <div className="action-card-top">
                                <div className="action-card-icon"><TargetIcon size={15} /></div>
                                <div><h3 className="action-card-title">Planning Section</h3></div>
                            </div>
                            <div className="action-card-footer"><span>Open</span><span>→</span></div>
                        </div>
                        <div className="action-card" onClick={() => navigate("/executive-checklists")}>
                            <div className="action-card-top">
                                <div className="action-card-icon"><ClipboardCheckIcon size={15} /></div>
                                <div><h3 className="action-card-title">Mediator Checklists</h3></div>
                            </div>
                            <div className="action-card-footer"><span>Track History</span><span>→</span></div>
                        </div>
                        <div className="action-card" onClick={() => navigate("/executive-mediators")}>
                            <div className="action-card-top">
                                <div className="action-card-icon"><UsersIcon size={15} /></div>
                                <div><h3 className="action-card-title">Mediators</h3></div>
                            </div>
                            <div className="action-card-footer"><span>View</span><span>→</span></div>
                        </div>
                        <div className="action-card" onClick={() => navigate("/signup-mediator")}>
                            <div className="action-card-top">
                                <div className="action-card-icon"><UserPlusIcon size={15} /></div>
                                <div><h3 className="action-card-title">Add Mediator</h3></div>
                            </div>
                            <div className="action-card-footer"><span>Create</span><span>→</span></div>
                        </div>
                        <div className="action-card" onClick={() => navigate("/signup-brand")}>
                            <div className="action-card-top">
                                <div className="action-card-icon"><TagIcon size={15} /></div>
                                <div><h3 className="action-card-title">Add Brand</h3></div>
                            </div>
                            <div className="action-card-footer"><span>Create</span><span>→</span></div>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}
