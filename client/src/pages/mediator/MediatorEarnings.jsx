import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { fetchMediatorEarnings } from "../../services/mediator/orders";
import ProofThumbnail from "../../component/common/ProofThumbnail";
import ProofPreviewModal from "../../component/common/ProofPreviewModal";
import PaymentHistoryModal from "../../component/common/PaymentHistoryModal";
import {
    HistoryIcon,
    RefreshIcon,
    ClockIcon,
    SearchIcon,
    ArrowUpRightIcon,
    ArrowDownLeftIcon,
} from "../../component/common/Icons";
import "../../styles/ordersTable.css";

export default function MediatorEarnings() {
    const navigate = useNavigate();
    const [loading, setLoading] = useState(true);
    const [data, setData] = useState(null);
    const [activeTab, setActiveTab] = useState("cashflow"); // "cashflow" | "payouts" | "transactions"
    const [statusFilter, setStatusFilter] = useState("all"); // "all" | "settled" | "pending_confirmation" | "unsettled"
    const [searchQuery, setSearchQuery] = useState("");
    const [selectedProof, setSelectedProof] = useState(null);
    const [showHistoryModal, setShowHistoryModal] = useState(false);

    useEffect(() => {
        loadEarnings();
    }, []);

    const loadEarnings = async () => {
        try {
            setLoading(true);
            const res = await fetchMediatorEarnings();
            if (res.data?.success) {
                setData(res.data);
            }
        } catch (err) {
            console.error("Error loading mediator earnings:", err);
        } finally {
            setLoading(false);
        }
    };

    if (loading) {
        return (
            <div className="table-page-container">
                <div className="empty-state-card">
                    <div className="empty-state-icon"><ClockIcon size={20} /></div>
                    <h2 className="empty-state-title">Loading Financial &amp; Earnings Ledger...</h2>
                    <p className="empty-state-text">Reconciling Executive advances, order capital utilization, returns, and commissions.</p>
                </div>
            </div>
        );
    }

    const mediator = data?.mediator || {};
    const s = data?.summary || {};
    const ratePerOrder = s.commissionPerOrder ?? mediator.commissionPerOrder ?? 30;
    const payoutUnits = data?.payoutUnits || [];
    const transactions = data?.recentBalanceTransactions || [];
    const paymentHistory = data?.paymentHistory || [];

    const totalCashIn = s.totalCashInFromExecutive || 0;
    const placedVal = s.placedOrdersValue || 0;
    const totalCashOut = s.totalCashReturnedToExecutive || 0;
    const netCapitalRemaining = s.netCapitalRemaining || 0;

    const filteredUnits = payoutUnits.filter((u) => {
        if (statusFilter !== "all" && u.settlementStatus !== statusFilter) return false;
        if (!searchQuery.trim()) return true;
        const q = searchQuery.toLowerCase().trim();
        return (
            (u.productName && u.productName.toLowerCase().includes(q)) ||
            (u.brand && u.brand.toLowerCase().includes(q)) ||
            (u.orderId && u.orderId.toLowerCase().includes(q)) ||
            (u.reviewerName && u.reviewerName.toLowerCase().includes(q))
        );
    });

    const stageRows = [
        { label: "Assigned (Awaiting Accept)", count: s.assignedPendingAcceptCount || 0, amount: s.assignedPendingAcceptValue || 0, dot: "#3b82f6" },
        { label: "In Progress (To Place Order)", count: s.inProgressCount || 0, amount: s.inProgressValue || 0, dot: "#d97706" },
        { label: "Pending Refund (Placed)", count: s.pendingRefundCount || 0, amount: s.pendingRefundValue || 0, dot: "#7c3aed" },
        { label: "Verifying Delivery Proofs", count: s.pendingVerificationCount || 0, amount: s.pendingVerificationValue || 0, dot: "#4338ca" },
        { label: "Verifying Live Review", count: s.pendingReviewVerificationCount || 0, amount: s.pendingReviewVerificationValue || 0, dot: "#9333ea" },
        { label: "Completed & Verified", count: s.completedUnitsCount || 0, amount: s.completedValue || 0, dot: "#059669" },
        { label: "Cancelled / Returned", count: s.cancelledCount || 0, amount: s.cancelledValue || 0, dot: "#dc2626" },
    ];

    const maxStageVal = Math.max(1, ...stageRows.map((r) => r.amount || 0));

    return (
        <div className="table-page-container">
            {/* Clean Editorial Header */}
            <div className="table-page-header">
                <div className="table-header-info">
                    <span className="table-page-badge">Financial Cashflow &amp; Commission</span>
                    <h1 className="table-page-title">Earnings &amp; Capital Reconciliation</h1>
                    <p className="table-page-subtitle">
                        <b style={{ color: "#111827" }}>{mediator.name || "N/A"}</b> ({mediator.mediatorCode || "—"}) · Rate: <b style={{ color: "#111827" }}>₹{ratePerOrder}/order</b> (Executive controlled)
                    </p>
                </div>
                <div className="table-header-actions">
                    <button type="button" onClick={() => setShowHistoryModal(true)} className="nav-btn nav-btn-outline">
                        <HistoryIcon size={14} />
                        <span>Payment History ({paymentHistory.length})</span>
                    </button>
                    <button type="button" onClick={() => navigate("/mediator-balance")} className="nav-btn nav-btn-outline">
                        Balance Transfers
                    </button>
                    <button type="button" onClick={() => navigate("/mediator-pending-payment")} className="nav-btn nav-btn-outline">
                        Return Refunds
                    </button>
                    <button type="button" onClick={loadEarnings} className="nav-btn nav-btn-primary">
                        <RefreshIcon size={13} />
                        <span>Refresh</span>
                    </button>
                </div>
            </div>

            {/* Clean Uniform Dribbble #2 Finance KPI Row */}
            <div className="table-metrics-bar" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(195px, 1fr))" }}>
                <div className="metric-card">
                    <span className="metric-label">Paid by Executive</span>
                    <span className="metric-value">₹{totalCashIn.toLocaleString("en-IN")}</span>
                    <span style={{ fontSize: "11px", color: "#6b7280", marginTop: "2px" }}>
                        Advances ₹{(s.totalAdvanceSentForOrders || 0).toLocaleString("en-IN")} + Top-ups ₹{(s.totalBalanceReceived || 0).toLocaleString("en-IN")}
                    </span>
                </div>

                <div className="metric-card">
                    <span className="metric-label">Orders Placed Value</span>
                    <span className="metric-value">₹{placedVal.toLocaleString("en-IN")}</span>
                    <span style={{ fontSize: "11px", color: "#6b7280", marginTop: "2px" }}>
                        {s.placedOrdersCount || 0} placed / completed units
                    </span>
                </div>

                <div className="metric-card">
                    <span className="metric-label">Returned Back</span>
                    <span className="metric-value">₹{totalCashOut.toLocaleString("en-IN")}</span>
                    <span style={{ fontSize: "11px", color: "#6b7280", marginTop: "2px" }}>
                        Refunds ₹{(s.refundReturnedVerifiedValue || 0).toLocaleString("en-IN")} + Transfers ₹{(s.totalBalanceReturned || 0).toLocaleString("en-IN")}
                    </span>
                </div>

                <div className="metric-card">
                    <span className="metric-label">
                        {netCapitalRemaining > 0 ? "Capital Held (To Return)" : netCapitalRemaining < 0 ? "Extra Spent (Exec Owes)" : "Net Capital Balance"}
                    </span>
                    <span className="metric-value" style={{ color: netCapitalRemaining > 0 ? "#b45309" : "#059669" }}>
                        ₹{Math.abs(netCapitalRemaining).toLocaleString("en-IN")}
                    </span>
                    <span style={{ fontSize: "11px", color: "#6b7280", marginTop: "2px" }}>
                        Pending refunds: ₹{(s.refundReturnPendingValue || 0).toLocaleString("en-IN")} ({s.refundReturnPendingCount || 0})
                    </span>
                </div>

                <div className="metric-card">
                    <span className="metric-label">Commission Earned (₹{ratePerOrder}/u)</span>
                    <span className="metric-value" style={{ color: "#059669" }}>
                        ₹{(s.totalCommissionEarned || 0).toLocaleString("en-IN")}
                    </span>
                    <span style={{ fontSize: "11px", color: "#6b7280", marginTop: "2px" }}>
                        Settled ₹{(s.settledPayoutAmount || 0).toLocaleString("en-IN")} · Pending ₹{(s.pendingPayoutAmount || 0).toLocaleString("en-IN")}
                    </span>
                </div>
            </div>

            {/* Emitly Underline Tabs */}
            <div className="studio-tabs-bar">
                {[
                    { key: "cashflow", label: "Capital Reconciliation" },
                    { key: "payouts", label: "Commission Payouts", count: payoutUnits.length },
                    { key: "transactions", label: "Balance Ledger", count: transactions.length },
                ].map((tab) => (
                    <button
                        key={tab.key}
                        type="button"
                        onClick={() => setActiveTab(tab.key)}
                        className={`studio-tab-btn ${activeTab === tab.key ? "active" : ""}`}
                    >
                        <span>{tab.label}</span>
                        {tab.count !== undefined && <span className="studio-tab-count">{tab.count}</span>}
                    </button>
                ))}
            </div>

            {/* TAB 1: ACCOUNTING RECONCILIATION */}
            {activeTab === "cashflow" && (
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 360px), 1fr))", gap: "18px" }}>
                    <div className="saas-card" style={{ padding: "20px" }}>
                        <h3 style={{ margin: "0 0 12px", fontSize: "15px", fontWeight: 700, color: "#111827" }}>
                            Principal Money Statement
                        </h3>
                        <div style={{ display: "flex", flexDirection: "column" }}>
                            {[
                                { label: "1. Order Advances Sent by Executive", val: s.totalAdvanceSentForOrders || 0, sign: "+", color: "#111827" },
                                { label: "2. Direct Top-ups & Price Reimbursements", val: s.totalBalanceReceived || 0, sign: "+", color: "#111827" },
                                { label: `3. Orders Placed (${s.placedOrdersCount || 0} units)`, val: placedVal, sign: "−", color: "#4b5563" },
                                { label: "4. Order Refunds Verified Returned", val: s.refundReturnedVerifiedValue || 0, sign: "−", color: "#dc2626" },
                                { label: "5. Extra Balance Returned to Executive", val: s.totalBalanceReturned || 0, sign: "−", color: "#dc2626" },
                            ].map((row, idx) => (
                                <div key={idx} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "11px 4px", borderBottom: "1px solid #f3f4f6", fontSize: "13px" }}>
                                    <span style={{ color: "#374151" }}>{row.label}</span>
                                    <span style={{ fontWeight: 700, color: row.color }}>{row.sign} ₹{Number(row.val).toLocaleString("en-IN")}</span>
                                </div>
                            ))}

                            <div
                                style={{
                                    display: "flex",
                                    justifyContent: "space-between",
                                    alignItems: "center",
                                    padding: "13px 12px",
                                    marginTop: "10px",
                                    background: "#f9fafb",
                                    border: "1px solid #e5e7eb",
                                    borderRadius: "8px",
                                    fontSize: "14px",
                                    fontWeight: 700,
                                }}
                            >
                                <span style={{ color: "#111827" }}>
                                    {netCapitalRemaining > 0
                                        ? "Net Unplaced / Unreturned Held"
                                        : netCapitalRemaining < 0
                                        ? "Net Excess Paid (Exec Owes)"
                                        : "Net Principal Balanced"}
                                </span>
                                <span style={{ color: netCapitalRemaining === 0 ? "#059669" : "#b45309" }}>
                                    ₹{Math.abs(netCapitalRemaining).toLocaleString("en-IN")}
                                </span>
                            </div>
                        </div>

                        <div style={{ marginTop: "18px", paddingTop: "16px", borderTop: "1px solid #f3f4f6" }}>
                            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "10px" }}>
                                <span style={{ fontSize: "13.5px", fontWeight: 700, color: "#111827" }}>Commission Breakdown</span>
                                <span className="dot-pill" style={{ background: "#ecfdf5", color: "#065f46", borderColor: "#d1fae5" }}>
                                    ₹{ratePerOrder}/order
                                </span>
                            </div>
                            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: "8px" }}>
                                <div style={{ padding: "10px 12px", background: "#f9fafb", borderRadius: "8px", border: "1px solid #e5e7eb" }}>
                                    <div style={{ fontSize: "11px", color: "#6b7280", fontWeight: 600 }}>Settled</div>
                                    <div style={{ fontSize: "16px", fontWeight: 700, color: "#059669", marginTop: "2px" }}>₹{(s.settledPayoutAmount || 0).toLocaleString("en-IN")}</div>
                                    <div style={{ fontSize: "11px", color: "#6b7280" }}>{s.settledUnitsCount || 0} units</div>
                                </div>
                                <div style={{ padding: "10px 12px", background: "#f9fafb", borderRadius: "8px", border: "1px solid #e5e7eb" }}>
                                    <div style={{ fontSize: "11px", color: "#6b7280", fontWeight: 600 }}>Awaiting Confirm</div>
                                    <div style={{ fontSize: "16px", fontWeight: 700, color: "#b45309", marginTop: "2px" }}>₹{(s.pendingConfirmationPayoutAmount || 0).toLocaleString("en-IN")}</div>
                                    <div style={{ fontSize: "11px", color: "#6b7280" }}>{s.pendingConfirmationUnitsCount || 0} units</div>
                                </div>
                                <div style={{ padding: "10px 12px", background: "#f9fafb", borderRadius: "8px", border: "1px solid #e5e7eb" }}>
                                    <div style={{ fontSize: "11px", color: "#6b7280", fontWeight: 600 }}>Unsettled Due</div>
                                    <div style={{ fontSize: "16px", fontWeight: 700, color: "#111827", marginTop: "2px" }}>₹{(s.estimatedUnsettledPayoutAmount || 0).toLocaleString("en-IN")}</div>
                                    <div style={{ fontSize: "11px", color: "#6b7280" }}>{s.unsettledUnitsCount || 0} units</div>
                                </div>
                            </div>
                        </div>
                    </div>

                    <div className="saas-card" style={{ padding: "20px" }}>
                        <h3 style={{ margin: "0 0 12px", fontSize: "15px", fontWeight: 700, color: "#111827" }}>
                            Order Capital by Pipeline Stage
                        </h3>
                        <div style={{ display: "flex", flexDirection: "column" }}>
                            {stageRows.map((row, i) => {
                                const barW = Math.min(100, Math.round(((row.amount || 0) / maxStageVal) * 100));
                                return (
                                    <div key={i} style={{ padding: "10px 2px", borderBottom: i < stageRows.length - 1 ? "1px solid #f3f4f6" : "none" }}>
                                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: "13px", marginBottom: "5px" }}>
                                            <span style={{ display: "inline-flex", alignItems: "center", gap: "7px", color: "#111827", fontWeight: 500 }}>
                                                <span style={{ width: "7px", height: "7px", borderRadius: "50%", background: row.dot }} />
                                                <span>{row.label}</span>
                                                <span style={{ color: "#6b7280", fontSize: "11.5px" }}>({row.count})</span>
                                            </span>
                                            <span style={{ fontWeight: 700, color: "#111827" }}>₹{row.amount.toLocaleString("en-IN")}</span>
                                        </div>
                                        <div style={{ height: "4px", borderRadius: "999px", background: "#f3f4f6", overflow: "hidden" }}>
                                            <div style={{ width: `${row.amount > 0 ? Math.max(4, barW) : 0}%`, height: "100%", background: row.dot, borderRadius: "999px" }} />
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                </div>
            )}

            {/* TAB 2: COMMISSION PAYOUTS */}
            {activeTab === "payouts" && (
                <div className="data-table-container">
                    <div style={{ padding: "12px 16px", borderBottom: "1px solid #eaecf0", display: "flex", gap: "10px", flexWrap: "wrap" }}>
                        <div style={{ position: "relative", flex: "2 1 240px" }}>
                            <SearchIcon size={13} style={{ position: "absolute", left: "10px", top: "50%", transform: "translateY(-50%)", color: "#9ca3af" }} />
                            <input
                                type="text"
                                placeholder="Search Order ID, product, brand, reviewer..."
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                className="saas-input"
                                style={{ paddingLeft: "30px" }}
                            />
                        </div>
                        <select
                            value={statusFilter}
                            onChange={(e) => setStatusFilter(e.target.value)}
                            className="saas-select"
                            style={{ flex: "1 1 180px" }}
                        >
                            <option value="all">All Settlement Statuses</option>
                            <option value="settled">Settled Paid</option>
                            <option value="pending_confirmation">Awaiting Confirmation</option>
                            <option value="unsettled">Unsettled Due</option>
                        </select>
                    </div>

                    {filteredUnits.length === 0 ? (
                        <div style={{ textAlign: "center", padding: "40px", color: "#6b7280", fontSize: "13px" }}>No completed units match your filter.</div>
                    ) : (
                        <div className="data-table-responsive">
                            <table className="data-table">
                                <thead>
                                    <tr>
                                        <th>Order ID &amp; Date</th>
                                        <th>Product &amp; Brand</th>
                                        <th style={{ textAlign: "right" }}>Order Price</th>
                                        <th style={{ textAlign: "right" }}>Commission</th>
                                        <th style={{ textAlign: "center" }}>Status</th>
                                        <th style={{ textAlign: "center" }}>Proof</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {filteredUnits.map((u) => (
                                        <tr key={u._id}>
                                            <td>
                                                <div style={{ fontWeight: 600, fontFamily: "var(--mono)", fontSize: "12px", color: "#111827" }}>{u.orderId}</div>
                                                <div style={{ fontSize: "11px", color: "#6b7280" }}>
                                                    {u.completedAt ? new Date(u.completedAt).toLocaleDateString("en-IN") : "—"}
                                                </div>
                                            </td>
                                            <td style={{ maxWidth: "240px" }}>
                                                <div title={u.productName} style={{ fontWeight: 600, color: "#111827", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                                                    {u.productName}
                                                </div>
                                                <div style={{ fontSize: "11px", color: "#6b7280" }}>{u.brand} · {u.reviewerName}</div>
                                            </td>
                                            <td style={{ textAlign: "right", fontWeight: 600 }}>₹{u.price}</td>
                                            <td style={{ textAlign: "right", fontWeight: 700, color: "#059669" }}>₹{u.settlementAmount}</td>
                                            <td style={{ textAlign: "center" }}>
                                                <span
                                                    className="dot-pill"
                                                    style={{
                                                        background: u.settlementStatus === "settled" ? "#ecfdf5" : u.settlementStatus === "pending_confirmation" ? "#fffbeb" : "#f3f4f6",
                                                        color: u.settlementStatus === "settled" ? "#065f46" : u.settlementStatus === "pending_confirmation" ? "#92400e" : "#374151",
                                                        textTransform: "capitalize",
                                                    }}
                                                >
                                                    <span className="dot" style={{ background: u.settlementStatus === "settled" ? "#059669" : u.settlementStatus === "pending_confirmation" ? "#d97706" : "#9ca3af" }} />
                                                    {(u.settlementStatus || "unsettled").replace(/_/g, " ")}
                                                </span>
                                            </td>
                                            <td style={{ textAlign: "center" }}>
                                                {u.settlementScreenshot ? (
                                                    <button
                                                        type="button"
                                                        onClick={() => setSelectedProof({ url: u.settlementScreenshot, title: "Settlement Proof" })}
                                                        className="table-btn table-btn-outline"
                                                        style={{ padding: "3px 8px", fontSize: "11px" }}
                                                    >
                                                        <ProofThumbnail url={u.settlementScreenshot} size={18} />
                                                        <span>View</span>
                                                    </button>
                                                ) : "—"}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}
                </div>
            )}

            {/* TAB 3: BALANCE TRANSACTIONS */}
            {activeTab === "transactions" && (
                <div className="data-table-container">
                    {transactions.length === 0 ? (
                        <div style={{ textAlign: "center", padding: "40px", color: "#6b7280", fontSize: "13px" }}>No direct balance transactions recorded yet.</div>
                    ) : (
                        <div className="data-table-responsive">
                            <table className="data-table">
                                <thead>
                                    <tr>
                                        <th>Date</th>
                                        <th>Direction</th>
                                        <th style={{ textAlign: "right" }}>Amount</th>
                                        <th>Reason / Note</th>
                                        <th style={{ textAlign: "center" }}>Status</th>
                                        <th style={{ textAlign: "center" }}>Proof</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {transactions.map((tx) => {
                                        const isIn = tx.direction === "executive_to_mediator";
                                        return (
                                            <tr key={tx._id}>
                                                <td style={{ color: "#6b7280", fontSize: "12px" }}>{new Date(tx.createdAt).toLocaleString("en-IN")}</td>
                                                <td>
                                                    <span style={{ display: "inline-flex", alignItems: "center", gap: "4px", fontWeight: 600, color: isIn ? "#065f46" : "#374151" }}>
                                                        {isIn ? <ArrowDownLeftIcon size={13} /> : <ArrowUpRightIcon size={13} />}
                                                        {isIn ? "Received from Exec" : "Returned to Exec"}
                                                    </span>
                                                </td>
                                                <td style={{ textAlign: "right", fontWeight: 700, color: "#111827" }}>₹{tx.amount?.toLocaleString("en-IN")}</td>
                                                <td>
                                                    <div style={{ fontWeight: 500, color: "#111827" }}>{tx.reason}</div>
                                                    {tx.message && <div style={{ fontSize: "11px", color: "#6b7280" }}>{tx.message}</div>}
                                                </td>
                                                <td style={{ textAlign: "center" }}>
                                                    <span className="dot-pill" style={{ textTransform: "capitalize" }}>{tx.status}</span>
                                                </td>
                                                <td style={{ textAlign: "center" }}>
                                                    {tx.paymentScreenshot ? (
                                                        <div style={{ display: "inline-flex" }}>
                                                            <ProofThumbnail url={tx.paymentScreenshot} size={26} onClick={() => setSelectedProof({ url: tx.paymentScreenshot, title: "Balance Transfer Proof" })} />
                                                        </div>
                                                    ) : "—"}
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                    )}
                </div>
            )}

            {selectedProof && (
                <ProofPreviewModal url={selectedProof.url} title={selectedProof.title} onClose={() => setSelectedProof(null)} />
            )}

            <PaymentHistoryModal
                isOpen={showHistoryModal}
                onClose={() => setShowHistoryModal(false)}
                title={`Payment History · ${mediator.name || "Mediator"}`}
                subtitle="Chronological history of Executive advances, direct top-ups, returned refunds, and settled commissions"
                events={paymentHistory}
            />
        </div>
    );
}
