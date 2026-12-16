import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { fetchMediatorEarnings } from "../../services/mediator/orders";
import ProofThumbnail from "../../component/common/ProofThumbnail";
import ProofPreviewModal from "../../component/common/ProofPreviewModal";
import "../../styles/ordersTable.css";

export default function MediatorEarnings() {
    const navigate = useNavigate();
    const [loading, setLoading] = useState(true);
    const [data, setData] = useState(null);
    const [activeTab, setActiveTab] = useState("cashflow"); // "cashflow" | "payouts" | "transactions"
    const [statusFilter, setStatusFilter] = useState("all"); // "all" | "settled" | "pending_confirmation" | "unsettled"
    const [searchQuery, setSearchQuery] = useState("");
    const [selectedProof, setSelectedProof] = useState(null);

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
                    <div className="empty-state-icon">⏳</div>
                    <h2 className="empty-state-title">Loading Financial &amp; Earnings Ledger...</h2>
                    <p className="empty-state-text">Reconciling Executive advances, order capital utilization, returns, and ₹30/order commissions.</p>
                </div>
            </div>
        );
    }

    const mediator = data?.mediator || {};
    const s = data?.summary || {};
    const ratePerOrder = s.commissionPerOrder ?? mediator.commissionPerOrder ?? 30;
    const payoutUnits = data?.payoutUnits || [];
    const transactions = data?.recentBalanceTransactions || [];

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
        { label: "📤 Assigned (Awaiting Your Accept)", count: s.assignedPendingAcceptCount || 0, amount: s.assignedPendingAcceptValue || 0, color: "#0284c7", bg: "#f0f9ff" },
        { label: "🚀 In Progress (To Place Order)", count: s.inProgressCount || 0, amount: s.inProgressValue || 0, color: "#d97706", bg: "#fffbeb" },
        { label: "🔄 Pending Refund (Placed / Awaiting Proofs)", count: s.pendingRefundCount || 0, amount: s.pendingRefundValue || 0, color: "#7c3aed", bg: "#f5f3ff" },
        { label: "🔍 Verifying Delivery Proofs", count: s.pendingVerificationCount || 0, amount: s.pendingVerificationValue || 0, color: "#4338ca", bg: "#eef2ff" },
        { label: "⭐ Verifying Live Review", count: s.pendingReviewVerificationCount || 0, amount: s.pendingReviewVerificationValue || 0, color: "#9333ea", bg: "#faf5ff" },
        { label: "✅ Completed & Verified", count: s.completedUnitsCount || 0, amount: s.completedValue || 0, color: "#059669", bg: "#ecfdf5" },
        { label: "❌ Cancelled / Returned (To Return)", count: s.cancelledCount || 0, amount: s.cancelledValue || 0, color: "#dc2626", bg: "#fef2f2" },
    ];

    return (
        <div className="table-page-container">
            {/* Header */}
            <div className="table-page-header">
                <div className="table-header-info">
                    <span className="table-page-badge" style={{ background: "#ecfdf5", color: "#047857", borderColor: "#a7f3d0" }}>
                        💰 Financial Cashflow &amp; Commission Ledger
                    </span>
                    <h1 className="table-page-title">Mediator Earnings &amp; Capital Reconciliation</h1>
                    <p className="table-page-subtitle">
                        Mediator: <b>{mediator.name || "N/A"}</b> ({mediator.mediatorCode || "—"}) • Commission Rate: <b>₹{ratePerOrder} / completed order</b> <span style={{ color: "#64748b" }}>(Set by Executive)</span>
                    </p>
                </div>
                <div className="table-header-actions">
                    <button type="button" onClick={() => navigate("/panel-mediator")} className="nav-btn nav-btn-default">
                        ← Dashboard
                    </button>
                    <button type="button" onClick={() => navigate("/mediator-balance")} className="nav-btn nav-btn-outline">
                        ⚖️ Balance Transfers
                    </button>
                    <button type="button" onClick={() => navigate("/mediator-pending-payment")} className="nav-btn nav-btn-outline">
                        🔄 Return Refunds
                    </button>
                    <button
                        type="button"
                        onClick={loadEarnings}
                        className="nav-btn nav-btn-primary"
                        style={{ backgroundColor: "#059669", borderColor: "#059669" }}
                    >
                        ↻ Refresh
                    </button>
                </div>
            </div>

            {/* TOP FINANCIAL KPI RIBBON */}
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))", gap: "14px", marginBottom: "22px" }}>
                <div className="saas-card" style={{ padding: "18px 20px", borderLeft: "4px solid #2563eb" }}>
                    <div style={{ fontSize: "11px", fontWeight: 700, color: "#64748b", textTransform: "uppercase" }}>MONEY GIVEN BY EXECUTIVE</div>
                    <div style={{ fontSize: "24px", fontWeight: 800, color: "#1d4ed8", marginTop: "4px" }}>
                        ₹{totalCashIn.toLocaleString("en-IN")}
                    </div>
                    <div style={{ fontSize: "11.5px", color: "#64748b", marginTop: "4px" }}>
                        Orders Advance: ₹{(s.totalAdvanceSentForOrders || 0).toLocaleString("en-IN")} + Top-ups: ₹{(s.totalBalanceReceived || 0).toLocaleString("en-IN")}
                    </div>
                </div>

                <div className="saas-card" style={{ padding: "18px 20px", borderLeft: "4px solid #7c3aed" }}>
                    <div style={{ fontSize: "11px", fontWeight: 700, color: "#64748b", textTransform: "uppercase" }}>ORDERS PLACED VALUE</div>
                    <div style={{ fontSize: "24px", fontWeight: 800, color: "#6d28d9", marginTop: "4px" }}>
                        ₹{placedVal.toLocaleString("en-IN")}
                    </div>
                    <div style={{ fontSize: "11.5px", color: "#64748b", marginTop: "4px" }}>
                        Across {s.placedOrdersCount || 0} placed / completed units
                    </div>
                </div>

                <div className="saas-card" style={{ padding: "18px 20px", borderLeft: "4px solid #dc2626" }}>
                    <div style={{ fontSize: "11px", fontWeight: 700, color: "#64748b", textTransform: "uppercase" }}>CANCELLED / RETURNED BACK</div>
                    <div style={{ fontSize: "24px", fontWeight: 800, color: "#dc2626", marginTop: "4px" }}>
                        ₹{totalCashOut.toLocaleString("en-IN")}
                    </div>
                    <div style={{ fontSize: "11.5px", color: "#64748b", marginTop: "4px" }}>
                        Verified Refunds: ₹{(s.refundReturnedVerifiedValue || 0).toLocaleString("en-IN")} + Returns: ₹{(s.totalBalanceReturned || 0).toLocaleString("en-IN")}
                    </div>
                </div>

                <div
                    className="saas-card"
                    style={{
                        padding: "18px 20px",
                        borderLeft: `4px solid ${netCapitalRemaining > 0 ? "#d97706" : netCapitalRemaining < 0 ? "#2563eb" : "#059669"}`,
                        background: netCapitalRemaining > 0 ? "#fffbeb" : netCapitalRemaining < 0 ? "#eff6ff" : "#ecfdf5",
                    }}
                >
                    <div style={{ fontSize: "11px", fontWeight: 700, color: "#475569", textTransform: "uppercase" }}>
                        {netCapitalRemaining > 0
                            ? "CAPITAL HELD / TO RETURN TO EXEC"
                            : netCapitalRemaining < 0
                            ? "EXTRA SPENT (OWED BY EXEC)"
                            : "CAPITAL ACCOUNT BALANCED"}
                    </div>
                    <div
                        style={{
                            fontSize: "24px",
                            fontWeight: 800,
                            color: netCapitalRemaining > 0 ? "#b45309" : netCapitalRemaining < 0 ? "#1d4ed8" : "#047857",
                            marginTop: "4px",
                        }}
                    >
                        ₹{Math.abs(netCapitalRemaining).toLocaleString("en-IN")}
                    </div>
                    <div style={{ fontSize: "11.5px", color: "#64748b", marginTop: "4px" }}>
                        Pending Refund Action: ₹{(s.refundReturnPendingValue || 0).toLocaleString("en-IN")} ({s.refundReturnPendingCount || 0} units)
                    </div>
                </div>

                <div className="saas-card" style={{ padding: "18px 20px", borderLeft: "4px solid #059669", background: "#f0fdf4" }}>
                    <div style={{ fontSize: "11px", fontWeight: 700, color: "#065f46", textTransform: "uppercase" }}>
                        TOTAL COMMISSION EARNED (₹{ratePerOrder}/ORDER)
                    </div>
                    <div style={{ fontSize: "24px", fontWeight: 800, color: "#047857", marginTop: "4px" }}>
                        ₹{(s.totalCommissionEarned || 0).toLocaleString("en-IN")}
                    </div>
                    <div style={{ fontSize: "11.5px", color: "#065f46", marginTop: "4px" }}>
                        Settled: <b>₹{(s.settledPayoutAmount || 0).toLocaleString("en-IN")}</b> • Pending: <b>₹{(s.pendingPayoutAmount || 0).toLocaleString("en-IN")}</b>
                    </div>
                </div>
            </div>

            {/* NAVIGATION TABS */}
            <div style={{ display: "flex", borderBottom: "2px solid #e2e8f0", marginBottom: "20px", gap: "10px", flexWrap: "wrap" }}>
                {[
                    { key: "cashflow", label: "📊 Capital Reconciliation & Stage Flow" },
                    { key: "payouts", label: `💵 Commission Payouts (${payoutUnits.length} Completed)` },
                    { key: "transactions", label: `⚖️ Balance Transactions (${transactions.length})` },
                ].map((tab) => (
                    <button
                        key={tab.key}
                        type="button"
                        onClick={() => setActiveTab(tab.key)}
                        style={{
                            padding: "10px 18px",
                            border: "none",
                            background: "transparent",
                            borderBottom: activeTab === tab.key ? "3px solid #059669" : "3px solid transparent",
                            color: activeTab === tab.key ? "#059669" : "#64748b",
                            fontWeight: 800,
                            fontSize: "13.5px",
                            cursor: "pointer",
                        }}
                    >
                        {tab.label}
                    </button>
                ))}
            </div>

            {/* TAB 1: FULL CAPITAL RECONCILIATION & PIPELINE STAGE BREAKDOWN */}
            {activeTab === "cashflow" && (
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(360px, 1fr))", gap: "20px" }}>
                    {/* Equation Card */}
                    <div className="saas-card" style={{ padding: "22px" }}>
                        <h3 style={{ margin: "0 0 14px", fontSize: "16px", fontWeight: 800, color: "#0f172a" }}>
                            ⚖️ Step-by-Step Money Reconciliation
                        </h3>
                        <div style={{ display: "flex", flexDirection: "column", gap: "10px", fontSize: "13.5px" }}>
                            <div style={{ display: "flex", justifyContent: "space-between", padding: "10px 12px", background: "#eff6ff", borderRadius: "8px" }}>
                                <span>1. Order Advances Given by Executive</span>
                                <b style={{ color: "#1d4ed8" }}>+ ₹{(s.totalAdvanceSentForOrders || 0).toLocaleString("en-IN")}</b>
                            </div>
                            <div style={{ display: "flex", justifyContent: "space-between", padding: "10px 12px", background: "#eff6ff", borderRadius: "8px" }}>
                                <span>2. Extra Balance / Price-Hike Top-ups Received</span>
                                <b style={{ color: "#1d4ed8" }}>+ ₹{(s.totalBalanceReceived || 0).toLocaleString("en-IN")}</b>
                            </div>
                            <div style={{ display: "flex", justifyContent: "space-between", padding: "10px 12px", background: "#f5f3ff", borderRadius: "8px" }}>
                                <span>3. Less: Orders Placed Successfully ({s.placedOrdersCount || 0} units)</span>
                                <b style={{ color: "#6d28d9" }}>− ₹{placedVal.toLocaleString("en-IN")}</b>
                            </div>
                            <div style={{ display: "flex", justifyContent: "space-between", padding: "10px 12px", background: "#fef2f2", borderRadius: "8px" }}>
                                <span>4. Less: Order Refunds Verified Returned</span>
                                <b style={{ color: "#dc2626" }}>− ₹{(s.refundReturnedVerifiedValue || 0).toLocaleString("en-IN")}</b>
                            </div>
                            <div style={{ display: "flex", justifyContent: "space-between", padding: "10px 12px", background: "#fef2f2", borderRadius: "8px" }}>
                                <span>5. Less: Extra Balance Returned to Executive</span>
                                <b style={{ color: "#dc2626" }}>− ₹{(s.totalBalanceReturned || 0).toLocaleString("en-IN")}</b>
                            </div>
                            <div
                                style={{
                                    display: "flex",
                                    justifyContent: "space-between",
                                    padding: "14px",
                                    background: netCapitalRemaining === 0 ? "#ecfdf5" : "#fffbeb",
                                    border: `1.5px solid ${netCapitalRemaining === 0 ? "#86efac" : "#fde68a"}`,
                                    borderRadius: "10px",
                                    fontSize: "15px",
                                    fontWeight: 800,
                                }}
                            >
                                <span>
                                    {netCapitalRemaining > 0
                                        ? "Net Unplaced / Unreturned Capital Held"
                                        : netCapitalRemaining < 0
                                        ? "Net Excess Paid by Mediator (Exec Owes)"
                                        : "Net Principal Capital Balanced"}
                                </span>
                                <span style={{ color: netCapitalRemaining === 0 ? "#047857" : "#b45309" }}>
                                    ₹{Math.abs(netCapitalRemaining).toLocaleString("en-IN")}
                                </span>
                            </div>
                        </div>

                        {/* Commission Breakdown Box */}
                        <div style={{ marginTop: "20px", padding: "16px", background: "#f0fdf4", border: "1.5px solid #bbf7d0", borderRadius: "10px" }}>
                            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "8px" }}>
                                <span style={{ fontSize: "14px", fontWeight: 800, color: "#14532d" }}>
                                    💎 Commission Earnings Summary
                                </span>
                                <span style={{ background: "#dcfce7", color: "#15803d", fontSize: "11.5px", fontWeight: 800, padding: "3px 8px", borderRadius: "6px" }}>
                                    ₹{ratePerOrder} / Order (Executive Rate)
                                </span>
                            </div>
                            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: "10px", fontSize: "12.5px", marginTop: "10px" }}>
                                <div style={{ background: "#fff", padding: "10px", borderRadius: "8px", border: "1px solid #dcfce7" }}>
                                    <div style={{ color: "#64748b", fontSize: "11px" }}>Settled Paid</div>
                                    <div style={{ fontWeight: 800, fontSize: "16px", color: "#059669" }}>₹{(s.settledPayoutAmount || 0).toLocaleString("en-IN")}</div>
                                    <div style={{ fontSize: "11px", color: "#64748b" }}>{s.settledUnitsCount || 0} units</div>
                                </div>
                                <div style={{ background: "#fff", padding: "10px", borderRadius: "8px", border: "1px solid #dcfce7" }}>
                                    <div style={{ color: "#64748b", fontSize: "11px" }}>Awaiting Confirm</div>
                                    <div style={{ fontWeight: 800, fontSize: "16px", color: "#d97706" }}>₹{(s.pendingConfirmationPayoutAmount || 0).toLocaleString("en-IN")}</div>
                                    <div style={{ fontSize: "11px", color: "#64748b" }}>{s.pendingConfirmationUnitsCount || 0} units</div>
                                </div>
                                <div style={{ background: "#fff", padding: "10px", borderRadius: "8px", border: "1px solid #dcfce7" }}>
                                    <div style={{ color: "#64748b", fontSize: "11px" }}>Unsettled Due</div>
                                    <div style={{ fontWeight: 800, fontSize: "16px", color: "#2563eb" }}>₹{(s.estimatedUnsettledPayoutAmount || 0).toLocaleString("en-IN")}</div>
                                    <div style={{ fontSize: "11px", color: "#64748b" }}>{s.unsettledUnitsCount || 0} units</div>
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Stage-by-Stage Capital Distribution */}
                    <div className="saas-card" style={{ padding: "22px" }}>
                        <h3 style={{ margin: "0 0 14px", fontSize: "16px", fontWeight: 800, color: "#0f172a" }}>
                            📦 Order Capital Distribution by Pipeline Step
                        </h3>
                        <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
                            {stageRows.map((row, i) => (
                                <div
                                    key={i}
                                    style={{
                                        display: "flex",
                                        justifyContent: "space-between",
                                        alignItems: "center",
                                        padding: "11px 14px",
                                        background: row.bg,
                                        borderRadius: "9px",
                                        borderLeft: `4px solid ${row.color}`,
                                    }}
                                >
                                    <div>
                                        <div style={{ fontWeight: 700, fontSize: "13px", color: "#0f172a" }}>{row.label}</div>
                                        <div style={{ fontSize: "11.5px", color: "#64748b" }}>{row.count} unit(s)</div>
                                    </div>
                                    <div style={{ fontWeight: 800, fontSize: "16px", color: row.color }}>
                                        ₹{row.amount.toLocaleString("en-IN")}
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>
                </div>
            )}

            {/* TAB 2: COMMISSION PAYOUTS PER COMPLETED UNIT */}
            {activeTab === "payouts" && (
                <div className="saas-card" style={{ padding: "20px" }}>
                    <div style={{ display: "flex", gap: "12px", flexWrap: "wrap", marginBottom: "16px" }}>
                        <input
                            type="text"
                            placeholder="🔍 Search Order ID, product, brand, reviewer..."
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            className="saas-input"
                            style={{ flex: "2 1 240px" }}
                        />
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
                        <div style={{ textAlign: "center", padding: "40px", color: "#64748b" }}>No completed units match your filter.</div>
                    ) : (
                        <div style={{ overflowX: "auto" }}>
                            <table className="data-table">
                                <thead>
                                    <tr>
                                        <th>Order ID / Date</th>
                                        <th>Product &amp; Brand</th>
                                        <th>Order Price</th>
                                        <th>Commission</th>
                                        <th>Status</th>
                                        <th>Settlement Proof</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {filteredUnits.map((u) => (
                                        <tr key={u._id}>
                                            <td>
                                                <div style={{ fontWeight: 700 }}>{u.orderId}</div>
                                                <div style={{ fontSize: "11px", color: "#64748b" }}>
                                                    {u.completedAt ? new Date(u.completedAt).toLocaleDateString("en-IN") : "—"}
                                                </div>
                                            </td>
                                            <td>
                                                <div style={{ fontWeight: 700 }}>{u.productName}</div>
                                                <div style={{ fontSize: "11px", color: "#64748b" }}>{u.brand} • {u.reviewerName}</div>
                                            </td>
                                            <td style={{ fontWeight: 700 }}>₹{u.price}</td>
                                            <td style={{ fontWeight: 800, color: "#059669" }}>₹{u.settlementAmount}</td>
                                            <td>
                                                <span style={{
                                                    padding: "3px 8px",
                                                    borderRadius: "6px",
                                                    fontSize: "11px",
                                                    fontWeight: 700,
                                                    background: u.settlementStatus === "settled" ? "#ecfdf5" : u.settlementStatus === "pending_confirmation" ? "#fffbeb" : "#f1f5f9",
                                                    color: u.settlementStatus === "settled" ? "#047857" : u.settlementStatus === "pending_confirmation" ? "#b45309" : "#475569",
                                                }}>
                                                    {(u.settlementStatus || "unsettled").replace(/_/g, " ").toUpperCase()}
                                                </span>
                                            </td>
                                            <td>
                                                {u.settlementScreenshot ? (
                                                    <div onClick={() => setSelectedProof({ url: u.settlementScreenshot, title: "Settlement Proof" })} style={{ cursor: "pointer", display: "inline-flex", alignItems: "center", gap: "6px" }}>
                                                        <ProofThumbnail url={u.settlementScreenshot} size={28} />
                                                        <span style={{ fontSize: "11px", color: "#2563eb", fontWeight: 700 }}>View</span>
                                                    </div>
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
                <div className="saas-card" style={{ padding: "20px" }}>
                    {transactions.length === 0 ? (
                        <div style={{ textAlign: "center", padding: "40px", color: "#64748b" }}>No direct balance transactions recorded yet.</div>
                    ) : (
                        <div style={{ overflowX: "auto" }}>
                            <table className="data-table">
                                <thead>
                                    <tr>
                                        <th>Date</th>
                                        <th>Direction</th>
                                        <th>Amount</th>
                                        <th>Reason / Note</th>
                                        <th>Status</th>
                                        <th>Proof</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {transactions.map((tx) => (
                                        <tr key={tx._id}>
                                            <td>{new Date(tx.createdAt).toLocaleString("en-IN")}</td>
                                            <td>
                                                <span style={{ fontWeight: 700, color: tx.direction === "executive_to_mediator" ? "#1d4ed8" : "#059669" }}>
                                                    {tx.direction === "executive_to_mediator" ? "📥 Received from Executive" : "📤 Returned to Executive"}
                                                </span>
                                            </td>
                                            <td style={{ fontWeight: 800 }}>₹{tx.amount?.toLocaleString("en-IN")}</td>
                                            <td>
                                                <div><b>{tx.reason}</b></div>
                                                {tx.message && <div style={{ fontSize: "11px", color: "#64748b" }}>{tx.message}</div>}
                                            </td>
                                            <td>
                                                <span style={{ fontWeight: 700, textTransform: "uppercase", fontSize: "11px" }}>{tx.status}</span>
                                            </td>
                                            <td>
                                                {tx.paymentScreenshot && (
                                                    <div onClick={() => setSelectedProof({ url: tx.paymentScreenshot, title: "Balance Transfer Proof" })} style={{ cursor: "pointer" }}>
                                                        <ProofThumbnail url={tx.paymentScreenshot} size={28} />
                                                    </div>
                                                )}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}
                </div>
            )}

            {selectedProof && (
                <ProofPreviewModal
                    url={selectedProof.url}
                    title={selectedProof.title}
                    onClose={() => setSelectedProof(null)}
                />
            )}
        </div>
    );
}
