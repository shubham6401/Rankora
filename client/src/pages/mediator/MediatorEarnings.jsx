import { useState, useEffect, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import {
    fetchMediatorEarnings,
    submitMediatorReturnRefundProof,
} from "../../services/mediator/orders";
import {
    sendBalancePayment,
    verifyBalanceTransaction,
} from "../../services/balance";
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
    CheckIcon,
    WalletIcon,
    XIcon,
} from "../../component/common/Icons";
import "../../styles/ordersTable.css";

const STAGE_META = [
    { key: "assigned", label: "Assigned (Awaiting Accept)", dot: "#2563eb" },
    { key: "inProgress", label: "In Progress (To Place Order)", dot: "#0284c7" },
    { key: "pendingRefund", label: "Pending Refund (Placed)", dot: "#6366f1" },
    { key: "pendingVerification", label: "Awaiting Delivery Verification", dot: "#4f46e5" },
    { key: "pendingReviewVerification", label: "Verified Delivery Proofs · Verifying Live Reviews", dot: "#0ea5e9" },
    { key: "completed", label: "Completed & Verified", dot: "#059669" },
    { key: "cancelledReturned", label: "Cancelled / Returned", dot: "#dc2626" },
];

export default function MediatorEarnings() {
    const navigate = useNavigate();
    const [loading, setLoading] = useState(true);
    const [data, setData] = useState(null);
    const [activeTab, setActiveTab] = useState("cashflow"); // "cashflow" | "payouts" | "transactions"
    const [expandedStage, setExpandedStage] = useState("cancelledReturned");
    const [statusFilter, setStatusFilter] = useState("all");
    const [searchQuery, setSearchQuery] = useState("");
    const [selectedProof, setSelectedProof] = useState(null);
    const [showHistoryModal, setShowHistoryModal] = useState(false);

    // Return proof upload modal (for any returned / cancelled item missing or needing updated proof)
    const [proofModalItem, setProofModalItem] = useState(null);
    const [proofAmt, setProofAmt] = useState("");
    const [proofNote, setProofNote] = useState("");
    const [proofFile, setProofFile] = useState(null);
    const [proofSubmitting, setProofSubmitting] = useState(false);

    // Direct balance return modal (e.g., returning excess ₹184 / leftover cash to Executive)
    const [balanceModalOpen, setBalanceModalOpen] = useState(false);
    const [balAmount, setBalAmount] = useState("");
    const [balReason, setBalReason] = useState("Returning Leftover / Excess Advance to Executive");
    const [balMessage, setBalMessage] = useState("");
    const [balFile, setBalFile] = useState(null);
    const [balSubmitting, setBalSubmitting] = useState(false);
    const [verifyingTxId, setVerifyingTxId] = useState(null);

    const loadEarnings = useCallback(async () => {
        try {
            setLoading(true);
            const res = await fetchMediatorEarnings();
            if (res.data?.success) {
                setData(res.data);
                const cancelCount = res.data?.summary?.cancelledCount || 0;
                setExpandedStage((prev) => prev || (cancelCount > 0 ? "cancelledReturned" : "completed"));
            }
        } catch (err) {
            console.error("Error loading mediator earnings:", err);
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        const t = setTimeout(() => {
            loadEarnings();
        }, 0);
        return () => clearTimeout(t);
    }, [loadEarnings]);

    const handleOpenProofModal = (item) => {
        setProofModalItem(item);
        setProofAmt(String(item.refundAmount ?? item.advanceAmount ?? ""));
        setProofNote(item.paymentMessage || "");
        setProofFile(null);
    };

    const handleSubmitReturnProof = async (e) => {
        e.preventDefault();
        if (!proofModalItem || !proofFile) {
            alert("Please attach your refund payment screenshot.");
            return;
        }
        try {
            setProofSubmitting(true);
            const fd = new FormData();
            fd.append("orderDocId", proofModalItem.orderDocId);
            fd.append("unitId", proofModalItem.unitId);
            if (proofModalItem.historyId) fd.append("historyId", proofModalItem.historyId);
            if (proofAmt !== "") fd.append("amount", proofAmt);
            fd.append("message", proofNote);
            fd.append("paymentScreenshot", proofFile);

            const res = await submitMediatorReturnRefundProof(fd);
            if (res.data?.success) {
                setProofModalItem(null);
                window.dispatchEvent(new CustomEvent("universal-nexus:refresh-comm"));
                await loadEarnings();
            }
        } catch (err) {
            console.error("Failed to upload return proof:", err);
            alert(err?.response?.data?.message || "Failed to upload return proof.");
        } finally {
            setProofSubmitting(false);
        }
    };

    const handleSendBalanceBack = async (e) => {
        e.preventDefault();
        const amtNum = Number(balAmount);
        if (!amtNum || amtNum <= 0 || !balFile) {
            alert("Enter a positive amount (₹) and attach the payment screenshot.");
            return;
        }
        try {
            setBalSubmitting(true);
            const fd = new FormData();
            fd.append("amount", String(amtNum));
            fd.append("reason", balReason);
            fd.append("message", balMessage);
            fd.append("paymentScreenshot", balFile);

            const res = await sendBalancePayment(fd);
            if (res.data?.success) {
                setBalanceModalOpen(false);
                setBalAmount("");
                setBalMessage("");
                setBalFile(null);
                window.dispatchEvent(new CustomEvent("universal-nexus:refresh-comm"));
                await loadEarnings();
            }
        } catch (err) {
            console.error("Failed to send balance return:", err);
            alert(err?.response?.data?.message || "Failed to record balance return.");
        } finally {
            setBalSubmitting(false);
        }
    };

    const handleVerifyIncomingBalance = async (txId) => {
        try {
            setVerifyingTxId(txId);
            const res = await verifyBalanceTransaction(txId);
            if (res.data?.success) {
                await loadEarnings();
            }
        } catch (err) {
            alert(err?.response?.data?.message || "Failed to verify balance transaction.");
        } finally {
            setVerifyingTxId(null);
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
    const stageUnits = data?.stageUnits || {};
    const held = data?.heldBreakdown || {};
    const ratePerOrder = s.commissionPerOrder ?? mediator.commissionPerOrder ?? 30;
    const payoutUnits = data?.payoutUnits || [];
    const transactions = data?.recentBalanceTransactions || [];
    const paymentHistory = data?.paymentHistory || [];

    const totalCashIn = s.totalCashInFromExecutive || 0;
    const placedVal = s.placedOrdersValue || 0;
    const totalCashOut = s.totalCashReturnedToExecutive || 0;
    const netCapitalRemaining = s.netCapitalRemaining || 0;
    const pendingBackTotal = (s.pendingOutgoingBalanceAmount || 0) + (s.refundProofPendingVerifyValue || 0);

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
        { key: "assigned", label: STAGE_META[0].label, count: s.assignedPendingAcceptCount || 0, adv: s.assignedPendingAcceptAdvance || 0, amount: s.assignedPendingAcceptValue || 0, dot: STAGE_META[0].dot },
        { key: "inProgress", label: STAGE_META[1].label, count: s.inProgressCount || 0, adv: s.inProgressAdvance || 0, amount: s.inProgressValue || 0, dot: STAGE_META[1].dot },
        { key: "pendingRefund", label: STAGE_META[2].label, count: s.pendingRefundCount || 0, adv: s.pendingRefundAdvance || 0, amount: s.pendingRefundValue || 0, dot: STAGE_META[2].dot },
        { key: "pendingVerification", label: STAGE_META[3].label, count: s.pendingVerificationCount || 0, adv: s.pendingVerificationAdvance || 0, amount: s.pendingVerificationValue || 0, dot: STAGE_META[3].dot },
        { key: "pendingReviewVerification", label: STAGE_META[4].label, count: s.pendingReviewVerificationCount || 0, adv: s.pendingReviewVerificationAdvance || 0, amount: s.pendingReviewVerificationValue || 0, dot: STAGE_META[4].dot },
        { key: "completed", label: STAGE_META[5].label, count: s.completedUnitsCount || 0, adv: s.completedAdvance || 0, amount: s.completedValue || 0, dot: STAGE_META[5].dot },
        { key: "cancelledReturned", label: STAGE_META[6].label, count: s.cancelledCount || 0, adv: s.cancelledAdvanceValue || 0, amount: s.cancelledValue || 0, dot: STAGE_META[6].dot },
    ];
    const totalStageUnits = stageRows.reduce((acc, r) => acc + (r.count || 0), 0);
    const maxStageVal = Math.max(1, ...stageRows.map((r) => Math.max(r.adv || 0, r.amount || 0)));

    const heldSections = [
        {
            key: "held_awaiting_proof",
            stageKey: "held_awaiting_proof",
            label: "Returns · No Proof Uploaded",
            dot: "#dc2626",
            count: held.refundAwaitingProof?.count ?? s.refundAwaitingProofCount ?? 0,
            amount: held.refundAwaitingProof?.amount ?? s.refundAwaitingProofValue ?? 0,
            units: held.refundAwaitingProof?.units || (stageUnits.cancelledReturned || []).filter((u) => u.paymentStatus === "awaiting_proof"),
        },
        {
            key: "held_pending_verify",
            stageKey: "held_pending_verify",
            label: "Returns · Proof Pending Verify",
            dot: "#d97706",
            count: held.refundProofPendingVerify?.count ?? s.refundProofPendingVerifyCount ?? 0,
            amount: held.refundProofPendingVerify?.amount ?? s.refundProofPendingVerifyValue ?? 0,
            units: held.refundProofPendingVerify?.units || (stageUnits.cancelledReturned || []).filter((u) => u.paymentStatus === "pending_verification"),
        },
        {
            key: "assigned",
            stageKey: "assigned",
            label: "Assigned · Awaiting Accept",
            dot: "#2563eb",
            count: held.assigned?.count ?? s.assignedPendingAcceptCount ?? 0,
            amount: held.assigned?.amount ?? s.assignedPendingAcceptAdvance ?? 0,
            units: held.assigned?.units || stageUnits.assigned || [],
        },
        {
            key: "held_price_savings",
            stageKey: "held_price_savings",
            label: "Price Drops · Unused Adv Held",
            dot: "#7c3aed",
            count: held.placedPriceSavings?.count ?? (s.priceVarianceOnPlaced < 0 ? (held.placedPriceVariance?.count ?? 0) : 0),
            amount: held.placedPriceSavings?.amount ?? (s.priceVarianceOnPlaced < 0 ? Math.abs(s.priceVarianceOnPlaced) : 0),
            units: held.placedPriceSavings?.units || [],
        },
        {
            key: "held_price_hikes",
            stageKey: "held_price_hikes",
            label: "Price Hikes · Extra Spent",
            dot: "#059669",
            count: held.placedPriceHikes?.count ?? (s.priceVarianceOnPlaced > 0 ? (held.placedPriceVariance?.count ?? 0) : 0),
            amount: -(held.placedPriceHikes?.amount ?? (s.priceVarianceOnPlaced > 0 ? s.priceVarianceOnPlaced : 0)),
            units: held.placedPriceHikes?.units || [],
        },
        {
            key: "held_cancel_variance",
            stageKey: "held_cancel_variance",
            label: "Partial Return Diff",
            dot: "#ea580c",
            count: held.cancelledRefundVariance?.count ?? 0,
            amount: held.cancelledRefundVariance?.amount ?? 0,
            units: held.cancelledRefundVariance?.units || [],
        },
        {
            key: "direct_balance",
            tabKey: "transactions",
            label: "Direct Balance Net",
            subLabel: `(+₹${Number(s.totalBalanceReceived || 0).toLocaleString("en-IN")} − ₹${Number(s.totalBalanceReturned || 0).toLocaleString("en-IN")})`,
            dot: "#0284c7",
            count: held.directBalanceNet?.count ?? 0,
            amount: held.directBalanceNet?.amount ?? s.netRemainingBalance ?? 0,
            units: [],
        },
    ];
    const visibleHeldSections = heldSections.filter((hs) => hs.count > 0 || Math.abs(hs.amount) >= 0.01);

    const heldLookup = {
        held_awaiting_proof: {
            label: "Returns · No Proof Uploaded",
            dot: "#dc2626",
            units: heldSections[0].units,
            isCancelledLike: true,
        },
        held_pending_verify: {
            label: "Returns · Proof Pending Verify",
            dot: "#d97706",
            units: heldSections[1].units,
            isCancelledLike: true,
        },
        held_price_savings: {
            label: "Price Drops · Unused Advance Held (Advance > Paid)",
            dot: "#7c3aed",
            units: heldSections[3].units,
            isVariance: true,
        },
        held_price_hikes: {
            label: "Price Hikes · Extra Spent by Mediator (Paid > Advance)",
            dot: "#059669",
            units: heldSections[4].units,
            isVariance: true,
        },
        held_cancel_variance: {
            label: "Partial Return Diff (Advance vs Refund)",
            dot: "#ea580c",
            units: heldSections[5].units,
            isCancelledLike: true,
            isVariance: true,
        },
    };

    const handleJumpToHeldSection = (sec) => {
        if (sec.tabKey === "transactions") {
            setActiveTab("transactions");
            return;
        }
        if (sec.stageKey) {
            setExpandedStage(sec.stageKey);
            setTimeout(() => {
                document.getElementById("med-held-drilldown")?.scrollIntoView({ behavior: "smooth", block: "start" });
            }, 60);
        }
    };

    const activeHeldMeta = heldLookup[expandedStage];
    const activeStageItems = activeHeldMeta ? activeHeldMeta.units : stageUnits[expandedStage] || [];
    const activeStageMeta = activeHeldMeta || stageRows.find((r) => r.key === expandedStage) || stageRows[stageRows.length - 1];

    return (
        <div className="table-page-container">
            {/* Clean Editorial Header */}
            <div className="table-page-header">
                <div className="table-header-info">
                    <span className="table-page-badge">Cashflow &amp; Commission</span>
                    <h1 className="table-page-title">Earnings &amp; Ledger</h1>
                    <p className="table-page-subtitle keep-mobile">
                        <b style={{ color: "#0f172a" }}>{mediator.name || "N/A"}</b> ({mediator.mediatorCode || "—"}) · Rate: <b style={{ color: "#0f172a" }}>₹{ratePerOrder}/order</b>
                    </p>
                </div>
                <div className="table-header-actions" style={{ flexWrap: "wrap" }}>
                    <button
                        type="button"
                        onClick={() => {
                            setBalAmount(netCapitalRemaining > 0 ? String(Math.round(netCapitalRemaining)) : "");
                            setBalanceModalOpen(true);
                        }}
                        className="nav-btn"
                        style={{ background: "#059669", color: "#ffffff", borderColor: "#059669" }}
                    >
                        <WalletIcon size={14} />
                        <span>Return Money to Exec</span>
                    </button>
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

            {/* Clean Uniform KPI Bento */}
            <div className="table-metrics-bar" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(195px, 1fr))" }}>
                <div className="metric-card">
                    <span className="metric-label">Paid by Executive</span>
                    <span className="metric-value">₹{totalCashIn.toLocaleString("en-IN")}</span>
                    <span style={{ fontSize: "11px", color: "#64748b", marginTop: "2px" }}>
                        Advances ₹{(s.totalAdvanceSentForOrders || 0).toLocaleString("en-IN")} + Top-ups ₹{(s.totalBalanceReceived || 0).toLocaleString("en-IN")}
                    </span>
                    {(s.pendingIncomingBalanceAmount || 0) > 0 && (
                        <span style={{ fontSize: "10.5px", color: "#b45309", fontWeight: 700, marginTop: "2px" }}>
                            + ₹{s.pendingIncomingBalanceAmount.toLocaleString("en-IN")} awaiting your accept
                        </span>
                    )}
                </div>

                <div className="metric-card">
                    <span className="metric-label">Orders Placed Value</span>
                    <span className="metric-value">₹{placedVal.toLocaleString("en-IN")}</span>
                    <span style={{ fontSize: "11px", color: "#64748b", marginTop: "2px" }}>
                        {s.placedOrdersCount || 0} placed / completed units
                    </span>
                </div>

                <div className="metric-card">
                    <span className="metric-label">Returned Back (Verified)</span>
                    <span className="metric-value" style={{ color: totalCashOut > 0 ? "#059669" : "#0f172a" }}>
                        ₹{totalCashOut.toLocaleString("en-IN")}
                    </span>
                    <span style={{ fontSize: "11px", color: "#64748b", marginTop: "2px" }}>
                        Refunds ₹{(s.refundReturnedVerifiedValue || 0).toLocaleString("en-IN")} + Transfers ₹{(s.totalBalanceReturned || 0).toLocaleString("en-IN")}
                    </span>
                    {pendingBackTotal > 0 && (
                        <span style={{ fontSize: "10.5px", color: "#b45309", fontWeight: 700, marginTop: "2px" }}>
                            + ₹{pendingBackTotal.toLocaleString("en-IN")} submitted (awaiting Exec verify)
                        </span>
                    )}
                </div>

                <div className="metric-card">
                    <span className="metric-label">
                        {netCapitalRemaining > 0 ? "Capital Held (To Return)" : netCapitalRemaining < 0 ? "Extra Spent (Exec Owes)" : "Net Capital Balance"}
                    </span>
                    <span className="metric-value" style={{ color: netCapitalRemaining > 0 ? "#b45309" : "#059669" }}>
                        ₹{Math.abs(netCapitalRemaining).toLocaleString("en-IN")}
                    </span>
                    <span style={{ fontSize: "11px", color: "#64748b", marginTop: "2px" }}>
                        {s.refundProofPendingVerifyCount > 0 || s.refundAwaitingProofCount > 0
                            ? `${s.refundProofPendingVerifyCount || 0} proof pending verify · ${s.refundAwaitingProofCount || 0} no proof`
                            : `Cancelled returns pending: ${s.refundReturnPendingCount || 0}`}
                    </span>
                </div>

                <div className="metric-card">
                    <span className="metric-label">Commission Earned (₹{ratePerOrder}/u)</span>
                    <span className="metric-value" style={{ color: "#059669" }}>
                        ₹{(s.totalCommissionEarned || 0).toLocaleString("en-IN")}
                    </span>
                    <span style={{ fontSize: "11px", color: "#64748b", marginTop: "2px" }}>
                        Settled ₹{(s.settledPayoutAmount || 0).toLocaleString("en-IN")} · Pending ₹{(s.pendingPayoutAmount || 0).toLocaleString("en-IN")}
                    </span>
                </div>
            </div>

            {/* Navigation Tabs */}
            <div className="studio-tabs-bar">
                {[
                    { key: "cashflow", label: "Capital Reconciliation & Stage Breakdown" },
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

            {/* TAB 1: ACCOUNTING RECONCILIATION + INTERACTIVE STAGE DRILL-DOWN */}
            {activeTab === "cashflow" && (
                <div style={{ display: "flex", flexDirection: "column", gap: "18px" }}>
                    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 360px), 1fr))", gap: "18px" }}>
                        <div className="saas-card" style={{ padding: "20px" }}>
                            <h3 style={{ margin: "0 0 12px", fontSize: "15px", fontWeight: 700, color: "#0f172a" }}>
                                Principal Money Statement
                            </h3>
                            <div style={{ display: "flex", flexDirection: "column" }}>
                                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "10px 4px", borderBottom: "1px solid #f1f5f9", fontSize: "13px" }}>
                                    <span style={{ color: "#334155" }}>1. Order Advances Sent ({s.totalUnitsAssigned || 0} funded units)</span>
                                    <span style={{ fontWeight: 700, color: "#2563eb", whiteSpace: "nowrap", flexShrink: 0 }}>+ ₹{Number(s.totalAdvanceSentForOrders || 0).toLocaleString("en-IN")}</span>
                                </div>

                                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "10px 4px", borderBottom: "1px solid #f1f5f9", fontSize: "13px" }}>
                                    <span style={{ color: "#334155" }}>2. Direct Top-ups &amp; Price Reimbursements (Verified)</span>
                                    <span style={{ fontWeight: 700, color: "#0284c7", whiteSpace: "nowrap", flexShrink: 0 }}>+ ₹{Number(s.totalBalanceReceived || 0).toLocaleString("en-IN")}</span>
                                </div>

                                <div style={{ padding: "10px 4px 8px", borderBottom: "1px solid #f1f5f9" }}>
                                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: "13px" }}>
                                        <span style={{ color: "#0f172a", fontWeight: 600 }}>
                                            3. Placed Orders Spend ({s.placedOrdersCount || 0} units{s.priceVarianceOnPlaced ? `, var ${s.priceVarianceOnPlaced > 0 ? "+" : ""}₹${s.priceVarianceOnPlaced}` : ""})
                                        </span>
                                        <span style={{ fontWeight: 700, color: "#334155", whiteSpace: "nowrap", flexShrink: 0 }}>− ₹{Number(placedVal).toLocaleString("en-IN")}</span>
                                    </div>
                                    <div style={{ marginTop: "7px", marginLeft: "10px", paddingLeft: "10px", borderLeft: "2px solid #e2e8f0", display: "flex", flexDirection: "column", gap: "4px" }}>
                                        {[
                                            { key: "inProgress", label: "In Progress (To Place)", count: s.inProgressCount || 0, val: s.inProgressValue || 0, dot: "#0284c7" },
                                            { key: "pendingRefund", label: "Pending Refund (Placed)", count: s.pendingRefundCount || 0, val: s.pendingRefundValue || 0, dot: "#6366f1" },
                                            { key: "pendingVerification", label: "Awaiting Delivery Check", count: s.pendingVerificationCount || 0, val: s.pendingVerificationValue || 0, dot: "#4f46e5" },
                                            { key: "pendingReviewVerification", label: "Verifying Live Reviews", count: s.pendingReviewVerificationCount || 0, val: s.pendingReviewVerificationValue || 0, dot: "#0ea5e9" },
                                            { key: "completed", label: "Completed & Verified", count: s.completedUnitsCount || 0, val: s.completedValue || 0, dot: "#059669" },
                                        ].map((st) => (
                                            <button
                                                key={st.key}
                                                type="button"
                                                onClick={() => setExpandedStage(st.key)}
                                                style={{
                                                    display: "flex",
                                                    justifyContent: "space-between",
                                                    alignItems: "center",
                                                    width: "100%",
                                                    background: expandedStage === st.key ? "#eff6ff" : "transparent",
                                                    border: "none",
                                                    borderRadius: "5px",
                                                    padding: "3px 6px",
                                                    fontSize: "12px",
                                                    color: "#475569",
                                                    cursor: "pointer",
                                                    textAlign: "left",
                                                }}
                                            >
                                                <span style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
                                                    <span style={{ width: "6px", height: "6px", borderRadius: "50%", background: st.dot }} />
                                                    <span>{st.label}</span>
                                                    <span style={{ color: "#2563eb", fontWeight: 600 }}>({st.count})</span>
                                                </span>
                                                <span style={{ fontWeight: 600, color: "#0f172a" }}>₹{Number(st.val).toLocaleString("en-IN")}</span>
                                            </button>
                                        ))}
                                        {(s.assignedPendingAcceptCount || 0) > 0 && (
                                            <button
                                                type="button"
                                                onClick={() => setExpandedStage("assigned")}
                                                style={{
                                                    display: "flex",
                                                    justifyContent: "space-between",
                                                    alignItems: "center",
                                                    width: "100%",
                                                    background: expandedStage === "assigned" ? "#eff6ff" : "#f8fafc",
                                                    border: "none",
                                                    borderRadius: "5px",
                                                    padding: "3px 6px",
                                                    fontSize: "11.5px",
                                                    color: "#1d4ed8",
                                                    cursor: "pointer",
                                                    textAlign: "left",
                                                }}
                                            >
                                                <span>Assigned Awaiting Accept ({s.assignedPendingAcceptCount} — unplaced)</span>
                                                <span style={{ fontWeight: 600 }}>₹{Number(s.assignedPendingAcceptValue || 0).toLocaleString("en-IN")}</span>
                                            </button>
                                        )}
                                    </div>
                                </div>

                                <div style={{ padding: "10px 4px", borderBottom: "1px solid #f1f5f9" }}>
                                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: "13px" }}>
                                        <span style={{ color: "#334155" }}>4. Cancelled/Returned Verified ({s.refundReturnedVerifiedCount || 0} units)</span>
                                        <span style={{ fontWeight: 700, color: "#059669", whiteSpace: "nowrap", flexShrink: 0 }}>− ₹{Number(s.refundReturnedVerifiedValue || 0).toLocaleString("en-IN")}</span>
                                    </div>
                                    {(s.refundReturnPendingCount || 0) > 0 && (
                                        <button
                                            type="button"
                                            onClick={() => setExpandedStage("cancelledReturned")}
                                            style={{
                                                display: "flex",
                                                justifyContent: "space-between",
                                                alignItems: "center",
                                                width: "100%",
                                                marginTop: "5px",
                                                marginLeft: "10px",
                                                padding: "3px 6px 3px 10px",
                                                border: "none",
                                                borderLeft: "2px solid #fecaca",
                                                background: "transparent",
                                                fontSize: "12px",
                                                color: "#b91c1c",
                                                cursor: "pointer",
                                                textAlign: "left",
                                            }}
                                        >
                                            <span>Unverified Returns Still Held ({s.refundReturnPendingCount})</span>
                                            <span style={{ fontWeight: 700 }}>₹{Number(s.refundReturnPendingValue || 0).toLocaleString("en-IN")}</span>
                                        </button>
                                    )}
                                </div>

                                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "10px 4px", borderBottom: "1px solid #f1f5f9", fontSize: "13px" }}>
                                    <span style={{ color: "#334155" }}>5. Extra Balance Returned to Executive (Verified)</span>
                                    <span style={{ fontWeight: 700, color: "#059669", whiteSpace: "nowrap", flexShrink: 0 }}>− ₹{Number(s.totalBalanceReturned || 0).toLocaleString("en-IN")}</span>
                                </div>

                                <div
                                    style={{
                                        padding: "12px",
                                        marginTop: "10px",
                                        background: "#f8fafc",
                                        border: "1px solid #e2e8f0",
                                        borderRadius: "8px",
                                    }}
                                >
                                    <div
                                        style={{
                                            display: "flex",
                                            justifyContent: "space-between",
                                            alignItems: "center",
                                            fontSize: "14px",
                                            fontWeight: 700,
                                        }}
                                    >
                                        <span style={{ color: "#0f172a" }}>
                                            {netCapitalRemaining > 0
                                                ? "Net Unplaced / Unreturned Held"
                                                : netCapitalRemaining < 0
                                                ? "Net Excess Paid (Exec Owes)"
                                                : "Net Principal Balanced"}
                                        </span>
                                        <span style={{ color: netCapitalRemaining === 0 ? "#059669" : "#b45309", whiteSpace: "nowrap", flexShrink: 0 }}>
                                            {netCapitalRemaining < 0 ? "− " : ""}₹{Math.abs(netCapitalRemaining).toLocaleString("en-IN")}
                                        </span>
                                    </div>

                                    {visibleHeldSections.length === 0 ? (
                                        <div style={{ marginTop: "6px", fontSize: "11.5px", color: "#059669", fontWeight: 600 }}>
                                            ✓ All advances settled — ₹0 held.
                                        </div>
                                    ) : (
                                        <div style={{ marginTop: "8px", marginLeft: "8px", paddingLeft: "10px", borderLeft: "2px solid #cbd5e1", display: "flex", flexDirection: "column", gap: "4px" }}>
                                            {visibleHeldSections.map((sec) => {
                                                const isSelected = expandedStage === sec.stageKey && activeTab === "cashflow";
                                                const amtSign = sec.amount > 0 ? "+ " : sec.amount < 0 ? "− " : "";
                                                const amtColor = sec.amount > 0 ? "#b45309" : sec.amount < 0 ? "#059669" : "#475569";
                                                return (
                                                    <button
                                                        key={sec.key}
                                                        type="button"
                                                        onClick={() => handleJumpToHeldSection(sec)}
                                                        style={{
                                                            display: "flex",
                                                            justifyContent: "space-between",
                                                            alignItems: "center",
                                                            width: "100%",
                                                            background: isSelected ? "#eff6ff" : "transparent",
                                                            border: "none",
                                                            borderRadius: "5px",
                                                            padding: "4px 6px",
                                                            fontSize: "12px",
                                                            cursor: "pointer",
                                                            textAlign: "left",
                                                            gap: "8px",
                                                        }}
                                                    >
                                                        <span style={{ display: "inline-flex", alignItems: "center", gap: "6px", color: "#475569", minWidth: 0, flexWrap: "wrap" }}>
                                                            <span style={{ width: "6px", height: "6px", borderRadius: "50%", background: sec.dot, flexShrink: 0 }} />
                                                            <span>{sec.label}</span>
                                                            {sec.count > 0 && (
                                                                <span style={{ color: "#2563eb", fontWeight: 600 }}>
                                                                    ({sec.count}{sec.key === "direct_balance" ? " tx" : ""})
                                                                </span>
                                                            )}
                                                        </span>
                                                        <span style={{ display: "inline-flex", alignItems: "center", gap: "4px", fontWeight: 600, color: amtColor, whiteSpace: "nowrap", flexShrink: 0 }}>
                                                            {amtSign}₹{Math.abs(sec.amount).toLocaleString("en-IN")}
                                                            <span style={{ color: "#94a3b8", fontSize: "11px" }}>→</span>
                                                        </span>
                                                    </button>
                                                );
                                            })}
                                        </div>
                                    )}
                                </div>

                                {pendingBackTotal > 0 && (
                                    <div style={{ marginTop: "8px", padding: "9px 11px", background: "#fffbeb", border: "1px solid #fde68a", borderRadius: "7px", fontSize: "12px", color: "#92400e", fontWeight: 600 }}>
                                        ⏳ ₹{pendingBackTotal.toLocaleString("en-IN")} awaiting Executive verify.
                                    </div>
                                )}
                            </div>

                            <div style={{ marginTop: "18px", paddingTop: "16px", borderTop: "1px solid #f1f5f9" }}>
                                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "10px" }}>
                                    <span style={{ fontSize: "13.5px", fontWeight: 700, color: "#0f172a" }}>Commission Breakdown</span>
                                    <span className="dot-pill" style={{ background: "#ecfdf5", color: "#065f46", borderColor: "#d1fae5" }}>
                                        ₹{ratePerOrder}/order
                                    </span>
                                </div>
                                <div className="unx-form-grid-3" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(110px, 1fr))" }}>
                                    <div style={{ padding: "10px 12px", background: "#f8fafc", borderRadius: "8px", border: "1px solid #e2e8f0" }}>
                                        <div style={{ fontSize: "11px", color: "#64748b", fontWeight: 600 }}>Settled</div>
                                        <div style={{ fontSize: "16px", fontWeight: 700, color: "#059669", marginTop: "2px" }}>₹{(s.settledPayoutAmount || 0).toLocaleString("en-IN")}</div>
                                        <div style={{ fontSize: "11px", color: "#64748b" }}>{s.settledUnitsCount || 0} units</div>
                                    </div>
                                    <div style={{ padding: "10px 12px", background: "#f8fafc", borderRadius: "8px", border: "1px solid #e2e8f0" }}>
                                        <div style={{ fontSize: "11px", color: "#64748b", fontWeight: 600 }}>Awaiting Confirm</div>
                                        <div style={{ fontSize: "16px", fontWeight: 700, color: "#b45309", marginTop: "2px" }}>₹{(s.pendingConfirmationPayoutAmount || 0).toLocaleString("en-IN")}</div>
                                        <div style={{ fontSize: "11px", color: "#64748b" }}>{s.pendingConfirmationUnitsCount || 0} units</div>
                                    </div>
                                    <div style={{ padding: "10px 12px", background: "#f8fafc", borderRadius: "8px", border: "1px solid #e2e8f0" }}>
                                        <div style={{ fontSize: "11px", color: "#64748b", fontWeight: 600 }}>Unsettled Due</div>
                                        <div style={{ fontSize: "16px", fontWeight: 700, color: "#0f172a", marginTop: "2px" }}>₹{(s.estimatedUnsettledPayoutAmount || 0).toLocaleString("en-IN")}</div>
                                        <div style={{ fontSize: "11px", color: "#64748b" }}>{s.unsettledUnitsCount || 0} units</div>
                                    </div>
                                </div>
                            </div>
                        </div>

                        <div className="saas-card" style={{ padding: "20px" }}>
                            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "10px", gap: "8px", flexWrap: "wrap" }}>
                                <div>
                                    <h3 style={{ margin: 0, fontSize: "15px", fontWeight: 700, color: "#0f172a" }}>
                                        Pipeline Stages ({totalStageUnits} Funded)
                                    </h3>
                                    <span className="dash-subtitle" style={{ fontSize: "11.5px", color: "#64748b" }}>
                                        Tap any stage to inspect
                                    </span>
                                </div>
                                <span style={{ fontSize: "11.5px", fontWeight: 700, color: "#2563eb", background: "#eff6ff", border: "1px solid #bfdbfe", padding: "2px 9px", borderRadius: "999px" }}>
                                    Advance Total: ₹{(s.totalAdvanceSentForOrders || 0).toLocaleString("en-IN")}
                                </span>
                            </div>

                            <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
                                {stageRows.map((row) => {
                                    const barW = Math.min(100, Math.round((Math.max(row.adv || 0, row.amount || 0) / maxStageVal) * 100));
                                    const isSelected = expandedStage === row.key;
                                    return (
                                        <button
                                            key={row.key}
                                            type="button"
                                            onClick={() => setExpandedStage(row.key)}
                                            style={{
                                                textAlign: "left",
                                                width: "100%",
                                                padding: "9px 10px",
                                                borderRadius: "8px",
                                                border: isSelected ? "1.5px solid #2563eb" : "1px solid transparent",
                                                background: isSelected ? "#eff6ff" : "#ffffff",
                                                cursor: "pointer",
                                                transition: "background 0.12s ease",
                                            }}
                                        >
                                            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: "13px", marginBottom: "5px", gap: "8px" }}>
                                                <span style={{ display: "inline-flex", alignItems: "center", gap: "7px", color: "#0f172a", fontWeight: 600 }}>
                                                    <span style={{ width: "8px", height: "8px", borderRadius: "50%", background: row.dot }} />
                                                    <span>{row.label}</span>
                                                    <span style={{ color: "#2563eb", fontSize: "12px", fontWeight: 700 }}>({row.count} units)</span>
                                                </span>
                                                <span style={{ fontWeight: 700, color: "#0f172a", fontSize: "12.5px" }}>
                                                    ₹{row.amount.toLocaleString("en-IN")}
                                                    {row.adv !== row.amount && (
                                                        <span style={{ fontSize: "11px", color: "#64748b", fontWeight: 500, marginLeft: "6px" }}>
                                                            (Adv: ₹{row.adv.toLocaleString("en-IN")})
                                                        </span>
                                                    )}
                                                </span>
                                            </div>
                                            <div style={{ height: "5px", borderRadius: "999px", background: isSelected ? "#dbeafe" : "#f1f5f9", overflow: "hidden" }}>
                                                <div style={{ width: `${row.amount > 0 || row.adv > 0 ? Math.max(4, barW) : 0}%`, height: "100%", background: row.dot, borderRadius: "999px" }} />
                                            </div>
                                        </button>
                                    );
                                })}
                            </div>

                            {(s.awaitingAdvanceCount || 0) > 0 && (
                                <div style={{ marginTop: "10px", padding: "8px 10px", background: "#fffbeb", border: "1px solid #fde68a", borderRadius: "7px", fontSize: "11.5px", color: "#92400e", fontWeight: 600 }}>
                                    {s.awaitingAdvanceCount} unfunded unit(s) (₹{(s.awaitingAdvanceValue || 0).toLocaleString("en-IN")}) excluded from Advance Sent.
                                </div>
                            )}
                        </div>
                    </div>

                    {/* STAGE DRILL-DOWN UNIT TABLE */}
                    <div id="med-held-drilldown" className="data-table-container">
                        <div style={{ padding: "14px 16px", borderBottom: "1px solid #e2e8f0", display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "10px", background: "#f8fafc" }}>
                            <div>
                                <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                                    <span style={{ width: "9px", height: "9px", borderRadius: "50%", background: activeStageMeta?.dot || "#2563eb" }} />
                                    <h3 style={{ margin: 0, fontSize: "15px", fontWeight: 700, color: "#0f172a" }}>
                                        {activeStageMeta?.label} ({activeStageItems.length} units)
                                    </h3>
                                </div>
                                <p className="dash-subtitle" style={{ margin: "2px 0 0", fontSize: "12px", color: "#64748b" }}>
                                    {expandedStage === "cancelledReturned" || activeHeldMeta?.isCancelledLike
                                        ? "Exact orders & refund proof status."
                                        : activeHeldMeta?.isVariance
                                        ? "Orders with advance vs spent/refund difference."
                                        : "Orders inside this stage."}
                                </p>
                            </div>
                            <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
                                {visibleHeldSections
                                    .filter((hs) => hs.stageKey && hs.stageKey !== "assigned")
                                    .map((hs) => (
                                        <button
                                            key={hs.key}
                                            type="button"
                                            onClick={() => setExpandedStage(hs.stageKey)}
                                            style={{
                                                padding: "4px 9px",
                                                fontSize: "11.5px",
                                                fontWeight: 700,
                                                borderRadius: "999px",
                                                border: expandedStage === hs.stageKey ? `1px solid ${hs.dot}` : "1px solid #fed7aa",
                                                background: expandedStage === hs.stageKey ? hs.dot : "#fffbeb",
                                                color: expandedStage === hs.stageKey ? "#ffffff" : "#92400e",
                                                cursor: "pointer",
                                            }}
                                        >
                                            {hs.label.replace(" · ", ": ")} ({hs.count})
                                        </button>
                                    ))}
                                {stageRows.map((sr) => (
                                    <button
                                        key={sr.key}
                                        type="button"
                                        onClick={() => setExpandedStage(sr.key)}
                                        style={{
                                            padding: "4px 9px",
                                            fontSize: "11.5px",
                                            fontWeight: 600,
                                            borderRadius: "999px",
                                            border: expandedStage === sr.key ? "1px solid #2563eb" : "1px solid #cbd5e1",
                                            background: expandedStage === sr.key ? "#2563eb" : "#ffffff",
                                            color: expandedStage === sr.key ? "#ffffff" : "#475569",
                                            cursor: "pointer",
                                        }}
                                    >
                                        {sr.label.split("(")[0].trim()} ({sr.count})
                                    </button>
                                ))}
                            </div>
                        </div>

                        {activeStageItems.length === 0 ? (
                            <div style={{ textAlign: "center", padding: "32px 16px", color: "#64748b", fontSize: "13px" }}>
                                No order units in this stage right now.
                            </div>
                        ) : (
                            <div className="data-table-responsive">
                                <table className="data-table">
                                    <thead>
                                        <tr>
                                            <th>#</th>
                                            <th>Product &amp; Brand</th>
                                            <th>Order ID / Date</th>
                                            <th style={{ textAlign: "right" }}>Advance</th>
                                            <th style={{ textAlign: "right" }}>
                                                {expandedStage === "cancelledReturned" || activeHeldMeta?.isCancelledLike ? "Refund Due" : "Actual Spend"}
                                            </th>
                                            {activeHeldMeta?.isVariance && <th style={{ textAlign: "right" }}>Held Diff</th>}
                                            <th>{expandedStage === "cancelledReturned" || activeHeldMeta?.isCancelledLike ? "Refund Status & Tracking" : "Reviewer / Stage"}</th>
                                            {(expandedStage === "cancelledReturned" || activeHeldMeta?.isCancelledLike) && <th style={{ textAlign: "center" }}>Proof / Action</th>}
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {activeStageItems.map((u, idx) => {
                                            const isCancelled = expandedStage === "cancelledReturned" || Boolean(activeHeldMeta?.isCancelledLike);
                                            const paySt = u.paymentStatus;
                                            const delta = Number(u.heldDelta ?? ((u.advanceAmount || 0) - ((isCancelled ? u.refundAmount : u.actualPrice) || 0)));
                                            return (
                                                <tr key={`${u.unitId}-${u.historyId || idx}`}>
                                                    <td style={{ color: "#94a3b8", fontWeight: 600 }}>{idx + 1}</td>
                                                    <td style={{ maxWidth: "240px" }}>
                                                        <div title={u.productName} style={{ fontWeight: 600, color: "#0f172a", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                                                            {u.productName}
                                                        </div>
                                                        <div style={{ fontSize: "11px", color: "#64748b" }}>
                                                            {u.brand} · {u.orderPlatform}
                                                            {u.isReassignedAway && (
                                                                <span style={{ marginLeft: "6px", background: "#eff6ff", color: "#1d4ed8", border: "1px solid #bfdbfe", padding: "1px 6px", borderRadius: "4px", fontWeight: 600 }}>
                                                                    Reassigned ({u.currentStatus?.replace(/_/g, " ")})
                                                                </span>
                                                            )}
                                                        </div>
                                                    </td>
                                                    <td>
                                                        <div style={{ fontWeight: 600, fontFamily: "var(--mono)", fontSize: "12px", color: "#0f172a" }}>
                                                            {u.orderId || "Pending Order ID"}
                                                        </div>
                                                        <div style={{ fontSize: "11px", color: "#64748b" }}>
                                                            {(u.returnedAt || u.completedAt || u.orderedAt || u.assignedAt)
                                                                ? new Date(u.returnedAt || u.completedAt || u.orderedAt || u.assignedAt).toLocaleDateString("en-IN")
                                                                : "—"}
                                                        </div>
                                                    </td>
                                                    <td style={{ textAlign: "right", fontWeight: 600, color: "#475569" }}>₹{(u.advanceAmount || 0).toLocaleString("en-IN")}</td>
                                                    <td style={{ textAlign: "right", fontWeight: 700, color: "#0f172a" }}>
                                                        ₹{((isCancelled ? u.refundAmount : u.actualPrice) || 0).toLocaleString("en-IN")}
                                                    </td>
                                                    {activeHeldMeta?.isVariance && (
                                                        <td style={{ textAlign: "right", fontWeight: 700, color: delta > 0 ? "#b45309" : delta < 0 ? "#059669" : "#475569" }}>
                                                            {delta > 0 ? "+ " : delta < 0 ? "− " : ""}₹{Math.abs(delta).toLocaleString("en-IN")}
                                                        </td>
                                                    )}
                                                    <td>
                                                        {isCancelled ? (
                                                            <div>
                                                                <span
                                                                    className="dot-pill"
                                                                    style={{
                                                                        background: paySt === "verified" ? "#ecfdf5" : paySt === "pending_verification" ? "#fffbeb" : "#fef2f2",
                                                                        color: paySt === "verified" ? "#047857" : paySt === "pending_verification" ? "#b45309" : "#b91c1c",
                                                                        borderColor: paySt === "verified" ? "#a7f3d0" : paySt === "pending_verification" ? "#fde68a" : "#fecaca",
                                                                    }}
                                                                >
                                                                    <span className="dot" style={{ background: paySt === "verified" ? "#059669" : paySt === "pending_verification" ? "#d97706" : "#dc2626" }} />
                                                                    {paySt === "verified"
                                                                        ? u.isReassignedAway
                                                                            ? "Verified · Reassigned Back to Exec"
                                                                            : "Verified & Returned"
                                                                        : paySt === "pending_verification"
                                                                        ? "Proof Submitted · Awaiting Exec Verify"
                                                                        : "No Proof Uploaded Yet"}
                                                                </span>
                                                                <div style={{ fontSize: "11px", color: "#64748b", marginTop: "3px" }}>
                                                                    {u.returnReason || "Cancelled"}
                                                                </div>
                                                            </div>
                                                        ) : (
                                                            <div>
                                                                <span style={{ fontWeight: 600, color: "#0f172a", fontSize: "12.5px" }}>{u.reviewerName || "Assigned Unit"}</span>
                                                                <div style={{ fontSize: "11px", color: "#64748b", textTransform: "capitalize" }}>
                                                                    {(u.currentStatus || "").replace(/_/g, " ")}
                                                                </div>
                                                            </div>
                                                        )}
                                                    </td>
                                                    {isCancelled && (
                                                        <td style={{ textAlign: "center" }}>
                                                            <div style={{ display: "inline-flex", gap: "6px", alignItems: "center" }}>
                                                                {u.paymentScreenshot && (
                                                                    <ProofThumbnail
                                                                        url={u.paymentScreenshot}
                                                                        size={26}
                                                                        onClick={() => setSelectedProof({ url: u.paymentScreenshot, title: `Refund Proof · ${u.productName}` })}
                                                                    />
                                                                )}
                                                                {paySt !== "verified" && (
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => handleOpenProofModal(u)}
                                                                        className="table-btn table-btn-primary"
                                                                        style={{ padding: "4px 10px", fontSize: "11px" }}
                                                                    >
                                                                        {u.paymentScreenshot ? "Update Proof" : "Upload Proof"}
                                                                    </button>
                                                                )}
                                                            </div>
                                                        </td>
                                                    )}
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </div>
                </div>
            )}

            {/* TAB 2: COMMISSION PAYOUTS */}
            {activeTab === "payouts" && (
                <div className="data-table-container">
                    <div style={{ padding: "12px 16px", borderBottom: "1px solid #e2e8f0", display: "flex", gap: "10px", flexWrap: "wrap" }}>
                        <div style={{ position: "relative", flex: "2 1 240px" }}>
                            <SearchIcon size={13} style={{ position: "absolute", left: "10px", top: "50%", transform: "translateY(-50%)", color: "#94a3b8" }} />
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
                        <div style={{ textAlign: "center", padding: "40px", color: "#64748b", fontSize: "13px" }}>No completed units match your filter.</div>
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
                                                <div style={{ fontWeight: 600, fontFamily: "var(--mono)", fontSize: "12px", color: "#0f172a" }}>{u.orderId}</div>
                                                <div style={{ fontSize: "11px", color: "#64748b" }}>
                                                    {u.completedAt ? new Date(u.completedAt).toLocaleDateString("en-IN") : "—"}
                                                </div>
                                            </td>
                                            <td style={{ maxWidth: "240px" }}>
                                                <div title={u.productName} style={{ fontWeight: 600, color: "#0f172a", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                                                    {u.productName}
                                                </div>
                                                <div style={{ fontSize: "11px", color: "#64748b" }}>{u.brand} · {u.reviewerName}</div>
                                            </td>
                                            <td style={{ textAlign: "right", fontWeight: 600 }}>₹{u.price}</td>
                                            <td style={{ textAlign: "right", fontWeight: 700, color: "#059669" }}>₹{u.settlementAmount}</td>
                                            <td style={{ textAlign: "center" }}>
                                                <span
                                                    className="dot-pill"
                                                    style={{
                                                        background: u.settlementStatus === "settled" ? "#ecfdf5" : u.settlementStatus === "pending_confirmation" ? "#fffbeb" : "#f1f5f9",
                                                        color: u.settlementStatus === "settled" ? "#047857" : u.settlementStatus === "pending_confirmation" ? "#b45309" : "#334155",
                                                        textTransform: "capitalize",
                                                    }}
                                                >
                                                    <span className="dot" style={{ background: u.settlementStatus === "settled" ? "#059669" : u.settlementStatus === "pending_confirmation" ? "#d97706" : "#94a3b8" }} />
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
                    <div style={{ padding: "12px 16px", borderBottom: "1px solid #e2e8f0", display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "10px", background: "#f8fafc" }}>
                        <span style={{ fontSize: "13px", fontWeight: 700, color: "#0f172a" }}>
                            Direct Balance Transfers ({transactions.length})
                        </span>
                        <button
                            type="button"
                            onClick={() => {
                                setBalAmount(netCapitalRemaining > 0 ? String(Math.round(netCapitalRemaining)) : "");
                                setBalanceModalOpen(true);
                            }}
                            className="saas-btn"
                            style={{ background: "#059669", color: "#ffffff", fontSize: "12px", padding: "6px 12px" }}
                        >
                            + Return Balance to Executive
                        </button>
                    </div>
                    {transactions.length === 0 ? (
                        <div style={{ textAlign: "center", padding: "40px", color: "#64748b", fontSize: "13px" }}>
                            No direct balance transfers recorded yet. Click <b>Return Money to Exec</b> above to log any cash/UPI returned directly.
                        </div>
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
                                        <th style={{ textAlign: "center" }}>Proof / Action</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {transactions.map((tx) => {
                                        const isIn = tx.direction === "executive_to_mediator";
                                        const isPending = tx.status === "pending";
                                        return (
                                            <tr key={tx._id}>
                                                <td style={{ color: "#64748b", fontSize: "12px" }}>{new Date(tx.createdAt).toLocaleString("en-IN")}</td>
                                                <td>
                                                    <span style={{ display: "inline-flex", alignItems: "center", gap: "4px", fontWeight: 600, color: isIn ? "#047857" : "#1d4ed8" }}>
                                                        {isIn ? <ArrowDownLeftIcon size={13} /> : <ArrowUpRightIcon size={13} />}
                                                        {isIn ? "Received from Exec" : "Returned to Exec"}
                                                    </span>
                                                </td>
                                                <td style={{ textAlign: "right", fontWeight: 700, color: "#0f172a" }}>₹{tx.amount?.toLocaleString("en-IN")}</td>
                                                <td>
                                                    <div style={{ fontWeight: 500, color: "#0f172a" }}>{tx.reason}</div>
                                                    {tx.message && <div style={{ fontSize: "11px", color: "#64748b" }}>{tx.message}</div>}
                                                </td>
                                                <td style={{ textAlign: "center" }}>
                                                    <span
                                                        className="dot-pill"
                                                        style={{
                                                            textTransform: "capitalize",
                                                            background: tx.status === "verified" ? "#ecfdf5" : tx.status === "pending" ? "#fffbeb" : "#fef2f2",
                                                            color: tx.status === "verified" ? "#047857" : tx.status === "pending" ? "#b45309" : "#b91c1c",
                                                            borderColor: tx.status === "verified" ? "#a7f3d0" : tx.status === "pending" ? "#fde68a" : "#fecaca",
                                                        }}
                                                    >
                                                        {tx.status}
                                                    </span>
                                                </td>
                                                <td style={{ textAlign: "center" }}>
                                                    <div style={{ display: "inline-flex", gap: "6px", alignItems: "center" }}>
                                                        {tx.paymentScreenshot && (
                                                            <ProofThumbnail
                                                                url={tx.paymentScreenshot}
                                                                size={26}
                                                                onClick={() => setSelectedProof({ url: tx.paymentScreenshot, title: "Balance Transfer Proof" })}
                                                            />
                                                        )}
                                                        {isIn && isPending && (
                                                            <button
                                                                type="button"
                                                                disabled={verifyingTxId === tx._id}
                                                                onClick={() => handleVerifyIncomingBalance(tx._id)}
                                                                className="table-btn table-btn-primary"
                                                                style={{ padding: "4px 9px", fontSize: "11px", background: "#059669", borderColor: "#059669" }}
                                                            >
                                                                <CheckIcon size={11} /> Confirm Receipt
                                                            </button>
                                                        )}
                                                    </div>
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

            {/* RETURN PROOF UPLOAD MODAL (FOR SPECIFIC CANCELLED / RETURNED UNIT) */}
            {proofModalItem && (
                <div style={{ position: "fixed", inset: 0, background: "rgba(15, 23, 42, 0.55)", backdropFilter: "blur(3px)", zIndex: 9999, display: "flex", alignItems: "center", justifyContent: "center", padding: "16px" }}>
                    <div style={{ background: "#ffffff", borderRadius: "14px", width: "100%", maxWidth: "460px", boxShadow: "0 20px 30px -10px rgba(15,23,42,0.22)", overflow: "hidden" }}>
                        <div style={{ padding: "15px 18px", borderBottom: "1px solid #e2e8f0", background: "#f8fafc", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                            <div>
                                <h3 style={{ margin: 0, fontSize: "15.5px", fontWeight: 800, color: "#0f172a" }}>Upload Refund Return Proof</h3>
                                <p style={{ margin: "2px 0 0", fontSize: "12px", color: "#64748b" }}>{proofModalItem.productName}</p>
                            </div>
                            <button type="button" onClick={() => setProofModalItem(null)} style={{ border: "none", background: "transparent", cursor: "pointer", color: "#64748b" }}>
                                <XIcon size={17} />
                            </button>
                        </div>
                        <form onSubmit={handleSubmitReturnProof} style={{ padding: "18px", display: "flex", flexDirection: "column", gap: "12px" }}>
                            <div>
                                <label style={{ display: "block", fontSize: "12px", fontWeight: 700, color: "#334155", marginBottom: "4px" }}>Refund Amount Returned (₹) *</label>
                                <input type="number" required min="1" value={proofAmt} onChange={(e) => setProofAmt(e.target.value)} className="saas-input" />
                            </div>
                            <div>
                                <label style={{ display: "block", fontSize: "12px", fontWeight: 700, color: "#334155", marginBottom: "4px" }}>Payment Screenshot (UPI / Bank) *</label>
                                <input type="file" accept="image/*,application/pdf" required onChange={(e) => setProofFile(e.target.files?.[0] || null)} className="saas-input" />
                            </div>
                            <div>
                                <label style={{ display: "block", fontSize: "12px", fontWeight: 700, color: "#334155", marginBottom: "4px" }}>UTR / Reference Note</label>
                                <input type="text" placeholder="e.g., UTR 428910..., GPay to Anuj" value={proofNote} onChange={(e) => setProofNote(e.target.value)} className="saas-input" />
                            </div>
                            <div style={{ display: "flex", justifyContent: "flex-end", gap: "8px", marginTop: "6px" }}>
                                <button type="button" onClick={() => setProofModalItem(null)} className="saas-btn saas-btn-outline">Cancel</button>
                                <button type="submit" disabled={proofSubmitting} className="saas-btn saas-btn-primary">
                                    {proofSubmitting ? "Uploading..." : "Submit Return Proof"}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* DIRECT BALANCE RETURN MODAL (MED -> EXEC, E.G. ₹184 EXCESS) */}
            {balanceModalOpen && (
                <div style={{ position: "fixed", inset: 0, background: "rgba(15, 23, 42, 0.55)", backdropFilter: "blur(3px)", zIndex: 9999, display: "flex", alignItems: "center", justifyContent: "center", padding: "16px" }}>
                    <div style={{ background: "#ffffff", borderRadius: "14px", width: "100%", maxWidth: "460px", boxShadow: "0 20px 30px -10px rgba(15,23,42,0.22)", overflow: "hidden" }}>
                        <div style={{ padding: "15px 18px", borderBottom: "1px solid #e2e8f0", background: "#ecfdf5", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                            <div>
                                <h3 style={{ margin: 0, fontSize: "15.5px", fontWeight: 800, color: "#065f46" }}>Return Money to Executive</h3>
                                <p style={{ margin: "2px 0 0", fontSize: "12px", color: "#047857" }}>Logs direct UPI/cash returned to Executive for balance reconciliation</p>
                            </div>
                            <button type="button" onClick={() => setBalanceModalOpen(false)} style={{ border: "none", background: "transparent", cursor: "pointer", color: "#047857" }}>
                                <XIcon size={17} />
                            </button>
                        </div>
                        <form onSubmit={handleSendBalanceBack} style={{ padding: "18px", display: "flex", flexDirection: "column", gap: "12px" }}>
                            <div>
                                <label style={{ display: "block", fontSize: "12px", fontWeight: 700, color: "#334155", marginBottom: "4px" }}>Amount Returned (₹) *</label>
                                <input type="number" required min="1" placeholder="e.g., 184" value={balAmount} onChange={(e) => setBalAmount(e.target.value)} className="saas-input" />
                            </div>
                            <div>
                                <label style={{ display: "block", fontSize: "12px", fontWeight: 700, color: "#334155", marginBottom: "4px" }}>Reason</label>
                                <input type="text" value={balReason} onChange={(e) => setBalReason(e.target.value)} className="saas-input" />
                            </div>
                            <div>
                                <label style={{ display: "block", fontSize: "12px", fontWeight: 700, color: "#334155", marginBottom: "4px" }}>Payment Screenshot *</label>
                                <input type="file" accept="image/*,application/pdf" required onChange={(e) => setBalFile(e.target.files?.[0] || null)} className="saas-input" />
                            </div>
                            <div>
                                <label style={{ display: "block", fontSize: "12px", fontWeight: 700, color: "#334155", marginBottom: "4px" }}>UTR / Reference Note</label>
                                <input type="text" placeholder="UTR number or date paid..." value={balMessage} onChange={(e) => setBalMessage(e.target.value)} className="saas-input" />
                            </div>
                            <div style={{ display: "flex", justifyContent: "flex-end", gap: "8px", marginTop: "6px" }}>
                                <button type="button" onClick={() => setBalanceModalOpen(false)} className="saas-btn saas-btn-outline">Cancel</button>
                                <button type="submit" disabled={balSubmitting} className="saas-btn" style={{ background: "#059669", color: "#ffffff" }}>
                                    {balSubmitting ? "Recording..." : "Submit Balance Return"}
                                </button>
                            </div>
                        </form>
                    </div>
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
