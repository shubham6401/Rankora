import { useState, useMemo, useEffect } from "react";
import ProofPreviewModal from "./ProofPreviewModal";
import { CalendarIcon, FilterIcon, SearchIcon, XIcon } from "./Icons";

const TYPE_META = {
    order_advance: { label: "Order Advance", bg: "#eff6ff", color: "#1d4ed8", border: "#bfdbfe" },
    balance_sent: { label: "Balance Sent", bg: "#ecfdf5", color: "#047857", border: "#a7f3d0" },
    balance_returned: { label: "Balance Returned", bg: "#fffbeb", color: "#b45309", border: "#fde68a" },
    refund_return: { label: "Refund Return", bg: "#fef2f2", color: "#b91c1c", border: "#fecaca" },
    commission_payout: { label: "Commission Payout", bg: "#eff6ff", color: "#1e40af", border: "#bfdbfe" },
    brand_batch_payment: { label: "Brand Batch Payment", bg: "#f0fdf4", color: "#15803d", border: "#bbf7d0" },
    brand_combined_payment: { label: "Combined Batch Payment", bg: "#eff6ff", color: "#1e40af", border: "#bfdbfe" },
    executive_to_brand: { label: "Executive → Brand", bg: "#ecfdf5", color: "#047857", border: "#a7f3d0" },
    brand_to_executive: { label: "Brand → Executive", bg: "#eff6ff", color: "#1d4ed8", border: "#bfdbfe" },
};

const getIstDayKey = (dt) => {
    if (!dt) return "Unknown Date";
    try {
        return new Intl.DateTimeFormat("en-CA", {
            timeZone: "Asia/Kolkata",
            year: "numeric",
            month: "2-digit",
            day: "2-digit",
        }).format(new Date(dt));
    } catch {
        return String(dt).slice(0, 10);
    }
};

