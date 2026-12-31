import { useState, useEffect, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import DashboardChatWidget from "../../component/common/DashboardChatWidget";
import { fetchUnreadComm, markNotificationsRead } from "../../services/comm";
import { BellIcon, CheckIcon, WalletIcon, PackageIcon, AlertTriangleIcon, ArrowUpRightIcon } from "../../component/common/Icons";
import "../../styles/theme.css";

export default function MessagesPage() {
    const navigate = useNavigate();
    const [notifications, setNotifications] = useState([]);
    const [unreadCount, setUnreadCount] = useState(0);

    const loadAlerts = useCallback(async () => {
        try {
            const res = await fetchUnreadComm();
            if (res.data?.success) {
                setNotifications(res.data.recentNotifications || []);
                setUnreadCount(res.data.unreadNotificationsCount || 0);
            }
        } catch (err) {
            console.error("Failed to fetch notifications:", err);
        }
    }, []);

    useEffect(() => {
        loadAlerts();
    }, [loadAlerts]);

    const handleMarkAllRead = async () => {
        await markNotificationsRead([]);
        setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
        setUnreadCount(0);
        window.dispatchEvent(new CustomEvent("universal-nexus:refresh-comm"));
    };

    const getIcon = (type) => {
        if (type === "money_sent" || type === "balance_payment") return <WalletIcon size={14} />;
        if (type === "new_order" || type === "plan_updated") return <PackageIcon size={14} />;
        if (type === "checklist_nudge" || type === "review_rejected") return <AlertTriangleIcon size={14} />;
        return <BellIcon size={14} />;
    };

    return (
        <div style={{ padding: "20px 24px 60px", maxWidth: "1480px", margin: "0 auto" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "18px", flexWrap: "wrap", gap: "12px" }}>
                <div>
                    <h1 style={{ margin: 0, fontSize: "23px", fontWeight: 800, color: "#0f172a" }}>
                        Team Messages &amp; Live Alerts
                    </h1>
                    <p style={{ margin: "3px 0 0", fontSize: "13px", color: "#64748b" }}>
                        Direct Executive ↔ Mediator conversations, payment alerts, order assignments, and checklist reminders
                    </p>
                </div>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1.45fr) minmax(300px, 1fr)", gap: "18px", alignItems: "start" }}>
                <DashboardChatWidget compact={false} />

                <div className="saas-card" style={{ overflow: "hidden" }}>
                    <div style={{
                        padding: "13px 16px",
                        borderBottom: "1px solid #e2e8f0",
                        background: "#f8fafc",
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                    }}>
                        <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                            <BellIcon size={15} style={{ color: "#2563eb" }} />
                            <span style={{ fontSize: "14px", fontWeight: 800, color: "#0f172a" }}>
                                Notification Feed ({unreadCount} unread)
                            </span>
                        </div>
                        {unreadCount > 0 && (
                            <button
                                type="button"
                                onClick={handleMarkAllRead}
                                style={{
                                    border: "1px solid #bfdbfe",
                                    background: "#eff6ff",
                                    color: "#1d4ed8",
                                    borderRadius: "6px",
                                    padding: "4px 9px",
                                    fontSize: "11px",
                                    fontWeight: 700,
                                    cursor: "pointer",
                                    display: "inline-flex",
                                    alignItems: "center",
                                    gap: "4px",
                                }}
                            >
                                <CheckIcon size={11} /> Mark All Read
                            </button>
                        )}
                    </div>

                    <div style={{ maxHeight: "520px", overflowY: "auto" }}>
                        {notifications.length === 0 ? (
                            <div style={{ padding: "40px 20px", textAlign: "center", color: "#94a3b8", fontSize: "13px" }}>
                                No alerts received yet.
                            </div>
                        ) : (
                            notifications.map((n) => (
                                <div
                                    key={n._id}
                                    onClick={() => {
                                        if (n.linkPath) navigate(n.linkPath);
                                    }}
                                    style={{
                                        padding: "12px 15px",
                                        borderBottom: "1px solid #f1f5f9",
                                        background: n.isRead ? "#ffffff" : "#f0f9ff",
                                        cursor: n.linkPath ? "pointer" : "default",
                                        display: "flex",
                                        gap: "10px",
                                        alignItems: "flex-start",
                                    }}
                                >
                                    <div style={{
                                        width: "28px",
                                        height: "28px",
                                        borderRadius: "8px",
                                        background: "#eff6ff",
                                        color: "#2563eb",
                                        display: "flex",
                                        alignItems: "center",
                                        justifyContent: "center",
                                        flexShrink: 0,
                                    }}>
                                        {getIcon(n.type)}
                                    </div>
                                    <div style={{ flex: 1, minWidth: 0 }}>
                                        <div style={{ fontSize: "12.5px", fontWeight: 700, color: "#0f172a" }}>{n.title}</div>
                                        <div style={{ fontSize: "11.5px", color: "#475569", marginTop: "2px", lineHeight: 1.4 }}>{n.body}</div>
                                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: "5px" }}>
                                            <span style={{ fontSize: "10.5px", color: "#94a3b8" }}>
                                                {new Date(n.createdAt).toLocaleString("en-IN", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" })}
                                            </span>
                                            {n.linkPath && (
                                                <span style={{ fontSize: "11px", fontWeight: 700, color: "#2563eb", display: "inline-flex", alignItems: "center", gap: "2px" }}>
                                                    Open <ArrowUpRightIcon size={11} />
                                                </span>
                                            )}
                                        </div>
                                    </div>
                                </div>
                            ))
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
}
