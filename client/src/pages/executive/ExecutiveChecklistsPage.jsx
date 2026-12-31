import { useState, useEffect, useCallback } from "react";
import {
    fetchTeamDailyChecklists,
    fetchMediatorChecklistHistory,
    nudgeMediatorFromChecklist,
} from "../../services/checklist";
import {
    ClipboardCheckIcon,
    CalendarIcon,
    BellIcon,
    HistoryIcon,
    CheckCircleIcon,
    ClockIcon,
    SendIcon,
    XIcon,
    AvatarInitial,
    RefreshIcon,
} from "../../component/common/Icons";
import "../../styles/theme.css";

export default function ExecutiveChecklistsPage() {
    const [dateKey, setDateKey] = useState("");
    const [todayKey, setTodayKey] = useState("");
    const [teamSummary, setTeamSummary] = useState({});
    const [entries, setEntries] = useState([]);
    const [loading, setLoading] = useState(true);
    const [nudgeModal, setNudgeModal] = useState({ open: false, mediator: null, message: "", sending: false });
    const [historyModal, setHistoryModal] = useState({ open: false, mediator: null, history: [], loading: false });
    const [toast, setToast] = useState("");

    const loadTeamChecklists = useCallback(async (targetDate = null) => {
        try {
            setLoading(true);
            const res = await fetchTeamDailyChecklists(targetDate);
            if (res.data?.success) {
                setTodayKey(res.data.todayKey);
                if (!dateKey) setDateKey(res.data.dateKey);
                setTeamSummary(res.data.teamSummary || {});
                setEntries(res.data.entries || []);
            }
        } catch (err) {
            console.error("Failed to fetch team checklists:", err);
        } finally {
            setLoading(false);
        }
    }, [dateKey]);

    useEffect(() => {
        loadTeamChecklists(dateKey || null);
    }, [dateKey, loadTeamChecklists]);

    const handleSendNudge = async (e) => {
        e.preventDefault();
        if (!nudgeModal.mediator) return;
        try {
            setNudgeModal((p) => ({ ...p, sending: true }));
            await nudgeMediatorFromChecklist(nudgeModal.mediator._id, {
                message: nudgeModal.message,
                dateKey: dateKey || todayKey,
            });
            setToast(`Reminder sent to ${nudgeModal.mediator.name} via Chat & Notification.`);
            setNudgeModal({ open: false, mediator: null, message: "", sending: false });
            loadTeamChecklists(dateKey || todayKey);
            setTimeout(() => setToast(""), 3500);
        } catch (err) {
            alert(err?.response?.data?.message || "Failed to send reminder.");
            setNudgeModal((p) => ({ ...p, sending: false }));
        }
    };

    const handleViewHistory = async (mediator) => {
        setHistoryModal({ open: true, mediator, history: [], loading: true });
        try {
            const res = await fetchMediatorChecklistHistory(mediator._id);
            if (res.data?.success) {
                setHistoryModal({ open: true, mediator, history: res.data.history || [], loading: false });
            }
        } catch {
            setHistoryModal((p) => ({ ...p, loading: false }));
        }
    };

    return (
        <div style={{ padding: "20px 24px 60px", maxWidth: "1440px", margin: "0 auto" }}>
            <div className="saas-card" style={{ padding: "20px 24px", marginBottom: "18px", display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "14px", borderTop: "3px solid #2563eb" }}>
                <div>
                    <div style={{ display: "inline-flex", alignItems: "center", gap: "6px", fontSize: "11.5px", fontWeight: 700, color: "#1d4ed8", background: "#eff6ff", border: "1px solid #bfdbfe", padding: "3px 10px", borderRadius: "999px", marginBottom: "6px" }}>
                        <ClipboardCheckIcon size={12} /> Team Checklist Oversight &amp; History
                    </div>
                    <h1 style={{ margin: 0, fontSize: "24px", fontWeight: 800, color: "#0f172a" }}>
                        Mediator Daily Checklists
                    </h1>
                    <p style={{ margin: "3px 0 0", fontSize: "13px", color: "#64748b" }}>
                        Monitor automatically generated daily checklists across all mediators, track completed vs pending tasks, and nudge via chat.
                    </p>
                </div>

                <div style={{ display: "flex", gap: "8px", alignItems: "center", flexWrap: "wrap" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: "6px", background: "#f8fafc", border: "1px solid #cbd5e1", padding: "5px 10px", borderRadius: "8px" }}>
                        <CalendarIcon size={14} style={{ color: "#2563eb" }} />
                        <input
                            type="date"
                            value={dateKey || todayKey}
                            max={todayKey || undefined}
                            onChange={(e) => setDateKey(e.target.value)}
                            style={{ border: "none", background: "transparent", fontSize: "12.5px", fontWeight: 600, color: "#0f172a", outline: "none" }}
                        />
                    </div>
                    <button
                        type="button"
                        onClick={() => loadTeamChecklists(dateKey || todayKey)}
                        className="saas-btn saas-btn-outline"
                        style={{ padding: "7px 12px", fontSize: "12px" }}
                    >
                        <RefreshIcon size={13} /> Refresh
                    </button>
                </div>
            </div>

            {toast && (
                <div style={{ background: "#ecfdf5", border: "1px solid #a7f3d0", color: "#047857", padding: "10px 14px", borderRadius: "8px", fontSize: "13px", fontWeight: 700, marginBottom: "14px" }}>
                    {toast}
                </div>
            )}

            {/* Team Summary Strip */}
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: "12px", marginBottom: "18px" }}>
                <div className="saas-card" style={{ padding: "14px 16px" }}>
                    <div style={{ fontSize: "11px", fontWeight: 700, color: "#64748b", textTransform: "uppercase" }}>Active Mediators</div>
                    <div style={{ fontSize: "22px", fontWeight: 800, color: "#0f172a", marginTop: "4px" }}>{teamSummary.mediatorsCount || 0}</div>
                </div>
                <div className="saas-card" style={{ padding: "14px 16px" }}>
                    <div style={{ fontSize: "11px", fontWeight: 700, color: "#059669", textTransform: "uppercase" }}>Completed Tasks</div>
                    <div style={{ fontSize: "22px", fontWeight: 800, color: "#059669", marginTop: "4px" }}>{teamSummary.totalCompleted || 0}</div>
                </div>
                <div className="saas-card" style={{ padding: "14px 16px" }}>
                    <div style={{ fontSize: "11px", fontWeight: 700, color: "#d97706", textTransform: "uppercase" }}>Pending Tasks</div>
                    <div style={{ fontSize: "22px", fontWeight: 800, color: "#d97706", marginTop: "4px" }}>{teamSummary.pendingTasks || 0}</div>
                </div>
                <div className="saas-card" style={{ padding: "14px 16px" }}>
                    <div style={{ fontSize: "11px", fontWeight: 700, color: "#2563eb", textTransform: "uppercase" }}>Team Completion Rate</div>
                    <div style={{ fontSize: "22px", fontWeight: 800, color: "#2563eb", marginTop: "4px" }}>{teamSummary.teamCompletionRate || 0}%</div>
                </div>
            </div>

            {loading ? (
                <div className="saas-card" style={{ padding: "48px", textAlign: "center", color: "#64748b" }}>
                    <ClockIcon size={22} /> Loading team checklists...
                </div>
            ) : entries.length === 0 ? (
                <div className="saas-card" style={{ padding: "48px", textAlign: "center", color: "#94a3b8" }}>
                    No mediators registered in your team yet.
                </div>
            ) : (
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(380px, 1fr))", gap: "16px" }}>
                    {entries.map((entry) => {
                        const med = entry.mediator;
                        const cl = entry.checklist || {};
                        const tasks = cl.tasks || [];
                        const pending = Math.max(0, (cl.totalCount || 0) - (cl.completedCount || 0));
                        const rate = cl.completionRate || 0;

                        return (
                            <div key={med._id} className="saas-card" style={{ padding: "18px 20px", display: "flex", flexDirection: "column", justifyContent: "space-between", gap: "12px" }}>
                                <div>
                                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "10px", marginBottom: "10px" }}>
                                        <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                                            <AvatarInitial name={med.name} size={34} />
                                            <div>
                                                <div style={{ fontSize: "15px", fontWeight: 800, color: "#0f172a" }}>{med.name}</div>
                                                <div style={{ fontSize: "11.5px", color: "#64748b" }}>
                                                    Code: <b>{med.mediatorCode}</b> • 14d Avg: <b style={{ color: "#2563eb" }}>{entry.avgCompliance}%</b>
                                                </div>
                                            </div>
                                        </div>

                                        <span style={{
                                            padding: "4px 10px",
                                            borderRadius: "999px",
                                            fontSize: "12px",
                                            fontWeight: 800,
                                            background: rate === 100 ? "#ecfdf5" : rate >= 50 ? "#eff6ff" : "#fffbeb",
                                            color: rate === 100 ? "#047857" : rate >= 50 ? "#1d4ed8" : "#92400e",
                                        }}>
                                            {cl.completedCount || 0}/{cl.totalCount || 0} ({rate}%)
                                        </span>
                                    </div>

                                    <div style={{ height: "7px", background: "#f1f5f9", borderRadius: "999px", overflow: "hidden", marginBottom: "12px" }}>
                                        <div style={{ width: `${rate}%`, height: "100%", background: rate >= 80 ? "#059669" : "#2563eb" }} />
                                    </div>

                                    {/* Mini task list */}
                                    {tasks.length === 0 ? (
                                        <div style={{ fontSize: "12px", color: "#94a3b8", padding: "10px 0" }}>No checklist generated for {dateKey}.</div>
                                    ) : (
                                        <div style={{ display: "flex", flexDirection: "column", gap: "5px", maxHeight: "185px", overflowY: "auto" }}>
                                            {tasks.map((t) => (
                                                <div key={t.key} style={{ display: "flex", alignItems: "center", gap: "7px", fontSize: "12px", color: t.completed ? "#059669" : "#334155" }}>
                                                    {t.completed ? <CheckCircleIcon size={13} /> : <ClockIcon size={13} style={{ color: "#d97706" }} />}
                                                    <span style={{ textDecoration: t.completed ? "line-through" : "none", flex: 1 }}>{t.title}</span>
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                </div>

                                <div style={{ borderTop: "1px solid #f1f5f9", paddingTop: "10px", display: "flex", justifyContent: "space-between", alignItems: "center", gap: "8px" }}>
                                    <button
                                        type="button"
                                        onClick={() => handleViewHistory(med)}
                                        style={{ border: "1px solid #cbd5e1", background: "#f8fafc", color: "#334155", borderRadius: "7px", padding: "6px 10px", fontSize: "11.5px", fontWeight: 700, cursor: "pointer", display: "inline-flex", alignItems: "center", gap: "5px" }}
                                    >
                                        <HistoryIcon size={12} /> History ({(entry.recentDays || []).length}d)
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() =>
                                            setNudgeModal({
                                                open: true,
                                                mediator: med,
                                                message: `Reminder (${dateKey || todayKey}): You have ${pending} pending task(s) in your daily checklist. Please complete and submit proofs.`,
                                                sending: false,
                                            })
                                        }
                                        style={{ border: "none", background: "#2563eb", color: "#ffffff", borderRadius: "7px", padding: "6px 12px", fontSize: "11.5px", fontWeight: 700, cursor: "pointer", display: "inline-flex", alignItems: "center", gap: "5px" }}
                                    >
                                        <BellIcon size={12} /> Send Nudge
                                    </button>
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}

            {/* NUDGE MODAL */}
            {nudgeModal.open && (
                <div style={{ position: "fixed", inset: 0, background: "rgba(15, 23, 42, 0.45)", zIndex: 9999, display: "flex", alignItems: "center", justifyContent: "center", padding: "16px" }} onClick={() => setNudgeModal((p) => ({ ...p, open: false }))}>
                    <div className="saas-card" style={{ maxWidth: "460px", width: "100%", padding: "20px 22px" }} onClick={(e) => e.stopPropagation()}>
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "10px" }}>
                            <h3 style={{ margin: 0, fontSize: "16px", fontWeight: 800, color: "#0f172a" }}>
                                Send Checklist Notification to {nudgeModal.mediator?.name}
                            </h3>
                            <button type="button" onClick={() => setNudgeModal((p) => ({ ...p, open: false }))} style={{ border: "none", background: "transparent", cursor: "pointer", color: "#64748b" }}><XIcon size={14} /></button>
                        </div>
                        <form onSubmit={handleSendNudge} style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
                            <textarea rows={3} className="saas-input" value={nudgeModal.message} onChange={(e) => setNudgeModal((p) => ({ ...p, message: e.target.value }))} required />
                            <div style={{ display: "flex", justifyContent: "flex-end", gap: "8px" }}>
                                <button type="button" onClick={() => setNudgeModal((p) => ({ ...p, open: false }))} className="saas-btn saas-btn-outline">Cancel</button>
                                <button type="submit" disabled={nudgeModal.sending} className="saas-btn" style={{ background: "#059669", color: "#ffffff" }}>
                                    <SendIcon size={13} /> {nudgeModal.sending ? "Sending..." : "Send Chat & Popup"}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* HISTORY MODAL */}
            {historyModal.open && (
                <div style={{ position: "fixed", inset: 0, background: "rgba(15, 23, 42, 0.45)", zIndex: 9999, display: "flex", alignItems: "center", justifyContent: "center", padding: "16px" }} onClick={() => setHistoryModal((p) => ({ ...p, open: false }))}>
                    <div className="saas-card" style={{ maxWidth: "600px", width: "100%", maxHeight: "82vh", display: "flex", flexDirection: "column", padding: "20px 22px" }} onClick={(e) => e.stopPropagation()}>
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "12px" }}>
                            <h3 style={{ margin: 0, fontSize: "17px", fontWeight: 800, color: "#0f172a" }}>
                                Daily Checklist History — {historyModal.mediator?.name}
                            </h3>
                            <button type="button" onClick={() => setHistoryModal((p) => ({ ...p, open: false }))} style={{ border: "none", background: "transparent", cursor: "pointer", color: "#64748b" }}><XIcon size={14} /></button>
                        </div>
                        <div style={{ overflowY: "auto", flex: 1 }}>
                            {historyModal.loading ? (
                                <div style={{ padding: "30px", textAlign: "center", color: "#64748b" }}>Loading history...</div>
                            ) : historyModal.history.length === 0 ? (
                                <div style={{ padding: "30px", textAlign: "center", color: "#94a3b8" }}>No checklist records found yet.</div>
                            ) : (
                                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "12.5px" }}>
                                    <thead>
                                        <tr style={{ background: "#f8fafc", borderBottom: "1.5px solid #e2e8f0", textAlign: "left" }}>
                                            <th style={{ padding: "8px 10px" }}>Date</th>
                                            <th style={{ padding: "8px 10px" }}>Completed</th>
                                            <th style={{ padding: "8px 10px" }}>Pending</th>
                                            <th style={{ padding: "8px 10px" }}>Score</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {historyModal.history.map((h) => (
                                            <tr key={h._id} style={{ borderBottom: "1px solid #f1f5f9" }}>
                                                <td style={{ padding: "9px 10px", fontWeight: 700, color: "#0f172a" }}>{h.dateKey}</td>
                                                <td style={{ padding: "9px 10px", color: "#059669", fontWeight: 700 }}>{h.completedCount}</td>
                                                <td style={{ padding: "9px 10px", color: "#d97706", fontWeight: 700 }}>{Math.max(0, (h.totalCount || 0) - (h.completedCount || 0))}</td>
                                                <td style={{ padding: "9px 10px", fontWeight: 800, color: h.completionRate === 100 ? "#059669" : "#2563eb" }}>{h.completionRate}%</td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            )}
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
