import { useEffect, useState } from "react";
import {
    FetchAllPendingVerificationOrders,
    resubmitMediatorUnitReview,
} from "../../services/mediator/orders";
import { useNavigate } from "react-router-dom";
import PipelineStepper from "../../component/layout/PipelineStepper";
import ProofThumbnail from "../../component/common/ProofThumbnail";
import ProofPreviewModal from "../../component/common/ProofPreviewModal";
import { resolveInclusiveUnitPrice } from "../../utils/campaignConfig";
import {
    ShieldCheckIcon,
    ClockIcon,
    AlertTriangleIcon,
    RefreshIcon,
    ArrowUpRightIcon,
    ImageIcon,
    LinkIcon,
    AvatarInitial,
    XIcon,
} from "../../component/common/Icons";
import "../../styles/ordersTable.css";

export default function MediatorPendingVerification() {
    const navigate = useNavigate();
    const [orders, setOrders] = useState([]);
    const [loading, setLoading] = useState(true);
    const [selectedProof, setSelectedProof] = useState(null);
    const [activeTab, setActiveTab] = useState("all"); // "all" | "delivery" | "review" | "rejected_review"
    const [toastMsg, setToastMsg] = useState("");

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
            const rawUrl = resubmitModal.liveReviewUrl.trim();
            if (rawUrl) {
                const normalizedUrl = /^https?:\/\//i.test(rawUrl) ? rawUrl : `https://${rawUrl}`;
                formData.append("liveReviewUrl", normalizedUrl);
            }

            await resubmitMediatorUnitReview(resubmitModal.unit._id, formData);
            setResubmitModal({
                isOpen: false,
                unit: null,
                order: null,
                liveReviewUrl: "",
                file: null,
                submitting: false,
                error: "",
            });
            setToastMsg("Updated review submitted! Both your previous and updated reviews are now queued for Executive verification.");
            setTimeout(() => setToastMsg(""), 5000);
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
                    <div className="empty-state-icon"><ClockIcon size={20} /></div>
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

            {/* Clean Editorial Header */}
            <div className="table-page-header">
                <div className="table-header-info">
                    <span className="table-page-badge">Stage 4 · Mediator Pipeline</span>
                    <h1 className="table-page-title">Pending Delivery &amp; Review Verification</h1>
                    <p className="table-page-subtitle">
                        Track proofs awaiting Executive delivery approval and live review verification. Resubmit rejected reviews directly from here.
                    </p>
                </div>
                <div className="table-header-actions">
                    <button onClick={() => navigate("/panel-mediator")} className="nav-btn nav-btn-default">
                        Dashboard
                    </button>
                    <button onClick={() => navigate("/mediator-completed-orders")} className="nav-btn nav-btn-default">
                        Completed
                    </button>
                    <button onClick={() => navigate("/mediator-settled-orders")} className="nav-btn nav-btn-primary">
                        Settled Orders
                    </button>
                </div>
            </div>

            {toastMsg && (
                <div style={{ background: "#ecfdf5", border: "1px solid #a7f3d0", color: "#047857", padding: "11px 16px", borderRadius: "9px", marginBottom: "14px", fontSize: "13px", fontWeight: 700 }}>
                    {toastMsg}
                </div>
            )}

            {rejectedReviewUnits.length > 0 && (
                <div
                    style={{
                        background: "#fff1f2",
                        border: "1px solid #fecdd3",
                        borderRadius: "9px",
                        padding: "11px 16px",
                        marginBottom: "16px",
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        flexWrap: "wrap",
                        gap: "12px",
                    }}
                >
                    <div style={{ color: "#9f1239", fontSize: "13px", fontWeight: 600, display: "flex", alignItems: "center", gap: "8px" }}>
                        <AlertTriangleIcon size={16} />
                        <span><b>{rejectedReviewUnits.length} Review(s) Rejected</b> — update and resubmit your review proof or link.</span>
                    </div>
                    <button
                        type="button"
                        onClick={() => setActiveTab("rejected_review")}
                        className="table-btn table-btn-danger"
                    >
                        Filter Rejected ({rejectedReviewUnits.length})
                    </button>
                </div>
            )}

            {/* Segmented Bento Metrics Strip */}
            <div className="table-metrics-bar">
                <div className="metric-card">
                    <span className="metric-label">Delivery Queue</span>
                    <span className="metric-value">{deliveryUnits.length}</span>
                </div>
                <div className="metric-card">
                    <span className="metric-label">Review Verification</span>
                    <span className="metric-value">{reviewUnits.length}</span>
                </div>
                <div className="metric-card">
                    <span className="metric-label">Need Resubmit</span>
                    <span className="metric-value" style={{ color: rejectedReviewUnits.length > 0 ? "#dc2626" : "#111827" }}>
                        {rejectedReviewUnits.length}
                    </span>
                </div>
                <div className="metric-card">
                    <span className="metric-label">Pending Order Value</span>
                    <span className="metric-value">₹{Math.round(totalValue).toLocaleString("en-IN")}</span>
                </div>
            </div>

            {/* Unified DataGrid Container (Emitly Tabs + High-Density Table) */}
            <div className="data-table-container">
                <div style={{ padding: "0 16px", borderBottom: "1px solid #eaecf0", background: "#ffffff" }}>
                    <div className="studio-tabs-bar" style={{ marginBottom: 0, borderBottom: "none" }}>
                        {[
                            { key: "all", label: "All Units", count: allUnits.length },
                            { key: "delivery", label: "Delivery Check", count: deliveryUnits.length },
                            { key: "review", label: "Review Check", count: reviewUnits.length },
                            { key: "rejected_review", label: "Resubmit Needed", count: rejectedReviewUnits.length },
                        ].map((t) => (
                            <button
                                key={t.key}
                                type="button"
                                onClick={() => setActiveTab(t.key)}
                                className={`studio-tab-btn ${activeTab === t.key ? "active" : ""}`}
                            >
                                <span>{t.label}</span>
                                <span className="studio-tab-count">{t.count}</span>
                            </button>
                        ))}
                    </div>
                </div>

                {visibleUnits.length === 0 ? (
                    <div style={{ padding: "48px 24px", textAlign: "center" }}>
                        <div className="empty-state-icon"><ShieldCheckIcon size={20} /></div>
                        <h2 className="empty-state-title">No Units in This Verification View</h2>
                        <p className="empty-state-text">No orders currently match this verification stage.</p>
                    </div>
                ) : (
                    <div className="data-table-responsive">
                        <table className="data-table">
                            <thead>
                                <tr>
                                    <th>Order &amp; Reviewer</th>
                                    <th>Product &amp; Profile Link</th>
                                    <th style={{ textAlign: "right" }}>Price</th>
                                    <th>Proofs &amp; History</th>
                                    <th>Stage</th>
                                    <th style={{ textAlign: "right" }}>Action</th>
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
                                                <div style={{ display: "flex", alignItems: "center", gap: "9px" }}>
                                                    <AvatarInitial name={unit.reviewerName || order.brand || "R"} size={28} />
                                                    <div className="order-id-cell">
                                                        <span className="order-id-text" style={{ fontFamily: "var(--mono)", fontSize: "12px" }}>
                                                            {unit.orderId || `#${order._id.substring(0, 8)}`}
                                                        </span>
                                                        <span className="order-date-text">
                                                            {unit.reviewerName ? `${unit.reviewerName} · ` : ""}
                                                            {unit.submittedForVerificationAt
                                                                ? new Date(unit.submittedForVerificationAt).toLocaleDateString("en-IN")
                                                                : new Date(order.createdAt).toLocaleDateString("en-IN")}
                                                        </span>
                                                    </div>
                                                </div>
                                            </td>

                                            <td style={{ maxWidth: "235px" }}>
                                                <a
                                                    href={order.productLink}
                                                    target="_blank"
                                                    rel="noreferrer"
                                                    title={order.productName}
                                                    style={{
                                                        display: "inline-flex",
                                                        alignItems: "center",
                                                        gap: "4px",
                                                        maxWidth: "100%",
                                                        minWidth: 0,
                                                        fontSize: "12.5px",
                                                        fontWeight: 600,
                                                        color: "#111827",
                                                        textDecoration: "none",
                                                    }}
                                                >
                                                    <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", maxWidth: "100%", display: "inline-block" }}>
                                                        {order.productName}
                                                    </span>
                                                    <ArrowUpRightIcon size={12} style={{ color: "#6b7280", flexShrink: 0 }} />
                                                </a>
                                                <div style={{ display: "flex", alignItems: "center", gap: "6px", marginTop: "3px", flexWrap: "wrap", justifyContent: "flex-end", maxWidth: "100%" }}>
                                                    <span className="dot-pill" style={{ padding: "1px 7px", fontSize: "10.5px" }}>{order.brand}</span>
                                                    <span style={{ fontSize: "11px", color: "#6b7280" }}>{order.orderPlatform || "Amazon"}</span>
                                                    {profileUrl && (
                                                        <a
                                                            href={profileUrl.startsWith("http") ? profileUrl : `https://${profileUrl}`}
                                                            target="_blank"
                                                            rel="noreferrer"
                                                            style={{ fontSize: "11px", color: "#4338ca", fontWeight: 600, textDecoration: "none", display: "inline-flex", alignItems: "center", gap: "2px" }}
                                                        >
                                                            <LinkIcon size={11} /> Review Link
                                                        </a>
                                                    )}
                                                </div>
                                            </td>

                                            <td style={{ textAlign: "right", fontWeight: 700, color: "#111827" }}>
                                                ₹{Number(resolveInclusiveUnitPrice(order) || unit.purchasePrice || order.price || 0).toLocaleString("en-IN")}
                                            </td>

                                            <td>
                                                <div style={{ display: "flex", flexDirection: "column", gap: "5px" }}>
                                                    <div style={{ display: "flex", gap: "5px", flexWrap: "wrap", alignItems: "center" }}>
                                                        {unit.orderedScreenshot && (
                                                            <button
                                                                type="button"
                                                                onClick={() => setSelectedProof({ title: "Order Screenshot", url: unit.orderedScreenshot })}
                                                                className="table-btn table-btn-outline"
                                                                style={{ padding: "3px 7px", fontSize: "11px" }}
                                                            >
                                                                <ProofThumbnail url={unit.orderedScreenshot} size={18} />
                                                                <span>Order</span>
                                                            </button>
                                                        )}
                                                        {unit.postDeliveryDetails?.productReviewScreenshot && (
                                                            <button
                                                                type="button"
                                                                onClick={() => setSelectedProof({ title: "Review Screenshot", url: unit.postDeliveryDetails.productReviewScreenshot })}
                                                                className="table-btn table-btn-outline"
                                                                style={{ padding: "3px 7px", fontSize: "11px", borderColor: "#c7d2fe", background: "#eef2ff", color: "#3730a3" }}
                                                            >
                                                                <ProofThumbnail url={unit.postDeliveryDetails.productReviewScreenshot} size={18} />
                                                                <span>{historyList.length > 0 ? "New Review" : "Review"}</span>
                                                            </button>
                                                        )}
                                                        {unit.postDeliveryDetails?.invoiceScreenshot && (
                                                            <button
                                                                type="button"
                                                                onClick={() => setSelectedProof({ title: "Invoice Screenshot", url: unit.postDeliveryDetails.invoiceScreenshot })}
                                                                className="table-btn table-btn-outline"
                                                                style={{ padding: "3px 7px", fontSize: "11px" }}
                                                            >
                                                                <ProofThumbnail url={unit.postDeliveryDetails.invoiceScreenshot} size={18} />
                                                                <span>Invoice</span>
                                                            </button>
                                                        )}
                                                        {unit.postDeliveryDetails?.sellerFeedbackScreenShot && (
                                                            <button
                                                                type="button"
                                                                onClick={() => setSelectedProof({ title: "Seller Feedback", url: unit.postDeliveryDetails.sellerFeedbackScreenShot })}
                                                                className="table-btn table-btn-outline"
                                                                style={{ padding: "3px 7px", fontSize: "11px" }}
                                                            >
                                                                <ProofThumbnail url={unit.postDeliveryDetails.sellerFeedbackScreenShot} size={18} />
                                                                <span>Feedback</span>
                                                            </button>
                                                        )}
                                                    </div>

                                                    {historyList.length > 0 && (
                                                        <div style={{ background: "#fff1f2", border: "1px solid #fecdd3", borderRadius: "6px", padding: "5px 8px", fontSize: "11px" }}>
                                                            <div style={{ fontWeight: 700, color: "#be123c", marginBottom: "2px" }}>
                                                                Previous Review History ({historyList.length})
                                                            </div>
                                                            {historyList.map((h, i) => (
                                                                <div key={i} style={{ display: "flex", alignItems: "center", gap: "6px", flexWrap: "wrap", marginBottom: "2px" }}>
                                                                    <span style={{ color: "#9f1239" }}>Old #{i + 1}:</span>
                                                                    {h.productReviewScreenshot && (
                                                                        <button
                                                                            type="button"
                                                                            onClick={() => setSelectedProof({ title: `Old Review #${i + 1}`, url: h.productReviewScreenshot })}
                                                                            style={{ border: "1px solid #fda4af", background: "#fff", color: "#be123c", fontSize: "10.5px", padding: "1px 6px", borderRadius: "4px", cursor: "pointer", fontWeight: 600 }}
                                                                        >
                                                                            View SS
                                                                        </button>
                                                                    )}
                                                                    {(h.liveReviewUrl || h.reviewerProfileUrl) && (
                                                                        <a href={h.liveReviewUrl || h.reviewerProfileUrl} target="_blank" rel="noreferrer" style={{ color: "#be123c", fontWeight: 600 }}>
                                                                            Old Link
                                                                        </a>
                                                                    )}
                                                                    {h.rejectionReason && (
                                                                        <span style={{ color: "#881337" }}>({h.rejectionReason})</span>
                                                                    )}
                                                                </div>
                                                            ))}
                                                        </div>
                                                    )}
                                                </div>
                                            </td>

                                            <td>
                                                {!isReviewStage ? (
                                                    <span className="dot-pill" style={{ background: "#eff6ff", color: "#1d4ed8", borderColor: "#bfdbfe" }}>
                                                        <span className="dot" style={{ background: "#2563eb" }} /> Delivery Verify
                                                    </span>
                                                ) : isReviewRejected ? (
                                                    <div style={{ display: "flex", flexDirection: "column", gap: "3px" }}>
                                                        <span className="dot-pill" style={{ background: "#fff1f2", color: "#be123c", borderColor: "#fecdd3" }}>
                                                            <span className="dot" style={{ background: "#e11d48" }} /> Rejected · Action Required
                                                        </span>
                                                        {unit.reviewRejectionReason && (
                                                            <span style={{ fontSize: "11px", color: "#9f1239", maxWidth: "180px", whiteSpace: "normal" }}>
                                                                {unit.reviewRejectionReason}
                                                            </span>
                                                        )}
                                                    </div>
                                                ) : historyList.length > 0 ? (
                                                    <div style={{ display: "flex", flexDirection: "column", gap: "3px" }}>
                                                        <span className="dot-pill" style={{ background: "#ecfdf5", color: "#047857", borderColor: "#a7f3d0" }}>
                                                            <span className="dot" style={{ background: "#059669" }} /> Resubmitted · Sent to Executive
                                                        </span>
                                                        {(unit.reviewResubmittedAt || unit.reviewSubmittedAt) && (
                                                            <span style={{ fontSize: "10.5px", color: "#047857" }}>
                                                                Updated {new Date(unit.reviewResubmittedAt || unit.reviewSubmittedAt).toLocaleDateString("en-IN")}
                                                            </span>
                                                        )}
                                                    </div>
                                                ) : (
                                                    <span className="dot-pill" style={{ background: "#eff6ff", color: "#1d4ed8", borderColor: "#bfdbfe" }}>
                                                        <span className="dot" style={{ background: "#2563eb" }} /> Awaiting Review Check
                                                    </span>
                                                )}
                                            </td>

                                            <td style={{ textAlign: "right" }}>
                                                <div style={{ display: "inline-flex", gap: "6px", alignItems: "center" }}>
                                                    {isReviewStage && (
                                                        <button
                                                            type="button"
                                                            onClick={() => openResubmitModal(order, unit)}
                                                            className={isReviewRejected ? "table-btn" : "table-btn table-btn-outline"}
                                                            style={
                                                                isReviewRejected
                                                                    ? { background: "#059669", borderColor: "#059669", color: "#ffffff", fontWeight: 700 }
                                                                    : { borderColor: "#bfdbfe", color: "#1d4ed8", background: "#eff6ff" }
                                                            }
                                                        >
                                                            <RefreshIcon size={12} />
                                                            <span>
                                                                {isReviewRejected
                                                                    ? "Resubmit Review"
                                                                    : historyList.length > 0
                                                                      ? "Edit Resubmission"
                                                                      : "Edit Review"}
                                                            </span>
                                                        </button>
                                                    )}
                                                    {order.productLink && (
                                                        <a
                                                            href={order.productLink.startsWith("http") ? order.productLink : `https://${order.productLink}`}
                                                            target="_blank"
                                                            rel="noopener noreferrer"
                                                            className="table-btn table-btn-outline"
                                                        >
                                                            <span>Listing</span>
                                                            <ArrowUpRightIcon size={12} />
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
                )}
            </div>

            {/* RESUBMIT REVIEW MODAL */}
            {resubmitModal.isOpen && (
                <div className="image-modal-overlay" onClick={() => setResubmitModal((p) => ({ ...p, isOpen: false }))}>
                    <div
                        className="image-modal-content"
                        onClick={(e) => e.stopPropagation()}
                        style={{ maxWidth: "500px", width: "92vw", padding: "22px", borderRadius: "12px", background: "#fff", alignItems: "stretch" }}
                    >
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: "8px" }}>
                            <div>
                                <div style={{ fontSize: "11px", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.05em", color: "#6b7280" }}>
                                    Review Update
                                </div>
                                <h3 style={{ margin: "2px 0 0", fontSize: "17px", fontWeight: 700, color: "#111827" }}>
                                    Resubmit Review Proof &amp; Link
                                </h3>
                            </div>
                            <button
                                type="button"
                                onClick={() => setResubmitModal((p) => ({ ...p, isOpen: false }))}
                                style={{ border: "1px solid #e5e7eb", background: "#fff", borderRadius: "6px", width: "28px", height: "28px", display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer", color: "#6b7280" }}
                            >
                                <XIcon size={14} />
                            </button>
                        </div>

                        <p style={{ margin: "0 0 12px", fontSize: "12.5px", color: "#6b7280" }}>
                            Product: <b style={{ color: "#111827" }}>{resubmitModal.order?.productName}</b><br />
                            Your previous review stays archived so both old and new versions remain visible during executive verification.
                        </p>

                        {resubmitModal.unit?.reviewRejectionReason && (
                            <div style={{ background: "#fff1f2", border: "1px solid #fecdd3", padding: "9px 12px", borderRadius: "7px", marginBottom: "12px", fontSize: "12px", color: "#9f1239" }}>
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
                                <label style={{ display: "block", fontSize: "12px", fontWeight: 600, color: "#374151", marginBottom: "4px" }}>
                                    Live Review / Buyer Profile URL *
                                </label>
                                <input
                                    type="text"
                                    className="saas-input"
                                    placeholder="https://www.amazon.in/gp/profile/..."
                                    value={resubmitModal.liveReviewUrl}
                                    onChange={(e) => setResubmitModal((p) => ({ ...p, liveReviewUrl: e.target.value }))}
                                />
                            </div>

                            <div>
                                <label style={{ display: "block", fontSize: "12px", fontWeight: 600, color: "#374151", marginBottom: "4px" }}>
                                    <span style={{ display: "inline-flex", alignItems: "center", gap: "5px" }}>
                                        <ImageIcon size={13} /> Updated Product Review Screenshot / PDF
                                    </span>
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
                                >
                                    {resubmitModal.submitting ? "Uploading..." : "Submit Updated Review"}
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
