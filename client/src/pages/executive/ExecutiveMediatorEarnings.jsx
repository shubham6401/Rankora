import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import {
    fetchExecutiveMediatorEarnings,
    updateExecutiveMediatorCommissionRate,
} from "../../services/executive/order";
import PaymentHistoryModal from "../../component/common/PaymentHistoryModal";
import {
    HistoryIcon,
    RefreshIcon,
    ClockIcon,
    SearchIcon,
    AvatarInitial,
    CheckIcon,
} from "../../component/common/Icons";
import "../../styles/ordersTable.css";

export default function ExecutiveMediatorEarnings() {
    const navigate = useNavigate();
    const [loading, setLoading] = useState(true);
    const [data, setData] = useState(null);
    const [selectedMediatorId, setSelectedMediatorId] = useState("all");
    const [searchQuery, setSearchQuery] = useState("");
    const [editingRate, setEditingRate] = useState("");
    const [savingRate, setSavingRate] = useState(false);
    const [historyModal, setHistoryModal] = useState(null);

    useEffect(() => {
        loadData();
    }, []);

    const loadData = async () => {
        try {
            setLoading(true);
            const res = await fetchExecutiveMediatorEarnings();
            if (res.data?.success) {
                setData(res.data);
                const meds = res.data.mediators || [];
                if (meds.length > 0 && selectedMediatorId === "all") {
                    const firstId = meds[0].mediator?._id?.toString() || "all";
                    setSelectedMediatorId(firstId);
                    setEditingRate(String(meds[0].commissionPerOrder ?? 30));
                } else if (selectedMediatorId !== "all") {
                    const current = meds.find((m) => m.mediator?._id?.toString() === selectedMediatorId);
                    if (current) setEditingRate(String(current.commissionPerOrder ?? 30));
                }
            }
        } catch (err) {
            console.error("Error loading executive mediator earnings:", err);
        } finally {
            setLoading(false);
        }
    };

    const handleSelectMediator = (medId) => {
        setSelectedMediatorId(medId);
        const found = (data?.mediators || []).find((m) => m.mediator?._id?.toString() === medId);
        if (found) {
            setEditingRate(String(found.commissionPerOrder ?? 30));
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
                alert(`✓ Updated ${selectedItem.mediator.name}'s commission rate to ₹${rateNum} per order!`);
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
        placedOrdersValue: teamSummary.totalCapitalPlaced || 0,
        assignedPendingAcceptValue: mediators.reduce((a, m) => a + (m.cashflow?.assignedPendingAcceptValue || 0), 0),
        cancelledReturnedValue: mediators.reduce((a, m) => a + (m.cashflow?.cancelledReturnedValue || 0), 0),
        refundReturnedVerifiedValue: mediators.reduce((a, m) => a + (m.cashflow?.refundReturnedVerifiedValue || 0), 0),
        refundReturnPendingValue: mediators.reduce((a, m) => a + (m.cashflow?.refundReturnPendingValue || 0), 0),
        extraBalanceReturnedByMed: mediators.reduce((a, m) => a + (m.cashflow?.extraBalanceReturnedByMed || 0), 0),
        totalCashReturnedToExecutive: teamSummary.totalCapitalReturned || 0,
        netCapitalRemaining: teamSummary.totalCapitalHeldByMediators || 0,
    };

    const activeRate = selectedItem ? (selectedItem.commissionPerOrder ?? 30) : 30;
    const activeSettledPayout = selectedItem ? selectedItem.totalSettledPayout : (teamSummary.totalSettledPayouts || 0);
    const activePendingPayout = selectedItem ? selectedItem.totalPendingPayout : (teamSummary.totalPendingPayouts || 0);
    const activeTotalCommission = selectedItem ? selectedItem.totalCommissionEarned : ((teamSummary.totalSettledPayouts || 0) + (teamSummary.totalPendingPayouts || 0));
    const activeCompletedCount = selectedItem ? selectedItem.completedUnits : (teamSummary.totalCompletedUnits || 0);

    return (
        <div className="table-page-container">
            {/* Editorial Finance Header */}
            <div className="table-page-header">
                <div className="table-header-info">
                    <span className="table-page-badge">Executive Financial Oversight</span>
                    <h1 className="table-page-title">Mediator Capital &amp; Commission Ledger</h1>
                    <p className="table-page-subtitle">
                        Track advances paid, order value placed, refunds owed back, and control per-order commission rates.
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

            {/* Clean Uniform Dribbble #2 Team Finance Bento */}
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
                    <span className="metric-value">₹{(teamSummary.totalCapitalReturned || 0).toLocaleString("en-IN")}</span>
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
                    <span style={{ fontSize: "11px", color: "#6b7280", marginTop: "2px" }}>
                        Settled ₹{(teamSummary.totalSettledPayouts || 0).toLocaleString("en-IN")} ({teamSummary.totalCompletedUnits || 0} units)
                    </span>
                </div>
            </div>

            {/* MEDIATOR SELECTOR STRIP */}
            <div className="saas-card" style={{ padding: "16px 18px", marginBottom: "18px" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "10px", marginBottom: "12px" }}>
                    <h3 style={{ margin: 0, fontSize: "14px", fontWeight: 700, color: "#111827" }}>
                        Select Mediator to Inspect or Edit ₹/Order Commission Rate
                    </h3>
                    <div style={{ position: "relative", minWidth: "230px" }}>
                        <SearchIcon size={13} style={{ position: "absolute", left: "10px", top: "50%", transform: "translateY(-50%)", color: "#9ca3af" }} />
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
                            border: selectedMediatorId === "all" ? "1px solid #111827" : "1px solid #e5e7eb",
                            background: selectedMediatorId === "all" ? "#111827" : "#ffffff",
                            color: selectedMediatorId === "all" ? "#ffffff" : "#374151",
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
                        return (
                            <button
                                key={mId}
                                type="button"
                                onClick={() => handleSelectMediator(mId)}
                                style={{
                                    padding: "6px 11px",
                                    borderRadius: "7px",
                                    border: active ? "1px solid #111827" : "1px solid #e5e7eb",
                                    background: active ? "#111827" : "#ffffff",
                                    color: active ? "#ffffff" : "#374151",
                                    fontWeight: 600,
                                    fontSize: "12px",
                                    cursor: "pointer",
                                    display: "inline-flex",
                                    alignItems: "center",
                                    gap: "6px",
                                }}
                            >
                                <span>{m.name} ({m.mediatorCode || "—"})</span>
                                <span style={{ background: active ? "rgba(255,255,255,0.18)" : "#f3f4f6", color: active ? "#fff" : "#111827", fontSize: "11px", padding: "1px 6px", borderRadius: "4px" }}>
                                    ₹{item.commissionPerOrder ?? 30}/u
                                </span>
                                {capRem > 0 && (
                                    <span style={{ background: active ? "#fef3c7" : "#fffbeb", color: "#92400e", fontSize: "10.5px", padding: "1px 6px", borderRadius: "4px" }}>
                                        Hold ₹{capRem.toLocaleString("en-IN")}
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
                    <h3 style={{ margin: "0 0 12px", fontSize: "15px", fontWeight: 700, color: "#111827" }}>
                        {selectedItem ? `${selectedItem.mediator.name}'s` : "Team"} Principal Cashflow Statement
                    </h3>

                    <div style={{ display: "flex", flexDirection: "column" }}>
                        {[
                            { label: "Advance Sent for Orders", val: activeCashflow.totalAdvanceSentForOrders || 0, sign: "+", color: "#111827" },
                            { label: "Extra Balance / Hike Top-ups Sent", val: activeCashflow.extraBalanceSentByExec || 0, sign: "+", color: "#111827" },
                            { label: "Orders Placed Successfully", val: activeCashflow.placedOrdersValue || 0, sign: "−", color: "#4b5563" },
                            { label: "Cancelled Order Refunds Verified Back", val: activeCashflow.refundReturnedVerifiedValue || 0, sign: "−", color: "#dc2626" },
                            { label: "Extra Balance Returned by Mediator", val: activeCashflow.extraBalanceReturnedByMed || 0, sign: "−", color: "#dc2626" },
                        ].map((row, idx) => (
                            <div key={idx} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "10px 4px", borderBottom: "1px solid #f3f4f6", fontSize: "13px" }}>
                                <span style={{ color: "#374151" }}>{row.label}</span>
                                <span style={{ fontWeight: 700, color: row.color }}>{row.sign} ₹{Number(row.val).toLocaleString("en-IN")}</span>
                            </div>
                        ))}

                        <div
                            style={{
                                display: "flex",
                                justifyContent: "space-between",
                                alignItems: "center",
                                padding: "12px",
                                marginTop: "10px",
                                background: "#f9fafb",
                                border: "1px solid #e5e7eb",
                                borderRadius: "8px",
                                fontSize: "14px",
                                fontWeight: 700,
                            }}
                        >
                            <span style={{ color: "#111827" }}>
                                {activeCashflow.netCapitalRemaining > 0
                                    ? "Net Capital Held by Mediator"
                                    : activeCashflow.netCapitalRemaining < 0
                                    ? "Excess Paid by Mediator (Exec Owes)"
                                    : "Capital Perfectly Balanced"}
                            </span>
                            <span style={{ color: activeCashflow.netCapitalRemaining === 0 ? "#059669" : "#b45309" }}>
                                ₹{Math.abs(activeCashflow.netCapitalRemaining || 0).toLocaleString("en-IN")}
                            </span>
                        </div>

                        {(activeCashflow.refundReturnPendingValue || 0) > 0 && (
                            <div style={{ fontSize: "12px", color: "#991b1b", fontWeight: 600, padding: "8px 10px", background: "#fef2f2", border: "1px solid #fecaca", borderRadius: "6px", marginTop: "10px" }}>
                                Pending unverified refund return from rejected/cancelled orders: ₹{activeCashflow.refundReturnPendingValue.toLocaleString("en-IN")}
                            </div>
                        )}
                    </div>
                </div>

                {/* Right Card: Executive Commission Control & Payouts */}
                <div className="saas-card" style={{ padding: "20px" }}>
                    <h3 style={{ margin: "0 0 12px", fontSize: "15px", fontWeight: 700, color: "#111827" }}>
                        Commission Rate Control &amp; Payouts
                    </h3>

                    {selectedItem ? (
                        <div style={{ background: "#f9fafb", border: "1px solid #e5e7eb", borderRadius: "9px", padding: "13px 14px", marginBottom: "14px" }}>
                            <div style={{ fontSize: "11px", fontWeight: 700, color: "#4b5563", marginBottom: "8px", textTransform: "uppercase", letterSpacing: "0.04em" }}>
                                Set Per-Order Rate for {selectedItem.mediator.name} (Default ₹30)
                            </div>
                            <div style={{ display: "flex", gap: "8px", alignItems: "center", flexWrap: "wrap" }}>
                                <div style={{ position: "relative", width: "112px" }}>
                                    <span style={{ position: "absolute", left: "10px", top: "50%", transform: "translateY(-50%)", fontWeight: 700, color: "#6b7280" }}>₹</span>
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
                                                border: Number(activeRate) === preset ? "1px solid #111827" : "1px solid #e5e7eb",
                                                background: Number(activeRate) === preset ? "#111827" : "#ffffff",
                                                color: Number(activeRate) === preset ? "#ffffff" : "#4b5563",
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
                        <div style={{ background: "#f9fafb", border: "1px solid #e5e7eb", padding: "11px 13px", borderRadius: "8px", fontSize: "12.5px", color: "#6b7280", marginBottom: "14px" }}>
                            Select a mediator pill above to customize their per-order commission rate.
                        </div>
                    )}

                    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px" }}>
                        <div style={{ padding: "12px 14px", background: "#f9fafb", borderRadius: "8px", border: "1px solid #e5e7eb" }}>
                            <div style={{ fontSize: "11px", fontWeight: 600, color: "#6b7280", textTransform: "uppercase" }}>Completed Units</div>
                            <div style={{ fontSize: "20px", fontWeight: 700, color: "#111827", marginTop: "3px" }}>{activeCompletedCount}</div>
                        </div>
                        <div style={{ padding: "12px 14px", background: "#f9fafb", borderRadius: "8px", border: "1px solid #e5e7eb" }}>
                            <div style={{ fontSize: "11px", fontWeight: 600, color: "#6b7280", textTransform: "uppercase" }}>Total Commission</div>
                            <div style={{ fontSize: "20px", fontWeight: 700, color: "#059669", marginTop: "3px" }}>₹{activeTotalCommission.toLocaleString("en-IN")}</div>
                        </div>
                        <div style={{ padding: "12px 14px", background: "#f9fafb", borderRadius: "8px", border: "1px solid #e5e7eb" }}>
                            <div style={{ fontSize: "11px", fontWeight: 600, color: "#6b7280", textTransform: "uppercase" }}>Pending Payout</div>
                            <div style={{ fontSize: "20px", fontWeight: 700, color: "#b45309", marginTop: "3px" }}>₹{activePendingPayout.toLocaleString("en-IN")}</div>
                        </div>
                        <div style={{ padding: "12px 14px", background: "#f9fafb", borderRadius: "8px", border: "1px solid #e5e7eb" }}>
                            <div style={{ fontSize: "11px", fontWeight: 600, color: "#6b7280", textTransform: "uppercase" }}>Settled Paid</div>
                            <div style={{ fontSize: "20px", fontWeight: 700, color: "#111827", marginTop: "3px" }}>₹{activeSettledPayout.toLocaleString("en-IN")}</div>
                        </div>
                    </div>
                </div>
            </div>

            {/* ALL MEDIATORS COMPARISON DATAGRID */}
            <div className="data-table-container">
                <div style={{ padding: "14px 16px", borderBottom: "1px solid #eaecf0" }}>
                    <h3 style={{ margin: 0, fontSize: "15px", fontWeight: 700, color: "#111827" }}>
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
                                        style={{ cursor: "pointer", background: isSel ? "#f3f4f6" : undefined }}
                                    >
                                        <td>
                                            <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                                                <AvatarInitial name={m.name || "M"} size={26} />
                                                <div>
                                                    <div style={{ fontWeight: 600, color: "#111827" }}>{m.name}</div>
                                                    <div style={{ fontSize: "11px", color: "#6b7280", fontFamily: "var(--mono)" }}>{m.mediatorCode || "—"}</div>
                                                </div>
                                            </div>
                                        </td>
                                        <td>
                                            <span className="dot-pill" style={{ background: "#ecfdf5", color: "#065f46", borderColor: "#d1fae5" }}>
                                                ₹{item.commissionPerOrder ?? 30}
                                            </span>
                                        </td>
                                        <td style={{ textAlign: "right", fontWeight: 600, color: "#111827" }}>₹{(cf.totalCashInFromExecutive || 0).toLocaleString("en-IN")}</td>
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
