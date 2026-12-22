import { useState, useMemo } from "react";
import ProofPreviewModal from "./ProofPreviewModal";

const TYPE_META = {
    order_advance: { label: "Order Advance", bg: "#eff6ff", color: "#1d4ed8", border: "#bfdbfe" },
    balance_sent: { label: "Balance Sent", bg: "#ecfdf5", color: "#047857", border: "#a7f3d0" },
    balance_returned: { label: "Balance Returned", bg: "#fffbeb", color: "#b45309", border: "#fde68a" },
    refund_return: { label: "Refund Return", bg: "#fef2f2", color: "#b91c1c", border: "#fecaca" },
    commission_payout: { label: "Commission Payout", bg: "#f5f3ff", color: "#6d28d9", border: "#ddd6fe" },
    brand_batch_payment: { label: "Brand Batch Payment", bg: "#f0fdf4", color: "#15803d", border: "#bbf7d0" },
    brand_combined_payment: { label: "Combined Batch Payment", bg: "#eff6ff", color: "#1e40af", border: "#bfdbfe" },
};

export default function PaymentHistoryModal({
    isOpen,
    onClose,
    title = "Payment & Transfer History",
    subtitle = "Complete chronological log of all advances, balance transfers, refunds, and payouts.",
    events = [],
}) {
    const [typeFilter, setTypeFilter] = useState("all");
    const [statusFilter, setStatusFilter] = useState("all");
    const [searchQuery, setSearchQuery] = useState("");
    const [previewProof, setPreviewProof] = useState(null);

    const filteredEvents = useMemo(() => {
        return (events || []).filter((ev) => {
            if (typeFilter !== "all" && ev.type !== typeFilter) return false;
            if (statusFilter !== "all" && (ev.status || "verified") !== statusFilter) return false;
            if (searchQuery.trim()) {
                const q = searchQuery.toLowerCase().trim();
                const matches =
                    (ev.label || "").toLowerCase().includes(q) ||
                    (ev.note || "").toLowerCase().includes(q) ||
                    (ev.counterparty || "").toLowerCase().includes(q) ||
                    (ev.combinedPaymentGroupId || "").toLowerCase().includes(q);
                if (!matches) return false;
            }
            return true;
        });
    }, [events, typeFilter, statusFilter, searchQuery]);

    const totals = useMemo(() => {
        let verifiedTotal = 0;
        let pendingTotal = 0;
        filteredEvents.forEach((ev) => {
            const amt = Number(ev.amount) || 0;
            if (ev.status === "pending" || ev.status === "submitted") pendingTotal += amt;
            else if (ev.status !== "rejected") verifiedTotal += amt;
        });
        return {
            count: filteredEvents.length,
            verifiedTotal,
            pendingTotal,
        };
    }, [filteredEvents]);

    const uniqueTypes = useMemo(() => {
        const set = new Set((events || []).map((e) => e.type).filter(Boolean));
        return Array.from(set);
    }, [events]);

    if (!isOpen) return null;

    return (
        <div
            style={{
                position: "fixed",
                inset: 0,
                background: "rgba(15, 23, 42, 0.55)",
                backdropFilter: "blur(3px)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                zIndex: 1300,
                padding: "16px",
            }}
            onClick={onClose}
        >
            <div
                style={{
                    background: "#ffffff",
                    borderRadius: "14px",
                    width: "100%",
                    maxWidth: "1020px",
                    maxHeight: "90vh",
                    display: "flex",
                    flexDirection: "column",
                    boxShadow: "0 24px 50px rgba(15, 23, 42, 0.25)",
                    border: "1px solid #e2e8f0",
                    fontVariantNumeric: "tabular-nums",
                }}
                onClick={(e) => e.stopPropagation()}
            >
                {/* Header */}
                <div
                    style={{
                        padding: "18px 22px",
                        borderBottom: "1px solid #e2e8f0",
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "flex-start",
                        gap: "12px",
                    }}
                >
                    <div>
                        <span style={{ fontSize: "11px", fontWeight: "700", textTransform: "uppercase", letterSpacing: "0.05em", color: "#2563eb" }}>
                            Audit Ledger • {events.length} Total Records
                        </span>
                        <h3 style={{ margin: "2px 0 0", fontSize: "18px", fontWeight: "800", color: "#0f172a" }}>
                            {title}
                        </h3>
                        <p style={{ margin: "3px 0 0", fontSize: "12.5px", color: "#64748b" }}>
                            {subtitle}
                        </p>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        style={{
                            border: "1px solid #e2e8f0",
                            background: "#f8fafc",
                            width: "32px",
                            height: "32px",
                            borderRadius: "8px",
                            cursor: "pointer",
                            fontSize: "15px",
                            color: "#475569",
                        }}
                    >
                        ✕
                    </button>
                </div>

                {/* Filter & Summary Bar */}
                <div style={{ padding: "12px 22px", background: "#f8fafc", borderBottom: "1px solid #e2e8f0", display: "flex", gap: "10px", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between" }}>
                    <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", alignItems: "center" }}>
                        <input
                            type="text"
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            placeholder="Search product, UTR, note, name..."
                            style={{
                                padding: "6px 11px",
                                borderRadius: "8px",
                                border: "1px solid #cbd5e1",
                                fontSize: "12.5px",
                                minWidth: "220px",
                                background: "#fff",
                            }}
                        />
                        <select
                            value={typeFilter}
                            onChange={(e) => setTypeFilter(e.target.value)}
                            style={{ padding: "6px 10px", borderRadius: "8px", border: "1px solid #cbd5e1", fontSize: "12.5px", background: "#fff" }}
                        >
                            <option value="all">All Payment Types</option>
                            {uniqueTypes.map((t) => (
                                <option key={t} value={t}>
                                    {TYPE_META[t]?.label || t.replace(/_/g, " ")}
                                </option>
                            ))}
                        </select>
                        <select
                            value={statusFilter}
                            onChange={(e) => setStatusFilter(e.target.value)}
                            style={{ padding: "6px 10px", borderRadius: "8px", border: "1px solid #cbd5e1", fontSize: "12.5px", background: "#fff" }}
                        >
                            <option value="all">All Statuses</option>
                            <option value="verified">Verified</option>
                            <option value="pending">Pending</option>
                            <option value="submitted">Submitted</option>
                            <option value="rejected">Rejected</option>
                        </select>
                    </div>

                    <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", fontSize: "12px" }}>
                        <span style={{ padding: "4px 10px", borderRadius: "999px", background: "#ecfdf5", color: "#065f46", border: "1px solid #a7f3d0", fontWeight: "700" }}>
                            Verified: ₹{Math.round(totals.verifiedTotal).toLocaleString("en-IN")}
                        </span>
                        {totals.pendingTotal > 0 && (
                            <span style={{ padding: "4px 10px", borderRadius: "999px", background: "#fffbeb", color: "#b45309", border: "1px solid #fde68a", fontWeight: "700" }}>
                                Pending: ₹{Math.round(totals.pendingTotal).toLocaleString("en-IN")}
                            </span>
                        )}
                    </div>
                </div>

                {/* High-Density Payment History Table */}
                <div style={{ overflow: "auto", flex: 1, padding: "14px 22px" }}>
                    {filteredEvents.length === 0 ? (
                        <div style={{ textAlign: "center", padding: "45px 12px", color: "#64748b", fontSize: "13px" }}>
                            No payment records match your filter criteria.
                        </div>
                    ) : (
                        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "12.5px" }}>
                            <thead>
                                <tr style={{ borderBottom: "2px solid #e2e8f0", textAlign: "left", color: "#475569", background: "#f8fafc" }}>
                                    <th style={{ padding: "9px 10px", fontWeight: "700" }}>Date &amp; Time</th>
                                    <th style={{ padding: "9px 10px", fontWeight: "700" }}>Type</th>
                                    <th style={{ padding: "9px 10px", fontWeight: "700" }}>Description</th>
                                    <th style={{ padding: "9px 10px", fontWeight: "700" }}>Party</th>
                                    <th style={{ padding: "9px 10px", fontWeight: "700", textAlign: "right" }}>Amount</th>
                                    <th style={{ padding: "9px 10px", fontWeight: "700" }}>Status</th>
                                    <th style={{ padding: "9px 10px", fontWeight: "700" }}>Proof</th>
                                </tr>
                            </thead>
                            <tbody>
                                {filteredEvents.map((ev, i) => {
                                    const meta = TYPE_META[ev.type] || { label: ev.type || "Payment", bg: "#f1f5f9", color: "#334155", border: "#cbd5e1" };
                                    const st = ev.status || "verified";
                                    const statusColor = st === "verified" ? "#059669" : st === "rejected" ? "#dc2626" : "#d97706";
                                    const statusBg = st === "verified" ? "#ecfdf5" : st === "rejected" ? "#fef2f2" : "#fffbeb";
                                    return (
                                        <tr key={ev.id || i} style={{ borderBottom: "1px solid #f1f5f9" }}>
                                            <td style={{ padding: "9px 10px", color: "#475569", whiteSpace: "nowrap" }}>
                                                {ev.date ? new Date(ev.date).toLocaleString("en-IN", { day: "2-digit", month: "short", year: "2-digit", hour: "2-digit", minute: "2-digit" }) : "—"}
                                            </td>
                                            <td style={{ padding: "9px 10px" }}>
                                                <span style={{ background: meta.bg, color: meta.color, border: `1px solid ${meta.border}`, borderRadius: "6px", padding: "2px 7px", fontSize: "11px", fontWeight: "700", whiteSpace: "nowrap" }}>
                                                    {meta.label}
                                                </span>
                                            </td>
                                            <td style={{ padding: "9px 10px", maxWidth: "280px" }}>
                                                <div style={{ fontWeight: "600", color: "#0f172a", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={ev.label}>
                                                    {ev.label || "Payment"}
                                                </div>
                                                {ev.note && (
                                                    <div style={{ fontSize: "11px", color: "#64748b", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={ev.note}>
                                                        {ev.note}
                                                    </div>
                                                )}
                                            </td>
                                            <td style={{ padding: "9px 10px", color: "#334155", whiteSpace: "nowrap" }}>
                                                {ev.counterparty || "—"}
                                            </td>
                                            <td style={{ padding: "9px 10px", textAlign: "right", fontWeight: "800", color: "#0f172a", whiteSpace: "nowrap" }}>
                                                ₹{(Number(ev.amount) || 0).toLocaleString("en-IN")}
                                            </td>
                                            <td style={{ padding: "9px 10px" }}>
                                                <span style={{ background: statusBg, color: statusColor, borderRadius: "999px", padding: "2px 8px", fontSize: "11px", fontWeight: "700", textTransform: "capitalize" }}>
                                                    {st}
                                                </span>
                                            </td>
                                            <td style={{ padding: "9px 10px" }}>
                                                {ev.screenshot ? (
                                                    <button
                                                        type="button"
                                                        onClick={() => setPreviewProof({ url: ev.screenshot, title: ev.label })}
                                                        style={{
                                                            padding: "3px 8px",
                                                            borderRadius: "6px",
                                                            border: "1px solid #bfdbfe",
                                                            background: "#eff6ff",
                                                            color: "#2563eb",
                                                            fontSize: "11px",
                                                            fontWeight: "700",
                                                            cursor: "pointer",
                                                        }}
                                                    >
                                                        View Proof
                                                    </button>
                                                ) : (
                                                    <span style={{ color: "#94a3b8", fontSize: "11px" }}>—</span>
                                                )}
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    )}
                </div>

                {previewProof && (
                    <ProofPreviewModal
                        url={previewProof.url}
                        title={previewProof.title}
                        onClose={() => setPreviewProof(null)}
                    />
                )}
            </div>
        </div>
    );
}
