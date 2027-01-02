import { useState, useEffect, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import {
    fetchExecutiveMediatorEarnings,
    updateExecutiveMediatorCommissionRate,
    verifyExecutiveMediatorReturnUnit,
} from "../../services/executive/order";
import {
    verifyBalanceTransaction,
    rejectBalanceTransaction,
} from "../../services/balance";
import ProofThumbnail from "../../component/common/ProofThumbnail";
import ProofPreviewModal from "../../component/common/ProofPreviewModal";
import PaymentHistoryModal from "../../component/common/PaymentHistoryModal";
import { compactProductName } from "../../utils/formatters";
import {
    HistoryIcon,
    RefreshIcon,
    ClockIcon,
    SearchIcon,
    AvatarInitial,
    CheckIcon,
    XIcon,
} from "../../component/common/Icons";
import "../../styles/ordersTable.css";

const STAGE_TABS = [
    { key: "cancelledReturned", label: "Cancelled / Returned", dot: "#dc2626" },
    { key: "assigned", label: "Assigned", dot: "#2563eb" },
    { key: "inProgress", label: "In Progress", dot: "#0284c7" },
    { key: "pendingRefund", label: "Pending Refund", dot: "#6366f1" },
    { key: "pendingVerification", label: "Delivery Check", dot: "#4f46e5" },
    { key: "pendingReviewVerification", label: "Review Check", dot: "#0ea5e9" },
    { key: "completed", label: "Completed", dot: "#059669" },
];

export default function ExecutiveMediatorEarnings() {
    const navigate = useNavigate();
    const [loading, setLoading] = useState(true);
    const [data, setData] = useState(null);
    const [selectedMediatorId, setSelectedMediatorId] = useState("all");
    const [selectedStageTab, setSelectedStageTab] = useState("cancelledReturned");
    const [searchQuery, setSearchQuery] = useState("");
    const [editingRate, setEditingRate] = useState("");
    const [savingRate, setSavingRate] = useState(false);
    const [verifyingKey, setVerifyingKey] = useState(null);
    const [previewProof, setPreviewProof] = useState(null);
    const [historyModal, setHistoryModal] = useState(null);

    const loadData = useCallback(async () => {
        try {
            setLoading(true);
            const res = await fetchExecutiveMediatorEarnings();
            if (res.data?.success) {
                setData(res.data);
                const meds = res.data.mediators || [];
                setSelectedMediatorId((prevId) => {
                    if (prevId === "all" && meds.length > 0) {
                        const first = meds[0];
                        setEditingRate(String(first.commissionPerOrder ?? 30));
                        setSelectedStageTab((first.cancelledReturnedUnits || 0) > 0 ? "cancelledReturned" : "completed");
                        return first.mediator?._id?.toString() || "all";
                    }
                    if (prevId !== "all") {
                        const current = meds.find((m) => m.mediator?._id?.toString() === prevId);
                        if (current) setEditingRate(String(current.commissionPerOrder ?? 30));
                    }
                    return prevId;
                });
            }
        } catch (err) {
            console.error("Error loading executive mediator earnings:", err);
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        const t = setTimeout(() => {
            loadData();
        }, 0);
        return () => clearTimeout(t);
    }, [loadData]);

    const handleSelectMediator = (medId) => {
        setSelectedMediatorId(medId);
        const found = (data?.mediators || []).find((m) => m.mediator?._id?.toString() === medId);
        if (found) {
            setEditingRate(String(found.commissionPerOrder ?? 30));
            setSelectedStageTab((found.cancelledReturnedUnits || 0) > 0 ? "cancelledReturned" : "completed");
        }
    };

    const handleSaveCommissionRate = async (newRateValue) => {
        if (!selectedItem || !selectedItem.mediator?._id) return;
        const rateNum = Number(newRateValue !== undefined ? newRateValue : editingRate);
        if (isNaN(rateNum) || rateNum < 0) {
            alert("Please enter a valid non-negative ₹ rate.");
            return;
        }
        try {
            setSavingRate(true);
            const res = await updateExecutiveMediatorCommissionRate(selectedItem.mediator._id, rateNum);
            if (res.data?.success) {
                setEditingRate(String(rateNum));
                await loadData();
            }
        } catch (err) {
            console.error("Failed to update commission rate:", err);
            alert(err?.response?.data?.message || "Failed to update commission rate");
        } finally {
            setSavingRate(false);
        }
    };

    const handleVerifyReturnUnit = async (mediatorId, unitItem) => {
        const key = `${unitItem.unitId}-${unitItem.historyId || ""}`;
        try {
            setVerifyingKey(key);
            const res = await verifyExecutiveMediatorReturnUnit(mediatorId, {
                orderDocId: unitItem.orderDocId,
                unitId: unitItem.unitId,
                historyId: unitItem.historyId || undefined,
                actualRefundAmount: unitItem.refundAmount,
            });
            if (res.data?.success) {
                window.dispatchEvent(new CustomEvent("universal-nexus:refresh-comm"));
                await loadData();
            }
        } catch (err) {
            console.error("Failed to verify mediator return:", err);
            alert(err?.response?.data?.message || "Failed to verify return.");
        } finally {
            setVerifyingKey(null);
        }
    };

    const handleVerifyBalanceTx = async (txId) => {
        try {
            setVerifyingKey(txId);
            const res = await verifyBalanceTransaction(txId);
            if (res.data?.success) {
                window.dispatchEvent(new CustomEvent("universal-nexus:refresh-comm"));
                await loadData();
            }
        } catch (err) {
            alert(err?.response?.data?.message || "Failed to verify balance transfer.");
        } finally {
            setVerifyingKey(null);
        }
    };

    const handleRejectBalanceTx = async (txId) => {
        const reason = window.prompt("Reason for rejecting this balance claim?");
        if (reason === null) return;
        try {
            setVerifyingKey(txId);
            const res = await rejectBalanceTransaction(txId, { reason });
            if (res.data?.success) {
                await loadData();
            }
        } catch (err) {
            alert(err?.response?.data?.message || "Failed to reject balance transfer.");
        } finally {
            setVerifyingKey(null);
        }
    };

    if (loading) {
        return (
            <div className="table-page-container">
                <div className="empty-state-card">
                    <div className="empty-state-icon"><ClockIcon size={20} /></div>
                    <h2 className="empty-state-title">Loading Team Mediator Ledger...</h2>
                    <p className="empty-state-text">Aggregating advance capital deployed, placed order values, returns, and commission payouts.</p>
                </div>
            </div>
        );
    }

    const teamSummary = data?.teamSummary || {};
    const mediators = data?.mediators || [];
    const selectedItem = mediators.find((m) => m.mediator?._id?.toString() === selectedMediatorId) || null;

    const filteredMediators = mediators.filter((item) => {
        if (!searchQuery.trim()) return true;
        const q = searchQuery.toLowerCase().trim();
        const m = item.mediator || {};
        return (
            (m.name || "").toLowerCase().includes(q) ||
            (m.mediatorCode || "").toLowerCase().includes(q) ||
            (m.teamCode || "").toLowerCase().includes(q)
        );
    });

    const activeCashflow = selectedItem?.cashflow || {
        totalCashInFromExecutive: teamSummary.totalCapitalSent || 0,
        totalAdvanceSentForOrders: mediators.reduce((a, m) => a + (m.cashflow?.totalAdvanceSentForOrders || 0), 0),
        extraBalanceSentByExec: mediators.reduce((a, m) => a + (m.cashflow?.extraBalanceSentByExec || 0), 0),
        pendingBalanceOutgoingAmount: mediators.reduce((a, m) => a + (m.cashflow?.pendingBalanceOutgoingAmount || 0), 0),
        assignedPendingAcceptCount: mediators.reduce((a, m) => a + (m.cashflow?.assignedPendingAcceptCount || m.assignedPendingAcceptUnits || 0), 0),
        assignedPendingAcceptAdvance: mediators.reduce((a, m) => a + (m.cashflow?.assignedPendingAcceptAdvance || m.assignedPendingAcceptValue || 0), 0),
        assignedPendingAcceptValue: mediators.reduce((a, m) => a + (m.cashflow?.assignedPendingAcceptValue || 0), 0),
        inProgressCount: mediators.reduce((a, m) => a + (m.cashflow?.inProgressCount || m.inProgressUnits || 0), 0),
        inProgressValue: mediators.reduce((a, m) => a + (m.cashflow?.inProgressValue || m.inProgressValue || 0), 0),
        pendingRefundCount: mediators.reduce((a, m) => a + (m.cashflow?.pendingRefundCount || m.pendingRefundUnits || 0), 0),
        pendingRefundValue: mediators.reduce((a, m) => a + (m.cashflow?.pendingRefundValue || m.pendingRefundValue || 0), 0),
        pendingVerificationCount: mediators.reduce((a, m) => a + (m.cashflow?.pendingVerificationCount || m.pendingVerificationUnits || 0), 0),
        pendingVerificationValue: mediators.reduce((a, m) => a + (m.cashflow?.pendingVerificationValue || m.pendingVerificationValue || 0), 0),
        pendingReviewVerificationCount: mediators.reduce((a, m) => a + (m.cashflow?.pendingReviewVerificationCount || m.pendingReviewVerificationUnits || 0), 0),
        pendingReviewVerificationValue: mediators.reduce((a, m) => a + (m.cashflow?.pendingReviewVerificationValue || m.pendingReviewVerificationValue || 0), 0),
        completedUnitsCount: mediators.reduce((a, m) => a + (m.cashflow?.completedUnitsCount || m.completedUnits || 0), 0),
        completedValue: mediators.reduce((a, m) => a + (m.cashflow?.completedValue || m.completedValue || 0), 0),
        placedOrdersCount: mediators.reduce((a, m) => a + (m.cashflow?.placedOrdersCount || m.placedOrdersCount || 0), 0),
        placedOrdersAdvance: mediators.reduce((a, m) => a + (m.cashflow?.placedOrdersAdvance || 0), 0),
        placedOrdersValue: teamSummary.totalCapitalPlaced || 0,
        priceVarianceOnPlaced: mediators.reduce((a, m) => a + (m.cashflow?.priceVarianceOnPlaced || 0), 0),
        cancelledReturnedAdvanceValue: mediators.reduce((a, m) => a + (m.cashflow?.cancelledReturnedAdvanceValue || 0), 0),
        cancelledReturnedValue: mediators.reduce((a, m) => a + (m.cashflow?.cancelledReturnedValue || 0), 0),
        refundReturnedVerifiedCount: mediators.reduce((a, m) => a + (m.cashflow?.refundReturnedVerifiedCount || m.refundReturnedVerifiedUnits || 0), 0),
        refundReturnedVerifiedValue: mediators.reduce((a, m) => a + (m.cashflow?.refundReturnedVerifiedValue || 0), 0),
        refundReturnPendingCount: mediators.reduce((a, m) => a + (m.cashflow?.refundReturnPendingCount || m.refundReturnPendingUnits || 0), 0),
        refundReturnPendingValue: mediators.reduce((a, m) => a + (m.cashflow?.refundReturnPendingValue || 0), 0),
        refundProofPendingVerifyValue: mediators.reduce((a, m) => a + (m.cashflow?.refundProofPendingVerifyValue || 0), 0),
        refundAwaitingProofValue: mediators.reduce((a, m) => a + (m.cashflow?.refundAwaitingProofValue || 0), 0),
        extraBalanceReturnedByMed: mediators.reduce((a, m) => a + (m.cashflow?.extraBalanceReturnedByMed || 0), 0),
        totalCashReturnedToExecutive: teamSummary.totalCapitalReturned || 0,
        netCapitalRemaining: teamSummary.totalCapitalHeldByMediators || 0,
    };

    const sumHeld = (key, field) =>
        selectedItem
            ? (selectedItem.heldBreakdown?.[key]?.[field] ?? 0)
            : mediators.reduce((acc, m) => acc + (m.heldBreakdown?.[key]?.[field] ?? 0), 0);

    const execHeldSections = [
        {
            key: "held_awaiting_proof",
            stageKey: "held_awaiting_proof",
            hbKey: "refundAwaitingProof",
            label: "Returns · Missing Proof",
            dot: "#dc2626",
            count: selectedItem
                ? (selectedItem.heldBreakdown?.refundAwaitingProof?.count ?? selectedItem.refundAwaitingProofUnits ?? 0)
                : mediators.reduce((a, m) => a + (m.heldBreakdown?.refundAwaitingProof?.count ?? m.refundAwaitingProofUnits ?? 0), 0),
            amount: sumHeld("refundAwaitingProof", "amount"),
            units: selectedItem?.heldBreakdown?.refundAwaitingProof?.units || [],
        },
        {
            key: "held_pending_verify",
            stageKey: "held_pending_verify",
            hbKey: "refundProofPendingVerify",
            label: "Returns · Proof Awaiting Verify",
            dot: "#d97706",
            count: selectedItem
                ? (selectedItem.heldBreakdown?.refundProofPendingVerify?.count ?? selectedItem.refundProofPendingVerifyUnits ?? 0)
                : mediators.reduce((a, m) => a + (m.heldBreakdown?.refundProofPendingVerify?.count ?? m.refundProofPendingVerifyUnits ?? 0), 0),
            amount: sumHeld("refundProofPendingVerify", "amount"),
            units: selectedItem?.heldBreakdown?.refundProofPendingVerify?.units || [],
        },
        {
            key: "assigned",
            stageKey: "assigned",
            hbKey: "assigned",
            label: "Assigned · Awaiting Accept",
            dot: "#2563eb",
            count: activeCashflow.assignedPendingAcceptCount || 0,
            amount: selectedItem
                ? (selectedItem.heldBreakdown?.assigned?.amount ?? activeCashflow.assignedPendingAcceptAdvance ?? 0)
                : sumHeld("assigned", "amount"),
            units: selectedItem?.heldBreakdown?.assigned?.units || selectedItem?.stageUnits?.assigned || [],
        },
        {
            key: "held_price_savings",
            stageKey: "held_price_savings",
            hbKey: "placedPriceSavings",
            label: "Price Drops · Unused Adv Held",
            dot: "#7c3aed",
            count: sumHeld("placedPriceSavings", "count"),
            amount: sumHeld("placedPriceSavings", "amount"),
            units: selectedItem?.heldBreakdown?.placedPriceSavings?.units || [],
        },
        {
            key: "held_price_hikes",
            stageKey: "held_price_hikes",
            hbKey: "placedPriceHikes",
            label: "Price Hikes · Extra Spent",
            dot: "#059669",
            count: sumHeld("placedPriceHikes", "count"),
            amount: -sumHeld("placedPriceHikes", "amount"),
            units: selectedItem?.heldBreakdown?.placedPriceHikes?.units || [],
        },
        {
            key: "held_cancel_variance",
            stageKey: "held_cancel_variance",
            hbKey: "cancelledRefundVariance",
            label: "Partial Return Diff",
            dot: "#ea580c",
            count: sumHeld("cancelledRefundVariance", "count"),
            amount: sumHeld("cancelledRefundVariance", "amount"),
            units: selectedItem?.heldBreakdown?.cancelledRefundVariance?.units || [],
        },
        {
            key: "direct_balance",
            hbKey: "directBalanceNet",
            label: "Direct Balance Net",
            subLabel: `(+₹${Number(activeCashflow.extraBalanceSentByExec || 0).toLocaleString("en-IN")} − ₹${Number(activeCashflow.extraBalanceReturnedByMed || 0).toLocaleString("en-IN")})`,
            dot: "#0284c7",
            count: sumHeld("directBalanceNet", "count"),
            amount: sumHeld("directBalanceNet", "amount"),
            units: [],
        },
    ];
    const visibleExecHeldSections = execHeldSections.filter((hs) => hs.count > 0 || Math.abs(hs.amount) >= 0.01);

    const execHeldLookup = {
        held_awaiting_proof: { label: "Returns · Missing Proof", dot: "#dc2626", units: execHeldSections[0].units, isCancelledLike: true },
        held_pending_verify: { label: "Returns · Proof Awaiting Verify", dot: "#d97706", units: execHeldSections[1].units, isCancelledLike: true },
        held_price_savings: { label: "Price Drops · Unused Adv Held (Advance > Paid)", dot: "#7c3aed", units: execHeldSections[3].units, isVariance: true },
        held_price_hikes: { label: "Price Hikes · Extra Spent by Mediator (Paid > Advance)", dot: "#059669", units: execHeldSections[4].units, isVariance: true },
        held_cancel_variance: { label: "Partial Return Diff", dot: "#ea580c", units: execHeldSections[5].units, isCancelledLike: true, isVariance: true },
    };

    const handleExecHeldClick = (sec) => {
        if (!sec.stageKey) return;
        if (!selectedItem && sec.hbKey) {
            const matchMed = mediators.find((m) => (m.heldBreakdown?.[sec.hbKey]?.count || 0) > 0 || Math.abs(m.heldBreakdown?.[sec.hbKey]?.amount || 0) >= 0.01);
            if (matchMed?.mediator?._id) {
                handleSelectMediator(matchMed.mediator._id.toString());
            }
        }
        setSelectedStageTab(sec.stageKey);
        setTimeout(() => {
            document.getElementById("exec-held-inspector")?.scrollIntoView({ behavior: "smooth", block: "start" });
        }, 80);
    };

    const activeRate = selectedItem ? (selectedItem.commissionPerOrder ?? 30) : 30;
    const activeSettledPayout = selectedItem ? selectedItem.totalSettledPayout : (teamSummary.totalSettledPayouts || 0);
    const activePendingPayout = selectedItem ? selectedItem.totalPendingPayout : (teamSummary.totalPendingPayouts || 0);
    const activeTotalCommission = selectedItem ? selectedItem.totalCommissionEarned : ((teamSummary.totalSettledPayouts || 0) + (teamSummary.totalPendingPayouts || 0));
    const activeCompletedCount = selectedItem ? selectedItem.completedUnits : (teamSummary.totalCompletedUnits || 0);

    const selectedStageUnits = selectedItem?.stageUnits || {};
    const activeExecHeldMeta = execHeldLookup[selectedStageTab];
    const stageItems = activeExecHeldMeta ? activeExecHeldMeta.units : (selectedStageUnits[selectedStageTab] || []);
    const pendingBalanceTxns = (selectedItem?.recentTransactions || []).filter(
        (t) => t.status === "pending" && t.direction === "mediator_to_executive"
    );

    return (
        <div className="table-page-container">
            {/* Editorial Finance Header */}
            <div className="table-page-header">
                <div className="table-header-info">
                    <span className="table-page-badge">Executive Financial Oversight</span>
                    <h1 className="table-page-title">Mediator Capital &amp; Commission Ledger</h1>
                    <p className="table-page-subtitle">
                        Track advances paid, order value placed, verify refund returns, approve balance transfers, and control ₹/order rates.
                    </p>
                </div>
                <div className="table-header-actions">
                    <button
                        type="button"
                        onClick={() => {
                            const combinedEvents = selectedItem
                                ? selectedItem.paymentHistory || []
                                : mediators
                                      .flatMap((m) => m.paymentHistory || [])
                                      .sort((a, b) => new Date(b.date || 0) - new Date(a.date || 0));
                            setHistoryModal({
                                title: selectedItem
                                    ? `Payment History · ${selectedItem.mediator?.name}`
                                    : "Team-Wide Payment History",
                                subtitle: "All order advances, direct balance transfers, refund returns, and commission payouts",
                                events: combinedEvents,
                            });
                        }}
                        className="nav-btn nav-btn-outline"
                    >
                        <HistoryIcon size={14} />
                        <span>Payment History</span>
                    </button>
                    <button type="button" onClick={() => navigate("/executive-balance")} className="nav-btn nav-btn-outline">
                        Balance Settlement
                    </button>
                    <button type="button" onClick={() => navigate("/executive-completed-order")} className="nav-btn nav-btn-outline">
                        Settle Payouts
                    </button>
                    <button type="button" onClick={loadData} className="nav-btn nav-btn-primary">
                        <RefreshIcon size={13} />
                        <span>Refresh</span>
                    </button>
                </div>
            </div>

            {/* Clean Uniform Team Finance Bento */}
            <div className="table-metrics-bar" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(195px, 1fr))" }}>
                <div className="metric-card">
                    <span className="metric-label">Team Capital Sent</span>
                    <span className="metric-value">₹{(teamSummary.totalCapitalSent || 0).toLocaleString("en-IN")}</span>
                </div>
                <div className="metric-card">
                    <span className="metric-label">Orders Placed Value</span>
                    <span className="metric-value">₹{(teamSummary.totalCapitalPlaced || 0).toLocaleString("en-IN")}</span>
                </div>
                <div className="metric-card">
                    <span className="metric-label">Capital Returned Back</span>
                    <span className="metric-value" style={{ color: "#059669" }}>₹{(teamSummary.totalCapitalReturned || 0).toLocaleString("en-IN")}</span>
                </div>
                <div className="metric-card">
                    <span className="metric-label">Held by Mediators</span>
                    <span className="metric-value" style={{ color: (teamSummary.totalCapitalHeldByMediators || 0) > 0 ? "#b45309" : "#059669" }}>
                        ₹{(teamSummary.totalCapitalHeldByMediators || 0).toLocaleString("en-IN")}
                    </span>
                </div>
                <div className="metric-card">
                    <span className="metric-label">Commission Pending</span>
                    <span className="metric-value" style={{ color: "#059669" }}>
                        ₹{(teamSummary.totalPendingPayouts || 0).toLocaleString("en-IN")}
                    </span>
                    <span style={{ fontSize: "11px", color: "#64748b", marginTop: "2px" }}>
                        Settled ₹{(teamSummary.totalSettledPayouts || 0).toLocaleString("en-IN")} ({teamSummary.totalCompletedUnits || 0} units)
                    </span>
                </div>
            </div>

            {/* MEDIATOR SELECTOR STRIP */}
            <div className="saas-card" style={{ padding: "16px 18px", marginBottom: "18px" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "10px", marginBottom: "12px" }}>
                    <h3 style={{ margin: 0, fontSize: "14px", fontWeight: 700, color: "#0f172a" }}>
                        Select Mediator to Inspect, Verify Returns, or Edit ₹/Order Commission Rate
                    </h3>
                    <div style={{ position: "relative", minWidth: "230px" }}>
                        <SearchIcon size={13} style={{ position: "absolute", left: "10px", top: "50%", transform: "translateY(-50%)", color: "#94a3b8" }} />
                        <input
                            type="text"
                            placeholder="Search mediator name or code..."
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            className="saas-input"
                            style={{ paddingLeft: "30px" }}
                        />
                    </div>
                </div>

                <div style={{ display: "flex", gap: "7px", flexWrap: "wrap" }}>
                    <button
                        type="button"
                        onClick={() => setSelectedMediatorId("all")}
                        style={{
                            padding: "6px 12px",
                            borderRadius: "7px",
                            border: selectedMediatorId === "all" ? "1px solid #2563eb" : "1px solid #e2e8f0",
                            background: selectedMediatorId === "all" ? "#2563eb" : "#ffffff",
                            color: selectedMediatorId === "all" ? "#ffffff" : "#334155",
                            fontWeight: 600,
                            fontSize: "12px",
                            cursor: "pointer",
                        }}
                    >
                        All Team Combined ({mediators.length})
                    </button>

                    {filteredMediators.map((item) => {
                        const m = item.mediator || {};
                        const mId = m._id?.toString();
                        const active = selectedMediatorId === mId;
                        const capRem = item.cashflow?.netCapitalRemaining || 0;
                        const needVerify = (item.refundProofPendingVerifyUnits || 0) + (item.pendingBalanceCount || 0);
                        return (
                            <button
                                key={mId}
                                type="button"
                                onClick={() => handleSelectMediator(mId)}
                                style={{
                                    padding: "6px 11px",
                                    borderRadius: "7px",
                                    border: active ? "1px solid #2563eb" : "1px solid #e2e8f0",
                                    background: active ? "#2563eb" : "#ffffff",
                                    color: active ? "#ffffff" : "#334155",
                                    fontWeight: 600,
                                    fontSize: "12px",
                                    cursor: "pointer",
                                    display: "inline-flex",
                                    alignItems: "center",
                                    gap: "6px",
                                }}
                            >
                                <span>{m.name} ({m.mediatorCode || "—"})</span>
                                <span style={{ background: active ? "rgba(255,255,255,0.22)" : "#eff6ff", color: active ? "#fff" : "#1d4ed8", fontSize: "11px", padding: "1px 6px", borderRadius: "4px" }}>
                                    ₹{item.commissionPerOrder ?? 30}/u
                                </span>
                                {capRem > 0 && (
                                    <span style={{ background: "#fef3c7", color: "#92400e", fontSize: "10.5px", padding: "1px 6px", borderRadius: "4px" }}>
                                        Hold ₹{capRem.toLocaleString("en-IN")}
                                    </span>
                                )}
                                {needVerify > 0 && (
                                    <span style={{ background: "#fee2e2", color: "#b91c1c", fontSize: "10.5px", padding: "1px 6px", borderRadius: "4px", fontWeight: 700 }}>
                                        {needVerify} verify
                                    </span>
                                )}
                            </button>
                        );
                    })}
                </div>
            </div>

            {/* SELECTED MEDIATOR / TEAM LEDGER PANEL */}
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 360px), 1fr))", gap: "18px", marginBottom: "20px" }}>
                {/* Left Card: Clean Accounting Statement */}
                <div className="saas-card" style={{ padding: "20px" }}>
                    <h3 style={{ margin: "0 0 12px", fontSize: "15px", fontWeight: 700, color: "#0f172a" }}>
                        {selectedItem ? `${selectedItem.mediator.name}'s` : "Team"} Principal Cashflow Statement
                    </h3>

                    <div style={{ display: "flex", flexDirection: "column" }}>
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "10px 4px", borderBottom: "1px solid #f1f5f9", fontSize: "13px" }}>
                            <span style={{ color: "#334155" }}>1. Advance Sent for Orders</span>
                            <span style={{ fontWeight: 700, color: "#2563eb", whiteSpace: "nowrap", flexShrink: 0 }}>+ ₹{Number(activeCashflow.totalAdvanceSentForOrders || 0).toLocaleString("en-IN")}</span>
                        </div>

                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "10px 4px", borderBottom: "1px solid #f1f5f9", fontSize: "13px" }}>
                            <span style={{ color: "#334155" }}>2. Extra Balance / Hike Top-ups Sent</span>
                            <span style={{ fontWeight: 700, color: "#0284c7", whiteSpace: "nowrap", flexShrink: 0 }}>+ ₹{Number(activeCashflow.extraBalanceSentByExec || 0).toLocaleString("en-IN")}</span>
                        </div>

                        <div style={{ padding: "10px 4px 8px", borderBottom: "1px solid #f1f5f9" }}>
                            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: "13px" }}>
                                <span style={{ color: "#0f172a", fontWeight: 600 }}>
                                    3. Placed Orders Spend ({activeCashflow.placedOrdersCount || 0} units{activeCashflow.priceVarianceOnPlaced ? `, var ${activeCashflow.priceVarianceOnPlaced > 0 ? "+" : ""}₹${activeCashflow.priceVarianceOnPlaced}` : ""})
                                </span>
                                <span style={{ fontWeight: 700, color: "#334155", whiteSpace: "nowrap", flexShrink: 0 }}>− ₹{Number(activeCashflow.placedOrdersValue || 0).toLocaleString("en-IN")}</span>
                            </div>
                            <div style={{ marginTop: "7px", marginLeft: "10px", paddingLeft: "10px", borderLeft: "2px solid #e2e8f0", display: "flex", flexDirection: "column", gap: "4px" }}>
                                {[
                                    { key: "inProgress", label: "In Progress", count: activeCashflow.inProgressCount || 0, val: activeCashflow.inProgressValue || 0, dot: "#0284c7" },
                                    { key: "pendingRefund", label: "Pending Refund", count: activeCashflow.pendingRefundCount || 0, val: activeCashflow.pendingRefundValue || 0, dot: "#6366f1" },
                                    { key: "pendingVerification", label: "Awaiting Delivery Check", count: activeCashflow.pendingVerificationCount || 0, val: activeCashflow.pendingVerificationValue || 0, dot: "#4f46e5" },
                                    { key: "pendingReviewVerification", label: "Verifying Live Reviews", count: activeCashflow.pendingReviewVerificationCount || 0, val: activeCashflow.pendingReviewVerificationValue || 0, dot: "#0ea5e9" },
                                    { key: "completed", label: "Completed & Verified", count: activeCashflow.completedUnitsCount || 0, val: activeCashflow.completedValue || 0, dot: "#059669" },
                                ].map((st) => (
                                    <button
                                        key={st.key}
                                        type="button"
                                        onClick={() => selectedItem && setSelectedStageTab(st.key)}
                                        style={{
                                            display: "flex",
                                            justifyContent: "space-between",
                                            alignItems: "center",
                                            width: "100%",
                                            background: selectedItem && selectedStageTab === st.key ? "#eff6ff" : "transparent",
                                            border: "none",
                                            borderRadius: "5px",
                                            padding: "3px 6px",
                                            fontSize: "12px",
                                            color: "#475569",
                                            cursor: selectedItem ? "pointer" : "default",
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
                                {(activeCashflow.assignedPendingAcceptCount || 0) > 0 && (
                                    <button
                                        type="button"
                                        onClick={() => selectedItem && setSelectedStageTab("assigned")}
                                        style={{
                                            display: "flex",
                                            justifyContent: "space-between",
                                            alignItems: "center",
                                            width: "100%",
                                            background: "#f8fafc",
                                            border: "none",
                                            borderRadius: "5px",
                                            padding: "3px 6px",
                                            fontSize: "11.5px",
                                            color: "#1d4ed8",
                                            cursor: selectedItem ? "pointer" : "default",
                                            textAlign: "left",
                                        }}
                                    >
                                        <span>Assigned Awaiting Accept ({activeCashflow.assignedPendingAcceptCount} — unplaced)</span>
                                        <span style={{ fontWeight: 600 }}>₹{Number(activeCashflow.assignedPendingAcceptValue || 0).toLocaleString("en-IN")}</span>
                                    </button>
                                )}
                            </div>
                        </div>

                        <div style={{ padding: "10px 4px", borderBottom: "1px solid #f1f5f9" }}>
                            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: "13px" }}>
                                <span style={{ color: "#334155" }}>4. Cancelled Order Refunds Verified Back ({activeCashflow.refundReturnedVerifiedCount || 0} units)</span>
                                <span style={{ fontWeight: 700, color: "#059669", whiteSpace: "nowrap", flexShrink: 0 }}>− ₹{Number(activeCashflow.refundReturnedVerifiedValue || 0).toLocaleString("en-IN")}</span>
                            </div>
                            {(activeCashflow.refundReturnPendingCount || 0) > 0 && (
                                <button
                                    type="button"
                                    onClick={() => selectedItem && setSelectedStageTab("cancelledReturned")}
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
                                        cursor: selectedItem ? "pointer" : "default",
                                        textAlign: "left",
                                    }}
                                >
                                    <span>Unverified Returns Held ({activeCashflow.refundReturnPendingCount})</span>
                                    <span style={{ fontWeight: 700 }}>₹{Number(activeCashflow.refundReturnPendingValue || 0).toLocaleString("en-IN")}</span>
                                </button>
                            )}
                        </div>

                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "10px 4px", borderBottom: "1px solid #f1f5f9", fontSize: "13px" }}>
                            <span style={{ color: "#334155" }}>5. Extra Balance Returned by Mediator</span>
                            <span style={{ fontWeight: 700, color: "#059669", whiteSpace: "nowrap", flexShrink: 0 }}>− ₹{Number(activeCashflow.extraBalanceReturnedByMed || 0).toLocaleString("en-IN")}</span>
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
                                    {activeCashflow.netCapitalRemaining > 0
                                        ? "Net Unplaced / Unreturned Held"
                                        : activeCashflow.netCapitalRemaining < 0
                                        ? "Excess Paid by Mediator (Exec Owes)"
                                        : "Capital Perfectly Balanced"}
                                </span>
                                <span style={{ color: activeCashflow.netCapitalRemaining === 0 ? "#059669" : "#b45309", whiteSpace: "nowrap", flexShrink: 0 }}>
                                    {activeCashflow.netCapitalRemaining < 0 ? "− " : ""}₹{Math.abs(activeCashflow.netCapitalRemaining || 0).toLocaleString("en-IN")}
                                </span>
                            </div>

                            {visibleExecHeldSections.length === 0 ? (
                                <div style={{ marginTop: "6px", fontSize: "11.5px", color: "#059669", fontWeight: 600 }}>
                                    ✓ All advances settled — ₹0 held.
                                </div>
                            ) : (
                                <div style={{ marginTop: "8px", marginLeft: "8px", paddingLeft: "10px", borderLeft: "2px solid #cbd5e1", display: "flex", flexDirection: "column", gap: "4px" }}>
                                    {visibleExecHeldSections.map((sec) => {
                                        const isSelected = selectedItem && selectedStageTab === sec.stageKey;
                                        const amtSign = sec.amount > 0 ? "+ " : sec.amount < 0 ? "− " : "";
                                        const amtColor = sec.amount > 0 ? "#b45309" : sec.amount < 0 ? "#059669" : "#475569";
                                        const clickable = Boolean(sec.stageKey);
                                        return (
                                            <button
                                                key={sec.key}
                                                type="button"
                                                onClick={() => handleExecHeldClick(sec)}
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
                                                    cursor: clickable ? "pointer" : "default",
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
                                                    {clickable && <span style={{ color: "#94a3b8", fontSize: "11px" }}>→</span>}
                                                </span>
                                            </button>
                                        );
                                    })}
                                </div>
                            )}
                        </div>

                        {(activeCashflow.refundReturnPendingValue || 0) > 0 && (
                            <div style={{ fontSize: "12px", color: "#991b1b", fontWeight: 600, padding: "8px 10px", background: "#fef2f2", border: "1px solid #fecaca", borderRadius: "6px", marginTop: "10px" }}>
                                Pending unverified refund return: ₹{activeCashflow.refundReturnPendingValue.toLocaleString("en-IN")}
                                {(activeCashflow.refundProofPendingVerifyValue || 0) > 0
                                    ? ` (₹${activeCashflow.refundProofPendingVerifyValue.toLocaleString("en-IN")} proof uploaded awaiting your verify)`
                                    : ""}
                            </div>
                        )}
                    </div>
                </div>

                {/* Right Card: Executive Commission Control & Payouts */}
                <div className="saas-card" style={{ padding: "20px" }}>
                    <h3 style={{ margin: "0 0 12px", fontSize: "15px", fontWeight: 700, color: "#0f172a" }}>
                        Commission Rate Control &amp; Payouts
                    </h3>

                    {selectedItem ? (
                        <div style={{ background: "#f8fafc", border: "1px solid #e2e8f0", borderRadius: "9px", padding: "13px 14px", marginBottom: "14px" }}>
                            <div style={{ fontSize: "11px", fontWeight: 700, color: "#475569", marginBottom: "8px", textTransform: "uppercase", letterSpacing: "0.04em" }}>
                                Set Per-Order Rate for {selectedItem.mediator.name} (Default ₹30)
                            </div>
                            <div style={{ display: "flex", gap: "8px", alignItems: "center", flexWrap: "wrap" }}>
                                <div style={{ position: "relative", width: "112px" }}>
                                    <span style={{ position: "absolute", left: "10px", top: "50%", transform: "translateY(-50%)", fontWeight: 700, color: "#64748b" }}>₹</span>
                                    <input
                                        type="number"
                                        min="0"
                                        value={editingRate}
                                        onChange={(e) => setEditingRate(e.target.value)}
                                        className="saas-input"
                                        style={{ paddingLeft: "25px", fontWeight: 700 }}
                                    />
                                </div>
                                <button
                                    type="button"
                                    disabled={savingRate}
                                    onClick={() => handleSaveCommissionRate()}
                                    className="saas-btn saas-btn-primary"
                                >
                                    <CheckIcon size={13} />
                                    <span>{savingRate ? "Saving..." : "Update Rate"}</span>
                                </button>
                                <div style={{ display: "flex", gap: "4px", flexWrap: "wrap" }}>
                                    {[20, 25, 30, 40, 50].map((preset) => (
                                        <button
                                            key={preset}
                                            type="button"
                                            onClick={() => handleSaveCommissionRate(preset)}
                                            style={{
                                                padding: "5px 9px",
                                                fontSize: "11.5px",
                                                fontWeight: 600,
                                                borderRadius: "6px",
                                                border: Number(activeRate) === preset ? "1px solid #2563eb" : "1px solid #e2e8f0",
                                                background: Number(activeRate) === preset ? "#2563eb" : "#ffffff",
                                                color: Number(activeRate) === preset ? "#ffffff" : "#475569",
                                                cursor: "pointer",
                                            }}
                                        >
                                            ₹{preset}
                                        </button>
                                    ))}
                                </div>
                            </div>
                        </div>
                    ) : (
                        <div style={{ background: "#f8fafc", border: "1px solid #e2e8f0", padding: "11px 13px", borderRadius: "8px", fontSize: "12.5px", color: "#64748b", marginBottom: "14px" }}>
                            Select a mediator pill above to customize their per-order commission rate and inspect returned orders.
                        </div>
                    )}

                    <div className="unx-form-grid-2">
                        <div style={{ padding: "12px 14px", background: "#f8fafc", borderRadius: "8px", border: "1px solid #e2e8f0" }}>
                            <div style={{ fontSize: "11px", fontWeight: 600, color: "#64748b", textTransform: "uppercase" }}>Completed Units</div>
                            <div style={{ fontSize: "20px", fontWeight: 700, color: "#0f172a", marginTop: "3px" }}>{activeCompletedCount}</div>
                        </div>
                        <div style={{ padding: "12px 14px", background: "#f8fafc", borderRadius: "8px", border: "1px solid #e2e8f0" }}>
                            <div style={{ fontSize: "11px", fontWeight: 600, color: "#64748b", textTransform: "uppercase" }}>Total Commission</div>
                            <div style={{ fontSize: "20px", fontWeight: 700, color: "#059669", marginTop: "3px" }}>₹{activeTotalCommission.toLocaleString("en-IN")}</div>
                        </div>
                        <div style={{ padding: "12px 14px", background: "#f8fafc", borderRadius: "8px", border: "1px solid #e2e8f0" }}>
                            <div style={{ fontSize: "11px", fontWeight: 600, color: "#64748b", textTransform: "uppercase" }}>Pending Payout</div>
                            <div style={{ fontSize: "20px", fontWeight: 700, color: "#b45309", marginTop: "3px" }}>₹{activePendingPayout.toLocaleString("en-IN")}</div>
                        </div>
                        <div style={{ padding: "12px 14px", background: "#f8fafc", borderRadius: "8px", border: "1px solid #e2e8f0" }}>
                            <div style={{ fontSize: "11px", fontWeight: 600, color: "#64748b", textTransform: "uppercase" }}>Settled Paid</div>
                            <div style={{ fontSize: "20px", fontWeight: 700, color: "#0f172a", marginTop: "3px" }}>₹{activeSettledPayout.toLocaleString("en-IN")}</div>
                        </div>
                    </div>
                </div>
            </div>

            {/* PENDING DIRECT BALANCE RETURNS FOR SELECTED MEDIATOR */}
            {selectedItem && pendingBalanceTxns.length > 0 && (
                <div className="data-table-container" style={{ marginBottom: "20px", borderColor: "#fde68a" }}>
                    <div style={{ padding: "12px 16px", background: "#fffbeb", borderBottom: "1px solid #fde68a", fontWeight: 700, fontSize: "13.5px", color: "#92400e" }}>
                        ⏳ Pending Balance Return Claims from {selectedItem.mediator.name} ({pendingBalanceTxns.length})
                    </div>
                    <div className="data-table-responsive">
                        <table className="data-table">
                            <thead>
                                <tr>
                                    <th>Date</th>
                                    <th style={{ textAlign: "right" }}>Amount</th>
                                    <th>Reason / UTR Note</th>
                                    <th style={{ textAlign: "center" }}>Proof</th>
                                    <th style={{ textAlign: "center" }}>Action</th>
                                </tr>
                            </thead>
                            <tbody>
                                {pendingBalanceTxns.map((tx) => (
                                    <tr key={tx._id}>
                                        <td style={{ fontSize: "12px", color: "#64748b" }}>{new Date(tx.createdAt).toLocaleString("en-IN")}</td>
                                        <td style={{ textAlign: "right", fontWeight: 700, color: "#0f172a" }}>₹{(tx.amount || 0).toLocaleString("en-IN")}</td>
                                        <td>
                                            <div style={{ fontWeight: 600, color: "#0f172a" }}>{tx.reason}</div>
                                            {tx.message && <div style={{ fontSize: "11px", color: "#64748b" }}>{tx.message}</div>}
                                        </td>
                                        <td style={{ textAlign: "center" }}>
                                            {tx.paymentScreenshot ? (
                                                <ProofThumbnail url={tx.paymentScreenshot} size={26} onClick={() => setPreviewProof({ url: tx.paymentScreenshot, title: "Balance Return Proof" })} />
                                            ) : "—"}
                                        </td>
                                        <td style={{ textAlign: "center" }}>
                                            <div style={{ display: "inline-flex", gap: "6px" }}>
                                                <button
                                                    type="button"
                                                    disabled={verifyingKey === tx._id}
                                                    onClick={() => handleVerifyBalanceTx(tx._id)}
                                                    className="table-btn table-btn-primary"
                                                    style={{ background: "#059669", borderColor: "#059669", padding: "4px 10px", fontSize: "11.5px" }}
                                                >
                                                    <CheckIcon size={12} /> Approve
                                                </button>
                                                <button
                                                    type="button"
                                                    disabled={verifyingKey === tx._id}
                                                    onClick={() => handleRejectBalanceTx(tx._id)}
                                                    className="table-btn table-btn-outline"
                                                    style={{ color: "#b91c1c", borderColor: "#fecaca", padding: "4px 10px", fontSize: "11.5px" }}
                                                >
                                                    <XIcon size={12} /> Reject
                                                </button>
                                            </div>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </div>
            )}

            {/* SELECTED MEDIATOR STAGE INSPECTOR (INCLUDES 1-CLICK VERIFY RETURN) */}
            {selectedItem && (
                <div id="exec-held-inspector" className="data-table-container" style={{ marginBottom: "20px" }}>
                    <div style={{ padding: "14px 16px", borderBottom: "1px solid #e2e8f0", background: "#f8fafc", display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "10px" }}>
                        <div>
                            <h3 style={{ margin: 0, fontSize: "15px", fontWeight: 700, color: "#0f172a" }}>
                                {selectedItem.mediator.name} — {activeExecHeldMeta ? activeExecHeldMeta.label : "Stage & Return Inspector"}
                            </h3>
                            <p className="dash-subtitle" style={{ margin: "2px 0 0", fontSize: "12px", color: "#64748b" }}>
                                Inspect orders or verify return proofs.
                            </p>
                        </div>
                        <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
                            {visibleExecHeldSections
                                .filter((hs) => hs.stageKey && hs.stageKey !== "assigned")
                                .map((hs) => {
                                    const isActive = selectedStageTab === hs.stageKey;
                                    return (
                                        <button
                                            key={hs.key}
                                            type="button"
                                            onClick={() => setSelectedStageTab(hs.stageKey)}
                                            style={{
                                                padding: "5px 10px",
                                                fontSize: "11.5px",
                                                fontWeight: 700,
                                                borderRadius: "999px",
                                                border: isActive ? `1px solid ${hs.dot}` : "1px solid #fed7aa",
                                                background: isActive ? hs.dot : "#fffbeb",
                                                color: isActive ? "#ffffff" : "#92400e",
                                                cursor: "pointer",
                                            }}
                                        >
                                            {hs.label.replace(" · ", ": ")} ({hs.count})
                                        </button>
                                    );
                                })}
                            {STAGE_TABS.map((t) => {
                                const cnt = (selectedStageUnits[t.key] || []).length;
                                const isActive = selectedStageTab === t.key;
                                return (
                                    <button
                                        key={t.key}
                                        type="button"
                                        onClick={() => setSelectedStageTab(t.key)}
                                        style={{
                                            padding: "5px 10px",
                                            fontSize: "11.5px",
                                            fontWeight: 600,
                                            borderRadius: "999px",
                                            border: isActive ? "1px solid #2563eb" : "1px solid #cbd5e1",
                                            background: isActive ? "#2563eb" : "#ffffff",
                                            color: isActive ? "#ffffff" : "#334155",
                                            cursor: "pointer",
                                        }}
                                    >
                                        {t.label} ({cnt})
                                    </button>
                                );
                            })}
                        </div>
                    </div>

                    {stageItems.length === 0 ? (
                        <div style={{ textAlign: "center", padding: "32px 16px", color: "#64748b", fontSize: "13px" }}>
                            No units in this section for {selectedItem.mediator.name}.
                        </div>
                    ) : (
                        <div className="data-table-responsive">
                            <table className="data-table">
                                <thead>
                                    <tr>
                                        <th>#</th>
                                        <th>Product &amp; Brand</th>
                                        <th>Order ID</th>
                                        <th style={{ textAlign: "right" }}>Advance</th>
                                        <th style={{ textAlign: "right" }}>{selectedStageTab === "cancelledReturned" || activeExecHeldMeta?.isCancelledLike ? "Refund" : "Spend"}</th>
                                        {activeExecHeldMeta?.isVariance && <th style={{ textAlign: "right" }}>Held Diff</th>}
                                        <th>Status &amp; Notes</th>
                                        {(selectedStageTab === "cancelledReturned" || activeExecHeldMeta?.isCancelledLike) && <th style={{ textAlign: "center" }}>Proof / Verify</th>}
                                    </tr>
                                </thead>
                                <tbody>
                                    {stageItems.map((u, idx) => {
                                        const isCancelled = selectedStageTab === "cancelledReturned" || Boolean(activeExecHeldMeta?.isCancelledLike);
                                        const rowKey = `${u.unitId}-${u.historyId || ""}`;
                                        const paySt = u.paymentStatus;
                                        const delta = Number(u.heldDelta ?? ((u.advanceAmount || 0) - ((isCancelled ? u.refundAmount : u.actualPrice) || 0)));
                                        return (
                                            <tr key={`${rowKey}-${idx}`}>
                                                <td style={{ color: "#94a3b8", fontWeight: 600 }}>{idx + 1}</td>
                                                <td style={{ maxWidth: "240px" }}>
                                                    <div title={u.productName} className="unx-product-title">
                                                        {compactProductName(u.productName, 42)}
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
                                                <td style={{ fontFamily: "var(--mono)", fontSize: "12px", fontWeight: 600, color: "#0f172a" }}>
                                                    {u.orderId || "—"}
                                                </td>
                                                <td style={{ textAlign: "right", fontWeight: 600 }}>₹{(u.advanceAmount || 0).toLocaleString("en-IN")}</td>
                                                <td style={{ textAlign: "right", fontWeight: 700, color: "#0f172a" }}>
                                                    ₹{((isCancelled ? u.refundAmount : u.actualPrice) || 0).toLocaleString("en-IN")}
                                                </td>
                                                {activeExecHeldMeta?.isVariance && (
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
                                                                {paySt === "verified"
                                                                    ? u.isReassignedAway
                                                                        ? "Verified · Reassigned Back"
                                                                        : "Verified Returned"
                                                                    : paySt === "pending_verification"
                                                                    ? "Proof Submitted (Verify)"
                                                                    : "No Proof Uploaded"}
                                                            </span>
                                                            <div style={{ fontSize: "11px", color: "#64748b", marginTop: "3px" }}>
                                                                {u.returnReason || "Cancelled"}
                                                            </div>
                                                        </div>
                                                    ) : (
                                                        <span style={{ textTransform: "capitalize", fontSize: "12px", fontWeight: 600, color: "#334155" }}>
                                                            {(u.currentStatus || "").replace(/_/g, " ")} {u.reviewerName ? `· ${u.reviewerName}` : ""}
                                                        </span>
                                                    )}
                                                </td>
                                                {isCancelled && (
                                                    <td style={{ textAlign: "center" }}>
                                                        <div style={{ display: "inline-flex", gap: "6px", alignItems: "center" }}>
                                                            {u.paymentScreenshot && (
                                                                <ProofThumbnail
                                                                    url={u.paymentScreenshot}
                                                                    size={26}
                                                                    onClick={() => setPreviewProof({ url: u.paymentScreenshot, title: `Refund Proof · ${u.productName}` })}
                                                                />
                                                            )}
                                                            {paySt !== "verified" && (
                                                                <button
                                                                    type="button"
                                                                    disabled={verifyingKey === rowKey}
                                                                    onClick={() => handleVerifyReturnUnit(selectedItem.mediator._id, u)}
                                                                    className="table-btn table-btn-primary"
                                                                    style={{ background: "#059669", borderColor: "#059669", padding: "4px 10px", fontSize: "11px" }}
                                                                >
                                                                    <CheckIcon size={11} />
                                                                    <span>{verifyingKey === rowKey ? "..." : "Verify Return"}</span>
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
            )}

            {/* ALL MEDIATORS COMPARISON DATAGRID */}
            <div className="data-table-container">
                <div style={{ padding: "14px 16px", borderBottom: "1px solid #e2e8f0" }}>
                    <h3 style={{ margin: 0, fontSize: "15px", fontWeight: 700, color: "#0f172a" }}>
                        All Mediators Financial Standing ({filteredMediators.length})
                    </h3>
                </div>
                <div className="data-table-responsive">
                    <table className="data-table">
                        <thead>
                            <tr>
                                <th>Mediator</th>
                                <th>Rate</th>
                                <th style={{ textAlign: "right" }}>Cash Given</th>
                                <th style={{ textAlign: "right" }}>Placed Value</th>
                                <th style={{ textAlign: "right" }}>Returned Back</th>
                                <th style={{ textAlign: "right" }}>Net Held</th>
                                <th style={{ textAlign: "center" }}>Completed</th>
                                <th style={{ textAlign: "right" }}>Pending Comm.</th>
                                <th style={{ textAlign: "right" }}>Settled Paid</th>
                            </tr>
                        </thead>
                        <tbody>
                            {filteredMediators.map((item) => {
                                const m = item.mediator || {};
                                const cf = item.cashflow || {};
                                const capRem = cf.netCapitalRemaining || 0;
                                const isSel = selectedMediatorId === m._id?.toString();
                                return (
                                    <tr
                                        key={m._id}
                                        onClick={() => handleSelectMediator(m._id?.toString())}
                                        style={{ cursor: "pointer", background: isSel ? "#eff6ff" : undefined }}
                                    >
                                        <td>
                                            <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                                                <AvatarInitial name={m.name || "M"} size={26} />
                                                <div>
                                                    <div style={{ fontWeight: 600, color: "#0f172a" }}>{m.name}</div>
                                                    <div style={{ fontSize: "11px", color: "#64748b", fontFamily: "var(--mono)" }}>{m.mediatorCode || "—"}</div>
                                                </div>
                                            </div>
                                        </td>
                                        <td>
                                            <span className="dot-pill" style={{ background: "#ecfdf5", color: "#065f46", borderColor: "#d1fae5" }}>
                                                ₹{item.commissionPerOrder ?? 30}
                                            </span>
                                        </td>
                                        <td style={{ textAlign: "right", fontWeight: 600, color: "#0f172a" }}>₹{(cf.totalCashInFromExecutive || 0).toLocaleString("en-IN")}</td>
                                        <td style={{ textAlign: "right", fontWeight: 500 }}>₹{(cf.placedOrdersValue || 0).toLocaleString("en-IN")}</td>
                                        <td style={{ textAlign: "right", fontWeight: 500 }}>₹{(cf.totalCashReturnedToExecutive || 0).toLocaleString("en-IN")}</td>
                                        <td style={{ textAlign: "right", fontWeight: 700, color: capRem > 0 ? "#b45309" : "#059669" }}>
                                            ₹{capRem.toLocaleString("en-IN")}
                                        </td>
                                        <td style={{ textAlign: "center", fontWeight: 600 }}>{item.completedUnits || 0}</td>
                                        <td style={{ fontWeight: 800, color: "#d97706" }}>₹{(item.totalPendingPayout || 0).toLocaleString("en-IN")}</td>
                                        <td style={{ fontWeight: 800, color: "#059669" }}>
                                            ₹{(item.totalSettledPayout || 0).toLocaleString("en-IN")}
                                            <button
                                                type="button"
                                                onClick={(e) => {
                                                    e.stopPropagation();
                                                    setHistoryModal({
                                                        title: `Payment History • ${m.name}`,
                                                        subtitle: `Advances, balance transfers, refund returns, and commission payouts (${m.mediatorCode || "Mediator"})`,
                                                        events: item.paymentHistory || [],
                                                    });
                                                }}
                                                style={{
                                                    display: "block",
                                                    marginTop: "3px",
                                                    background: "#eff6ff",
                                                    border: "1px solid #bfdbfe",
                                                    color: "#1d4ed8",
                                                    fontSize: "10.5px",
                                                    fontWeight: 700,
                                                    padding: "2px 7px",
                                                    borderRadius: "5px",
                                                    cursor: "pointer",
                                                }}
                                            >
                                                History ({(item.paymentHistory || []).length})
                                            </button>
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>
            </div>

            {previewProof && (
                <ProofPreviewModal url={previewProof.url} title={previewProof.title} onClose={() => setPreviewProof(null)} />
            )}

            {historyModal && (
                <PaymentHistoryModal
                    isOpen={!!historyModal}
                    onClose={() => setHistoryModal(null)}
                    title={historyModal.title}
                    subtitle={historyModal.subtitle}
                    events={historyModal.events}
                />
            )}
        </div>
    );
}
