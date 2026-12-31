import { useState, useEffect, useRef, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { fetchChatThreads, fetchChatMessages, sendChatMessage } from "../../services/comm";
import {
    MessageSquareIcon,
    SendIcon,
    WalletIcon,
    PackageIcon,
    BellIcon,
    RefreshIcon,
    AvatarInitial,
    ArrowUpRightIcon,
} from "./Icons";

export default function DashboardChatWidget({ compact = false, preselectPeerId = null }) {
    const navigate = useNavigate();
    const user = JSON.parse(localStorage.getItem("user") || "{}");
    const myId = String(user?.id || user?._id || "");
    const role = user?.role;

    const [threads, setThreads] = useState([]);
    const [activePeer, setActivePeer] = useState(null);
    const [messages, setMessages] = useState([]);
    const [draft, setDraft] = useState("");
    const [sending, setSending] = useState(false);
    const [loadingThreads, setLoadingThreads] = useState(true);
    const [loadingMsgs, setLoadingMsgs] = useState(false);
    const bottomRef = useRef(null);

    const loadThreads = useCallback(async () => {
        try {
            const res = await fetchChatThreads();
            if (res.data?.success) {
                const list = res.data.threads || [];
                setThreads(list);
                setActivePeer((prev) => {
                    if (preselectPeerId) {
                        const foundPre = list.find((t) => String(t._id) === String(preselectPeerId));
                        if (foundPre) return foundPre;
                    }
                    if (prev) {
                        const updated = list.find((t) => String(t._id) === String(prev._id));
                        if (updated) return updated;
                    }
                    return list[0] || null;
                });
            }
        } catch (err) {
            console.error("Failed to fetch chat threads:", err);
        } finally {
            setLoadingThreads(false);
        }
    }, [preselectPeerId]);

    const loadMessages = useCallback(async (peerId, silent = false) => {
        if (!peerId) return;
        try {
            if (!silent) setLoadingMsgs(true);
            const res = await fetchChatMessages(peerId);
            if (res.data?.success) {
                setMessages(res.data.messages || []);
                setThreads((prev) =>
                    prev.map((t) => (String(t._id) === String(peerId) ? { ...t, unreadCount: 0 } : t))
                );
                window.dispatchEvent(new CustomEvent("universal-nexus:refresh-comm"));
            }
        } catch (err) {
            console.error("Failed to fetch chat messages:", err);
        } finally {
            if (!silent) setLoadingMsgs(false);
        }
    }, []);

    useEffect(() => {
        loadThreads();
    }, [loadThreads]);

    useEffect(() => {
        if (activePeer?._id) {
            loadMessages(activePeer._id, false);
        }
    }, [activePeer?._id, loadMessages]);

    // Auto-refresh active conversation every 15 seconds while visible
    useEffect(() => {
        const timer = setInterval(() => {
            if (document.visibilityState === "visible") {
                loadThreads();
                if (activePeer?._id) loadMessages(activePeer._id, true);
            }
        }, 15000);
        return () => clearInterval(timer);
    }, [activePeer?._id, loadThreads, loadMessages]);

    useEffect(() => {
        if (bottomRef.current) {
            bottomRef.current.scrollIntoView({ behavior: "smooth", block: "nearest" });
        }
    }, [messages.length]);

    const handleSend = async (customText = null, messageType = "text") => {
        const text = (customText ?? draft).trim();
        if (!text || !activePeer?._id || sending) return;
        try {
            setSending(true);
            const res = await sendChatMessage({
                receiverId: activePeer._id,
                message: text,
                messageType,
            });
            if (res.data?.success && res.data.chatMessage) {
                setMessages((prev) => [...prev, res.data.chatMessage]);
                if (!customText) setDraft("");
                loadThreads();
                window.dispatchEvent(new CustomEvent("universal-nexus:refresh-comm"));
            }
        } catch (err) {
            console.error("Send message failed:", err);
        } finally {
            setSending(false);
        }
    };

    const quickChips =
        role === "executive"
            ? [
                  { label: "Complete Daily Checklist", text: "Please finish and mark today's pending Daily Checklist tasks.", type: "checklist_nudge" },
                  { label: "Upload Proofs Today", text: "Reminder: Please upload pending delivery & review proofs today.", type: "text" },
                  { label: "Follow Active Plan", text: "Kindly follow the latest targets in your Planning Section.", type: "text" },
              ]
            : [
                  { label: "Advance Received", text: "Advance payment received cleanly — starting order placement.", type: "text" },
                  { label: "Proofs Uploaded", text: "Uploaded all required proofs for your review verification.", type: "text" },
                  { label: "Please Review Payout", text: "Completed orders are ready for commission payout review.", type: "text" },
              ];

    const renderEventBadge = (msg) => {
        if (!msg.messageType || msg.messageType === "text") return null;
        const map = {
            money_sent: { label: "Money / Payment Alert", bg: "#ecfdf5", color: "#047857", border: "#a7f3d0", icon: <WalletIcon size={11} /> },
            new_order: { label: "New Order Assigned", bg: "#eff6ff", color: "#1d4ed8", border: "#bfdbfe", icon: <PackageIcon size={11} /> },
            checklist_nudge: { label: "Checklist Reminder", bg: "#fffbeb", color: "#92400e", border: "#fde68a", icon: <BellIcon size={11} /> },
            review_alert: { label: "Review Update", bg: "#eef2ff", color: "#3730a3", border: "#c7d2fe", icon: <BellIcon size={11} /> },
            plan_alert: { label: "Order Plan Update", bg: "#f0f9ff", color: "#0369a1", border: "#bae6fd", icon: <PackageIcon size={11} /> },
            refund_alert: { label: "Refund Return", bg: "#ecfdf5", color: "#047857", border: "#a7f3d0", icon: <WalletIcon size={11} /> },
        };
        const t = map[msg.messageType];
        if (!t) return null;
        return (
            <div style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "4px",
                padding: "2px 7px",
                borderRadius: "999px",
                fontSize: "10px",
                fontWeight: 700,
                background: t.bg,
                color: t.color,
                border: `1px solid ${t.border}`,
                marginBottom: "4px",
            }}>
                {t.icon}
                <span>{t.label}</span>
            </div>
        );
    };

    const heightVal = compact ? "340px" : "520px";

    return (
        <div
            className="saas-card"
            style={{
                overflow: "hidden",
                display: "flex",
                flexDirection: "column",
                border: "1px solid #e2e8f0",
                background: "#ffffff",
            }}
        >
            {/* Header */}
            <div style={{
                padding: "13px 16px",
                borderBottom: "1px solid #e2e8f0",
                background: "linear-gradient(90deg, #eff6ff 0%, #f8fafc 60%, #ecfdf5 100%)",
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                gap: "10px",
                flexWrap: "wrap",
            }}>
                <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                    <div style={{
                        width: "30px",
                        height: "30px",
                        borderRadius: "8px",
                        background: "#2563eb",
                        color: "#ffffff",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                    }}>
                        <MessageSquareIcon size={15} />
                    </div>
                    <div>
                        <h3 style={{ margin: 0, fontSize: "14px", fontWeight: 800, color: "#0f172a" }}>
                            {role === "executive" ? "Team Direct Chat & Alerts" : "Executive Chat & Notifications"}
                        </h3>
                        <p style={{ margin: 0, fontSize: "11px", color: "#64748b" }}>
                            Real-time messages + automatic alerts for orders, advances &amp; checklist nudges
                        </p>
                    </div>
                </div>

                <div style={{ display: "flex", gap: "6px", alignItems: "center" }}>
                    <button
                        type="button"
                        onClick={() => {
                            loadThreads();
                            if (activePeer?._id) loadMessages(activePeer._id, true);
                        }}
                        style={{
                            border: "1px solid #cbd5e1",
                            background: "#ffffff",
                            color: "#475569",
                            borderRadius: "7px",
                            padding: "5px 9px",
                            fontSize: "11.5px",
                            fontWeight: 600,
                            cursor: "pointer",
                            display: "inline-flex",
                            alignItems: "center",
                            gap: "4px",
                        }}
                    >
                        <RefreshIcon size={12} /> Sync
                    </button>
                    {compact && (
                        <button
                            type="button"
                            onClick={() => navigate("/messages")}
                            style={{
                                border: "1px solid #bfdbfe",
                                background: "#2563eb",
                                color: "#ffffff",
                                borderRadius: "7px",
                                padding: "5px 10px",
                                fontSize: "11.5px",
                                fontWeight: 700,
                                cursor: "pointer",
                                display: "inline-flex",
                                alignItems: "center",
                                gap: "4px",
                            }}
                        >
                            <span>Full Chat</span>
                            <ArrowUpRightIcon size={12} />
                        </button>
                    )}
                </div>
            </div>

            {/* Split Body */}
            <div style={{ display: "grid", gridTemplateColumns: "minmax(180px, 235px) 1fr", minHeight: heightVal, maxHeight: heightVal }}>
                {/* Peer Roster */}
                <div style={{
                    borderRight: "1px solid #e2e8f0",
                    background: "#f8fafc",
                    overflowY: "auto",
                    display: "flex",
                    flexDirection: "column",
                }}>
                    {loadingThreads ? (
                        <div style={{ padding: "20px", fontSize: "12px", color: "#64748b", textAlign: "center" }}>Loading contacts...</div>
                    ) : threads.length === 0 ? (
                        <div style={{ padding: "20px", fontSize: "12px", color: "#94a3b8", textAlign: "center" }}>
                            No {role === "executive" ? "mediators" : "executives"} found yet.
                        </div>
                    ) : (
                        threads.map((t) => {
                            const isSelected = activePeer && String(activePeer._id) === String(t._id);
                            return (
                                <button
                                    key={t._id}
                                    type="button"
                                    onClick={() => setActivePeer(t)}
                                    style={{
                                        border: "none",
                                        borderBottom: "1px solid #e2e8f0",
                                        background: isSelected ? "#eff6ff" : "transparent",
                                        borderLeft: isSelected ? "3px solid #2563eb" : "3px solid transparent",
                                        padding: "10px 11px",
                                        textAlign: "left",
                                        cursor: "pointer",
                                        display: "flex",
                                        gap: "9px",
                                        alignItems: "center",
                                        width: "100%",
                                    }}
                                >
                                    <AvatarInitial name={t.name} size={28} />
                                    <div style={{ flex: 1, minWidth: 0 }}>
                                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "4px" }}>
                                            <span style={{
                                                fontSize: "12.5px",
                                                fontWeight: isSelected || t.unreadCount > 0 ? 800 : 600,
                                                color: isSelected ? "#1d4ed8" : "#0f172a",
                                                overflow: "hidden",
                                                textOverflow: "ellipsis",
                                                whiteSpace: "nowrap",
                                            }}>
                                                {t.name}
                                            </span>
                                            {t.unreadCount > 0 && (
                                                <span style={{
                                                    background: "#059669",
                                                    color: "#ffffff",
                                                    fontSize: "10px",
                                                    fontWeight: 800,
                                                    borderRadius: "999px",
                                                    padding: "0 5px",
                                                    lineHeight: "16px",
                                                }}>
                                                    {t.unreadCount}
                                                </span>
                                            )}
                                        </div>
                                        <div style={{
                                            fontSize: "11px",
                                            color: "#64748b",
                                            overflow: "hidden",
                                            textOverflow: "ellipsis",
                                            whiteSpace: "nowrap",
                                            marginTop: "1px",
                                        }}>
                                            {t.lastMessage || (t.code ? `Code: ${t.code}` : "Start chat")}
                                        </div>
                                    </div>
                                </button>
                            );
                        })
                    )}
                </div>

                {/* Conversation Thread */}
                <div style={{ display: "flex", flexDirection: "column", minWidth: 0, height: heightVal }}>
                    {activePeer ? (
                        <>
                            <div style={{
                                padding: "9px 14px",
                                borderBottom: "1px solid #f1f5f9",
                                display: "flex",
                                justifyContent: "space-between",
                                alignItems: "center",
                                background: "#ffffff",
                            }}>
                                <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                                    <AvatarInitial name={activePeer.name} size={26} />
                                    <div>
                                        <div style={{ fontSize: "13px", fontWeight: 700, color: "#0f172a" }}>{activePeer.name}</div>
                                        <div style={{ fontSize: "11px", color: "#64748b" }}>
                                            {activePeer.role === "mediator" ? "Mediator" : "Executive"}{activePeer.code ? ` • ${activePeer.code}` : ""}
                                        </div>
                                    </div>
                                </div>
                            </div>

                            <div style={{ flex: 1, overflowY: "auto", padding: "12px 14px", display: "flex", flexDirection: "column", gap: "8px", background: "#f8fafc" }}>
                                {loadingMsgs ? (
                                    <div style={{ textAlign: "center", color: "#94a3b8", fontSize: "12px", marginTop: "30px" }}>Loading messages...</div>
                                ) : messages.length === 0 ? (
                                    <div style={{ textAlign: "center", color: "#94a3b8", fontSize: "12px", marginTop: "30px" }}>
                                        No messages yet. Say hello or use a quick button below!
                                    </div>
                                ) : (
                                    messages.map((m) => {
                                        const mine = String(m.senderId) === myId;
                                        return (
                                            <div
                                                key={m._id}
                                                style={{
                                                    alignSelf: mine ? "flex-end" : "flex-start",
                                                    maxWidth: "82%",
                                                }}
                                            >
                                                {renderEventBadge(m)}
                                                <div
                                                    style={{
                                                        padding: "8px 12px",
                                                        borderRadius: mine ? "12px 12px 3px 12px" : "12px 12px 12px 3px",
                                                        background: mine ? "#2563eb" : "#ffffff",
                                                        color: mine ? "#ffffff" : "#1e293b",
                                                        border: mine ? "none" : "1px solid #e2e8f0",
                                                        fontSize: "12.5px",
                                                        lineHeight: 1.45,
                                                        boxShadow: "0 1px 2px rgba(15, 23, 42, 0.04)",
                                                    }}
                                                >
                                                    <div>{m.message}</div>
                                                    {m.metadata?.linkPath && (
                                                        <button
                                                            type="button"
                                                            onClick={() => navigate(m.metadata.linkPath)}
                                                            style={{
                                                                marginTop: "6px",
                                                                border: mine ? "1px solid rgba(255,255,255,0.35)" : "1px solid #bfdbfe",
                                                                background: mine ? "rgba(255,255,255,0.14)" : "#eff6ff",
                                                                color: mine ? "#ffffff" : "#1d4ed8",
                                                                borderRadius: "6px",
                                                                padding: "3px 8px",
                                                                fontSize: "11px",
                                                                fontWeight: 700,
                                                                cursor: "pointer",
                                                            }}
                                                        >
                                                            Open Screen →
                                                        </button>
                                                    )}
                                                </div>
                                                <div style={{
                                                    fontSize: "10px",
                                                    color: "#94a3b8",
                                                    marginTop: "2px",
                                                    textAlign: mine ? "right" : "left",
                                                }}>
                                                    {new Date(m.createdAt).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}
                                                    {mine && (m.isRead ? " • Read" : " • Sent")}
                                                </div>
                                            </div>
                                        );
                                    })
                                )}
                                <div ref={bottomRef} />
                            </div>

                            {/* Quick Action Chips */}
                            <div style={{ padding: "6px 12px 0", background: "#ffffff", borderTop: "1px solid #f1f5f9", display: "flex", gap: "6px", overflowX: "auto" }}>
                                {quickChips.map((c, idx) => (
                                    <button
                                        key={idx}
                                        type="button"
                                        onClick={() => handleSend(c.text, c.type)}
                                        style={{
                                            border: "1px solid #dbeafe",
                                            background: "#eff6ff",
                                            color: "#1d4ed8",
                                            borderRadius: "999px",
                                            padding: "3px 9px",
                                            fontSize: "10.5px",
                                            fontWeight: 600,
                                            cursor: "pointer",
                                            whiteSpace: "nowrap",
                                        }}
                                    >
                                        {c.label}
                                    </button>
                                ))}
                            </div>

                            {/* Composer */}
                            <form
                                onSubmit={(e) => { e.preventDefault(); handleSend(); }}
                                style={{
                                    padding: "9px 12px",
                                    background: "#ffffff",
                                    display: "flex",
                                    gap: "8px",
                                    alignItems: "center",
                                }}
                            >
                                <input
                                    type="text"
                                    className="saas-input"
                                    placeholder={`Message ${activePeer.name}...`}
                                    value={draft}
                                    onChange={(e) => setDraft(e.target.value)}
                                    style={{ flex: 1, fontSize: "12.5px", padding: "7px 11px" }}
                                />
                                <button
                                    type="submit"
                                    disabled={sending || !draft.trim()}
                                    className="saas-btn"
                                    style={{
                                        background: "#059669",
                                        color: "#ffffff",
                                        padding: "7px 13px",
                                        fontSize: "12px",
                                        borderRadius: "8px",
                                    }}
                                >
                                    <SendIcon size={13} />
                                    <span>{sending ? "..." : "Send"}</span>
                                </button>
                            </form>
                        </>
                    ) : (
                        <div style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center", color: "#94a3b8", fontSize: "13px" }}>
                            Select a conversation on the left to chat.
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}
