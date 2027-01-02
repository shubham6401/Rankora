import { useEffect, useMemo, useState } from "react";
import { FetchAllCompletedOrders, confirmMediatorSettlementPayment } from "../../services/mediator/orders";
import { useNavigate } from "react-router-dom";
import PipelineStepper from "../../component/layout/PipelineStepper";
import ProofThumbnail from "../../component/common/ProofThumbnail";
import ProofPreviewModal from "../../component/common/ProofPreviewModal";
import { compactProductName } from "../../utils/formatters";
import {
    CheckCircleIcon,
    ClockIcon,
    CreditCardIcon,
    SearchIcon,
    WalletIcon,
    RefreshIcon,
    ArrowUpRightIcon,
} from "../../component/common/Icons";
import "../../styles/ordersTable.css";

export default function MediatorCompletedOrders() {
    const navigate = useNavigate();
    const [orders, setOrders] = useState([]);
    const [loading, setLoading] = useState(true);
    const [selectedProof, setSelectedProof] = useState(null);
    const [confirmingBatchKey, setConfirmingBatchKey] = useState(null);
    const [searchQuery, setSearchQuery] = useState("");
    const [successToast, setSuccessToast] = useState("");

    const handleFetchAllCompletedOrders = async () => {
        try {
            setLoading(true);
            const response = await FetchAllCompletedOrders();
            setOrders(response.data?.orders || []);
        } catch (err) {
            console.error("Failed to fetch completed orders:", err);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        const timer = setTimeout(() => {
            void handleFetchAllCompletedOrders();
        }, 0);
        return () => clearTimeout(timer);
    }, []);

    const { pendingConfirmationUnits, unsettledUnits, settledUnitsCount, settledTotalPayout, pendingBatches } = useMemo(() => {
        const pendConf = [];
        const unsettled = [];
        let settledCount = 0;
        let settledPayout = 0;

        orders.forEach((order) => {
            (order.orderUnits || []).forEach((u) => {
                if (u.status === "completed") {
                    const enrichedUnit = {
                        ...u,
                        orderDocId: order._id,
                        productName: order.productName,
                        brand: order.brand,
                        orderPlatform: order.orderPlatform,
                        productLink: order.productLink,
                        orderPrice: u.purchasePrice || order.price,
                        teamCode: order.teamCode,
                        createdAt: u.createdAt || order.createdAt,
                    };

                    if (u.settlementStatus === "settled") {
                        settledCount++;
                        settledPayout += parseFloat(u.settlementAmount || 0);
                    } else if (u.settlementStatus === "pending_confirmation") {
                        pendConf.push(enrichedUnit);
                    } else {
                        unsettled.push(enrichedUnit);
                    }
                }
            });
        });

        const batchesMap = {};
        pendConf.forEach((u) => {
            const batchKey =
                u.settlementBatchId ||
                (u.settlementScreenshot ? `${u.settlementScreenshot}_${u.settledAt}` : `unit_${u._id}`);

            if (!batchesMap[batchKey]) {
                batchesMap[batchKey] = {
                    batchKey,
                    settlementBatchId: u.settlementBatchId || null,
                    screenshot: u.settlementScreenshot,
                    utr: u.settlementMessage,
                    settledAt: u.settledAt,
                    settledBy: u.settledBy?.name || "Executive",
                    totalPayout: 0,
                    units: [],
                };
            }
            batchesMap[batchKey].units.push(u);
            batchesMap[batchKey].totalPayout += parseFloat(u.settlementAmount || 0);
        });

        return {
            pendingConfirmationUnits: pendConf,
            unsettledUnits: unsettled,
            settledUnitsCount: settledCount,
            settledTotalPayout: settledPayout,
            pendingBatches: Object.values(batchesMap),
        };
    }, [orders]);

    const filteredBatches = useMemo(() => {
        const q = searchQuery.toLowerCase().trim();
        if (!q) return pendingBatches;
        return pendingBatches.filter(
            (b) =>
                (b.utr && b.utr.toLowerCase().includes(q)) ||
                (b.settledBy && b.settledBy.toLowerCase().includes(q)) ||
                b.units.some(
                    (u) =>
                        (u.productName && u.productName.toLowerCase().includes(q)) ||
                        (u.brand && u.brand.toLowerCase().includes(q)) ||
                        (u.orderId && u.orderId.toLowerCase().includes(q)) ||
                        (u.reviewerName && u.reviewerName.toLowerCase().includes(q))
                )
        );
    }, [pendingBatches, searchQuery]);

    const filteredUnsettled = useMemo(() => {
        const q = searchQuery.toLowerCase().trim();
        if (!q) return unsettledUnits;
        return unsettledUnits.filter(
            (u) =>
                (u.productName && u.productName.toLowerCase().includes(q)) ||
                (u.brand && u.brand.toLowerCase().includes(q)) ||
                (u.orderId && u.orderId.toLowerCase().includes(q)) ||
                (u.reviewerName && u.reviewerName.toLowerCase().includes(q))
        );
    }, [unsettledUnits, searchQuery]);

    const handleConfirmBatch = async (batch) => {
        const count = batch.units.length;
        const totalAmt = batch.totalPayout;
        if (!window.confirm(`Confirm receipt of ₹${totalAmt.toLocaleString("en-IN")} for ${count} order(s)? This will finalize settlement.`)) {
            return;
        }

        try {
            setConfirmingBatchKey(batch.batchKey);
            const payload = {
                unitIds: batch.units.map((u) => u._id),
                settlementBatchId: batch.settlementBatchId,
            };

            const res = await confirmMediatorSettlementPayment(payload);
            if (res.data?.success) {
                setSuccessToast(res.data.message || `Payment of ₹${totalAmt} confirmed! Moved to Settled Orders.`);
                setTimeout(() => setSuccessToast(""), 4000);
                await handleFetchAllCompletedOrders();
            } else {
                alert(res.data?.message || "Failed to confirm payment");
            }
        } catch (err) {
            console.error("Error confirming batch payment:", err);
            alert(err.response?.data?.message || "Error confirming payment");
        } finally {
            setConfirmingBatchKey(null);
        }
    };

    if (loading) {
        return (
            <div className="table-page-container">
                <div className="empty-state-card">
                    <div className="empty-state-icon"><ClockIcon size={20} /></div>
                    <h2 className="empty-state-title">Loading Completed Orders...</h2>
                </div>
            </div>
        );
    }

    const totalAwaitingConfirmationAmount = pendingConfirmationUnits.reduce(
        (sum, u) => sum + parseFloat(u.settlementAmount || 0),
        0
    );

    return (
        <div className="table-page-container">
            <PipelineStepper role="mediator" />

            {/* Header */}
            <div className="table-page-header">
                <div className="table-header-info">
                    <span className="table-page-badge">Stage 5 · Completed Orders</span>
                    <h1 className="table-page-title">Completed Orders</h1>
                    <p className="table-page-subtitle">
                        Review incoming payouts from executive and confirm receipt.
                    </p>
                </div>
                <div className="table-header-actions">
                    <button
                        type="button"
                        onClick={handleFetchAllCompletedOrders}
                        className="nav-btn nav-btn-default"
                    >
                        <RefreshIcon size={13} /> Refresh
                    </button>
                    <button
                        type="button"
                        onClick={() => navigate("/mediator-settled-orders")}
                        className="nav-btn nav-btn-primary"
                        style={{
                            backgroundColor: "#059669",
                            borderColor: "#059669",
                            color: "#ffffff",
                            fontWeight: 700,
                        }}
                    >
                        <WalletIcon size={13} /> Settled Orders ({settledUnitsCount})
                    </button>
                </div>
            </div>

            {/* Metrics */}
            <div className="table-metrics-bar">
                <div className="metric-card">
                    <span className="metric-label">Awaiting Payout</span>
                    <span className="metric-value metric-value-amber">{unsettledUnits.length} Units</span>
                </div>
                <div className="metric-card">
                    <span className="metric-label">To Confirm</span>
                    <span className="metric-value" style={{ color: "#d97706" }}>
                        ₹{totalAwaitingConfirmationAmount.toLocaleString("en-IN")} <span style={{ fontSize: "11.5px", fontWeight: 600, color: "#64748b" }}>({pendingConfirmationUnits.length}u)</span>
                    </span>
                </div>
                <div className="metric-card">
                    <span className="metric-label">Settled Total</span>
                    <span className="metric-value metric-value-emerald">
                        ₹{settledTotalPayout.toLocaleString("en-IN")} <span style={{ fontSize: "11.5px", fontWeight: 600, color: "#64748b" }}>({settledUnitsCount}u)</span>
                    </span>
                </div>
                <div className="metric-card">
                    <span className="metric-label">Payout Batches</span>
                    <span className="metric-value metric-value-primary">{pendingBatches.length}</span>
                </div>
            </div>

            {/* Search Filter Toolbar */}
            {(pendingBatches.length > 0 || unsettledUnits.length > 0) && (
                <div
                    className="saas-card"
                    style={{
                        padding: "10px 14px",
                        marginBottom: "16px",
                        display: "flex",
                        gap: "10px",
                        alignItems: "center",
                        flexWrap: "wrap",
                        justifyContent: "space-between",
                    }}
                >
                    <div style={{ position: "relative", flex: "1 1 240px", maxWidth: "380px", minWidth: 0 }}>
                        <SearchIcon size={13} style={{ position: "absolute", left: "10px", top: "50%", transform: "translateY(-50%)", color: "#94a3b8" }} />
                        <input
                            type="text"
                            placeholder="Search product, brand, order ID, reviewer, UTR..."
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            className="saas-input"
                            style={{ paddingLeft: "30px" }}
                        />
                    </div>
                    {searchQuery && (
                        <button
                            type="button"
                            onClick={() => setSearchQuery("")}
                            className="table-btn table-btn-outline"
                            style={{ fontSize: "11.5px", padding: "5px 10px" }}
                        >
                            Clear Filter
                        </button>
                    )}
                </div>
            )}

            {/* SECTION 1: PAYOUTS AWAITING MEDIATOR CONFIRMATION */}
            {filteredBatches.length > 0 && (
                <div style={{ marginBottom: "24px" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "10px" }}>
                        <CreditCardIcon size={17} style={{ color: "#b45309" }} />
                        <h2 style={{ margin: 0, fontSize: "15px", fontWeight: 800, color: "#92400e" }}>
                            Payouts to Confirm ({filteredBatches.length})
                        </h2>
                    </div>

                    <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
                        {filteredBatches.map((batch, bIdx) => (
                            <div
                                key={batch.batchKey || bIdx}
                                style={{
                                    background: "#fffbeb",
                                    borderRadius: "12px",
                                    border: "1.5px solid #fde68a",
                                    padding: "14px",
                                    boxShadow: "0 2px 6px rgba(180, 83, 9, 0.06)",
                                }}
                            >
                                {/* Payout Transaction Summary */}
                                <div
                                    style={{
                                        display: "flex",
                                        justifyContent: "space-between",
                                        alignItems: "center",
                                        flexWrap: "wrap",
                                        gap: "10px",
                                        paddingBottom: "10px",
                                        borderBottom: "1px solid #fef3c7",
                                        marginBottom: "10px",
                                    }}
                                >
                                    <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap", minWidth: 0 }}>
                                        <div
                                            style={{
                                                background: "#fef3c7",
                                                color: "#b45309",
                                                fontWeight: 800,
                                                fontSize: "16px",
                                                padding: "5px 12px",
                                                borderRadius: "8px",
                                                border: "1px solid #fde68a",
                                                whiteSpace: "nowrap",
                                            }}
                                        >
                                            ₹{batch.totalPayout.toLocaleString("en-IN")}
                                        </div>
                                        <div style={{ minWidth: 0 }}>
                                            <div style={{ fontSize: "13.5px", fontWeight: 800, color: "#92400e" }}>
                                                Payout for {batch.units.length} Order{batch.units.length === 1 ? "" : "s"} ({batch.settledBy})
                                            </div>
                                            <div style={{ fontSize: "11.5px", color: "#78350f", marginTop: "2px", display: "flex", gap: "8px", flexWrap: "wrap" }}>
                                                {batch.settledAt && (
                                                    <span>Paid: <b>{new Date(batch.settledAt).toLocaleDateString("en-IN")}</b></span>
                                                )}
                                                {batch.utr && (
                                                    <span>UTR: <b style={{ color: "#451a03" }}>{batch.utr}</b></span>
                                                )}
                                            </div>
                                        </div>
                                    </div>

                                    <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                                        {batch.screenshot && (
                                            <>
                                                <ProofThumbnail
                                                    url={batch.screenshot}
                                                    alt="Payment Proof"
                                                    size={32}
                                                    onClick={() =>
                                                        setSelectedProof({
                                                            url: batch.screenshot,
                                                            title: `Executive Payout Receipt (₹${batch.totalPayout.toLocaleString("en-IN")})`,
                                                        })
                                                    }
                                                />
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        setSelectedProof({
                                                            url: batch.screenshot,
                                                            title: `Executive Payout Receipt (₹${batch.totalPayout.toLocaleString("en-IN")})`,
                                                        })
                                                    }
                                                    className="table-btn table-btn-outline"
                                                    style={{ fontSize: "11.5px", padding: "5px 9px" }}
                                                >
                                                    View Proof
                                                </button>
                                            </>
                                        )}

                                        <button
                                            type="button"
                                            onClick={() => handleConfirmBatch(batch)}
                                            disabled={confirmingBatchKey === batch.batchKey}
                                            className="table-btn table-btn-primary"
                                            style={{
                                                backgroundColor: "#059669",
                                                borderColor: "#059669",
                                                color: "#ffffff",
                                                fontWeight: 700,
                                                fontSize: "12px",
                                                padding: "6px 14px",
                                            }}
                                        >
                                            <CheckCircleIcon size={13} />
                                            <span>
                                                {confirmingBatchKey === batch.batchKey
                                                    ? "Confirming..."
                                                    : `Confirm ₹${batch.totalPayout.toLocaleString("en-IN")}`}
                                            </span>
                                        </button>
                                    </div>
                                </div>

                                {/* Orders included in this Payout */}
                                <div className="data-table-responsive" style={{ border: "1px solid #fde68a", borderRadius: "8px", background: "#ffffff" }}>
                                    <table className="data-table" style={{ fontSize: "12px" }}>
                                        <thead>
                                            <tr style={{ background: "#fef9c3" }}>
                                                <th>Product</th>
                                                <th>Brand</th>
                                                <th>Platform</th>
                                                <th>Order ID</th>
                                                <th>Reviewer</th>
                                                <th style={{ textAlign: "right" }}>Payout Rate</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {batch.units.map((unit) => (
                                                <tr key={unit._id}>
                                                    <td className="product-name-cell">
                                                        <span className="unx-product-title" title={unit.productName}>
                                                            {compactProductName(unit.productName, 42)}
                                                        </span>
                                                    </td>
                                                    <td>{unit.brand}</td>
                                                    <td>{unit.orderPlatform || "Amazon"}</td>
                                                    <td style={{ color: "#1d4ed8", fontWeight: 700, fontFamily: "var(--mono)", fontSize: "11.5px" }}>
                                                        {unit.orderId || "N/A"}
                                                    </td>
                                                    <td>{unit.reviewerName || "N/A"}</td>
                                                    <td style={{ textAlign: "right", fontWeight: 800, color: "#059669" }}>
                                                        ₹{unit.settlementAmount || 0}
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            )}

            {/* SECTION 2: ORDERS AWAITING EXECUTIVE PAYOUT */}
            <div>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "10px" }}>
                    <h2 style={{ margin: 0, fontSize: "15px", fontWeight: 700, color: "#0f172a" }}>
                        Orders Awaiting Executive Payout ({filteredUnsettled.length})
                    </h2>
                </div>

                {filteredUnsettled.length === 0 && filteredBatches.length === 0 ? (
                    <div className="empty-state-card">
                        <div className="empty-state-icon"><CheckCircleIcon size={22} style={{ color: "#059669" }} /></div>
                        <h2 className="empty-state-title">
                            {searchQuery ? "No Matching Completed Orders" : "All Completed Orders Settled"}
                        </h2>
                        <p className="empty-state-text">
                            {searchQuery
                                ? "Try adjusting your search query."
                                : "No orders waiting for payout or confirmation."}
                        </p>
                        <button
                            type="button"
                            onClick={() => (searchQuery ? setSearchQuery("") : navigate("/mediator-settled-orders"))}
                            className="table-btn table-btn-primary"
                            style={{ marginTop: "12px" }}
                        >
                            {searchQuery ? "Reset Search" : "View Settled Orders"}
                        </button>
                    </div>
                ) : filteredUnsettled.length === 0 ? (
                    <div
                        style={{
                            padding: "14px",
                            backgroundColor: "#f8fafc",
                            border: "1px dashed #cbd5e1",
                            borderRadius: "8px",
                            textAlign: "center",
                            fontSize: "12.5px",
                            color: "#64748b",
                        }}
                    >
                        Payout submitted by executive. Confirm receipt above.
                    </div>
                ) : (
                    <div className="data-table-container">
                        <div className="data-table-responsive">
                            <table className="data-table">
                                <thead>
                                    <tr>
                                        <th>Order ID &amp; Date</th>
                                        <th>Product &amp; Brand</th>
                                        <th>Platform</th>
                                        <th style={{ textAlign: "right" }}>Price</th>
                                        <th>Reviewer</th>
                                        <th>Settlement Status</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {filteredUnsettled.map((unit) => {
                                        const href = unit.productLink
                                            ? unit.productLink.startsWith("http")
                                                ? unit.productLink
                                                : `https://${unit.productLink}`
                                            : "";
                                        return (
                                            <tr key={unit._id}>
                                                <td>
                                                    <div className="unx-cell-stack">
                                                        <span style={{ fontWeight: 700, color: "#1d4ed8", fontFamily: "var(--mono)", fontSize: "12px" }}>
                                                            {unit.orderId || "Completed"}
                                                        </span>
                                                        <span style={{ fontSize: "11px", color: "#64748b" }}>
                                                            {unit.createdAt ? new Date(unit.createdAt).toLocaleDateString("en-IN") : "—"}
                                                        </span>
                                                    </div>
                                                </td>
                                                <td className="product-name-cell unx-td-stack">
                                                    <div className="unx-cell-stack" style={{ gap: "3px" }}>
                                                        {href ? (
                                                            <a
                                                                href={href}
                                                                target="_blank"
                                                                rel="noreferrer"
                                                                title={unit.productName}
                                                                style={{ display: "inline-flex", alignItems: "center", gap: "4px", textDecoration: "none" }}
                                                            >
                                                                <span className="unx-product-title">
                                                                    {compactProductName(unit.productName, 42)}
                                                                </span>
                                                                <ArrowUpRightIcon size={11} style={{ color: "#64748b", flexShrink: 0 }} />
                                                            </a>
                                                        ) : (
                                                            <span className="unx-product-title" title={unit.productName}>
                                                                {compactProductName(unit.productName, 42)}
                                                            </span>
                                                        )}
                                                        <span className="brand-tag" style={{ fontSize: "10.5px", padding: "1px 6px", width: "fit-content" }}>
                                                            {unit.brand}
                                                        </span>
                                                    </div>
                                                </td>
                                                <td>
                                                    <span className="platform-badge" style={{ fontSize: "11px", padding: "2px 7px" }}>
                                                        {unit.orderPlatform || "Amazon"}
                                                    </span>
                                                </td>
                                                <td className="price-pill" style={{ textAlign: "right" }}>
                                                    ₹{Number(unit.orderPrice || 0).toLocaleString("en-IN")}
                                                </td>
                                                <td>{unit.reviewerName || "N/A"}</td>
                                                <td>
                                                    <span className="dot-pill" style={{ background: "#fffbeb", color: "#b45309", borderColor: "#fde68a" }}>
                                                        <span className="dot" style={{ background: "#d97706" }} />
                                                        Awaiting Payout
                                                    </span>
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                    </div>
                )}
            </div>

            {selectedProof && (
                <ProofPreviewModal
                    url={selectedProof.url}
                    title={selectedProof.title}
                    onClose={() => setSelectedProof(null)}
                />
            )}

            {successToast && (
                <div
                    style={{
                        position: "fixed",
                        bottom: "24px",
                        right: "24px",
                        backgroundColor: "#059669",
                        color: "#ffffff",
                        padding: "12px 18px",
                        borderRadius: "8px",
                        boxShadow: "0 10px 15px -3px rgba(0, 0, 0, 0.2)",
                        fontWeight: 600,
                        fontSize: "13px",
                        zIndex: 99999,
                    }}
                >
                    {successToast}
                </div>
            )}
        </div>
    );
}
