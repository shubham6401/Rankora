import { useEffect, useState } from "react";
import { FetchAllRefund_PendingOrders } from "../../services/mediator/orders";
import { useNavigate } from "react-router-dom";
import PipelineStepper from "../../component/layout/PipelineStepper";
import ReturnOrderModal from "../../component/mediator/ReturnOrderModal";
import { resolveInclusiveUnitPrice } from "../../utils/campaignConfig";
import { compactProductName } from "../../utils/formatters";
import {
    ClockIcon,
    AlertTriangleIcon,
    ImageIcon,
    ArrowUpRightIcon,
} from "../../component/common/Icons";
import "../../styles/ordersTable.css";

export default function MediatorRefundPendingOrders() {
    const navigate = useNavigate();
    const [orders, setOrders] = useState([]);
    const [loading, setLoading] = useState(true);
    const [returnTarget, setReturnTarget] = useState(null);

    useEffect(() => {
        handleFetchAllRefund_PendingOrders();
    }, []);

    const handleFetchAllRefund_PendingOrders = async () => {
        try {
            setLoading(true);
            const response = await FetchAllRefund_PendingOrders();
            setOrders(response.data.orders || []);
        } catch (err) {
            console.error("Failed to fetch refund pending orders:", err);
        } finally {
            setLoading(false);
        }
    };

    if (loading) {
        return (
            <div className="table-page-container">
                <div className="empty-state-card">
                    <div className="empty-state-icon"><ClockIcon size={20} /></div>
                    <h2 className="empty-state-title">Loading Refund-Pending Orders...</h2>
                </div>
            </div>
        );
    }

    const totalUnits = orders.reduce((acc, order) => {
        const units = (order.orderUnits || []).filter((u) => u.status === "pending_refund");
        return acc + (units.length || 1);
    }, 0);

    return (
        <div className="table-page-container">
            {/* Visual Pipeline Stepper */}
            <PipelineStepper role="mediator" />

            {/* Header */}
            <div className="table-page-header">
                <div className="table-header-info">
                    <span className="table-page-badge">
                        Stage 3 of Mediator Pipeline
                    </span>
                    <h1 className="table-page-title">Pending Refund</h1>
                    <p className="table-page-subtitle">
                        Submit delivery and review proofs.
                    </p>
                </div>
                <div className="table-header-actions">
                    <button
                        onClick={() => navigate("/panel-mediator")}
                        className="nav-btn nav-btn-default"
                    >
                        ← Dashboard
                    </button>
                    <button
                        onClick={() => navigate("/mediator-pending-verification")}
                        className="nav-btn nav-btn-primary"
                    >
                        Pending Verification →
                    </button>
                </div>
            </div>

            {/* METRICS */}
            <div className="table-metrics-bar">
                <div className="metric-card">
                    <span className="metric-label">Pending Refund Orders</span>
                    <span className="metric-value metric-value-purple">{orders.length}</span>
                </div>
                <div className="metric-card">
                    <span className="metric-label">Total Units Awaiting Proof</span>
                    <span className="metric-value">{totalUnits} Units</span>
                </div>
            </div>

            {/* DATA TABLE */}
            {orders.length === 0 ? (
                <div className="empty-state-card">
                    <div className="empty-state-icon">📬</div>
                    <h2 className="empty-state-title">No Orders with Pending Refund</h2>
                    <p className="empty-state-text">
                        No orders awaiting review and delivery proofs.
                    </p>
                    <button
                        onClick={() => navigate("/mediator-pending-orders")}
                        className="table-btn table-btn-primary"
                    >
                        View In-Progress Orders →
                    </button>
                </div>
            ) : (
                <div className="data-table-container">
                    <div className="data-table-responsive">
                        <table className="data-table">
                            <thead>
                                <tr>
                                    <th>Product</th>
                                    <th>Brand</th>
                                    <th>Platform</th>
                                    <th>Price</th>
                                    <th>Units Left</th>
                                    <th>Order ID</th>
                                    <th>Reviewer</th>
                                    <th>Created On</th>
                                    <th>Status</th>
                                    <th>Team Code</th>
                                    <th style={{ textAlign: "center" }}>Actions</th>
                                </tr>
                            </thead>
                            <tbody>
                                {orders.map((order) => {
                                    const pendingRefundUnits = (order.orderUnits || []).filter(
                                        (u) => u.status === "pending_refund"
                                    );
                                    const count = pendingRefundUnits.length;
                                    const primaryUnit = pendingRefundUnits[0] || {};
                                    const hasRevision = pendingRefundUnits.some((u) => !!u.verificationRejectionReason);
                                    const revisionUnit = pendingRefundUnits.find((u) => !!u.verificationRejectionReason) || primaryUnit;
                                    const orderIdDisplay = primaryUnit.orderId || order.orderId || "Submitted";
                                    const reviewerDisplay = primaryUnit.reviewerName || order.reviewerName || "N/A";
                                    const hasRefPhoto = pendingRefundUnits.some(
                                        (u) => Boolean(u.reviewReferenceImage || (Array.isArray(u.reviewReferenceImages) && u.reviewReferenceImages.length > 0))
                                    );
                                    const displayPrice = resolveInclusiveUnitPrice(order) || order.price || 0;

                                    return (
                                        <tr key={order._id} className={hasRevision ? "row-revision-alert" : ""}>
                                            <td className="product-name-cell unx-td-stack">
                                                <div className="unx-cell-stack" style={{ gap: "4px" }}>
                                                    <span className="unx-product-title" title={order.productName}>
                                                        {compactProductName(order.productName, 42)}
                                                    </span>
                                                    {hasRevision && revisionUnit.verificationRejectionReason && (
                                                        <div className="revision-feedback-callout" style={{ maxWidth: "340px" }}>
                                                            <div className="callout-header">
                                                                <span style={{ display: "inline-flex", alignItems: "center", gap: "5px" }}>
                                                                    <AlertTriangleIcon size={13} /> Executive Feedback
                                                                </span>
                                                            </div>
                                                            <div className="callout-message">
                                                                "{revisionUnit.verificationRejectionReason}"
                                                            </div>
                                                            <div className="callout-action-hint">
                                                                Click Fix Proofs to re-upload the requested screenshots.
                                                            </div>
                                                        </div>
                                                    )}
                                                </div>
                                            </td>
                                            <td>{order.brand}</td>
                                            <td>{order.orderPlatform}</td>
                                            <td className="price-pill">₹{Number(displayPrice).toLocaleString("en-IN")}</td>
                                            <td>
                                                <span className="qty-pill qty-pill-warning">
                                                    {count} {count === 1 ? "Unit Left" : "Units Left"}
                                                </span>
                                            </td>
                                            <td style={{ fontWeight: 700, color: "var(--primary-600)" }}>
                                                {orderIdDisplay}
                                            </td>
                                            <td>{reviewerDisplay}</td>
                                            <td>{new Date(order.createdAt).toLocaleDateString()}</td>
                                            <td>
                                                <div style={{ display: "flex", flexDirection: "column", gap: "4px", alignItems: "flex-start" }}>
                                                    <span className="status-badge status-badge-pending_refund">
                                                        ● Pending Refund
                                                    </span>
                                                    {hasRefPhoto && (
                                                        <span className="dot-pill" style={{ background: "#eef2ff", color: "#3730a3", borderColor: "#c7d2fe", fontSize: "10.5px" }}>
                                                            <ImageIcon size={11} /> Review Photo Ready
                                                        </span>
                                                    )}
                                                    {hasRevision && (
                                                        <span className="status-badge-revision" style={{ display: "inline-flex", alignItems: "center", gap: "4px" }}>
                                                            <AlertTriangleIcon size={11} /> Revision Needed
                                                        </span>
                                                    )}
                                                </div>
                                            </td>
                                            <td>{order.teamCode || "N/A"}</td>
                                            <td className="unx-td-actions" style={{ textAlign: "center" }}>
                                                <div className="action-btn-group" style={{ justifyContent: "center", flexWrap: "wrap", gap: "6px" }}>
                                                    <button
                                                        type="button"
                                                        onClick={() => navigate(`/mediator-refund-submission/${revisionUnit?._id || primaryUnit?._id || order._id}`)}
                                                        className={hasRevision ? "table-btn table-btn-danger" : "table-btn table-btn-primary"}
                                                        style={hasRevision ? { fontWeight: 700 } : undefined}
                                                        title={hasRevision ? "Executive requested revision on proofs. Click to fix." : (count > 1 ? `Submit delivery review proof (${count} units remaining)` : "Submit delivery review proof")}
                                                    >
                                                        {hasRevision ? "Fix Proofs" : "Submit Delivery Proof"}
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => setReturnTarget({ unit: revisionUnit || primaryUnit, order })}
                                                        className="table-btn table-btn-outline"
                                                        style={{ color: "#dc2626", borderColor: "#fecaca", padding: "5px 9px" }}
                                                        title="Return this order unit and upload refund proof"
                                                    >
                                                        Return Order
                                                    </button>
                                                    {order.productLink ? (
                                                        <a
                                                            href={order.productLink.startsWith("http") ? order.productLink : `https://${order.productLink}`}
                                                            target="_blank"
                                                            rel="noopener noreferrer"
                                                            className="table-btn table-btn-outline"
                                                            title="Open product link in new tab"
                                                        >
                                                            <span>Listing</span>
                                                            <ArrowUpRightIcon size={12} />
                                                        </a>
                                                    ) : (
                                                        <span style={{ fontSize: "11px", color: "var(--slate-400)", fontStyle: "italic" }}>No link</span>
                                                    )}
                                                </div>
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                </div>
            )}

            {/* RETURN ORDER MODAL */}
            {returnTarget && (
                <ReturnOrderModal
                    unit={returnTarget.unit}
                    order={returnTarget.order}
                    stage="pending_refund"
                    onClose={() => setReturnTarget(null)}
                    onSuccess={() => {
                        setReturnTarget(null);
                        handleFetchAllRefund_PendingOrders();
                    }}
                />
            )}
        </div>
    );
}