export default function PaymentHistoryModal({
    isOpen,
    onClose,
    title = "Payment & Transfer History",
    subtitle = "Grouped payment ledger by date or type.",
    events = [],
    loading = false,
    error = "",
}) {
    const [typeFilter, setTypeFilter] = useState("all");
    const [statusFilter, setStatusFilter] = useState("all");
    const [searchQuery, setSearchQuery] = useState("");
    const [datePreset, setDatePreset] = useState("all"); // all | today | yesterday | 7d | month
    const [fromDate, setFromDate] = useState("");
    const [toDate, setToDate] = useState("");
    const [groupBy, setGroupBy] = useState("date"); // date | type | none
    const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
    const [previewProof, setPreviewProof] = useState(null);
    const [referenceNow, setReferenceNow] = useState(() => Date.now());

    useEffect(() => {
        if (!isOpen) return undefined;
        const t = setTimeout(() => setReferenceNow(Date.now()), 0);
        const onKey = (e) => {
            if (e.key === "Escape" && !previewProof && onClose) onClose();
        };
        window.addEventListener("keydown", onKey);
        return () => {
            clearTimeout(t);
            window.removeEventListener("keydown", onKey);
        };
    }, [isOpen, previewProof, onClose]);

    const todayKey = useMemo(() => getIstDayKey(new Date(referenceNow)), [referenceNow]);
    const yesterdayKey = useMemo(() => getIstDayKey(new Date(referenceNow - 86400000)), [referenceNow]);

    const filteredEvents = useMemo(() => {
        const now = referenceNow;
        const currentMonthPrefix = todayKey.slice(0, 7);

        return (events || []).filter((ev) => {
            if (typeFilter !== "all" && ev.type !== typeFilter) return false;
            if (statusFilter !== "all" && (ev.status || "verified") !== statusFilter) return false;

            const dayKey = ev.date ? getIstDayKey(ev.date) : "";
            if (datePreset === "today" && dayKey !== todayKey) return false;
            if (datePreset === "yesterday" && dayKey !== yesterdayKey) return false;
            if (datePreset === "7d") {
                if (!ev.date || now - new Date(ev.date).getTime() > 7 * 86400000) return false;
            }
            if (datePreset === "month" && (!dayKey || !dayKey.startsWith(currentMonthPrefix))) return false;
            if (fromDate && (!dayKey || dayKey < fromDate)) return false;
            if (toDate && (!dayKey || dayKey > toDate)) return false;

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
    }, [events, typeFilter, statusFilter, searchQuery, datePreset, fromDate, toDate, todayKey, yesterdayKey, referenceNow]);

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

    const groupedList = useMemo(() => {
        if (groupBy === "none") {
            return [
                {
                    key: "all",
                    label: `All Transactions (${filteredEvents.length})`,
                    items: filteredEvents,
                    total: filteredEvents.reduce((s, e) => (e.status !== "rejected" ? s + (Number(e.amount) || 0) : s), 0),
                },
            ];
        }
        const map = new Map();
        filteredEvents.forEach((ev) => {
            const gKey = groupBy === "type" ? ev.type || "other" : getIstDayKey(ev.date);
            if (!map.has(gKey)) {
                const label =
                    groupBy === "type"
                        ? TYPE_META[gKey]?.label || String(gKey).replace(/_/g, " ")
                        : gKey === todayKey
                          ? `${gKey} (Today)`
                          : gKey === yesterdayKey
                            ? `${gKey} (Yesterday)`
                            : gKey;
                map.set(gKey, { key: gKey, label, items: [], total: 0 });
            }
            const bucket = map.get(gKey);
            bucket.items.push(ev);
            if (ev.status !== "rejected") bucket.total += Number(ev.amount) || 0;
        });
        return Array.from(map.values());
    }, [filteredEvents, groupBy, todayKey, yesterdayKey]);

    const uniqueTypes = useMemo(() => {
        const set = new Set((events || []).map((e) => e.type).filter(Boolean));
        return Array.from(set);
    }, [events]);

    const activeFilterCount =
        (typeFilter !== "all" ? 1 : 0) +
        (statusFilter !== "all" ? 1 : 0) +
        (datePreset !== "all" || fromDate || toDate ? 1 : 0);

    const resetFilters = () => {
        setTypeFilter("all");
        setStatusFilter("all");
        setSearchQuery("");
        setDatePreset("all");
        setFromDate("");
        setToDate("");
    };

    if (!isOpen) return null;

    return (
        <div
            style={{
                position: "fixed",
                inset: 0,
                background: "rgba(15, 23, 42, 0.54)",
                backdropFilter: "blur(3px)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                zIndex: 9999,
                padding: "10px",
            }}
            onClick={onClose}
        >
            <div
                className="payhist-modal-card"
                style={{
                    background: "#ffffff",
                    borderRadius: "14px",
                    width: "100%",
                    maxWidth: "1060px",
                    maxHeight: "90dvh",
                    display: "flex",
                    flexDirection: "column",
                    boxShadow: "0 24px 50px rgba(15, 23, 42, 0.22)",
                    border: "1px solid #e2e8f0",
                    overflow: "hidden",
                    fontVariantNumeric: "tabular-nums",
                }}
                onClick={(e) => e.stopPropagation()}
            >
                {/* Header */}
                <div
                    className="payhist-header"
                    style={{
                        padding: "14px 20px",
                        borderBottom: "1px solid #e2e8f0",
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        gap: "12px",
                        flexShrink: 0,
                    }}
                >
                    <div style={{ minWidth: 0 }}>
                        <span className="dash-eyebrow" style={{ fontSize: "11px", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.05em", color: "#2563eb" }}>
                            Payment Ledger · {(events || []).length} Records
                        </span>
                        <h3 style={{ margin: "1px 0 0", fontSize: "16.5px", fontWeight: 800, color: "#0f172a", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                            {title}
                        </h3>
                        <p className="dash-subtitle" style={{ margin: "2px 0 0", fontSize: "12px", color: "#64748b" }}>
                            {subtitle}
                        </p>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        aria-label="Close Payment History"
                        style={{
                            border: "1px solid #e2e8f0",
                            background: "#f8fafc",
                            width: "34px",
                            height: "34px",
                            borderRadius: "8px",
                            cursor: "pointer",
                            display: "inline-flex",
                            alignItems: "center",
                            justifyContent: "center",
                            color: "#475569",
                            flexShrink: 0,
                        }}
                    >
                        <XIcon size={15} />
                    </button>
                </div>

                {/* Compact Filter & Summary Bar */}
                <div
                    className="payhist-filterbar"
                    style={{
                        padding: "10px 20px",
                        background: "#f8fafc",
                        borderBottom: "1px solid #e2e8f0",
                        display: "flex",
                        flexDirection: "column",
                        gap: "8px",
                        flexShrink: 0,
                    }}
                >
                    {/* Always-Visible Compact Top Strip: Search + Mobile Filters Toggle + Totals */}
                    <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between" }}>
                        <div style={{ display: "flex", gap: "6px", alignItems: "center", flex: "1 1 220px", minWidth: 0 }}>
                            <div style={{ position: "relative", flex: 1, minWidth: 0 }}>
                                <SearchIcon size={13} style={{ position: "absolute", left: "10px", top: "50%", transform: "translateY(-50%)", color: "#94a3b8" }} />
                                <input
                                    type="text"
                                    value={searchQuery}
                                    onChange={(e) => setSearchQuery(e.target.value)}
                                    placeholder="Search product, UTR, note..."
                                    style={{
                                        width: "100%",
                                        padding: "7px 10px 7px 30px",
                                        borderRadius: "8px",
                                        border: "1px solid #cbd5e1",
                                        fontSize: "12.5px",
                                        background: "#ffffff",
                                        boxSizing: "border-box",
                                    }}
                                />
                            </div>
                            <button
                                type="button"
                                className="payhist-mobile-toggle"
                                onClick={() => setMobileFiltersOpen((v) => !v)}
                                style={{
                                    padding: "7px 10px",
                                    borderRadius: "8px",
                                    border: activeFilterCount > 0 ? "1px solid #2563eb" : "1px solid #cbd5e1",
                                    background: activeFilterCount > 0 ? "#eff6ff" : "#ffffff",
                                    color: activeFilterCount > 0 ? "#1d4ed8" : "#334155",
                                    fontSize: "12px",
                                    fontWeight: 700,
                                    cursor: "pointer",
                                    alignItems: "center",
                                    gap: "5px",
                                    whiteSpace: "nowrap",
                                }}
                            >
                                <FilterIcon size={13} />
                                <span>Filters{activeFilterCount > 0 ? ` (${activeFilterCount})` : ""}</span>
                            </button>
                        </div>

                        <div style={{ display: "flex", gap: "6px", flexWrap: "wrap", alignItems: "center", fontSize: "11.5px" }}>
                            {loading ? (
                                <span style={{ padding: "4px 10px", borderRadius: "999px", background: "#eff6ff", color: "#1d4ed8", border: "1px solid #bfdbfe", fontWeight: 700 }}>
                                    Loading ledger...
                                </span>
                            ) : (
                                <>
                                    <span style={{ padding: "4px 10px", borderRadius: "999px", background: "#ecfdf5", color: "#065f46", border: "1px solid #a7f3d0", fontWeight: 700 }}>
                                        {totals.count} items • Verified: ₹{Math.round(totals.verifiedTotal).toLocaleString("en-IN")}
                                    </span>
                                    {totals.pendingTotal > 0 && (
                                        <span style={{ padding: "4px 10px", borderRadius: "999px", background: "#fffbeb", color: "#b45309", border: "1px solid #fde68a", fontWeight: 700 }}>
                                            Pending: ₹{Math.round(totals.pendingTotal).toLocaleString("en-IN")}
                                        </span>
                                    )}
                                </>
                            )}
                        </div>
                    </div>

                    {/* Detailed Date, Type & Grouping Controls (always visible desktop, collapsible mobile) */}
                    <div className={`payhist-filters-collapsible ${mobileFiltersOpen ? "open" : ""}`}>
                        <div style={{ display: "flex", gap: "6px", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between" }}>
                            <div style={{ display: "flex", gap: "5px", flexWrap: "wrap", alignItems: "center" }}>
                                <CalendarIcon size={13} style={{ color: "#2563eb" }} />
                                {[
                                    { k: "all", l: "All Dates" },
                                    { k: "today", l: "Today" },
                                    { k: "yesterday", l: "Yesterday" },
                                    { k: "7d", l: "7 Days" },
                                    { k: "month", l: "This Month" },
                                ].map((p) => (
                                    <button
                                        key={p.k}
                                        type="button"
                                        onClick={() => {
                                            setDatePreset(p.k);
                                            setFromDate("");
                                            setToDate("");
                                        }}
                                        style={{
                                            padding: "4px 9px",
                                            borderRadius: "999px",
                                            fontSize: "11.5px",
                                            fontWeight: 700,
                                            cursor: "pointer",
                                            border: datePreset === p.k ? "1px solid #2563eb" : "1px solid #cbd5e1",
                                            background: datePreset === p.k ? "#2563eb" : "#ffffff",
                                            color: datePreset === p.k ? "#ffffff" : "#475569",
                                        }}
                                    >
                                        {p.l}
                                    </button>
                                ))}
                                <input
                                    type="date"
                                    value={fromDate}
                                    onChange={(e) => {
                                        setFromDate(e.target.value);
                                        setDatePreset("all");
                                    }}
                                    style={{ padding: "4px 6px", borderRadius: "6px", border: "1px solid #cbd5e1", fontSize: "11.5px", background: "#fff" }}
                                    title="From Date"
                                />
                                <span style={{ fontSize: "11px", color: "#64748b" }}>–</span>
                                <input
                                    type="date"
                                    value={toDate}
                                    onChange={(e) => {
                                        setToDate(e.target.value);
                                        setDatePreset("all");
                                    }}
                                    style={{ padding: "4px 6px", borderRadius: "6px", border: "1px solid #cbd5e1", fontSize: "11.5px", background: "#fff" }}
                                    title="To Date"
                                />
                            </div>

                            <div style={{ display: "flex", gap: "5px", alignItems: "center", flexWrap: "wrap" }}>
                                <span style={{ fontSize: "11px", fontWeight: 700, color: "#475569" }}>Group:</span>
                                {[
                                    { k: "date", l: "Date" },
                                    { k: "type", l: "Type" },
                                    { k: "none", l: "Flat" },
                                ].map((g) => (
                                    <button
                                        key={g.k}
                                        type="button"
                                        onClick={() => setGroupBy(g.k)}
                                        style={{
                                            padding: "4px 9px",
                                            borderRadius: "6px",
                                            fontSize: "11.5px",
                                            fontWeight: 700,
                                            cursor: "pointer",
                                            border: groupBy === g.k ? "1px solid #059669" : "1px solid #cbd5e1",
                                            background: groupBy === g.k ? "#ecfdf5" : "#ffffff",
                                            color: groupBy === g.k ? "#047857" : "#475569",
                                        }}
                                    >
                                        {g.l}
                                    </button>
                                ))}
                            </div>
                        </div>

                        <div style={{ display: "flex", gap: "6px", flexWrap: "wrap", alignItems: "center" }}>
                            <select
                                value={typeFilter}
                                onChange={(e) => setTypeFilter(e.target.value)}
                                style={{ padding: "5px 9px", borderRadius: "7px", border: "1px solid #cbd5e1", fontSize: "12px", background: "#fff", flex: "1 1 140px" }}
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
                                style={{ padding: "5px 9px", borderRadius: "7px", border: "1px solid #cbd5e1", fontSize: "12px", background: "#fff", flex: "1 1 130px" }}
                            >
                                <option value="all">All Statuses</option>
                                <option value="verified">Verified</option>
                                <option value="pending">Pending</option>
                                <option value="submitted">Submitted</option>
                                <option value="rejected">Rejected</option>
                            </select>
                            {(activeFilterCount > 0 || searchQuery) && (
                                <button
                                    type="button"
                                    onClick={resetFilters}
                                    style={{ padding: "5px 10px", borderRadius: "7px", border: "1px solid #cbd5e1", background: "#ffffff", color: "#dc2626", fontSize: "11.5px", fontWeight: 700, cursor: "pointer" }}
                                >
                                    Reset
                                </button>
                            )}
                        </div>
                    </div>
                </div>

                {/* Scrollable Body (block layout ensures flex-shrink never collapses cards on large 200+ item ledgers) */}
                <div
                    className="payhist-body"
                    style={{
                        flex: 1,
                        minHeight: 0,
                        overflowY: "auto",
                        padding: "14px 20px",
                        display: "block",
                    }}
                >
                    {loading ? (
                        <div style={{ textAlign: "center", padding: "45px 12px", color: "#64748b", fontSize: "13.5px", fontWeight: 600 }}>
                            Loading payment history...
                        </div>
                    ) : error ? (
                        <div style={{ textAlign: "center", padding: "36px 16px", background: "#fef2f2", border: "1px solid #fecaca", borderRadius: "10px", color: "#b91c1c", fontSize: "13px", fontWeight: 600 }}>
                            {error}
                        </div>
                    ) : filteredEvents.length === 0 ? (
                        <div style={{ textAlign: "center", padding: "42px 12px", color: "#64748b", fontSize: "13px" }}>
                            {(events || []).length === 0
                                ? "No payment history recorded yet."
                                : "No payment records match your active filters."}
                        </div>
                    ) : (
                        groupedList.map((grp, grpIdx) => (
                            <div
                                key={grp.key}
                                style={{
                                    border: "1px solid #e2e8f0",
                                    borderRadius: "10px",
                                    background: "#ffffff",
                                    marginBottom: grpIdx === groupedList.length - 1 ? 0 : "12px",
                                    flexShrink: 0,
                                }}
                            >
                                <div
                                    style={{
                                        padding: "9px 12px",
                                        background: "#eff6ff",
                                        borderBottom: "1px solid #dbeafe",
                                        borderRadius: "10px 10px 0 0",
                                        display: "flex",
                                        justifyContent: "space-between",
                                        alignItems: "center",
                                        flexWrap: "wrap",
                                        gap: "6px",
                                        fontSize: "12px",
                                        fontWeight: 800,
                                        color: "#1e40af",
                                    }}
                                >
                                    <span>{grp.label} ({grp.items.length})</span>
                                    <span style={{ color: "#047857" }}>₹{Math.round(grp.total).toLocaleString("en-IN")}</span>
                                </div>

                                {/* Desktop Table */}
                                <div className="payhist-desktop-wrap" style={{ overflowX: "auto" }}>
                                    <table className="no-mobile-cards" style={{ width: "100%", borderCollapse: "collapse", fontSize: "12.5px" }}>
                                        <thead>
                                            <tr style={{ background: "#f8fafc", borderBottom: "1px solid #e2e8f0", textAlign: "left" }}>
                                                <th style={{ padding: "8px 10px", fontWeight: 700, color: "#475569" }}>Date / Time</th>
                                                <th style={{ padding: "8px 10px", fontWeight: 700, color: "#475569" }}>Type</th>
                                                <th style={{ padding: "8px 10px", fontWeight: 700, color: "#475569" }}>Description / Ref</th>
                                                <th style={{ padding: "8px 10px", fontWeight: 700, color: "#475569" }}>Counterparty</th>
                                                <th style={{ padding: "8px 10px", fontWeight: 700, color: "#475569", textAlign: "right" }}>Amount</th>
                                                <th style={{ padding: "8px 10px", fontWeight: 700, color: "#475569" }}>Status</th>
                                                <th style={{ padding: "8px 10px", fontWeight: 700, color: "#475569" }}>Proof</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {grp.items.map((ev, idx) => {
                                                const meta = TYPE_META[ev.type] || { label: String(ev.type || "Payment").replace(/_/g, " "), bg: "#f1f5f9", color: "#334155", border: "#cbd5e1" };
                                                const st = ev.status || "verified";
                                                const statusColor = st === "verified" ? "#059669" : st === "rejected" ? "#dc2626" : "#b45309";
                                                const statusBg = st === "verified" ? "#ecfdf5" : st === "rejected" ? "#fef2f2" : "#fffbeb";
                                                return (
                                                    <tr key={ev.id || idx} style={{ borderBottom: "1px solid #f1f5f9" }}>
                                                        <td style={{ padding: "8px 10px", color: "#475569", whiteSpace: "nowrap" }}>
                                                            {ev.date ? new Date(ev.date).toLocaleString("en-IN", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }) : "—"}
                                                        </td>
                                                        <td style={{ padding: "8px 10px" }}>
                                                            <span style={{ background: meta.bg, color: meta.color, border: `1px solid ${meta.border}`, borderRadius: "6px", padding: "2px 7px", fontSize: "11px", fontWeight: 700, whiteSpace: "nowrap" }}>
                                                                {meta.label}
                                                            </span>
                                                        </td>
                                                        <td style={{ padding: "8px 10px", maxWidth: "280px" }}>
                                                            <div style={{ fontWeight: 600, color: "#0f172a", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={ev.label}>
                                                                {ev.label || "Payment"}
                                                            </div>
                                                            {ev.note && (
                                                                <div style={{ fontSize: "11px", color: "#64748b", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={ev.note}>
                                                                    {ev.note}
                                                                </div>
                                                            )}
                                                        </td>
                                                        <td style={{ padding: "8px 10px", color: "#334155", whiteSpace: "nowrap" }}>
                                                            {ev.counterparty || "—"}
                                                        </td>
                                                        <td style={{ padding: "8px 10px", textAlign: "right", fontWeight: 800, color: "#0f172a", whiteSpace: "nowrap" }}>
                                                            ₹{(Number(ev.amount) || 0).toLocaleString("en-IN")}
                                                        </td>
                                                        <td style={{ padding: "8px 10px" }}>
                                                            <span style={{ background: statusBg, color: statusColor, borderRadius: "999px", padding: "2px 8px", fontSize: "11px", fontWeight: 700, textTransform: "capitalize" }}>
                                                                {st}
                                                            </span>
                                                        </td>
                                                        <td style={{ padding: "8px 10px" }}>
                                                            {ev.screenshot ? (
                                                                <button
                                                                    type="button"
                                                                    onClick={() => setPreviewProof({ url: ev.screenshot, title: ev.label })}
                                                                    style={{
                                                                        padding: "4px 9px",
                                                                        borderRadius: "6px",
                                                                        border: "1px solid #bfdbfe",
                                                                        background: "#eff6ff",
                                                                        color: "#2563eb",
                                                                        fontSize: "11px",
                                                                        fontWeight: 700,
                                                                        cursor: "pointer",
                                                                        whiteSpace: "nowrap",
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
                                </div>

                                {/* Native Mobile Card List (<= 768px) */}
                                <div className="payhist-mobile-list">
                                    {grp.items.map((ev, idx) => {
                                        const meta = TYPE_META[ev.type] || { label: String(ev.type || "Payment").replace(/_/g, " "), bg: "#f1f5f9", color: "#334155", border: "#cbd5e1" };
                                        const st = ev.status || "verified";
                                        const statusColor = st === "verified" ? "#059669" : st === "rejected" ? "#dc2626" : "#b45309";
                                        const statusBg = st === "verified" ? "#ecfdf5" : st === "rejected" ? "#fef2f2" : "#fffbeb";
                                        return (
                                            <div
                                                key={ev.id || idx}
                                                style={{
                                                    border: "1px solid #e2e8f0",
                                                    borderRadius: "8px",
                                                    padding: "10px 11px",
                                                    background: "#f8fafc",
                                                    display: "flex",
                                                    flexDirection: "column",
                                                    gap: "6px",
                                                }}
                                            >
                                                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "8px" }}>
                                                    <span style={{ background: meta.bg, color: meta.color, border: `1px solid ${meta.border}`, borderRadius: "5px", padding: "2px 7px", fontSize: "10.5px", fontWeight: 700 }}>
                                                        {meta.label}
                                                    </span>
                                                    <span style={{ fontWeight: 800, fontSize: "14px", color: "#0f172a" }}>
                                                        ₹{(Number(ev.amount) || 0).toLocaleString("en-IN")}
                                                    </span>
                                                </div>

                                                <div style={{ fontSize: "12.5px", fontWeight: 700, color: "#0f172a", overflowWrap: "anywhere" }}>
                                                    {ev.label || "Payment"}
                                                </div>

                                                {ev.note && (
                                                    <div style={{ fontSize: "11.5px", color: "#475569", overflowWrap: "anywhere" }}>
                                                        {ev.note}
                                                    </div>
                                                )}

                                                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "6px", fontSize: "11px", color: "#64748b", paddingTop: "4px", borderTop: "1px dashed #e2e8f0" }}>
                                                    <span>
                                                        {ev.counterparty || "—"} · {ev.date ? new Date(ev.date).toLocaleString("en-IN", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }) : "—"}
                                                    </span>
                                                    <div style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
                                                        <span style={{ background: statusBg, color: statusColor, borderRadius: "999px", padding: "2px 7px", fontSize: "10.5px", fontWeight: 700, textTransform: "capitalize" }}>
                                                            {st}
                                                        </span>
                                                        {ev.screenshot && (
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
                                                                    fontWeight: 700,
                                                                    cursor: "pointer",
                                                                }}
                                                            >
                                                                View Proof
                                                            </button>
                                                        )}
                                                    </div>
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            </div>
                        ))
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
