import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import {
    fetchAllExecutivePendingReviewOrders,
    verifyExecutiveUnitReview,
    rejectExecutiveUnitReview,
} from "../../services/executive/order";
import PipelineStepper from "../../component/layout/PipelineStepper";
import ProofThumbnail from "../../component/common/ProofThumbnail";
import ProofPreviewModal from "../../component/common/ProofPreviewModal";
import "../../styles/ordersTable.css";

export default function ExecutiveVerifyReviews() {
    const navigate = useNavigate();
    const [orders, setOrders] = useState([]);
    const [loading, setLoading] = useState(true);
    const [searchQuery, setSearchQuery] = useState("");
    const [selectedMediator, setSelectedMediator] = useState("all");
    const [selectedBrand, setSelectedBrand] = useState("all");
    const [reviewStateFilter, setReviewStateFilter] = useState("all"); // "all" | "pending" | "rejected" | "resubmitted"
    const [verifyingUnitId, setVerifyingUnitId] = useState(null);
    const [editedUrls, setEditedUrls] = useState({});
    const [previewProof, setPreviewProof] = useState(null);

    const [rejectModal, setRejectModal] = useState({
        isOpen: false,
        orderId: null,
        unitId: null,
        productName: "",
        reviewerName: "",
        reason: "",
        isSubmitting: false,
    });

    useEffect(() => {
        loadPendingReviewOrders();
    }, []);

    const loadPendingReviewOrders = async () => {
        try {
            setLoading(true);
            const res = await fetchAllExecutivePendingReviewOrders();
            setOrders(res.data?.orders || []);
        } catch (err) {
            console.error("Error loading review verification orders:", err);
        } finally {
            setLoading(false);
        }
    };

    // Flatten into units awaiting review verification for fast unit-by-unit review check
    const allReviewUnits = [];
    const mediatorMap = {};
    const brandSet = new Set();

    orders.forEach((order) => {
        if (order.brand) brandSet.add(order.brand.trim());
        (order.orderUnits || []).forEach((u, idx) => {
            if (u.status !== "pending_review_verification") return;

            if (u.mediatorId) {
                const mId = (u.mediatorId._id || u.mediatorId).toString();
                if (!mediatorMap[mId]) {
                    mediatorMap[mId] = {
                        id: mId,
                        name: u.mediatorId.name || "Mediator",
                        code: u.mediatorId.mediatorCode || "N/A",
                    };
                }
            }

            const hasHistory = Array.isArray(u.reviewHistory) && u.reviewHistory.length > 0;
            const isRejected = u.reviewStatus === "rejected" || Boolean(u.reviewRejectionReason);
            const isResubmitted = hasHistory && u.reviewStatus === "pending";

            allReviewUnits.push({
                order,
                unit: u,
                unitNumber: idx + 1,
                totalUnitsInOrder: (order.orderUnits || []).length,
                hasHistory,
                isRejected,
                isResubmitted,
            });
        });
    });

    const mediatorList = Object.values(mediatorMap);
    const brandList = Array.from(brandSet).sort();

    const filteredUnits = allReviewUnits.filter(({ order, unit, hasHistory, isRejected, isResubmitted }) => {
        if (selectedMediator !== "all") {
            const mId = (unit.mediatorId?._id || unit.mediatorId || "").toString();
            if (mId !== selectedMediator) return false;
        }
        if (selectedBrand !== "all") {
            if ((order.brand || "").toLowerCase() !== selectedBrand.toLowerCase()) return false;
        }
        if (reviewStateFilter === "pending" && isRejected) return false;
        if (reviewStateFilter === "rejected" && !isRejected) return false;
        if (reviewStateFilter === "resubmitted" && !isResubmitted) return false;

        if (searchQuery.trim()) {
            const q = searchQuery.toLowerCase().trim();
            return (
                (order.productName || "").toLowerCase().includes(q) ||
                (order.brand || "").toLowerCase().includes(q) ||
                (unit.orderId || "").toLowerCase().includes(q) ||
                (unit.reviewerName || "").toLowerCase().includes(q) ||
                (unit.mediatorId?.name || "").toLowerCase().includes(q) ||
                (unit.mediatorId?.mediatorCode || "").toLowerCase().includes(q) ||
                (unit.liveReviewUrl || unit.reviewerProfileUrl || "").toLowerCase().includes(q)
            );
        }
        return true;
    });

    const handleApproveReview = async (orderId, unit) => {
        const currentUrl =
            editedUrls[unit._id] !== undefined
                ? editedUrls[unit._id]
                : (unit.liveReviewUrl || unit.reviewerProfileUrl || "");

        if (!window.confirm(`Confirm that the review for "${unit.reviewerName || unit.orderId || "this unit"}" is LIVE & ACTIVE? This will move the unit to Completed Orders.`)) {
            return;
        }

        try {
            setVerifyingUnitId(unit._id);
            const res = await verifyExecutiveUnitReview({
                orderId,
                unitId: unit._id,
                liveReviewUrl: currentUrl,
            });
            if (res.data?.success) {
                alert("✓ Review verified as ACTIVE! Unit moved to Completed Orders.");
                await loadPendingReviewOrders();
            }
        } catch (err) {
            console.error("Failed to verify review:", err);
            alert(err?.response?.data?.message || "Failed to verify review");
        } finally {
            setVerifyingUnitId(null);
        }
    };

    const openRejectModal = (order, unit) => {
        setRejectModal({
            isOpen: true,
            orderId: order._id,
            unitId: unit._id,
            productName: order.productName,
            reviewerName: unit.reviewerName || unit.orderId || "Unit",
            reason: "",
            isSubmitting: false,
        });
    };

    const handleRejectReviewSubmit = async (e) => {
        e.preventDefault();
        if (!rejectModal.reason.trim()) {
            alert("Please enter the reason why this review is rejected so the mediator knows what to fix.");
            return;
        }

        try {
            setRejectModal((prev) => ({ ...prev, isSubmitting: true }));
            const res = await rejectExecutiveUnitReview({
                orderId: rejectModal.orderId,
                unitId: rejectModal.unitId,
                reason: rejectModal.reason.trim(),
            });
            if (res.data?.success) {
                alert("Review rejected & returned to Mediator for resubmission. Previous review has been saved in history.");
                setRejectModal({
                    isOpen: false,
                    orderId: null,
                    unitId: null,
                    productName: "",
                    reviewerName: "",
                    reason: "",
                    isSubmitting: false,
                });
                await loadPendingReviewOrders();
            }
        } catch (err) {
            console.error("Failed to reject review:", err);
            alert(err?.response?.data?.message || "Failed to reject review");
            setRejectModal((prev) => ({ ...prev, isSubmitting: false }));
        }
    };

    const formatLink = (url) => {
        if (!url || typeof url !== "string") return "";
        const clean = url.trim();
        if (!clean || clean === ".") return "";
        return clean.startsWith("http") ? clean : `https://${clean}`;
    };

    const rejectedCount = allReviewUnits.filter((x) => x.isRejected).length;
    const resubmittedCount = allReviewUnits.filter((x) => x.isResubmitted).length;
    const totalPendingValue = filteredUnits.reduce((sum, x) => {
        return sum + (parseFloat(x.unit.purchasePrice ?? x.order.price) || 0);
    }, 0);

    if (loading) {
        return (
            <div className="table-page-container">
                <div className="empty-state-card">
                    <div className="empty-state-icon">⏳</div>
                    <h2 className="empty-state-title">Loading Review Verification Queue...</h2>
                    <p className="empty-state-text">Fetching deliveries verified units awaiting live review check.</p>
                </div>
            </div>
        );
    }

    return (
        <div className="table-page-container">
            <PipelineStepper role="executive" />

            {/* Header */}
            <div className="table-page-header">
                <div className="table-header-info">
                    <span className="table-page-badge" style={{ background: "#f5f3ff", color: "#6d28d9", borderColor: "#ddd6fe" }}>
                        Stage 7 of Executive Pipeline
                    </span>
                    <h1 className="table-page-title">⭐ Verify Reviews (Live Profile Check)</h1>
                    <p className="table-page-subtitle">
                        Check the reviewer profile / live review link. If review is active, approve to move to Completed Orders. Rejecting saves the old review and asks the mediator to resubmit.
                    </p>
                </div>
                <div className="table-header-actions">
                    <button
                        type="button"
                        className="nav-btn nav-btn-default"
                        onClick={() => navigate("/executive-verify-orders")}
                    >
                        ← Verify Deliveries
                    </button>
                    <button
                        type="button"
                        className="nav-btn nav-btn-primary"
                        style={{ backgroundColor: "#059669", borderColor: "#059669" }}
                        onClick={() => navigate("/executive-completed-order")}
                    >
                        Completed Orders →
                    </button>
                </div>
            </div>

            {/* Metrics */}
            <div className="table-metrics-bar">
                <div className="metric-card">
                    <span className="metric-label">Units Awaiting Review Check</span>
                    <span className="metric-value" style={{ color: "#6d28d9" }}>{allReviewUnits.length} Units</span>
                </div>
                <div className="metric-card">
                    <span className="metric-label">Resubmitted (Old vs New)</span>
                    <span className="metric-value" style={{ color: "#0284c7" }}>{resubmittedCount} Units</span>
                </div>
                <div className="metric-card">
                    <span className="metric-label">Awaiting Mediator Resubmit</span>
                    <span className="metric-value" style={{ color: "#e11d48" }}>{rejectedCount} Units</span>
                </div>
                <div className="metric-card">
                    <span className="metric-label">Filtered Stage Value</span>
                    <span className="metric-value metric-value-green">₹{totalPendingValue.toLocaleString()}</span>
                </div>
            </div>

            {/* Filters */}
            <div className="filter-bar-card" style={{ marginBottom: "20px" }}>
                <input
                    type="text"
                    placeholder="🔍 Search product, order ID, reviewer, mediator, profile link..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="filter-input-text"
                    style={{ flex: "2 1 240px" }}
                />

                <select
                    value={selectedMediator}
                    onChange={(e) => setSelectedMediator(e.target.value)}
                    className="filter-input-text"
                    style={{ flex: "1 1 160px" }}
                >
                    <option value="all">👥 All Mediators ({mediatorList.length})</option>
                    {mediatorList.map((m) => (
                        <option key={m.id} value={m.id}>{m.name} ({m.code})</option>
                    ))}
                </select>

                <select
                    value={selectedBrand}
                    onChange={(e) => setSelectedBrand(e.target.value)}
                    className="filter-input-text"
                    style={{ flex: "1 1 150px" }}
                >
                    <option value="all">🏷️ All Brands ({brandList.length})</option>
                    {brandList.map((b) => (
                        <option key={b} value={b}>{b}</option>
                    ))}
                </select>

                <select
                    value={reviewStateFilter}
                    onChange={(e) => setReviewStateFilter(e.target.value)}
                    className="filter-input-text"
                    style={{ flex: "1 1 170px" }}
                >
                    <option value="all">📋 All Review States</option>
                    <option value="pending">⏳ Ready to Verify</option>
                    <option value="resubmitted">🆕 Resubmitted (Old + New)</option>
                    <option value="rejected">🔄 Waiting Mediator Resubmit</option>
                </select>
            </div>

            {/* Units List */}
            {filteredUnits.length === 0 ? (
                <div className="empty-state-card">
                    <div className="empty-state-icon">⭐</div>
                    <h2 className="empty-state-title">No Reviews Pending Verification</h2>
                    <p className="empty-state-text">
                        All verified deliveries either have their reviews approved or none match your filters.
                    </p>
                </div>
            ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
                    {filteredUnits.map(({ order, unit, unitNumber, totalUnitsInOrder, hasHistory, isRejected, isResubmitted }) => {
                        const activeProfileUrl =
                            editedUrls[unit._id] !== undefined
                                ? editedUrls[unit._id]
                                : (unit.liveReviewUrl || unit.reviewerProfileUrl || "");
                        const clickableProfileHref = formatLink(activeProfileUrl);
                        const clickableProductHref = formatLink(order.productLink);
                        const historyList = Array.isArray(unit.reviewHistory) ? unit.reviewHistory : [];

                        return (
                            <div
                                key={unit._id}
                                className="saas-card"
                                style={{
                                    padding: "20px",
                                    border: isRejected
                                        ? "1.5px solid #fecdd3"
                                        : isResubmitted
                                        ? "1.5px solid #93c5fd"
                                        : "1.5px solid #ddd6fe",
                                    background: "#ffffff",
                                }}
                            >
                                {/* Top Header Row */}
                                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "12px", marginBottom: "14px", borderBottom: "1px solid #f1f5f9", paddingBottom: "12px" }}>
                                    <div>
                                        <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap", marginBottom: "4px" }}>
                                            <span style={{ background: "#f5f3ff", color: "#6d28d9", fontWeight: 800, fontSize: "11.5px", padding: "3px 8px", borderRadius: "6px" }}>
                                                Unit #{unitNumber} of {totalUnitsInOrder}
                                            </span>
                                            <span style={{ background: "#eff6ff", color: "#1d4ed8", fontWeight: 700, fontSize: "11.5px", padding: "3px 8px", borderRadius: "6px" }}>
                                                {order.brand} • {order.orderPlatform}
                                            </span>
                                            {isRejected && (
                                                <span style={{ background: "#fff1f2", color: "#be123c", fontWeight: 700, fontSize: "11.5px", padding: "3px 8px", borderRadius: "6px", border: "1px solid #fecdd3" }}>
                                                    🔄 Rejected — Waiting Mediator Resubmit
                                                </span>
                                            )}
                                            {isResubmitted && (
                                                <span style={{ background: "#ecfeff", color: "#0369a1", fontWeight: 700, fontSize: "11.5px", padding: "3px 8px", borderRadius: "6px", border: "1px solid #bae6fd" }}>
                                                    🆕 Resubmitted Review (Compare Old vs New)
                                                </span>
                                            )}
                                        </div>

                                        <h3 style={{ margin: "4px 0", fontSize: "16px", fontWeight: 800, color: "#0f172a" }}>
                                            {order.productName}
                                        </h3>

                                        <div style={{ display: "flex", gap: "14px", flexWrap: "wrap", fontSize: "12.5px", color: "#475569" }}>
                                            <span>Order ID: <b style={{ color: "#0f172a" }}>{unit.orderId || "N/A"}</b></span>
                                            <span>Mediator: <b>{unit.mediatorId?.name || "N/A"}</b> ({unit.mediatorId?.mediatorCode || "—"})</span>
                                            <span>Reviewer: <b style={{ color: "#0f172a" }}>{unit.reviewerName || "N/A"}</b></span>
                                            <span>Price: <b style={{ color: "#059669" }}>₹{unit.purchasePrice ?? order.price}</b></span>
                                            {clickableProductHref && (
                                                <a href={clickableProductHref} target="_blank" rel="noreferrer" style={{ color: "#2563eb", fontWeight: 700, textDecoration: "none" }}>
                                                    🛍️ Open Product Link ↗
                                                </a>
                                            )}
                                        </div>
                                    </div>

                                    {/* Primary Action Buttons */}
                                    <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                                        <button
                                            type="button"
                                            disabled={verifyingUnitId === unit._id}
                                            onClick={() => handleApproveReview(order._id, unit)}
                                            style={{
                                                padding: "9px 14px",
                                                background: "#059669",
                                                color: "#ffffff",
                                                border: "none",
                                                borderRadius: "8px",
                                                fontSize: "12.5px",
                                                fontWeight: 700,
                                                cursor: "pointer",
                                            }}
                                        >
                                            {verifyingUnitId === unit._id ? "Verifying..." : "✅ Review Active → Complete"}
                                        </button>

                                        <button
                                            type="button"
                                            onClick={() => openRejectModal(order, unit)}
                                            style={{
                                                padding: "9px 14px",
                                                background: "#fff1f2",
                                                color: "#be123c",
                                                border: "1.5px solid #fecdd3",
                                                borderRadius: "8px",
                                                fontSize: "12.5px",
                                                fontWeight: 700,
                                                cursor: "pointer",
                                            }}
                                        >
                                            🔄 Reject & Ask Resubmit
                                        </button>
                                    </div>
                                </div>

                                {/* Profile / Live Review Link Check Box */}
                                <div style={{ background: "#f8fafc", border: "1px solid #e2e8f0", borderRadius: "10px", padding: "12px 14px", marginBottom: hasHistory ? "14px" : "0" }}>
                                    <div style={{ display: "grid", gridTemplateColumns: "1fr auto", gap: "12px", alignItems: "center" }}>
                                        <div>
                                            <label style={{ display: "block", fontSize: "11px", fontWeight: 700, color: "#475569", textTransform: "uppercase", marginBottom: "4px" }}>
                                                🔗 Reviewer Profile / Live Review Link
                                            </label>
                                            <div style={{ display: "flex", gap: "8px", alignItems: "center", flexWrap: "wrap" }}>
                                                <input
                                                    type="text"
                                                    className="saas-input"
                                                    value={activeProfileUrl}
                                                    onChange={(e) => setEditedUrls((prev) => ({ ...prev, [unit._id]: e.target.value }))}
                                                    placeholder="https://www.amazon.in/gp/profile/..."
                                                    style={{ flex: "1 1 320px", fontSize: "12.5px", background: "#fff" }}
                                                />
                                                {clickableProfileHref ? (
                                                    <a
                                                        href={clickableProfileHref}
                                                        target="_blank"
                                                        rel="noreferrer"
                                                        style={{
                                                            padding: "8px 14px",
                                                            background: "#2563eb",
                                                            color: "#fff",
                                                            borderRadius: "7px",
                                                            fontSize: "12.5px",
                                                            fontWeight: 700,
                                                            textDecoration: "none",
                                                            whiteSpace: "nowrap",
                                                        }}
                                                    >
                                                        🔍 Check Profile Review ↗
                                                    </a>
                                                ) : (
                                                    <span style={{ fontSize: "12px", color: "#dc2626", fontWeight: 600 }}>
                                                        ⚠️ No profile link attached
                                                    </span>
                                                )}
                                            </div>
                                        </div>

                                        {/* Current Product Review Screenshot Thumbnail */}
                                        {unit.postDeliveryDetails?.productReviewScreenshot && (
                                            <div
                                                onClick={() => setPreviewProof({ url: unit.postDeliveryDetails.productReviewScreenshot, title: "Current Product Review Proof" })}
                                                style={{
                                                    display: "flex",
                                                    alignItems: "center",
                                                    gap: "8px",
                                                    padding: "6px 10px",
                                                    background: "#fff",
                                                    border: "1px solid #c7d2fe",
                                                    borderRadius: "8px",
                                                    cursor: "pointer",
                                                }}
                                            >
                                                <ProofThumbnail url={unit.postDeliveryDetails.productReviewScreenshot} size={42} />
                                                <div style={{ fontSize: "11.5px", fontWeight: 700, color: "#4338ca" }}>
                                                    Current Review<br />Proof 🔍
                                                </div>
                                            </div>
                                        )}
                                    </div>
                                </div>

                                {/* SIDE-BY-SIDE OLD vs NEW REVIEW HISTORY */}
                                {(hasHistory || isRejected) && (
                                    <div style={{ marginTop: "12px", padding: "14px", background: "#fffbeb", border: "1.5px solid #fde68a", borderRadius: "10px" }}>
                                        <div style={{ fontSize: "12.5px", fontWeight: 800, color: "#92400e", marginBottom: "10px", display: "flex", alignItems: "center", gap: "6px" }}>
                                            <span>📜 Review Revision History (Both Old & New Visible)</span>
                                        </div>

                                        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: "12px" }}>
                                            {historyList.map((hist, hIdx) => {
                                                const oldHref = formatLink(hist.liveReviewUrl || hist.reviewerProfileUrl);
                                                return (
                                                    <div key={hist._id || hIdx} style={{ background: "#fff1f2", border: "1px solid #fecdd3", borderRadius: "8px", padding: "10px 12px" }}>
                                                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "6px" }}>
                                                            <span style={{ fontSize: "11px", fontWeight: 800, color: "#be123c", textTransform: "uppercase" }}>
                                                                ❌ Old Review #{hIdx + 1} (Rejected)
                                                            </span>
                                                            {hist.rejectedAt && (
                                                                <span style={{ fontSize: "10.5px", color: "#9f1239" }}>
                                                                    {new Date(hist.rejectedAt).toLocaleString("en-IN")}
                                                                </span>
                                                            )}
                                                        </div>
                                                        {hist.rejectionReason && (
                                                            <div style={{ fontSize: "12px", color: "#881337", marginBottom: "6px" }}>
                                                                <b>Reason:</b> {hist.rejectionReason}
                                                            </div>
                                                        )}
                                                        <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
                                                            {hist.productReviewScreenshot && (
                                                                <div
                                                                    onClick={() => setPreviewProof({ url: hist.productReviewScreenshot, title: `Old Rejected Review #${hIdx + 1}` })}
                                                                    style={{ cursor: "pointer", display: "inline-flex", alignItems: "center", gap: "6px", background: "#fff", padding: "4px 8px", borderRadius: "6px", border: "1px solid #fda4af" }}
                                                                >
                                                                    <ProofThumbnail url={hist.productReviewScreenshot} size={30} />
                                                                    <span style={{ fontSize: "11px", fontWeight: 700, color: "#be123c" }}>View Old SS</span>
                                                                </div>
                                                            )}
                                                            {oldHref && (
                                                                <a href={oldHref} target="_blank" rel="noreferrer" style={{ fontSize: "11.5px", color: "#be123c", fontWeight: 700 }}>
                                                                    🔗 Old Profile/Review Link ↗
                                                                </a>
                                                            )}
                                                        </div>
                                                    </div>
                                                );
                                            })}

                                            {/* New / Current Review Card */}
                                            <div style={{ background: isRejected ? "#f8fafc" : "#ecfdf5", border: `1px solid ${isRejected ? "#cbd5e1" : "#a7f3d0"}`, borderRadius: "8px", padding: "10px 12px" }}>
                                                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "6px" }}>
                                                    <span style={{ fontSize: "11px", fontWeight: 800, color: isRejected ? "#475569" : "#047857", textTransform: "uppercase" }}>
                                                        {isRejected ? "⏳ Waiting New Resubmitted Review" : "🆕 New / Current Submitted Review"}
                                                    </span>
                                                    {unit.reviewSubmittedAt && (
                                                        <span style={{ fontSize: "10.5px", color: "#065f46" }}>
                                                            {new Date(unit.reviewSubmittedAt).toLocaleString("en-IN")}
                                                        </span>
                                                    )}
                                                </div>
                                                <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
                                                    {unit.postDeliveryDetails?.productReviewScreenshot && (
                                                        <div
                                                            onClick={() => setPreviewProof({ url: unit.postDeliveryDetails.productReviewScreenshot, title: "New Resubmitted Review Proof" })}
                                                            style={{ cursor: "pointer", display: "inline-flex", alignItems: "center", gap: "6px", background: "#fff", padding: "4px 8px", borderRadius: "6px", border: "1px solid #6ee7b7" }}
                                                        >
                                                            <ProofThumbnail url={unit.postDeliveryDetails.productReviewScreenshot} size={30} />
                                                            <span style={{ fontSize: "11px", fontWeight: 700, color: "#047857" }}>View New SS</span>
                                                        </div>
                                                    )}
                                                    {clickableProfileHref && (
                                                        <a href={clickableProfileHref} target="_blank" rel="noreferrer" style={{ fontSize: "11.5px", color: "#047857", fontWeight: 700 }}>
                                                            🔗 New Profile/Review Link ↗
                                                        </a>
                                                    )}
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                )}
                            </div>
                        );
                    })}
                </div>
            )}

            {/* Reject Review Modal */}
            {rejectModal.isOpen && (
                <div className="image-modal-overlay" onClick={() => setRejectModal((p) => ({ ...p, isOpen: false }))}>
                    <div
                        className="image-modal-content"
                        onClick={(e) => e.stopPropagation()}
                        style={{ maxWidth: "480px", width: "92vw", padding: "24px", borderRadius: "14px", background: "#fff" }}
                    >
                        <h3 style={{ margin: "0 0 6px", fontSize: "18px", fontWeight: 800, color: "#0f172a" }}>
                            🔄 Reject Review & Request Resubmit
                        </h3>
                        <p style={{ margin: "0 0 14px", fontSize: "13px", color: "#64748b" }}>
                            Product: <b>{rejectModal.productName}</b> ({rejectModal.reviewerName})<br />
                            The current review will be saved in history so both old and new reviews remain visible when resubmitted.
                        </p>

                        <form onSubmit={handleRejectReviewSubmit}>
                            <label style={{ display: "block", fontSize: "12px", fontWeight: 700, color: "#334155", marginBottom: "6px" }}>
                                Rejection Reason / Instructions for Mediator *
                            </label>
                            <textarea
                                rows={3}
                                required
                                className="saas-input"
                                placeholder="e.g. Review not visible on Amazon profile link, please repost or attach live review link"
                                value={rejectModal.reason}
                                onChange={(e) => setRejectModal((p) => ({ ...p, reason: e.target.value }))}
                                style={{ width: "100%", marginBottom: "14px" }}
                            />
                            <div style={{ display: "flex", justifyContent: "flex-end", gap: "8px" }}>
                                <button
                                    type="button"
                                    className="table-btn table-btn-outline"
                                    onClick={() => setRejectModal((p) => ({ ...p, isOpen: false }))}
                                >
                                    Cancel
                                </button>
                                <button
                                    type="submit"
                                    disabled={rejectModal.isSubmitting}
                                    className="table-btn table-btn-danger"
                                    style={{ background: "#e11d48", color: "#fff", border: "none", fontWeight: 700 }}
                                >
                                    {rejectModal.isSubmitting ? "Sending..." : "Reject & Ask Mediator to Resubmit"}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {previewProof && (
                <ProofPreviewModal
                    url={previewProof.url}
                    title={previewProof.title}
                    onClose={() => setPreviewProof(null)}
                />
            )}
        </div>
    );
}
