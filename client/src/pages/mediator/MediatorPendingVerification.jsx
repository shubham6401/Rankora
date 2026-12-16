import { useEffect, useState } from "react";
import {
    FetchAllPendingVerificationOrders,
    resubmitMediatorUnitReview,
} from "../../services/mediator/orders";
import { useNavigate } from "react-router-dom";
import PipelineStepper from "../../component/layout/PipelineStepper";
import ProofThumbnail from "../../component/common/ProofThumbnail";
import ProofPreviewModal from "../../component/common/ProofPreviewModal";
import "../../styles/ordersTable.css";

export default function MediatorPendingVerification() {
    const navigate = useNavigate();
    const [orders, setOrders] = useState([]);
    const [loading, setLoading] = useState(true);
    const [selectedProof, setSelectedProof] = useState(null);
    const [activeTab, setActiveTab] = useState("all"); // "all" | "delivery" | "review" | "rejected_review"

    // Review resubmission modal
    const [resubmitModal, setResubmitModal] = useState({
        isOpen: false,
        unit: null,
        order: null,
        liveReviewUrl: "",
        file: null,
        submitting: false,
        error: "",
    });

    useEffect(() => {
        loadPendingVerificationOrders();
    }, []);

    const loadPendingVerificationOrders = async () => {
        try {
            setLoading(true);
            const response = await FetchAllPendingVerificationOrders();
            setOrders(response.data?.orders || []);
        } catch (err) {
            console.error("Failed to fetch pending verification orders:", err);
        } finally {
            setLoading(false);
        }
    };

    const openResubmitModal = (order, unit) => {
        setResubmitModal({
            isOpen: true,
            order,
            unit,
            liveReviewUrl: unit.liveReviewUrl || unit.reviewerProfileUrl || "",
            file: null,
            submitting: false,
            error: "",
        });
    };

    const handleResubmitSubmit = async (e) => {
        e.preventDefault();
        if (!resubmitModal.unit) return;
        if (!resubmitModal.file && !resubmitModal.liveReviewUrl.trim()) {
            setResubmitModal((p) => ({ ...p, error: "Please attach a new review screenshot or update the profile/live review link." }));
            return;
        }

        try {
            setResubmitModal((p) => ({ ...p, submitting: true, error: "" }));
            const formData = new FormData();
            if (resubmitModal.file) {
                formData.append("productReviewScreenshot", resubmitModal.file);
            }
            if (resubmitModal.liveReviewUrl.trim()) {
                formData.append("liveReviewUrl", resubmitModal.liveReviewUrl.trim());
            }

            await resubmitMediatorUnitReview(resubmitModal.unit._id, formData);
            alert("✓ Updated review submitted! Both your old and new reviews are preserved for Executive verification.");
            setResubmitModal({
                isOpen: false,
                unit: null,
                order: null,
                liveReviewUrl: "",
                file: null,
                submitting: false,
                error: "",
            });
            await loadPendingVerificationOrders();
        } catch (err) {
            console.error("Failed to resubmit review:", err);
            setResubmitModal((p) => ({
                ...p,
                submitting: false,
                error: err?.response?.data?.message || "Failed to resubmit review.",
            }));
        }
    };

    if (loading) {
        return (
            <div className="table-page-container">
                <div className="empty-state-card">
                    <div className="empty-state-icon">⏳</div>
                    <h2 className="empty-state-title">Loading Verification Queue...</h2>
                </div>
            </div>
        );
    }

    // Flatten units for accurate delivery vs review stage visibility
    const allUnits = [];
    orders.forEach((order) => {
        (order.orderUnits || []).forEach((u, idx) => {
            if (["pending_verification", "pending_review_verification"].includes(u.status)) {
                allUnits.push({ order, unit: u, idx });
            }
        });
    });

    const deliveryUnits = allUnits.filter((x) => x.unit.status === "pending_verification");
    const reviewUnits = allUnits.filter((x) => x.unit.status === "pending_review_verification");
    const rejectedReviewUnits = reviewUnits.filter(
        (x) => x.unit.reviewStatus === "rejected" || Boolean(x.unit.reviewRejectionReason)
    );

    const visibleUnits = allUnits.filter(({ unit }) => {
        if (activeTab === "delivery") return unit.status === "pending_verification";
        if (activeTab === "review") return unit.status === "pending_review_verification";
        if (activeTab === "rejected_review") {
            return unit.status === "pending_review_verification" && (unit.reviewStatus === "rejected" || Boolean(unit.reviewRejectionReason));
        }
        return true;
    });

    const totalValue = allUnits.reduce((acc, x) => acc + (parseFloat(x.unit.purchasePrice ?? x.order.price) || 0), 0);

    return (
        <div className="table-page-container">
            <PipelineStepper role="mediator" />

            {/* Header */}
            <div className="table-page-header">
                <div className="table-header-info">
                    <span className="table-page-badge">
                        Stage 4 of Mediator Pipeline
                    </span>
                    <h1 className="table-page-title">Pending Delivery &amp; Review Verification</h1>
                    <p className="table-page-subtitle">
                        Track proofs awaiting Executive Delivery check &amp; Live Review verification. Resubmit rejected reviews directly here.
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
                        onClick={() => navigate("/mediator-completed-orders")}
                        className="nav-btn nav-btn-default"
                    >
                        Completed Orders →
                    </button>
                    <button
                        onClick={() => navigate("/mediator-settled-orders")}
                        className="nav-btn nav-btn-primary"
                    >
                        Settled Orders →
                    </button>
                </div>
            </div>

            {/* Rejected Review Alert Banner */}
            {rejectedReviewUnits.length > 0 && (
                <div
                    style={{
                        background: "#fff1f2",
                        border: "1.5px solid #fda4af",
                        borderRadius: "12px",
                        padding: "14px 18px",
                        marginBottom: "18px",
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        flexWrap: "wrap",
                        gap: "12px",
                    }}
                >
                    <div style={{ color: "#9f1239", fontSize: "13.5px", fontWeight: 600 }}>
                        ⚠️ <b>{rejectedReviewUnits.length} Review(s) Rejected by Executive!</b> Please update &amp; resubmit your review screenshot/link so they can move to Completed.
                    </div>
                    <button
                        type="button"
                        onClick={() => setActiveTab("rejected_review")}
                        style={{
                            padding: "6px 12px",
                            background: "#e11d48",
                            color: "#fff",
                            border: "none",
                            borderRadius: "7px",
                            fontSize: "12px",
                            fontWeight: 700,
                            cursor: "pointer",
                        }}
                    >
                        Filter Rejected Reviews ({rejectedReviewUnits.length})
                    </button>
                </div>
            )}

            {/* METRICS */}
            <div className="table-metrics-bar">
                <div className="metric-card">
                    <span className="metric-label">Delivery Verification</span>
                    <span className="metric-value" style={{ color: "#4f46e5" }}>{deliveryUnits.length} Units</span>
                </div>
                <div className="metric-card">
                    <span className="metric-label">Review Verification</span>
                    <span className="metric-value" style={{ color: "#7c3aed" }}>{reviewUnits.length} Units</span>
                </div>
                <div className="metric-card">
                    <span className="metric-label">Need Review Resubmit</span>
                    <span className="metric-value" style={{ color: "#e11d48" }}>{rejectedReviewUnits.length} Units</span>
                </div>
                <div className="metric-card">
                    <span className="metric-label">Pending Order Value</span>
                    <span className="metric-value metric-value-green">₹{totalValue.toLocaleString()}</span>
                </div>
            </div>

            {/* Stage Tabs */}
            <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", marginBottom: "18px" }}>
                {[
                    { key: "all", label: `All (${allUnits.length})` },
                    { key: "delivery", label: `🔍 Verify Deliveries (${deliveryUnits.length})` },
                    { key: "review", label: `⭐ Verify Reviews (${reviewUnits.length})` },
                    { key: "rejected_review", label: `🔄 Review Resubmit Needed (${rejectedReviewUnits.length})` },
                ].map((t) => (
                    <button
                        key={t.key}
                        type="button"
                        onClick={() => setActiveTab(t.key)}
                        style={{
                            padding: "8px 14px",
                            borderRadius: "8px",
                            border: activeTab === t.key ? "1.5px solid #4f46e5" : "1px solid #cbd5e1",
                            background: activeTab === t.key ? "#eef2ff" : "#ffffff",
                            color: activeTab === t.key ? "#3730a3" : "#475569",
                            fontWeight: 700,
                            fontSize: "12.5px",
                            cursor: "pointer",
                        }}
                    >
                        {t.label}
                    </button>
                ))}
            </div>

            {/* LIST */}
            {visibleUnits.length === 0 ? (
                <div className="empty-state-card">
                    <div className="empty-state-icon">📋</div>
                    <h2 className="empty-state-title">No Units in This Verification View</h2>
                    <p className="empty-state-text">
                        No orders currently match this verification stage.
                    </p>
                </div>
            ) : (
                <div className="data-table-container">
                    <div className="data-table-responsive">
                        <table className="data-table">
                            <thead>
                                <tr>
                                    <th>Order Info</th>
                                    <th>Product &amp; Profile Link</th>
                                    <th>Price</th>
                                    <th>Proofs &amp; Review History</th>
                                    <th>Verification Stage</th>
                                    <th>Action</th>
                                </tr>
                            </thead>
                            <tbody>
                                {visibleUnits.map(({ order, unit }) => {
                                    const isReviewStage = unit.status === "pending_review_verification";
                                    const isReviewRejected = unit.reviewStatus === "rejected" || Boolean(unit.reviewRejectionReason);
                                    const historyList = Array.isArray(unit.reviewHistory) ? unit.reviewHistory : [];
                                    const profileUrl = unit.liveReviewUrl || unit.reviewerProfileUrl || "";

                                    return (
                                        <tr key={unit._id}>
                                            <td>
                                                <div className="order-id-cell">
                                                    <span className="order-id-text">
                                                        {unit.orderId || `#${order._id.substring(0, 8)}`}
                                                    </span>
                                                    <span className="order-date-text">
                                                        {unit.submittedForVerificationAt
                                                            ? `Submitted ${new Date(unit.submittedForVerificationAt).toLocaleDateString()}`
                                                            : new Date(order.createdAt).toLocaleDateString()}
                                                    </span>
                                                    {unit.reviewerName && (
                                                        <span style={{ fontSize: "11px", color: "#64748b" }}>
                                                            Reviewer: <b>{unit.reviewerName}</b>
                                                        </span>
                                                    )}
                                                </div>
                                            </td>

                                            <td>
                                                <div className="product-info-cell">
                                                    <a
                                                        href={order.productLink}
                                                        target="_blank"
                                                        rel="noreferrer"
                                                        className="product-name-link"
                                                    >
                                                        {order.productName} ↗
                                                    </a>
                                                    <div className="product-meta">
                                                        <span className="brand-tag">{order.brand}</span>
                                                        <span className="platform-badge">{order.orderPlatform || "Amazon"}</span>
                                                    </div>
                                                    {profileUrl && (
                                                        <a
                                                            href={profileUrl.startsWith("http") ? profileUrl : `https://${profileUrl}`}
                                                            target="_blank"
                                                            rel="noreferrer"
                                                            style={{ fontSize: "11px", color: "#2563eb", fontWeight: 700, display: "inline-block", marginTop: "4px" }}
                                                        >
                                                            🔗 Profile / Live Review Link ↗
                                                        </a>
                                                    )}
                                                </div>
                                            </td>

                                            <td>
                                                <span style={{ fontSize: "13px", color: "#16a34a", fontWeight: 700 }}>
                                                    ₹{unit.purchasePrice ?? order.price}
                                                </span>
                                            </td>

                                            <td>
                                                <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                                                    <div style={{ display: "flex", gap: "6px", flexWrap: "wrap", alignItems: "center" }}>
                                                        {unit.orderedScreenshot && (
                                                            <div
                                                                onClick={() => setSelectedProof({ title: "Ordered Screenshot", url: unit.orderedScreenshot })}
                                                                style={{ display: "inline-flex", alignItems: "center", gap: "4px", background: "#fff", border: "1px solid #cbd5e1", padding: "3px 7px", borderRadius: "6px", cursor: "pointer" }}
                                                            >
                                                                <ProofThumbnail url={unit.orderedScreenshot} size={22} />
                                                                <span style={{ fontSize: "11px", fontWeight: 600 }}>🛒 Order</span>
                                                            </div>
                                                        )}
                                                        {unit.postDeliveryDetails?.productReviewScreenshot && (
                                                            <div
                                                                onClick={() => setSelectedProof({ title: "Current Product Review Screenshot", url: unit.postDeliveryDetails.productReviewScreenshot })}
                                                                style={{ display: "inline-flex", alignItems: "center", gap: "4px", background: "#eef2ff", border: "1px solid #c7d2fe", padding: "3px 7px", borderRadius: "6px", cursor: "pointer" }}
                                                            >
                                                                <ProofThumbnail url={unit.postDeliveryDetails.productReviewScreenshot} size={22} />
                                                                <span style={{ fontSize: "11px", fontWeight: 600, color: "#4338ca" }}>
                                                                    {historyList.length > 0 ? "🆕 New Review SS" : "⭐ Review SS"}
                                                                </span>
                                                            </div>
                                                        )}
                                                        {unit.postDeliveryDetails?.invoiceScreenshot && (
                                                            <div
                                                                onClick={() => setSelectedProof({ title: "Invoice Screenshot", url: unit.postDeliveryDetails.invoiceScreenshot })}
                                                                style={{ display: "inline-flex", alignItems: "center", gap: "4px", background: "#eff6ff", border: "1px solid #bfdbfe", padding: "3px 7px", borderRadius: "6px", cursor: "pointer" }}
                                                            >
                                                                <ProofThumbnail url={unit.postDeliveryDetails.invoiceScreenshot} size={22} />
                                                                <span style={{ fontSize: "11px", fontWeight: 600, color: "#1d4ed8" }}>🧾 Invoice</span>
                                                            </div>
                                                        )}
                                                        {unit.postDeliveryDetails?.sellerFeedbackScreenShot && (
                                                            <div
                                                                onClick={() => setSelectedProof({ title: "Seller Feedback", url: unit.postDeliveryDetails.sellerFeedbackScreenShot })}
                                                                style={{ display: "inline-flex", alignItems: "center", gap: "4px", background: "#f8fafc", border: "1px solid #e2e8f0", padding: "3px 7px", borderRadius: "6px", cursor: "pointer" }}
                                                            >
                                                                <ProofThumbnail url={unit.postDeliveryDetails.sellerFeedbackScreenShot} size={22} />
                                                                <span style={{ fontSize: "11px", fontWeight: 600 }}>💬 Feedback</span>
                                                            </div>
                                                        )}
                                                    </div>

                                                    {/* Old Review History (Both Old & New Visible!) */}
                                                    {historyList.length > 0 && (
                                                        <div style={{ background: "#fff1f2", border: "1px solid #fecdd3", borderRadius: "6px", padding: "6px 8px", fontSize: "11px" }}>
                                                            <div style={{ fontWeight: 800, color: "#be123c", marginBottom: "4px" }}>
                                                                📜 Previous Review History ({historyList.length})
                                                            </div>
                                                            {historyList.map((h, i) => (
                                                                <div key={i} style={{ display: "flex", alignItems: "center", gap: "6px", flexWrap: "wrap", marginBottom: "2px" }}>
                                                                    <span style={{ color: "#9f1239" }}>Old #{i + 1}:</span>
                                                                    {h.productReviewScreenshot && (
                                                                        <button
                                                                            type="button"
                                                                            onClick={() => setSelectedProof({ title: `Old Review #${i + 1}`, url: h.productReviewScreenshot })}
                                                                            style={{ border: "1px solid #fda4af", background: "#fff", color: "#be123c", fontSize: "10.5px", padding: "2px 6px", borderRadius: "4px", cursor: "pointer", fontWeight: 700 }}
                                                                        >
                                                                            View Old SS
                                                                        </button>
                                                                    )}
                                                                    {(h.liveReviewUrl || h.reviewerProfileUrl) && (
                                                                        <a
                                                                            href={h.liveReviewUrl || h.reviewerProfileUrl}
                                                                            target="_blank"
                                                                            rel="noreferrer"
                                                                            style={{ color: "#be123c", fontWeight: 700 }}
                                                                        >
                                                                            Old Link ↗
                                                                        </a>
                                                                    )}
                                                                    {h.rejectionReason && (
                                                                        <span style={{ color: "#881337", fontStyle: "italic" }}>
                                                                            ({h.rejectionReason})
                                                                        </span>
                                                                    )}
                                                                </div>
                                                            ))}
                                                        </div>
                                                    )}
                                                </div>
                                            </td>

                                            <td>
                                                {!isReviewStage ? (
                                                    <span className="status-badge status-badge-pending_verification">
                                                        🔍 Awaiting Delivery Verify
                                                    </span>
                                                ) : isReviewRejected ? (
                                                    <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
                                                        <span className="status-badge" style={{ background: "#fff1f2", color: "#be123c", borderColor: "#fecdd3" }}>
                                                            🔄 Review Rejected — Resubmit
                                                        </span>
                                                        {unit.reviewRejectionReason && (
                                                            <span style={{ fontSize: "11px", color: "#9f1239", maxWidth: "180px" }}>
                                                                "{unit.reviewRejectionReason}"
                                                            </span>
                                                        )}
                                                    </div>
                                                ) : (
                                                    <span className="status-badge" style={{ background: "#f5f3ff", color: "#6d28d9", borderColor: "#ddd6fe" }}>
                                                        ⭐ Delivery OK • Verifying Review
                                                    </span>
                                                )}
                                            </td>

                                            <td>
                                                <div className="action-btn-group" style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                                                    {isReviewStage && (
                                                        <button
                                                            type="button"
                                                            onClick={() => openResubmitModal(order, unit)}
                                                            className="table-btn"
                                                            style={{
                                                                background: isReviewRejected ? "#e11d48" : "#7c3aed",
                                                                color: "#fff",
                                                                border: "none",
                                                                fontSize: "11.5px",
                                                                fontWeight: 700,
                                                                padding: "6px 10px",
                                                                borderRadius: "6px",
                                                                cursor: "pointer",
                                                            }}
                                                        >
                                                            {isReviewRejected ? "🔄 Resubmit Review" : "✏️ Update Review Link"}
                                                        </button>
                                                    )}
                                                    {order.productLink && (
                                                        <a
                                                            href={order.productLink.startsWith("http") ? order.productLink : `https://${order.productLink}`}
                                                            target="_blank"
                                                            rel="noopener noreferrer"
                                                            className="table-btn table-btn-outline"
                                                            style={{ fontSize: "11.5px" }}
                                                        >
                                                            🛍️ Product ↗
                                                        </a>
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

            {/* RESUBMIT REVIEW MODAL */}
            {resubmitModal.isOpen && (
                <div className="image-modal-overlay" onClick={() => setResubmitModal((p) => ({ ...p, isOpen: false }))}>
                    <div
                        className="image-modal-content"
                        onClick={(e) => e.stopPropagation()}
                        style={{ maxWidth: "520px", width: "92vw", padding: "24px", borderRadius: "14px", background: "#fff" }}
                    >
                        <h3 style={{ margin: "0 0 6px", fontSize: "18px", fontWeight: 800, color: "#0f172a" }}>
                            🔄 Resubmit / Update Review Proof &amp; Link
                        </h3>
                        <p style={{ margin: "0 0 12px", fontSize: "12.5px", color: "#64748b" }}>
                            Product: <b>{resubmitModal.order?.productName}</b><br />
                            Your previous review is safely kept in history so both the old and new reviews remain visible to the Executive.
                        </p>

                        {resubmitModal.unit?.reviewRejectionReason && (
                            <div style={{ background: "#fff1f2", border: "1px solid #fecdd3", padding: "10px", borderRadius: "8px", marginBottom: "12px", fontSize: "12.5px", color: "#9f1239" }}>
                                <b>Executive Feedback:</b> {resubmitModal.unit.reviewRejectionReason}
                            </div>
                        )}

                        {resubmitModal.error && (
                            <div style={{ background: "#fef2f2", color: "#dc2626", padding: "8px 10px", borderRadius: "6px", fontSize: "12px", marginBottom: "10px" }}>
                                {resubmitModal.error}
                            </div>
                        )}

                        <form onSubmit={handleResubmitSubmit} style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
                            <div>
                                <label style={{ display: "block", fontSize: "12px", fontWeight: 700, color: "#334155", marginBottom: "4px" }}>
                                    🔗 Live Review / Buyer Profile URL *
                                </label>
                                <input
                                    type="url"
                                    className="saas-input"
                                    placeholder="https://www.amazon.in/gp/profile/..."
                                    value={resubmitModal.liveReviewUrl}
                                    onChange={(e) => setResubmitModal((p) => ({ ...p, liveReviewUrl: e.target.value }))}
                                    style={{ width: "100%" }}
                                />
                            </div>

                            <div>
                                <label style={{ display: "block", fontSize: "12px", fontWeight: 700, color: "#334155", marginBottom: "4px" }}>
                                    📸 Updated Product Review Screenshot / PDF
                                </label>
                                <input
                                    type="file"
                                    accept="image/*,application/pdf"
                                    className="form-file-input"
                                    onChange={(e) => setResubmitModal((p) => ({ ...p, file: e.target.files?.[0] || null }))}
                                />
                            </div>

                            <div style={{ display: "flex", justifyContent: "flex-end", gap: "8px", marginTop: "6px" }}>
                                <button
                                    type="button"
                                    className="table-btn table-btn-outline"
                                    onClick={() => setResubmitModal((p) => ({ ...p, isOpen: false }))}
                                >
                                    Cancel
                                </button>
                                <button
                                    type="submit"
                                    disabled={resubmitModal.submitting}
                                    className="table-btn table-btn-primary"
                                    style={{ background: "#7c3aed", borderColor: "#7c3aed", color: "#fff", fontWeight: 700 }}
                                >
                                    {resubmitModal.submitting ? "Uploading..." : "Submit Updated Review →"}
                                </button>
                            </div>
                        </form>
                    </div>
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
