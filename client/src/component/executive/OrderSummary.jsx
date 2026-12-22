import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { resolveInclusiveUnitPrice } from "../../utils/campaignConfig";
import {
    AnalyticsIcon,
    PackageIcon,
    CreditCardIcon,
    SendIcon,
    ClockIcon,
    RefreshIcon,
    SearchIcon,
    StarIcon,
    CheckCircleIcon,
    ArrowUpRightIcon,
} from "../common/Icons";
import "../../styles/orderSummary.css";

export default function OrderSummary({ orders = [] }) {
    const navigate = useNavigate();
    const [showDetails, setShowDetails] = useState(false);

    let totalQuantity = 0;
    const totalOrders = orders.length;
    let totalValue = 0;
    let completedValue = 0;

    let unassignedUnits = 0;
    let pendingPaymentUnits = 0;
    let assignedUnits = 0;
    let inProgressUnits = 0;
    let pendingRefundUnits = 0;
    let pendingVerificationUnits = 0;
    let pendingReviewVerificationUnits = 0;
    let completedUnits = 0;

    let unassignedOrders = 0;
    let pendingPaymentOrders = 0;
    let assignedOrders = 0;
    let inProgressOrders = 0;
    let pendingRefundOrders = 0;
    let pendingVerificationOrders = 0;
    let pendingReviewVerificationOrders = 0;
    let completedOrders = 0;

    orders.forEach((order) => {
        const price = resolveInclusiveUnitPrice(order) || parseFloat(order.price) || 0;
        const qty = Number(order.quantity) || (Array.isArray(order.orderUnits) ? order.orderUnits.length : 0);
        totalQuantity += qty;
        totalValue += price * qty;

        let u_unassigned = 0;
        let u_pendingPayment = 0;
        let u_assigned = 0;
        let u_inProgress = 0;
        let u_pendingRefund = 0;
        let u_pendingVerification = 0;
        let u_pendingReviewVerification = 0;
        let u_completed = 0;

        if (Array.isArray(order.orderUnits) && order.orderUnits.length > 0) {
            order.orderUnits.forEach((u) => {
                if (u.status === "unassigned") u_unassigned++;
                else if (u.status === "pending_payment") u_pendingPayment++;
                else if (u.status === "assigned") u_assigned++;
                else if (u.status === "in_progress") u_inProgress++;
                else if (u.status === "pending_refund") u_pendingRefund++;
                else if (u.status === "pending_verification") u_pendingVerification++;
                else if (u.status === "pending_review_verification") u_pendingReviewVerification++;
                else if (u.status === "completed") u_completed++;
            });
        } else if (order.summary) {
            u_unassigned = Number(order.summary.unassigned) || 0;
            u_pendingPayment = Number(order.summary.pendingPayment) || 0;
            u_assigned = Number(order.summary.assigned) || 0;
            u_inProgress = Number(order.summary.inProgress) || 0;
            u_pendingRefund = Number(order.summary.pendingRefund) || 0;
            u_pendingVerification = Number(order.summary.pendingVerification) || 0;
            u_pendingReviewVerification = Number(order.summary.pendingReviewVerification) || 0;
            u_completed = Number(order.summary.completed) || 0;
        } else {
            if (order.status === "pending" || order.status === "unassigned") u_unassigned = qty;
            else if (order.status === "pending_payment") u_pendingPayment = qty;
            else if (order.status === "assigned") u_assigned = qty;
            else if (order.status === "in_progress") u_inProgress = qty;
            else if (order.status === "pending_refund") u_pendingRefund = qty;
            else if (order.status === "pending_verification") u_pendingVerification = qty;
            else if (order.status === "pending_review_verification") u_pendingReviewVerification = qty;
            else if (order.status === "completed") u_completed = qty;
        }

        unassignedUnits += u_unassigned;
        pendingPaymentUnits += u_pendingPayment;
        assignedUnits += u_assigned;
        inProgressUnits += u_inProgress;
        pendingRefundUnits += u_pendingRefund;
        pendingVerificationUnits += u_pendingVerification;
        pendingReviewVerificationUnits += u_pendingReviewVerification;
        completedUnits += u_completed;
        completedValue += price * u_completed;

        if (u_unassigned > 0 || order.status === "pending" || order.status === "unassigned") unassignedOrders++;
        if (u_pendingPayment > 0 || order.status === "pending_payment") pendingPaymentOrders++;
        if (u_assigned > 0 || order.status === "assigned") assignedOrders++;
        if (u_inProgress > 0 || order.status === "in_progress") inProgressOrders++;
        if (u_pendingRefund > 0 || order.status === "pending_refund") pendingRefundOrders++;
        if (u_pendingVerification > 0 || order.status === "pending_verification") pendingVerificationOrders++;
        if (u_pendingReviewVerification > 0 || order.status === "pending_review_verification") pendingReviewVerificationOrders++;
        if (u_completed > 0 || order.status === "completed") completedOrders++;
    });

    const completionRate = totalQuantity > 0 ? Math.round((completedUnits / totalQuantity) * 100) : 0;

    const statusCards = [
        {
            title: "Unassigned",
            subtitle: "Stage 1",
            Icon: PackageIcon,
            units: unassignedUnits,
            ordersCount: unassignedOrders,
            path: "/executive-pending-order",
            barColor: "#9ca3af",
        },
        {
            title: "Advance Payment",
            subtitle: "Stage 2",
            Icon: CreditCardIcon,
            units: pendingPaymentUnits,
            ordersCount: pendingPaymentOrders,
            path: "/executive-pending-payment",
            barColor: "#d97706",
        },
        {
            title: "Assigned",
            subtitle: "Stage 3",
            Icon: SendIcon,
            units: assignedUnits,
            ordersCount: assignedOrders,
            path: "/executive-assigned-order",
            barColor: "#3b82f6",
        },
        {
            title: "In Progress",
            subtitle: "Stage 4",
            Icon: ClockIcon,
            units: inProgressUnits,
            ordersCount: inProgressOrders,
            path: "/executive-in_progress-order",
            barColor: "#4f46e5",
        },
        {
            title: "Pending Refund",
            subtitle: "Stage 5",
            Icon: RefreshIcon,
            units: pendingRefundUnits,
            ordersCount: pendingRefundOrders,
            path: "/executive-pending_refund-order",
            barColor: "#7c3aed",
        },
        {
            title: "Verify Deliveries",
            subtitle: "Stage 6",
            Icon: SearchIcon,
            units: pendingVerificationUnits,
            ordersCount: pendingVerificationOrders,
            path: "/executive-verify-orders",
            barColor: "#4338ca",
        },
        {
            title: "Verify Reviews",
            subtitle: "Stage 7",
            Icon: StarIcon,
            units: pendingReviewVerificationUnits,
            ordersCount: pendingReviewVerificationOrders,
            path: "/executive-verify-reviews",
            barColor: "#9333ea",
        },
        {
            title: "Completed",
            subtitle: "Stage 8",
            Icon: CheckCircleIcon,
            units: completedUnits,
            ordersCount: completedOrders,
            path: "/executive-completed-order",
            barColor: "#059669",
        },
    ];

    return (
        <div className="summary-wrapper">
            {/* Signalry Studio Overview Header */}
            <div className="summary-header">
                <div>
                    <h2 className="summary-title">
                        <AnalyticsIcon size={17} style={{ color: "#111827" }} />
                        <span>Campaign Fulfillment Overview</span>
                    </h2>
                    <p className="summary-subtitle">
                        Live unit pipeline distribution, review verification queue, and capital value
                    </p>
                </div>

                <div className="summary-metric-chips">
                    <div className="summary-chip">
                        <div className="summary-chip-label">Orders</div>
                        <div className="summary-chip-val">{totalOrders}</div>
                    </div>
                    <div className="summary-chip">
                        <div className="summary-chip-label">Total Units</div>
                        <div className="summary-chip-val">
                            {totalQuantity} <span className="summary-chip-val-sub">pcs</span>
                        </div>
                    </div>
                    <div className="summary-chip">
                        <div className="summary-chip-label">Gross Value</div>
                        <div className="summary-chip-val">₹{Math.round(totalValue).toLocaleString("en-IN")}</div>
                    </div>
                    <div className="summary-chip summary-chip-green">
                        <div className="summary-chip-label">Completion</div>
                        <div className="summary-chip-val">{completionRate}%</div>
                    </div>
                </div>
            </div>

            {/* Signalry 2-Column Bento: Pipeline Distribution + Value Snapshot */}
            {totalQuantity > 0 && (
                <div className="summary-bento-grid">
                    <div className="summary-pipeline-bar-wrapper">
                        <div className="summary-pipeline-header">
                            <span>Unit Pipeline Distribution ({totalQuantity} Units)</span>
                            <span style={{ color: "#6b7280", fontWeight: 500 }}>Click any stage to filter</span>
                        </div>
                        <div className="summary-pipeline-progress">
                            {statusCards.map((card, idx) => {
                                const pct = totalQuantity > 0 ? (card.units / totalQuantity) * 100 : 0;
                                if (pct === 0) return null;
                                return (
                                    <div
                                        key={idx}
                                        className="summary-pipeline-segment"
                                        style={{
                                            width: `${pct}%`,
                                            minWidth: "6px",
                                            backgroundColor: card.barColor,
                                        }}
                                        title={`${card.title}: ${card.units} Units (${Math.round(pct)}%)`}
                                    />
                                );
                            })}
                        </div>

                        <div
                            style={{
                                display: "grid",
                                gridTemplateColumns: "repeat(auto-fill, minmax(185px, 1fr))",
                                gap: "6px 12px",
                                marginTop: "12px",
                            }}
                        >
                            {statusCards.map((card, idx) => {
                                const pct = totalQuantity > 0 ? Math.round((card.units / totalQuantity) * 100) : 0;
                                return (
                                    <button
                                        key={idx}
                                        type="button"
                                        onClick={() => navigate(card.path)}
                                        style={{
                                            display: "flex",
                                            alignItems: "center",
                                            justifyContent: "space-between",
                                            padding: "5px 8px",
                                            borderRadius: "6px",
                                            border: "1px solid #f3f4f6",
                                            background: card.units > 0 ? "#fafafa" : "#ffffff",
                                            cursor: "pointer",
                                            fontSize: "12px",
                                            color: "#374151",
                                        }}
                                    >
                                        <span style={{ display: "inline-flex", alignItems: "center", gap: "6px", minWidth: 0 }}>
                                            <span
                                                style={{
                                                    width: "7px",
                                                    height: "7px",
                                                    borderRadius: "999px",
                                                    backgroundColor: card.barColor,
                                                    flexShrink: 0,
                                                }}
                                            />
                                            <span style={{ fontWeight: card.units > 0 ? 600 : 400, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                                                {card.title}
                                            </span>
                                        </span>
                                        <span style={{ fontWeight: 700, color: "#111827", marginLeft: "6px", whiteSpace: "nowrap" }}>
                                            {card.units} <span style={{ color: "#9ca3af", fontWeight: 500 }}>({pct}%)</span>
                                        </span>
                                    </button>
                                );
                            })}
                        </div>
                    </div>

                    <div className="summary-pulse-panel">
                        <div>
                            <div style={{ fontSize: "11px", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.05em", color: "#6b7280" }}>
                                Completed Campaign Value
                            </div>
                            <div style={{ fontSize: "26px", fontWeight: 700, color: "#111827", letterSpacing: "-0.03em", marginTop: "4px" }}>
                                ₹{Math.round(completedValue).toLocaleString("en-IN")}
                                <span style={{ fontSize: "13px", fontWeight: 500, color: "#6b7280", marginLeft: "6px" }}>
                                    / ₹{Math.round(totalValue).toLocaleString("en-IN")}
                                </span>
                            </div>
                        </div>

                        <div>
                            <div style={{ display: "flex", justifyContent: "space-between", fontSize: "11.5px", color: "#6b7280", marginBottom: "5px", fontWeight: 600 }}>
                                <span>Verified &amp; Completed Progress</span>
                                <span style={{ color: "#111827" }}>{completedUnits} of {totalQuantity} units</span>
                            </div>
                            <div style={{ height: "7px", borderRadius: "999px", background: "#e5e7eb", overflow: "hidden" }}>
                                <div style={{ width: `${completionRate}%`, height: "100%", background: "#059669", borderRadius: "999px" }} />
                            </div>
                        </div>

                        <div style={{ display: "flex", justifyContent: "space-between", fontSize: "11.5px", color: "#6b7280", borderTop: "1px solid #e5e7eb", paddingTop: "10px" }}>
                            <span>Awaiting Delivery Check: <b style={{ color: "#111827" }}>{pendingVerificationUnits}</b></span>
                            <span>Awaiting Review Check: <b style={{ color: "#111827" }}>{pendingReviewVerificationUnits}</b></span>
                        </div>
                    </div>
                </div>
            )}

            {/* Monochrome Stage Bento Tiles */}
            <div className="summary-body">
                <div className="summary-cards-grid">
                    {statusCards.map((card, index) => {
                        const unitPercentage = totalQuantity > 0 ? Math.round((card.units / totalQuantity) * 100) : 0;
                        const CardIcon = card.Icon;
                        return (
                            <div
                                key={index}
                                onClick={() => navigate(card.path)}
                                className="summary-status-card"
                            >
                                <div className="summary-card-top">
                                    <span className="summary-card-icon">
                                        <CardIcon size={15} />
                                    </span>
                                    <span className="summary-stage-pill">{card.subtitle} · {unitPercentage}%</span>
                                </div>

                                <div className="summary-card-count">{card.units}</div>
                                <div className="summary-card-title">{card.title}</div>
                                <div className="summary-card-sub" style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                                    <span>{card.ordersCount} {card.ordersCount === 1 ? "order" : "orders"}</span>
                                    <ArrowUpRightIcon size={13} style={{ color: "#9ca3af" }} />
                                </div>
                            </div>
                        );
                    })}
                </div>

                {/* Footer Toggle */}
                <div
                    style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        flexWrap: "wrap",
                        gap: "10px",
                        marginTop: "16px",
                        paddingTop: "14px",
                        borderTop: "1px solid #f3f4f6",
                    }}
                >
                    <button
                        type="button"
                        onClick={() => setShowDetails(!showDetails)}
                        style={{
                            padding: "6px 12px",
                            borderRadius: "7px",
                            border: "1px solid #d1d5db",
                            background: "#ffffff",
                            color: "#111827",
                            fontSize: "12.5px",
                            fontWeight: 600,
                            cursor: "pointer",
                        }}
                    >
                        {showDetails ? "Hide Order Breakdown" : "Show Order Breakdown"} ({orders.length})
                    </button>

                    <span style={{ fontSize: "12px", color: "#6b7280" }}>
                        Prices reflect inclusive per-product rate across all stages.
                    </span>
                </div>

                {showDetails && (
                    <div className="data-table-container" style={{ marginTop: "14px", marginBottom: 0 }}>
                        <div className="data-table-responsive">
                            <table className="data-table">
                                <thead>
                                    <tr>
                                        <th>Product &amp; Brand</th>
                                        <th style={{ textAlign: "right" }}>Unit Price</th>
                                        <th style={{ textAlign: "center" }}>Qty</th>
                                        <th>Unit Pipeline Split</th>
                                        <th style={{ textAlign: "right" }}>Total Value</th>
                                        <th style={{ textAlign: "right" }}>Action</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {orders.length === 0 ? (
                                        <tr>
                                            <td colSpan="6" style={{ padding: "24px", textAlign: "center", color: "#6b7280" }}>
                                                No orders found in your team.
                                            </td>
                                        </tr>
                                    ) : (
                                        orders.map((ord, idx) => {
                                            const price = resolveInclusiveUnitPrice(ord) || parseFloat(ord.price) || 0;
                                            const qty = Number(ord.quantity) || (ord.orderUnits ? ord.orderUnits.length : 0);
                                            const val = price * qty;
                                            const units = ord.orderUnits || [];

                                            const counts = {
                                                unassigned: units.length > 0 ? units.filter((u) => u.status === "unassigned").length : (ord.summary?.unassigned || 0),
                                                pendingPay: units.length > 0 ? units.filter((u) => u.status === "pending_payment").length : (ord.summary?.pendingPayment || 0),
                                                assigned: units.length > 0 ? units.filter((u) => u.status === "assigned").length : (ord.summary?.assigned || 0),
                                                inProg: units.length > 0 ? units.filter((u) => u.status === "in_progress").length : (ord.summary?.inProgress || 0),
                                                pendRef: units.length > 0 ? units.filter((u) => u.status === "pending_refund").length : (ord.summary?.pendingRefund || 0),
                                                verifyDeliv: units.length > 0 ? units.filter((u) => u.status === "pending_verification").length : (ord.summary?.pendingVerification || 0),
                                                verifyRev: units.length > 0 ? units.filter((u) => u.status === "pending_review_verification").length : (ord.summary?.pendingReviewVerification || 0),
                                                completed: units.length > 0 ? units.filter((u) => u.status === "completed").length : (ord.summary?.completed || 0),
                                            };

                                            return (
                                                <tr key={ord._id || idx}>
                                                    <td style={{ maxWidth: "250px" }}>
                                                        <div
                                                            title={ord.productName}
                                                            style={{
                                                                fontWeight: 600,
                                                                color: "#111827",
                                                                overflow: "hidden",
                                                                textOverflow: "ellipsis",
                                                                whiteSpace: "nowrap",
                                                            }}
                                                        >
                                                            {ord.productName || "Unnamed Product"}
                                                        </div>
                                                        <div style={{ fontSize: "11.5px", color: "#6b7280" }}>
                                                            {ord.brand || ord.brandUserId?.brand || "N/A"}
                                                        </div>
                                                    </td>
                                                    <td style={{ textAlign: "right", fontWeight: 600 }}>₹{price.toLocaleString("en-IN")}</td>
                                                    <td style={{ textAlign: "center", fontWeight: 700, color: "#111827" }}>{qty}</td>
                                                    <td>
                                                        <div style={{ display: "flex", gap: "5px", flexWrap: "wrap", fontSize: "11px" }}>
                                                            {counts.unassigned > 0 && <span className="dot-pill"><span className="dot" style={{ background: "#9ca3af" }} />Unassigned {counts.unassigned}</span>}
                                                            {counts.pendingPay > 0 && <span className="dot-pill"><span className="dot" style={{ background: "#d97706" }} />Pay {counts.pendingPay}</span>}
                                                            {counts.assigned > 0 && <span className="dot-pill"><span className="dot" style={{ background: "#3b82f6" }} />Assigned {counts.assigned}</span>}
                                                            {counts.inProg > 0 && <span className="dot-pill"><span className="dot" style={{ background: "#4f46e5" }} />Progress {counts.inProg}</span>}
                                                            {counts.pendRef > 0 && <span className="dot-pill"><span className="dot" style={{ background: "#7c3aed" }} />Refund {counts.pendRef}</span>}
                                                            {counts.verifyDeliv > 0 && <span className="dot-pill"><span className="dot" style={{ background: "#4338ca" }} />Deliv {counts.verifyDeliv}</span>}
                                                            {counts.verifyRev > 0 && <span className="dot-pill"><span className="dot" style={{ background: "#9333ea" }} />Review {counts.verifyRev}</span>}
                                                            {counts.completed > 0 && <span className="dot-pill"><span className="dot" style={{ background: "#059669" }} />Done {counts.completed}</span>}
                                                        </div>
                                                    </td>
                                                    <td style={{ textAlign: "right", fontWeight: 700, color: "#111827" }}>
                                                        ₹{Math.round(val).toLocaleString("en-IN")}
                                                    </td>
                                                    <td style={{ textAlign: "right" }}>
                                                        <button
                                                            type="button"
                                                            onClick={() => navigate(`/order/${ord._id}`)}
                                                            className="table-btn table-btn-outline"
                                                        >
                                                            Details
                                                        </button>
                                                    </td>
                                                </tr>
                                            );
                                        })
                                    )}
                                </tbody>
                            </table>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
}
