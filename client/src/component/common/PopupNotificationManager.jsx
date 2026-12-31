import { useState, useEffect, useCallback, useRef } from "react";
import { useNavigate } from "react-router-dom";
import {
    fetchUnreadComm,
    markPopupsSeen,
    markNotificationsRead,
} from "../../services/comm";
import {
    BellIcon,
    MessageSquareIcon,
    WalletIcon,
    PackageIcon,
    CheckCircleIcon,
    AlertTriangleIcon,
    XIcon,
    ArrowUpRightIcon,
} from "./Icons";

export default function PopupNotificationManager({ onUnreadChange }) {
    const navigate = useNavigate();
    const [popups, setPopups] = useState([]);
    const [recentNotifs, setRecentNotifs] = useState([]);
    const [unreadNotifs, setUnreadNotifs] = useState(0);
    const [unreadChat, setUnreadChat] = useState(0);
    const [bellOpen, setBellOpen] = useState(false);
    const shownIdsRef = useRef(new Set());
    const dropdownRef = useRef(null);
    const isPollingRef = useRef(false);

    const token = localStorage.getItem("token");

    const pollComm = useCallback(async () => {
        if (!token || isPollingRef.current) return;
        isPollingRef.current = true;
        try {
            const res = await fetchUnreadComm();
            if (!res.data?.success) return;

            const uNotif = res.data.unreadNotificationsCount || 0;
            const uChat = res.data.unreadChatCount || 0;
            const newPopups = res.data.popupNotifications || [];
            const recent = res.data.recentNotifications || [];

            setUnreadNotifs(uNotif);
            setUnreadChat(uChat);
            setRecentNotifs(recent);
            if (onUnreadChange) {
                onUnreadChange({ unreadNotifs: uNotif, unreadChat: uChat, unreadByPeer: res.data.unreadByPeer || {} });
            }

            const freshToDisplay = newPopups.filter((n) => !shownIdsRef.current.has(n._id));
            if (freshToDisplay.length > 0) {
                freshToDisplay.forEach((n) => shownIdsRef.current.add(n._id));
                setPopups((prev) => [...freshToDisplay, ...prev].slice(0, 4));
                // Auto-mark as seen in popup on server so reloading won't endlessly re-toast same notification
                markPopupsSeen(freshToDisplay.map((n) => n._id)).catch(() => {});
            }
        } catch {
            // Silent fail during transient offline periods
        } finally {
            isPollingRef.current = false;
        }
    }, [token, onUnreadChange]);

    useEffect(() => {
        pollComm();
        const interval = setInterval(() => {
            if (document.visibilityState === "visible") {
                pollComm();
            }
        }, 20000);
        const onForce = () => pollComm();
        window.addEventListener("universal-nexus:refresh-comm", onForce);
        return () => {
            clearInterval(interval);
            window.removeEventListener("universal-nexus:refresh-comm", onForce);
        };
    }, [pollComm]);

    // Auto-dismiss toasts after 8s
    useEffect(() => {
        if (!popups.length) return;
        const timer = setTimeout(() => {
            setPopups((prev) => prev.slice(0, -1));
        }, 8000);
        return () => clearTimeout(timer);
    }, [popups]);

    useEffect(() => {
        const handleClickOutside = (e) => {
            if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
                setBellOpen(false);
            }
        };
        document.addEventListener("mousedown", handleClickOutside);
        return () => document.removeEventListener("mousedown", handleClickOutside);
    }, []);

    const getTone = (type) => {
        if (type === "money_sent" || type === "balance_payment") {
            return { bg: "#ecfdf5", border: "#a7f3d0", color: "#047857", accent: "#059669", icon: <WalletIcon size={15} /> };
        }
        if (type === "new_order" || type === "plan_updated") {
            return { bg: "#eff6ff", border: "#bfdbfe", color: "#1d4ed8", accent: "#2563eb", icon: <PackageIcon size={15} /> };
        }
        if (type === "checklist_nudge" || type === "review_rejected") {
            return { bg: "#fffbeb", border: "#fde68a", color: "#92400e", accent: "#d97706", icon: <AlertTriangleIcon size={15} /> };
        }
        if (type === "review_resubmitted") {
            return { bg: "#ecfdf5", border: "#a7f3d0", color: "#047857", accent: "#059669", icon: <CheckCircleIcon size={15} /> };
        }
        return { bg: "#eff6ff", border: "#bfdbfe", color: "#1d4ed8", accent: "#2563eb", icon: <MessageSquareIcon size={15} /> };
    };

    const handleOpenNotification = async (notif) => {
        setPopups((prev) => prev.filter((p) => p._id !== notif._id));
        setBellOpen(false);
        markNotificationsRead([notif._id]).catch(() => {});
        setUnreadNotifs((c) => Math.max(0, c - 1));
        if (notif.linkPath) {
            navigate(notif.linkPath);
        } else {
            navigate("/messages");
        }
    };

    const handleMarkAllRead = async () => {
        await markNotificationsRead([]).catch(() => {});
        setRecentNotifs((prev) => prev.map((n) => ({ ...n, isRead: true })));
        setUnreadNotifs(0);
    };

    const totalBadge = unreadNotifs + unreadChat;

    return (
        <>
            {/* HEADER NOTIFICATION BELL & DROPDOWN */}
            <div ref={dropdownRef} style={{ position: "relative", display: "inline-flex", alignItems: "center", gap: "8px" }}>
                <button
                    type="button"
                    onClick={() => navigate("/messages")}
                    title="Messages & Team Chat"
                    style={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: "6px",
                        padding: "6px 10px",
                        borderRadius: "8px",
                        border: "1px solid #dbeafe",
                        background: unreadChat > 0 ? "#eff6ff" : "#ffffff",
                        color: unreadChat > 0 ? "#1d4ed8" : "#475569",
                        fontSize: "12px",
                        fontWeight: 600,
                        cursor: "pointer",
                    }}
                >
                    <MessageSquareIcon size={14} />
                    <span className="hide-on-xs">Chat</span>
                    {unreadChat > 0 && (
                        <span style={{
                            background: "#2563eb",
                            color: "#ffffff",
                            borderRadius: "999px",
                            padding: "0 6px",
                            fontSize: "10.5px",
                            fontWeight: 700,
                            lineHeight: "17px",
                        }}>
                            {unreadChat}
                        </span>
                    )}
                </button>

                <button
                    type="button"
                    onClick={() => setBellOpen((o) => !o)}
                    title="Alerts & Notifications"
                    aria-label="Open notifications"
                    style={{
                        position: "relative",
                        display: "inline-flex",
                        alignItems: "center",
                        justifyContent: "center",
                        width: "34px",
                        height: "34px",
                        borderRadius: "8px",
                        border: "1px solid #e2e8f0",
                        background: bellOpen ? "#eff6ff" : "#ffffff",
                        color: bellOpen ? "#2563eb" : "#475569",
                        cursor: "pointer",
                    }}
                >
                    <BellIcon size={15} />
                    {totalBadge > 0 && (
                        <span style={{
                            position: "absolute",
                            top: "-4px",
                            right: "-4px",
                            minWidth: "17px",
                            height: "17px",
                            borderRadius: "999px",
                            background: "#059669",
                            color: "#ffffff",
                            fontSize: "10px",
                            fontWeight: 800,
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            padding: "0 4px",
                            border: "2px solid #ffffff",
                        }}>
                            {totalBadge > 99 ? "99+" : totalBadge}
                        </span>
                    )}
                </button>

                {bellOpen && (
                    <div
                        style={{
                            position: "absolute",
                            top: "42px",
                            right: 0,
                            width: "min(370px, 90vw)",
                            background: "#ffffff",
                            border: "1px solid #e2e8f0",
                            borderRadius: "12px",
                            boxShadow: "0 14px 36px rgba(15, 23, 42, 0.14)",
                            zIndex: 1200,
                            overflow: "hidden",
                        }}
                    >
                        <div style={{
                            padding: "12px 14px",
                            borderBottom: "1px solid #f1f5f9",
                            display: "flex",
                            justifyContent: "space-between",
                            alignItems: "center",
                            background: "#f8fafc",
                        }}>
                            <div>
                                <div style={{ fontSize: "13px", fontWeight: 800, color: "#0f172a" }}>Notifications</div>
                                <div style={{ fontSize: "11px", color: "#64748b" }}>{unreadNotifs} unread alert(s)</div>
                            </div>
                            <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
                                {unreadNotifs > 0 && (
                                    <button
                                        type="button"
                                        onClick={handleMarkAllRead}
                                        style={{ border: "none", background: "transparent", color: "#2563eb", fontSize: "11.5px", fontWeight: 700, cursor: "pointer" }}
                                    >
                                        Mark all read
                                    </button>
                                )}
                                <button
                                    type="button"
                                    onClick={() => { setBellOpen(false); navigate("/messages"); }}
                                    style={{ border: "1px solid #bfdbfe", background: "#eff6ff", color: "#1d4ed8", borderRadius: "6px", padding: "3px 8px", fontSize: "11px", fontWeight: 700, cursor: "pointer" }}
                                >
                                    Open Chat
                                </button>
                            </div>
                        </div>

                        <div style={{ maxHeight: "340px", overflowY: "auto" }}>
                            {recentNotifs.length === 0 ? (
                                <div style={{ padding: "28px 16px", textAlign: "center", fontSize: "12.5px", color: "#94a3b8" }}>
                                    No recent notifications yet.
                                </div>
                            ) : (
                                recentNotifs.map((n) => {
                                    const t = getTone(n.type);
                                    return (
                                        <div
                                            key={n._id}
                                            onClick={() => handleOpenNotification(n)}
                                            style={{
                                                padding: "11px 14px",
                                                borderBottom: "1px solid #f1f5f9",
                                                background: n.isRead ? "#ffffff" : "#f8faff",
                                                cursor: "pointer",
                                                display: "flex",
                                                gap: "10px",
                                                alignItems: "flex-start",
                                            }}
                                        >
                                            <div style={{
                                                width: "28px",
                                                height: "28px",
                                                borderRadius: "8px",
                                                background: t.bg,
                                                color: t.color,
                                                border: `1px solid ${t.border}`,
                                                display: "flex",
                                                alignItems: "center",
                                                justifyContent: "center",
                                                flexShrink: 0,
                                                marginTop: "2px",
                                            }}>
                                                {t.icon}
                                            </div>
                                            <div style={{ flex: 1, minWidth: 0 }}>
                                                <div style={{ display: "flex", justifyContent: "space-between", gap: "6px", alignItems: "center" }}>
                                                    <span style={{ fontSize: "12.5px", fontWeight: n.isRead ? 600 : 800, color: "#0f172a" }}>{n.title}</span>
                                                    {!n.isRead && <span style={{ width: "7px", height: "7px", borderRadius: "50%", background: "#2563eb", flexShrink: 0 }} />}
                                                </div>
                                                <div style={{ fontSize: "11.5px", color: "#475569", marginTop: "2px", lineHeight: 1.4 }}>{n.body}</div>
                                                <div style={{ fontSize: "10.5px", color: "#94a3b8", marginTop: "4px" }}>
                                                    {new Date(n.createdAt).toLocaleString("en-IN", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" })}
                                                </div>
                                            </div>
                                        </div>
                                    );
                                })
                            )}
                        </div>
                    </div>
                )}
            </div>

            {/* FLOATING REAL-TIME POP-UP NOTIFICATIONS */}
            {popups.length > 0 && (
                <div
                    style={{
                        position: "fixed",
                        top: "68px",
                        right: "20px",
                        zIndex: 9999,
                        display: "flex",
                        flexDirection: "column",
                        gap: "10px",
                        width: "min(360px, 90vw)",
                        pointerEvents: "none",
                    }}
                >
                    {popups.map((p) => {
                        const t = getTone(p.type);
                        return (
                            <div
                                key={p._id}
                                style={{
                                    pointerEvents: "auto",
                                    background: "#ffffff",
                                    border: `1.5px solid ${t.border}`,
                                    borderLeft: `4px solid ${t.accent}`,
                                    borderRadius: "12px",
                                    padding: "12px 14px",
                                    boxShadow: "0 12px 28px rgba(15, 23, 42, 0.14)",
                                    display: "flex",
                                    gap: "10px",
                                    alignItems: "flex-start",
                                    animation: "fadeIn 0.25s ease-out",
                                }}
                            >
                                <div style={{
                                    width: "32px",
                                    height: "32px",
                                    borderRadius: "8px",
                                    background: t.bg,
                                    color: t.color,
                                    display: "flex",
                                    alignItems: "center",
                                    justifyContent: "center",
                                    flexShrink: 0,
                                }}>
                                    {t.icon}
                                </div>
                                <div style={{ flex: 1, minWidth: 0 }}>
                                    <div style={{ fontSize: "12.5px", fontWeight: 800, color: "#0f172a" }}>{p.title}</div>
                                    <div style={{ fontSize: "11.5px", color: "#475569", marginTop: "2px", lineHeight: 1.4 }}>{p.body}</div>
                                    <div style={{ display: "flex", gap: "8px", marginTop: "8px" }}>
                                        <button
                                            type="button"
                                            onClick={() => handleOpenNotification(p)}
                                            style={{
                                                border: "none",
                                                background: t.accent,
                                                color: "#ffffff",
                                                borderRadius: "6px",
                                                padding: "4px 10px",
                                                fontSize: "11px",
                                                fontWeight: 700,
                                                cursor: "pointer",
                                                display: "inline-flex",
                                                alignItems: "center",
                                                gap: "4px",
                                            }}
                                        >
                                            <span>Open</span>
                                            <ArrowUpRightIcon size={11} />
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => setPopups((prev) => prev.filter((x) => x._id !== p._id))}
                                            style={{
                                                border: "1px solid #e2e8f0",
                                                background: "#f8fafc",
                                                color: "#64748b",
                                                borderRadius: "6px",
                                                padding: "4px 9px",
                                                fontSize: "11px",
                                                fontWeight: 600,
                                                cursor: "pointer",
                                            }}
                                        >
                                            Dismiss
                                        </button>
                                    </div>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => setPopups((prev) => prev.filter((x) => x._id !== p._id))}
                                    style={{ border: "none", background: "transparent", color: "#94a3b8", cursor: "pointer", padding: "2px" }}
                                    aria-label="Close popup"
                                >
                                    <XIcon size={13} />
                                </button>
                            </div>
                        );
                    })}
                </div>
            )}
        </>
    );
}
