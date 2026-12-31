import { useState, useEffect, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import {
    fetchOrderPlans,
    fetchPlanningContext,
    createOrderPlan,
    updateOrderPlan,
    deleteOrderPlan,
    acknowledgeOrderPlan,
} from "../../services/planning";
import {
    TargetIcon,
    PlusIcon,
    CheckCircleIcon,
    CalendarIcon,
    UsersIcon,
    BuildingIcon,
    MessageSquareIcon,
    TrashIcon,
    EditIcon,
    ClockIcon,
    XIcon,
} from "../../component/common/Icons";
import "../../styles/theme.css";

export default function OrderPlanningPage() {
    const navigate = useNavigate();
    const user = JSON.parse(localStorage.getItem("user") || "{}");
    const isExecutive = user?.role === "executive" || user?.role === "admin";

    const [plans, setPlans] = useState([]);
    const [contextData, setContextData] = useState({ orders: [], mediators: [], brands: [] });
    const [loading, setLoading] = useState(true);
    const [statusFilter, setStatusFilter] = useState("all");
    const [showModal, setShowModal] = useState(false);
    const [editingPlan, setEditingPlan] = useState(null);
    const [saving, setSaving] = useState(false);
    const [toast, setToast] = useState("");

    const emptyForm = {
        title: "",
        brandUserId: "",
        brandName: "",
        linkedOrderIds: [],
        platform: "Amazon",
        targetUnits: "",
        dailyTargetUnits: "",
        deadlineDate: "",
        priority: "high",
        dispatchStrategy: "Balance Warehouse & Empty units daily · prioritize aging batches first",
        reviewGuidelines: "Upload clean review + invoice proof within 48h of delivery with valid buyer profile link.",
        idSafetyRule: "Maintain 14-day cooldown per ASIN on each Amazon/Flipkart Buyer ID.",
        notes: "",
        assignedMediatorIds: [],
        notifyMediators: true,
    };
    const [form, setForm] = useState(emptyForm);

    const loadAll = useCallback(async () => {
        try {
            setLoading(true);
            const [plansRes, ctxRes] = await Promise.all([
                fetchOrderPlans(statusFilter),
                isExecutive ? fetchPlanningContext() : Promise.resolve(null),
            ]);
            if (plansRes.data?.success) {
                setPlans(plansRes.data.plans || []);
            }
            if (ctxRes?.data?.success) {
                setContextData({
                    orders: ctxRes.data.orders || [],
                    mediators: ctxRes.data.mediators || [],
                    brands: ctxRes.data.brands || [],
                });
            }
        } catch (err) {
            console.error("Failed to load planning section:", err);
        } finally {
            setLoading(false);
        }
    }, [statusFilter, isExecutive]);

    useEffect(() => {
        loadAll();
    }, [loadAll]);

    const openCreate = () => {
        setEditingPlan(null);
        setForm(emptyForm);
        setShowModal(true);
    };

    const openEdit = (p) => {
        setEditingPlan(p);
        setForm({
            title: p.title || "",
            brandUserId: p.brandUserId?._id || p.brandUserId || "",
            brandName: p.brandName || p.brandUserId?.brand || "",
            linkedOrderIds: (p.linkedOrderIds || []).map((o) => o._id || o),
            platform: p.platform || "Amazon",
            targetUnits: p.targetUnits ?? "",
            dailyTargetUnits: p.dailyTargetUnits ?? "",
            deadlineDate: p.deadlineDate ? String(p.deadlineDate).slice(0, 10) : "",
            priority: p.priority || "normal",
            dispatchStrategy: p.dispatchStrategy || "",
            reviewGuidelines: p.reviewGuidelines || "",
            idSafetyRule: p.idSafetyRule || "",
            notes: p.notes || "",
            assignedMediatorIds: (p.assignedMediatorIds || []).map((m) => m._id || m),
            notifyMediators: false,
        });
        setShowModal(true);
    };

    const toggleLinkedOrder = (orderId) => {
        setForm((prev) => {
            const exists = prev.linkedOrderIds.includes(orderId);
            const nextIds = exists
                ? prev.linkedOrderIds.filter((x) => x !== orderId)
                : [...prev.linkedOrderIds, orderId];
            // Auto-sum target units when selecting batches
            const summedUnits = nextIds.reduce((acc, id) => {
                const found = contextData.orders.find((o) => o._id === id);
                return acc + (Number(found?.quantity) || 0);
            }, 0);
            return {
                ...prev,
                linkedOrderIds: nextIds,
                targetUnits: prev.targetUnits || (summedUnits > 0 ? String(summedUnits) : ""),
            };
        });
    };

    const toggleMediatorAssign = (medId) => {
        setForm((prev) => ({
            ...prev,
            assignedMediatorIds: prev.assignedMediatorIds.includes(medId)
                ? prev.assignedMediatorIds.filter((x) => x !== medId)
                : [...prev.assignedMediatorIds, medId],
        }));
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (!form.title.trim()) return;
        try {
            setSaving(true);
            const payload = {
                ...form,
                targetUnits: Number(form.targetUnits) || 0,
                dailyTargetUnits: Number(form.dailyTargetUnits) || 0,
            };
            if (editingPlan) {
                await updateOrderPlan(editingPlan._id, payload);
                setToast("Order plan updated cleanly.");
            } else {
                await createOrderPlan(payload);
                setToast("Order plan published & team notified.");
            }
            setShowModal(false);
            loadAll();
            setTimeout(() => setToast(""), 3500);
        } catch (err) {
            alert(err?.response?.data?.message || "Failed to save order plan.");
        } finally {
            setSaving(false);
        }
    };

    const handleStatusChange = async (plan, status) => {
        try {
            await updateOrderPlan(plan._id, { status });
            loadAll();
        } catch (err) {
            console.error(err);
        }
    };

    const handleDelete = async (planId) => {
        if (!window.confirm("Remove this order plan permanently?")) return;
        try {
            await deleteOrderPlan(planId);
            loadAll();
        } catch (err) {
            console.error(err);
        }
    };

    const handleAcknowledge = async (plan) => {
        try {
            await acknowledgeOrderPlan(plan._id);
            setToast(`Acknowledged "${plan.title}" — Executive notified.`);
            loadAll();
            setTimeout(() => setToast(""), 3500);
        } catch (err) {
            console.error(err);
        }
    };

    const priorityStyle = {
        urgent: { bg: "#fef2f2", color: "#b91c1c", border: "#fecaca", label: "Urgent" },
        high: { bg: "#fffbeb", color: "#92400e", border: "#fde68a", label: "High Priority" },
        normal: { bg: "#eff6ff", color: "#1d4ed8", border: "#bfdbfe", label: "Standard" },
    };

    return (
        <div style={{ padding: "20px 24px 60px", maxWidth: "1440px", margin: "0 auto" }}>
            {/* Top Header */}
            <div className="saas-card" style={{ padding: "20px 24px", marginBottom: "18px", display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "14px", borderTop: "3px solid #2563eb" }}>
                <div>
                    <div style={{ display: "inline-flex", alignItems: "center", gap: "6px", fontSize: "11.5px", fontWeight: 700, color: "#1d4ed8", background: "#eff6ff", border: "1px solid #bfdbfe", padding: "3px 10px", borderRadius: "999px", marginBottom: "6px" }}>
                        <TargetIcon size={12} />
                        <span>{isExecutive ? "Executive Planning Studio" : "Executive Order Plan (Read-Only)"}</span>
                    </div>
                    <h1 style={{ margin: 0, fontSize: "24px", fontWeight: 800, color: "#0f172a" }}>
                        Campaign &amp; Order Execution Planning
                    </h1>
                    <p style={{ margin: "3px 0 0", fontSize: "13px", color: "#64748b" }}>
                        {isExecutive
                            ? "Build brand-linked order execution plans, pacing targets, and buyer ID safety rules synced straight to your mediators."
                            : "Review your Executive's active brand & batch plans, daily pacing targets, and compliance instructions. Editing is restricted to Executives."}
                    </p>
                </div>

                <div style={{ display: "flex", gap: "8px", alignItems: "center", flexWrap: "wrap" }}>
                    <div style={{ display: "flex", gap: "5px", background: "#f8fafc", padding: "4px", borderRadius: "8px", border: "1px solid #e2e8f0" }}>
                        {["all", "active", "completed"].map((st) => (
                            <button
                                key={st}
                                type="button"
                                onClick={() => setStatusFilter(st)}
                                style={{
                                    border: "none",
                                    borderRadius: "6px",
                                    padding: "5px 11px",
                                    fontSize: "12px",
                                    fontWeight: 700,
                                    cursor: "pointer",
                                    background: statusFilter === st ? "#2563eb" : "transparent",
                                    color: statusFilter === st ? "#ffffff" : "#475569",
                                    textTransform: "capitalize",
                                }}
                            >
                                {st}
                            </button>
                        ))}
                    </div>

                    {isExecutive && (
                        <button
                            type="button"
                            onClick={openCreate}
                            className="saas-btn"
                            style={{ background: "#059669", color: "#ffffff", padding: "9px 16px" }}
                        >
                            <PlusIcon size={14} />
                            <span>Create Order Plan</span>
                        </button>
                    )}
                </div>
            </div>

            {toast && (
                <div style={{ background: "#ecfdf5", border: "1px solid #a7f3d0", color: "#047857", padding: "10px 14px", borderRadius: "8px", fontSize: "13px", fontWeight: 700, marginBottom: "14px" }}>
                    {toast}
                </div>
            )}

            {loading ? (
                <div className="saas-card" style={{ padding: "50px", textAlign: "center", color: "#64748b" }}>
                    <ClockIcon size={24} /> <div style={{ marginTop: "8px", fontWeight: 600 }}>Loading Order Plans...</div>
                </div>
            ) : plans.length === 0 ? (
                <div className="saas-card" style={{ padding: "54px 20px", textAlign: "center" }}>
                    <TargetIcon size={32} style={{ color: "#94a3b8" }} />
                    <h3 style={{ margin: "10px 0 4px", fontSize: "16px", fontWeight: 700, color: "#0f172a" }}>No Order Plans Yet</h3>
                    <p style={{ margin: 0, fontSize: "13px", color: "#64748b" }}>
                        {isExecutive ? "Create your first campaign execution plan so mediators stay aligned on targets and buyer ID rules." : "Your Executive has not published any active order plan yet."}
                    </p>
                </div>
            ) : (
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(390px, 1fr))", gap: "16px" }}>
                    {plans.map((p) => {
                        const pr = priorityStyle[p.priority] || priorityStyle.normal;
                        const prog = p.progress || {};
                        const pct = prog.completionPercent || 0;
                        return (
                            <div key={p._id} className="saas-card" style={{ padding: "18px 20px", display: "flex", flexDirection: "column", justifyContent: "space-between", gap: "14px" }}>
                                <div>
                                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "8px", marginBottom: "10px" }}>
                                        <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
                                            <span style={{ background: pr.bg, color: pr.color, border: `1px solid ${pr.border}`, fontSize: "11px", fontWeight: 700, padding: "2px 8px", borderRadius: "999px" }}>
                                                {pr.label}
                                            </span>
                                            <span style={{ background: p.status === "completed" ? "#ecfdf5" : "#eff6ff", color: p.status === "completed" ? "#047857" : "#1d4ed8", fontSize: "11px", fontWeight: 700, padding: "2px 8px", borderRadius: "999px", textTransform: "capitalize" }}>
                                                {p.status}
                                            </span>
                                            <span style={{ background: "#f1f5f9", color: "#334155", fontSize: "11px", fontWeight: 600, padding: "2px 8px", borderRadius: "999px" }}>
                                                {p.platform || "All Platforms"}
                                            </span>
                                        </div>
                                        {p.deadlineDate && (
                                            <span style={{ fontSize: "11px", fontWeight: 600, color: "#475569", display: "inline-flex", alignItems: "center", gap: "4px" }}>
                                                <CalendarIcon size={12} /> {new Date(p.deadlineDate).toLocaleDateString("en-IN", { day: "2-digit", month: "short" })}
                                            </span>
                                        )}
                                    </div>

                                    <h3 style={{ margin: "0 0 4px", fontSize: "16.5px", fontWeight: 800, color: "#0f172a" }}>{p.title}</h3>
                                    <div style={{ display: "flex", gap: "10px", flexWrap: "wrap", fontSize: "12px", color: "#475569", marginBottom: "12px" }}>
                                        {(p.brandName || p.brandUserId?.brand) && (
                                            <span style={{ display: "inline-flex", alignItems: "center", gap: "4px", fontWeight: 600, color: "#1d4ed8" }}>
                                                <BuildingIcon size={12} /> {p.brandName || p.brandUserId?.brand}
                                            </span>
                                        )}
                                        <span style={{ display: "inline-flex", alignItems: "center", gap: "4px" }}>
                                            <UsersIcon size={12} /> {(p.assignedMediatorIds || []).length > 0 ? p.assignedMediatorIds.map((m) => m.name).join(", ") : "All Team Mediators"}
                                        </span>
                                    </div>

                                    {/* Live Progress */}
                                    <div style={{ background: "#f8fafc", border: "1px solid #e2e8f0", borderRadius: "8px", padding: "10px 12px", marginBottom: "12px" }}>
                                        <div style={{ display: "flex", justifyContent: "space-between", fontSize: "11.5px", fontWeight: 700, marginBottom: "5px" }}>
                                            <span style={{ color: "#334155" }}>
                                                Target: <b>{prog.effectiveTarget || p.targetUnits || 0}</b> units {p.dailyTargetUnits ? `• ${p.dailyTargetUnits}/day pace` : ""}
                                            </span>
                                            <span style={{ color: pct >= 80 ? "#059669" : "#2563eb" }}>
                                                {prog.linkedCompletedUnits || 0} Done ({pct}%)
                                            </span>
                                        </div>
                                        <div style={{ height: "7px", background: "#e2e8f0", borderRadius: "999px", overflow: "hidden" }}>
                                            <div style={{ width: `${pct}%`, height: "100%", background: pct >= 80 ? "#059669" : "#2563eb", transition: "width 0.3s ease" }} />
                                        </div>
                                    </div>

                                    {/* Linked Batches */}
                                    {(p.linkedOrderIds || []).length > 0 && (
                                        <div style={{ marginBottom: "10px" }}>
                                            <div style={{ fontSize: "11px", fontWeight: 700, color: "#64748b", textTransform: "uppercase", marginBottom: "4px" }}>Linked Order Batches</div>
                                            <div style={{ display: "flex", flexWrap: "wrap", gap: "5px" }}>
                                                {p.linkedOrderIds.map((ord) => (
                                                    <span key={ord._id} style={{ background: "#eff6ff", color: "#1e40af", border: "1px solid #bfdbfe", fontSize: "11px", fontWeight: 600, padding: "2px 8px", borderRadius: "6px" }}>
                                                        {ord.productName?.slice(0, 32)} ({ord.quantity}u)
                                                    </span>
                                                ))}
                                            </div>
                                        </div>
                                    )}

                                    {/* Domain Rules */}
                                    <div style={{ display: "flex", flexDirection: "column", gap: "6px", fontSize: "12px", color: "#334155" }}>
                                        {p.dispatchStrategy && (
                                            <div style={{ background: "#f8fafc", padding: "7px 10px", borderRadius: "6px", borderLeft: "3px solid #2563eb" }}>
                                                <b style={{ color: "#0f172a" }}>Dispatch &amp; Allocation:</b> {p.dispatchStrategy}
                                            </div>
                                        )}
                                        {p.idSafetyRule && (
                                            <div style={{ background: "#ecfdf5", padding: "7px 10px", borderRadius: "6px", borderLeft: "3px solid #059669" }}>
                                                <b style={{ color: "#065f46" }}>Buyer ID Safety:</b> {p.idSafetyRule}
                                            </div>
                                        )}
                                        {p.reviewGuidelines && (
                                            <div style={{ background: "#f8fafc", padding: "7px 10px", borderRadius: "6px", borderLeft: "3px solid #0284c7" }}>
                                                <b style={{ color: "#0f172a" }}>Review Standard:</b> {p.reviewGuidelines}
                                            </div>
                                        )}
                                        {p.notes && (
                                            <div style={{ fontSize: "11.5px", color: "#475569", paddingTop: "2px" }}>
                                                <b>Notes:</b> {p.notes}
                                            </div>
                                        )}
                                    </div>
                                </div>

                                {/* Footer Actions */}
                                <div style={{ borderTop: "1px solid #f1f5f9", paddingTop: "12px", display: "flex", justifyContent: "space-between", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                                    {isExecutive ? (
                                        <>
                                            <span style={{ fontSize: "11px", color: "#059669", fontWeight: 700 }}>
                                                {(p.acknowledgments || []).length} Mediator Acknowledged
                                            </span>
                                            <div style={{ display: "flex", gap: "6px" }}>
                                                {p.status === "active" && (
                                                    <button
                                                        type="button"
                                                        onClick={() => handleStatusChange(p, "completed")}
                                                        style={{ border: "1px solid #a7f3d0", background: "#ecfdf5", color: "#047857", borderRadius: "6px", padding: "5px 9px", fontSize: "11.5px", fontWeight: 700, cursor: "pointer" }}
                                                    >
                                                        Mark Done
                                                    </button>
                                                )}
                                                <button
                                                    type="button"
                                                    onClick={() => openEdit(p)}
                                                    style={{ border: "1px solid #bfdbfe", background: "#eff6ff", color: "#1d4ed8", borderRadius: "6px", padding: "5px 9px", fontSize: "11.5px", fontWeight: 700, cursor: "pointer", display: "inline-flex", alignItems: "center", gap: "4px" }}
                                                >
                                                    <EditIcon size={11} /> Edit
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => handleDelete(p._id)}
                                                    style={{ border: "1px solid #fecaca", background: "#fef2f2", color: "#dc2626", borderRadius: "6px", padding: "5px 8px", fontSize: "11.5px", fontWeight: 700, cursor: "pointer" }}
                                                >
                                                    <TrashIcon size={11} />
                                                </button>
                                            </div>
                                        </>
                                    ) : (
                                        <>
                                            {p.isAcknowledged ? (
                                                <span style={{ fontSize: "11.5px", color: "#059669", fontWeight: 700, display: "inline-flex", alignItems: "center", gap: "4px" }}>
                                                    <CheckCircleIcon size={13} /> Plan Acknowledged
                                                </span>
                                            ) : (
                                                <button
                                                    type="button"
                                                    onClick={() => handleAcknowledge(p)}
                                                    style={{ border: "none", background: "#059669", color: "#ffffff", borderRadius: "7px", padding: "6px 12px", fontSize: "12px", fontWeight: 700, cursor: "pointer", display: "inline-flex", alignItems: "center", gap: "5px" }}
                                                >
                                                    <CheckCircleIcon size={12} /> Acknowledge Plan
                                                </button>
                                            )}
                                            <button
                                                type="button"
                                                onClick={() => navigate("/messages")}
                                                style={{ border: "1px solid #bfdbfe", background: "#eff6ff", color: "#1d4ed8", borderRadius: "7px", padding: "6px 11px", fontSize: "12px", fontWeight: 700, cursor: "pointer", display: "inline-flex", alignItems: "center", gap: "5px" }}
                                            >
                                                <MessageSquareIcon size={12} /> Ask in Chat
                                            </button>
                                        </>
                                    )}
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}

            {/* EXECUTIVE CREATE/EDIT PLAN MODAL */}
            {showModal && isExecutive && (
                <div
                    style={{ position: "fixed", inset: 0, background: "rgba(15, 23, 42, 0.45)", backdropFilter: "blur(4px)", zIndex: 9999, display: "flex", alignItems: "center", justifyContent: "center", padding: "16px" }}
                    onClick={() => setShowModal(false)}
                >
                    <div
                        className="saas-card"
                        style={{ maxWidth: "680px", width: "100%", maxHeight: "90vh", overflowY: "auto", padding: "22px 24px" }}
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "14px" }}>
                            <h2 style={{ margin: 0, fontSize: "18px", fontWeight: 800, color: "#0f172a" }}>
                                {editingPlan ? "Update Execution Plan" : "Create New Order Execution Plan"}
                            </h2>
                            <button type="button" onClick={() => setShowModal(false)} style={{ border: "none", background: "#f1f5f9", borderRadius: "6px", width: "28px", height: "28px", cursor: "pointer", color: "#475569" }}>
                                <XIcon size={14} />
                            </button>
                        </div>

                        <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
                            <div>
                                <label style={{ display: "block", fontSize: "12px", fontWeight: 700, color: "#334155", marginBottom: "4px" }}>Plan Title *</label>
                                <input type="text" required className="saas-input" placeholder="e.g. Week 4 Amazon Empty/Warehouse Push" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
                            </div>

                            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: "10px" }}>
                                <div>
                                    <label style={{ display: "block", fontSize: "12px", fontWeight: 700, color: "#334155", marginBottom: "4px" }}>Brand</label>
                                    <select
                                        className="saas-select"
                                        value={form.brandUserId}
                                        onChange={(e) => {
                                            const bObj = contextData.brands.find((b) => b._id === e.target.value);
                                            setForm({ ...form, brandUserId: e.target.value, brandName: bObj?.brand || bObj?.name || "" });
                                        }}
                                    >
                                        <option value="">All / Multi-Brand</option>
                                        {contextData.brands.map((b) => (
                                            <option key={b._id} value={b._id}>{b.brand || b.name}</option>
                                        ))}
                                    </select>
                                </div>
                                <div>
                                    <label style={{ display: "block", fontSize: "12px", fontWeight: 700, color: "#334155", marginBottom: "4px" }}>Platform</label>
                                    <select className="saas-select" value={form.platform} onChange={(e) => setForm({ ...form, platform: e.target.value })}>
                                        {["Amazon", "Flipkart", "Myntra", "Nykaa", "Meesho", "All Platforms"].map((p) => (
                                            <option key={p} value={p}>{p}</option>
                                        ))}
                                    </select>
                                </div>
                                <div>
                                    <label style={{ display: "block", fontSize: "12px", fontWeight: 700, color: "#334155", marginBottom: "4px" }}>Priority</label>
                                    <select className="saas-select" value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value })}>
                                        <option value="urgent">Urgent</option>
                                        <option value="high">High</option>
                                        <option value="normal">Normal</option>
                                    </select>
                                </div>
                            </div>

                            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: "10px" }}>
                                <div>
                                    <label style={{ display: "block", fontSize: "12px", fontWeight: 700, color: "#334155", marginBottom: "4px" }}>Target Units</label>
                                    <input type="number" min="0" className="saas-input" placeholder="e.g. 50" value={form.targetUnits} onChange={(e) => setForm({ ...form, targetUnits: e.target.value })} />
                                </div>
                                <div>
                                    <label style={{ display: "block", fontSize: "12px", fontWeight: 700, color: "#334155", marginBottom: "4px" }}>Daily Pace Target</label>
                                    <input type="number" min="0" className="saas-input" placeholder="e.g. 10/day" value={form.dailyTargetUnits} onChange={(e) => setForm({ ...form, dailyTargetUnits: e.target.value })} />
                                </div>
                                <div>
                                    <label style={{ display: "block", fontSize: "12px", fontWeight: 700, color: "#334155", marginBottom: "4px" }}>Deadline Date</label>
                                    <input type="date" className="saas-input" value={form.deadlineDate} onChange={(e) => setForm({ ...form, deadlineDate: e.target.value })} />
                                </div>
                            </div>

                            {contextData.orders.length > 0 && (
                                <div>
                                    <label style={{ display: "block", fontSize: "12px", fontWeight: 700, color: "#334155", marginBottom: "4px" }}>Link Order Batches (Auto-tracks completion)</label>
                                    <div style={{ maxHeight: "110px", overflowY: "auto", border: "1px solid #cbd5e1", borderRadius: "8px", padding: "6px 8px", display: "flex", flexWrap: "wrap", gap: "6px" }}>
                                        {contextData.orders.slice(0, 30).map((ord) => {
                                            const active = form.linkedOrderIds.includes(ord._id);
                                            return (
                                                <button
                                                    key={ord._id}
                                                    type="button"
                                                    onClick={() => toggleLinkedOrder(ord._id)}
                                                    style={{
                                                        border: active ? "1px solid #2563eb" : "1px solid #e2e8f0",
                                                        background: active ? "#eff6ff" : "#f8fafc",
                                                        color: active ? "#1d4ed8" : "#475569",
                                                        borderRadius: "6px",
                                                        padding: "4px 8px",
                                                        fontSize: "11px",
                                                        fontWeight: 600,
                                                        cursor: "pointer",
                                                    }}
                                                >
                                                    {ord.brand}: {ord.productName?.slice(0, 24)} ({ord.quantity}u)
                                                </button>
                                            );
                                        })}
                                    </div>
                                </div>
                            )}

                            {contextData.mediators.length > 0 && (
                                <div>
                                    <label style={{ display: "block", fontSize: "12px", fontWeight: 700, color: "#334155", marginBottom: "4px" }}>Assign Mediators (leave empty for Entire Team)</label>
                                    <div style={{ display: "flex", flexWrap: "wrap", gap: "6px" }}>
                                        {contextData.mediators.map((m) => {
                                            const picked = form.assignedMediatorIds.includes(m._id);
                                            return (
                                                <button
                                                    key={m._id}
                                                    type="button"
                                                    onClick={() => toggleMediatorAssign(m._id)}
                                                    style={{
                                                        border: picked ? "1px solid #059669" : "1px solid #cbd5e1",
                                                        background: picked ? "#ecfdf5" : "#ffffff",
                                                        color: picked ? "#047857" : "#475569",
                                                        borderRadius: "999px",
                                                        padding: "3px 10px",
                                                        fontSize: "11.5px",
                                                        fontWeight: 600,
                                                        cursor: "pointer",
                                                    }}
                                                >
                                                    {m.name} ({m.mediatorCode})
                                                </button>
                                            );
                                        })}
                                    </div>
                                </div>
                            )}

                            <div>
                                <label style={{ display: "block", fontSize: "12px", fontWeight: 700, color: "#334155", marginBottom: "4px" }}>Dispatch &amp; Allocation Strategy</label>
                                <input type="text" className="saas-input" value={form.dispatchStrategy} onChange={(e) => setForm({ ...form, dispatchStrategy: e.target.value })} />
                            </div>
                            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px" }}>
                                <div>
                                    <label style={{ display: "block", fontSize: "12px", fontWeight: 700, color: "#334155", marginBottom: "4px" }}>Buyer ID Safety Rule</label>
                                    <input type="text" className="saas-input" value={form.idSafetyRule} onChange={(e) => setForm({ ...form, idSafetyRule: e.target.value })} />
                                </div>
                                <div>
                                    <label style={{ display: "block", fontSize: "12px", fontWeight: 700, color: "#334155", marginBottom: "4px" }}>Review Submission Standard</label>
                                    <input type="text" className="saas-input" value={form.reviewGuidelines} onChange={(e) => setForm({ ...form, reviewGuidelines: e.target.value })} />
                                </div>
                            </div>
                            <div>
                                <label style={{ display: "block", fontSize: "12px", fontWeight: 700, color: "#334155", marginBottom: "4px" }}>Additional Instructions / Notes</label>
                                <textarea rows={2} className="saas-input" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} placeholder="Specific instructions for mediators..." />
                            </div>

                            {!editingPlan && (
                                <label style={{ display: "flex", alignItems: "center", gap: "8px", fontSize: "12.5px", fontWeight: 600, color: "#1d4ed8", cursor: "pointer" }}>
                                    <input type="checkbox" checked={form.notifyMediators} onChange={(e) => setForm({ ...form, notifyMediators: e.target.checked })} />
                                    Send instant chat &amp; pop-up notification to assigned mediators
                                </label>
                            )}

                            <div style={{ display: "flex", justifyContent: "flex-end", gap: "8px", marginTop: "6px" }}>
                                <button type="button" onClick={() => setShowModal(false)} className="saas-btn saas-btn-outline">Cancel</button>
                                <button type="submit" disabled={saving} className="saas-btn" style={{ background: "#2563eb", color: "#ffffff" }}>
                                    {saving ? "Saving..." : editingPlan ? "Save Changes" : "Publish Plan"}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
}
