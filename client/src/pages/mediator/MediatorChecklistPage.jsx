import { useState, useEffect, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import {
    fetchMyDailyChecklist,
    toggleMyChecklistTask,
} from "../../services/checklist";
import {
    ClipboardCheckIcon,
    CalendarIcon,
    CheckCircleIcon,
    ArrowUpRightIcon,
    ClockIcon,
    HistoryIcon,
    RefreshIcon,
} from "../../component/common/Icons";
import "../../styles/theme.css";

export default function MediatorChecklistPage() {
    const navigate = useNavigate();
    const [checklist, setChecklist] = useState(null);
    const [history, setHistory] = useState([]);
    const [todayKey, setTodayKey] = useState("");
    const [selectedDate, setSelectedDate] = useState("");
    const [loading, setLoading] = useState(true);
    const [togglingKey, setTogglingKey] = useState(null);

    const loadChecklist = useCallback(async (date = null) => {
        try {
            setLoading(true);
            const res = await fetchMyDailyChecklist(date);
            if (res.data?.success) {
                setTodayKey(res.data.todayKey);
                if (!selectedDate) setSelectedDate(res.data.todayKey);
                setChecklist(res.data.checklist);
                setHistory(res.data.history || []);
            }
        } catch (err) {
            console.error("Failed to fetch daily checklist:", err);
        } finally {
            setLoading(false);
        }
    }, [selectedDate]);

    useEffect(() => {
        loadChecklist(selectedDate || null);
    }, [selectedDate, loadChecklist]);

    const handleToggle = async (task) => {
        try {
            setTogglingKey(task.key);
            const res = await toggleMyChecklistTask(task.key, {
                completed: !task.completed,
                dateKey: checklist?.dateKey || selectedDate,
            });
            if (res.data?.success) {
                setChecklist(res.data.checklist);
                setHistory((prev) =>
                    prev.map((h) => (h.dateKey === res.data.checklist.dateKey ? res.data.checklist : h))
                );
            }
        } catch (err) {
            console.error("Failed to toggle task:", err);
        } finally {
            setTogglingKey(null);
        }
    };

    const rate = checklist?.completionRate || 0;
    const isViewingToday = !todayKey || selectedDate === todayKey;

    const categoryColors = {
        reviews: { bg: "#fffbeb", color: "#b45309", border: "#fde68a", label: "Reviews" },
        orders: { bg: "#eff6ff", color: "#1d4ed8", border: "#bfdbfe", label: "Orders" },
        proofs: { bg: "#f0f9ff", color: "#0369a1", border: "#bae6fd", label: "Proofs" },
        finance: { bg: "#ecfdf5", color: "#047857", border: "#a7f3d0", label: "Finance" },
        planning: { bg: "#eef2ff", color: "#3730a3", border: "#c7d2fe", label: "Plan" },
        compliance: { bg: "#f1f5f9", color: "#334155", border: "#cbd5e1", label: "IDs" },
    };

    return (
        <div style={{ padding: "20px 24px 60px", maxWidth: "1440px", margin: "0 auto" }}>
            <div className="saas-card" style={{ padding: "20px 24px", marginBottom: "18px", display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "14px", borderTop: "3px solid #059669" }}>
                <div>
                    <div style={{ display: "inline-flex", alignItems: "center", gap: "6px", fontSize: "11.5px", fontWeight: 700, color: "#047857", background: "#ecfdf5", border: "1px solid #a7f3d0", padding: "3px 10px", borderRadius: "999px", marginBottom: "6px" }}>
                        <ClipboardCheckIcon size={12} /> Auto-Generated Daily Checklist &amp; History
                    </div>
                    <h1 style={{ margin: 0, fontSize: "24px", fontWeight: 800, color: "#0f172a" }}>
                        My Daily Operations Checklist
                    </h1>
                    <p style={{ margin: "3px 0 0", fontSize: "13px", color: "#64748b" }}>
                        Automatically synced daily with your orders, proofs, rejected reviews, and plans. Previous days remain logged for tracking.
                    </p>
                </div>

                <div style={{ display: "flex", gap: "8px", alignItems: "center", flexWrap: "wrap" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: "6px", background: "#f8fafc", border: "1px solid #cbd5e1", padding: "5px 10px", borderRadius: "8px" }}>
                        <CalendarIcon size={14} style={{ color: "#2563eb" }} />
                        <input
                            type="date"
                            value={selectedDate || todayKey}
                            max={todayKey || undefined}
                            onChange={(e) => setSelectedDate(e.target.value)}
                            style={{ border: "none", background: "transparent", fontSize: "12.5px", fontWeight: 600, color: "#0f172a", outline: "none" }}
                        />
                    </div>
                    <button
                        type="button"
                        onClick={() => loadChecklist(selectedDate || todayKey)}
                        className="saas-btn saas-btn-outline"
                        style={{ fontSize: "12px", padding: "7px 12px" }}
                    >
                        <RefreshIcon size={13} /> Sync Now
                    </button>
                </div>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1.6fr) minmax(290px, 1fr)", gap: "18px", alignItems: "start" }}>
                {/* Checklist Card */}
                <div className="saas-card" style={{ padding: "20px 22px" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "14px", flexWrap: "wrap", gap: "8px" }}>
                        <div>
                            <h2 style={{ margin: 0, fontSize: "17px", fontWeight: 800, color: "#0f172a" }}>
                                {isViewingToday ? `Today (${checklist?.dateKey || todayKey})` : `Checklist Record: ${selectedDate}`}
                            </h2>
                            <span style={{ fontSize: "12px", color: "#64748b" }}>
                                {checklist?.completedCount || 0} of {checklist?.totalCount || 0} tasks completed
                            </span>
                        </div>
                        <span style={{
                            padding: "5px 12px",
                            borderRadius: "999px",
                            fontSize: "13px",
                            fontWeight: 800,
                            background: rate === 100 ? "#ecfdf5" : "#eff6ff",
                            color: rate === 100 ? "#047857" : "#1d4ed8",
                            border: `1px solid ${rate === 100 ? "#a7f3d0" : "#bfdbfe"}`,
                        }}>
                            {rate}% Complete
                        </span>
                    </div>

                    <div style={{ height: "8px", background: "#f1f5f9", borderRadius: "999px", overflow: "hidden", marginBottom: "16px", border: "1px solid #e2e8f0" }}>
                        <div style={{ width: `${rate}%`, height: "100%", background: rate >= 80 ? "#059669" : "#2563eb", transition: "width 0.3s ease" }} />
                    </div>

                    {loading ? (
                        <div style={{ padding: "40px", textAlign: "center", color: "#64748b" }}>
                            <ClockIcon size={22} /> Generating checklist...
                        </div>
                    ) : !checklist || !(checklist.tasks || []).length ? (
                        <div style={{ padding: "36px", textAlign: "center", color: "#94a3b8", fontSize: "13px" }}>
                            No checklist record stored for this date.
                        </div>
                    ) : (
                        <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
                            {checklist.tasks.map((task) => {
                                const cat = categoryColors[task.category] || categoryColors.orders;
                                return (
                                    <div
                                        key={task.key}
                                        style={{
                                            padding: "12px 14px",
                                            borderRadius: "10px",
                                            border: task.completed ? "1px solid #a7f3d0" : task.priority === "urgent" ? "1.5px solid #fca5a5" : "1px solid #e2e8f0",
                                            background: task.completed ? "#f0fdf9" : "#ffffff",
                                            display: "flex",
                                            justifyContent: "space-between",
                                            alignItems: "center",
                                            gap: "12px",
                                            flexWrap: "wrap",
                                        }}
                                    >
                                        <div style={{ display: "flex", alignItems: "flex-start", gap: "11px", flex: 1, minWidth: "240px" }}>
                                            <input
                                                type="checkbox"
                                                checked={Boolean(task.completed)}
                                                disabled={togglingKey === task.key}
                                                onChange={() => handleToggle(task)}
                                                style={{ width: "18px", height: "18px", accentColor: "#059669", marginTop: "2px", cursor: "pointer" }}
                                            />
                                            <div>
                                                <div style={{ display: "flex", alignItems: "center", gap: "6px", flexWrap: "wrap" }}>
                                                    <span style={{
                                                        fontSize: "13.5px",
                                                        fontWeight: 700,
                                                        color: task.completed ? "#065f46" : "#0f172a",
                                                        textDecoration: task.completed ? "line-through" : "none",
                                                    }}>
                                                        {task.title}
                                                    </span>
                                                    <span style={{ background: cat.bg, color: cat.color, border: `1px solid ${cat.border}`, fontSize: "10px", fontWeight: 700, padding: "1px 6px", borderRadius: "999px" }}>
                                                        {cat.label}
                                                    </span>
                                                </div>
                                                <div style={{ fontSize: "12px", color: "#64748b", marginTop: "2px" }}>
                                                    {task.description}
                                                </div>
                                                {task.completedAt && (
                                                    <div style={{ fontSize: "10.5px", color: "#059669", marginTop: "3px", fontWeight: 600 }}>
                                                        Completed at {new Date(task.completedAt).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}
                                                    </div>
                                                )}
                                            </div>
                                        </div>

                                        {task.linkPath && (
                                            <button
                                                type="button"
                                                onClick={() => navigate(task.linkPath)}
                                                style={{
                                                    border: "1px solid #bfdbfe",
                                                    background: "#eff6ff",
                                                    color: "#1d4ed8",
                                                    borderRadius: "7px",
                                                    padding: "6px 10px",
                                                    fontSize: "11.5px",
                                                    fontWeight: 700,
                                                    cursor: "pointer",
                                                    display: "inline-flex",
                                                    alignItems: "center",
                                                    gap: "4px",
                                                }}
                                            >
                                                <span>Open</span>
                                                <ArrowUpRightIcon size={12} />
                                            </button>
                                        )}
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </div>

                {/* History Tracker Card */}
                <div className="saas-card" style={{ padding: "18px 20px" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "12px" }}>
                        <HistoryIcon size={16} style={{ color: "#2563eb" }} />
                        <h3 style={{ margin: 0, fontSize: "15px", fontWeight: 800, color: "#0f172a" }}>
                            Checklist History Log ({history.length} days)
                        </h3>
                    </div>

                    <div style={{ display: "flex", flexDirection: "column", gap: "8px", maxHeight: "540px", overflowY: "auto" }}>
                        {history.map((h) => {
                            const active = h.dateKey === (selectedDate || todayKey);
                            return (
                                <button
                                    key={h.dateKey}
                                    type="button"
                                    onClick={() => setSelectedDate(h.dateKey)}
                                    style={{
                                        border: active ? "1.5px solid #2563eb" : "1px solid #e2e8f0",
                                        background: active ? "#eff6ff" : "#ffffff",
                                        borderRadius: "9px",
                                        padding: "10px 12px",
                                        cursor: "pointer",
                                        display: "flex",
                                        justifyContent: "space-between",
                                        alignItems: "center",
                                        width: "100%",
                                        textAlign: "left",
                                    }}
                                >
                                    <div>
                                        <div style={{ fontSize: "13px", fontWeight: 700, color: "#0f172a" }}>
                                            {h.dateKey === todayKey ? `${h.dateKey} (Today)` : h.dateKey}
                                        </div>
                                        <div style={{ fontSize: "11.5px", color: "#64748b", marginTop: "2px" }}>
                                            {h.completedCount}/{h.totalCount} completed
                                        </div>
                                    </div>
                                    <span style={{
                                        display: "inline-flex",
                                        alignItems: "center",
                                        gap: "4px",
                                        fontSize: "12px",
                                        fontWeight: 800,
                                        color: h.completionRate === 100 ? "#059669" : "#2563eb",
                                    }}>
                                        {h.completionRate === 100 && <CheckCircleIcon size={13} />}
                                        {h.completionRate}%
                                    </span>
                                </button>
                            );
                        })}
                    </div>
                </div>
            </div>
        </div>
    );
}
