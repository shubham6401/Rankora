import { useState, useEffect } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { getOrder } from "../../services/orders";
import {
    verifyExecutiveOrderUnit,
    rejectExecutiveOrderUnitVerification,
    deleteExecutiveOrderBatch,
} from "../../services/executive/order";
import { isPdfUrl } from "../../component/common/ProofThumbnail";
import { isSuperAdminSessionActive } from "../../utils/authUtils";
import SuperAdminUnitEditorModal from "../../component/admin/SuperAdminUnitEditorModal";
import ExecutiveUnitEditorModal from "../../component/executive/ExecutiveUnitEditorModal";
import DeleteOrderUnitsModal from "../../component/executive/DeleteOrderUnitsModal";
import OrderUnitSelectorModal from "../../component/executive/OrderUnitSelectorModal";
import ProofPreviewModal from "../../component/common/ProofPreviewModal";
import "../../styles/ordersTable.css";
import "../../styles/displayOrder.css";

export default function ExecutiveInspectOrder() {
    const { id } = useParams();
    const navigate = useNavigate();

    const isSuperAdmin = isSuperAdminSessionActive();
    const [order, setOrder] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [activeUnitTab, setActiveUnitTab] = useState("all");
    const [previewImage, setPreviewImage] = useState(null);
    const [deleteUnitsModalOpen, setDeleteUnitsModalOpen] = useState(false);
    const [selectorModalOpen, setSelectorModalOpen] = useState(false);
    const [editorModal, setEditorModal] = useState({ isOpen: false, unit: null, unitNumber: 1 });
    const [verifyingUnitId, setVerifyingUnitId] = useState(null);
    const [superAdminUnitModal, setSuperAdminUnitModal] = useState({
        isOpen: false,
        unit: null,
        unitNumber: 1,
    });

    const renderDossierPreview = (url, label) => {
        if (!url) return <div className="proof-dossier-empty">No proof provided</div>;
        const isPdf = isPdfUrl(url);
        return (
            <div
                style={{ cursor: "pointer", width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center" }}
                onClick={() => setPreviewImage({ url, title: label })}
            >
                {isPdf ? (
                    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: "6px", padding: "12px" }}>
                        <span style={{ fontSize: "36px" }}>📄</span>
                        <span style={{ fontSize: "11.5px", fontWeight: 700, color: "#dc2626" }}>PDF Document</span>
                        <div className="proof-dossier-zoom-pill">🔍 View PDF</div>
                    </div>
                ) : (
                    <>
                        <img src={url} alt={label} className="proof-dossier-img" />
                        <div className="proof-dossier-zoom-pill">🔍 Zoom</div>
                    </>
                )}
            </div>
        );
    };

    const [revisionModal, setRevisionModal] = useState({
        isOpen: false,
        unitId: null,
        targetStatus: "pending_refund",
        reason: "",
        isSubmitting: false,
    });

    useEffect(() => {
        if (id) {
            loadOrder();
        }
    }, [id]);

    const loadOrder = async () => {
        try {
            setLoading(true);
            setError(null);
            const res = await getOrder(id);
            if (res.data?.order) {
                setOrder(res.data.order);
            } else {
                setError("Order details could not be found.");
            }
        } catch (err) {
            console.error("Error loading order for inspection:", err);
            setError(err?.response?.data?.message || "Failed to load order for verification.");
        } finally {
            setLoading(false);
        }
    };

    const handleVerifyUnit = async (unitId) => {
        if (!window.confirm("Verify submitted delivery proofs and move this unit to Verify Reviews?")) return;
        try {
            setVerifyingUnitId(unitId);
            const res = await verifyExecutiveOrderUnit({ orderId: order._id, unitId });
            if (res.data?.success) {
                alert("✓ Delivery proofs verified! Moved to Verify Reviews stage for live review check.");
                setOrder((prev) => {
                    if (!prev) return prev;
                    const updatedUnits = (prev.orderUnits || []).map((u) =>
                        u._id === unitId ? { ...u, status: "pending_review_verification", reviewStatus: "pending" } : u
                    );
                    return { ...prev, orderUnits: updatedUnits };
                });
            }
        } catch (err) {
            console.error("Error verifying unit:", err);
            alert(err?.response?.data?.message || "Failed to verify unit");
        } finally {
            setVerifyingUnitId(null);
        }
    };

    const openRevisionModal = (unitId) => {
        setRevisionModal({
            isOpen: true,
            unitId,
            targetStatus: "pending_refund",
            reason: "",
            isSubmitting: false,
        });
    };

    const closeRevisionModal = () => {
        setRevisionModal({
            isOpen: false,
            unitId: null,
            targetStatus: "pending_refund",
            reason: "",
            isSubmitting: false,
        });
    };

    const submitRevisionModal = async () => {
        if (!revisionModal.reason.trim()) {
            alert("Please provide a reason or feedback for requesting revision.");
            return;
        }

        try {
            setRevisionModal((prev) => ({ ...prev, isSubmitting: true }));
            const res = await rejectExecutiveOrderUnitVerification({
                orderId: order._id,
                unitId: revisionModal.unitId,
                reason: revisionModal.reason.trim(),
                targetStatus: revisionModal.targetStatus,
            });

            if (res.data?.success) {
                const destLabel =
                    revisionModal.targetStatus === "in_progress"
                        ? "In Progress (Stage 2)"
                        : "Pending Refund (Stage 3)";
                alert(`Revision requested! Unit returned to ${destLabel} for the mediator.`);
                setOrder((prev) => {
                    if (!prev) return prev;
                    const updatedUnits = (prev.orderUnits || []).map((u) =>
                        u._id === revisionModal.unitId
                            ? {
                                  ...u,
                                  status: revisionModal.targetStatus,
                                  verificationRejectionReason: revisionModal.reason.trim(),
                                  rejectedAt: new Date(),
                              }
                            : u
                    );
                    return { ...prev, orderUnits: updatedUnits };
                });
                closeRevisionModal();
            }
        } catch (err) {
            console.error("Error requesting revision:", err);
            alert(err?.response?.data?.message || "Failed to request revision");
            setRevisionModal((prev) => ({ ...prev, isSubmitting: false }));
        }
    };

    const handleSuperAdminUnitSaved = (updatedOrder, updatedUnit) => {
        if (updatedOrder) {
            setOrder(updatedOrder);
        } else if (updatedUnit) {
            setOrder((prev) => {
                if (!prev) return prev;
                return {
                    ...prev,
                    orderUnits: (prev.orderUnits || []).map((u) =>
                        u._id === updatedUnit._id ? updatedUnit : u
                    ),
                };
            });
        }
    };

    if (loading) {
        return (
            <div className="table-page-container">
                <div className="empty-state-card">
                    <div className="empty-state-icon">⏳</div>
                    <h2 className="empty-state-title">Loading Delivery Verification...</h2>
                    <p className="empty-state-text">Fetching submitted review screenshots and proof dossier.</p>
                </div>
            </div>
        );
    }

    if (error || !order) {
        return (
            <div className="table-page-container">
                <div className="empty-state-card">
                    <div className="empty-state-icon">⚠️</div>
                    <h2 className="empty-state-title">Unable to Load Order</h2>
                    <p className="empty-state-text">{error || "The requested order could not be loaded."}</p>
                    <div style={{ display: "flex", gap: "10px", justifyContent: "center", marginTop: "16px" }}>
                        <button onClick={loadOrder} className="table-btn table-btn-primary">
                            🔄 Retry
                        </button>
                        <button onClick={() => navigate("/executive-verify-orders")} className="table-btn table-btn-outline">
                            ← Back to Verification Queue
                        </button>
                    </div>
                </div>
            </div>
        );
    }

    const handleDeleteBatch = async () => {
        if (!order) return;
        const totalU = order.quantity || (order.orderUnits ? order.orderUnits.length : 0);
        const confirmMsg =
            `⚠️ ARE YOU SURE YOU WANT TO DELETE THIS ORDER BATCH?\n\n` +
            `Product: ${order.productName || "Unnamed"}\n` +
            `Brand: ${order.brandName || order.brand || "Unknown"}\n` +
            `Total Units: ${totalU}\n\n` +
            `This will permanently delete the entire order batch and all associated units.\n` +
            `This action CANNOT be undone. Proceed?`;

        if (!window.confirm(confirmMsg)) return;

        try {
            await deleteExecutiveOrderBatch(order._id);
            alert("✓ Order batch deleted successfully.");
            navigate("/executive-verify-orders");
        } catch (err) {
            console.error("Failed to delete order batch:", err);
            alert(err?.response?.data?.message || "Failed to delete order batch");
        }
    };

    const allUnits = order.orderUnits || [];
    const pendingUnits = allUnits.filter((u) => u.status === "pending_verification");
    const completedUnits = allUnits.filter((u) => u.status === "completed");

    return (
        <div className="display-order-page" style={{ maxWidth: "1200px", margin: "0 auto", padding: "16px 20px" }}>
            {/* Top Navigation & Action Header */}
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "12px", marginBottom: "20px" }}>
                <div>
                    <button
                        type="button"
                        onClick={() => navigate("/executive-verify-orders")}
                        className="table-btn table-btn-outline"
                        style={{ padding: "6px 12px", fontSize: "12.5px", marginBottom: "8px" }}
                    >
                        ← Back to Verification Queue
                    </button>
                    <h1 style={{ fontSize: "22px", fontWeight: 800, color: "var(--slate-900)", margin: 0, display: "flex", alignItems: "center", gap: "8px" }}>
                        🔍 Delivery Proof Inspection & Verification
                    </h1>
                    <p style={{ margin: "4px 0 0", color: "var(--slate-500)", fontSize: "13px" }}>
                        Focused inspection view: showing <b>only units awaiting delivery verification</b>.
                    </p>
                </div>

                <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
                    <button
                        type="button"
                        onClick={() => navigate(`/order/${order._id}`)}
                        className="table-btn table-btn-secondary"
                        style={{ padding: "8px 14px", fontSize: "13px", fontWeight: 600 }}
                        title="View complete master order specifications, all units across all stages, and finance history"
                    >
                        📄 View Full Order Details →
                    </button>
                    <button
                        type="button"
                        onClick={() => {
                            if ((order.orderUnits || []).length <= 1) {
                                setEditorModal({ isOpen: true, unit: order.orderUnits?.[0] || {}, unitNumber: 1 });
                            } else {
                                setSelectorModalOpen(true);
                            }
                        }}
                        className="table-btn"
                        style={{
                            padding: "8px 14px",
                            fontSize: "13px",
                            fontWeight: 700,
                            backgroundColor: "#eff6ff",
                            color: "#1d4ed8",
                            border: "1.5px solid #bfdbfe",
                            borderRadius: "6px",
                            cursor: "pointer",
                        }}
                        title="Edit marketplace order ID, price, reviewer name, etc."
                    >
                        ✏️ Edit Units
                    </button>
                    <button
                        type="button"
                        onClick={() => setDeleteUnitsModalOpen(true)}
                        className="table-btn table-btn-danger"
                        style={{ padding: "8px 14px", fontSize: "13px", fontWeight: 600, background: "#ef4444", color: "#fff", border: "1px solid #dc2626" }}
                        title="Delete specific units or entire order batch"
                    >
                        🗑️ Delete Units
                    </button>
                </div>
            </div>

            {/* Compact Order Summary Banner */}
            <div className="display-section-card" style={{ marginBottom: "20px", padding: "16px 20px" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "12px" }}>
                    <div>
                        <span style={{ fontSize: "11px", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.05em", color: "var(--primary-600)" }}>
                            Order Details
                        </span>
                        <h2 style={{ fontSize: "17px", fontWeight: 800, color: "var(--slate-900)", margin: "2px 0 4px" }}>
                            {order.productName}
                        </h2>
                        <div style={{ display: "flex", alignItems: "center", gap: "12px", fontSize: "12.5px", color: "var(--slate-600)", flexWrap: "wrap" }}>
                            <span>Brand: <b style={{ color: "var(--slate-800)" }}>{order.brand || "Unbranded"}</b></span>
                            <span>Platform: <b style={{ color: "var(--slate-800)" }}>{order.orderPlatform || "Online"}</b></span>
                            <span>Unit Price: <b style={{ color: "#16a34a" }}>₹{order.price}</b></span>
                            <span>Master ID: <code style={{ fontSize: "11.5px", background: "#f1f5f9", padding: "2px 6px", borderRadius: "4px" }}>{order._id}</code></span>
                        </div>
                        <div className="unit-spec-summary-bar" style={{ marginTop: "8px" }}>
                            <span style={{ fontWeight: 700, color: "var(--slate-700)" }}>Specifications:</span>
                            <span className="unit-spec-chip warehouse">🏢 {allUnits.filter((u) => u.unitType === "warehouse").length} Warehouse</span>
                            <span className="unit-spec-chip empty">📦 {allUnits.filter((u) => u.unitType === "empty").length} Empty</span>
                            {allUnits.filter((u) => !u.unitType).length > 0 && (
                                <span className="unit-spec-chip unclassified">⚪ {allUnits.filter((u) => !u.unitType).length} Unclassified</span>
                            )}
                        </div>
                    </div>

                    <div style={{ display: "flex", gap: "10px", alignItems: "center" }}>
                        <div style={{ textAlign: "right", background: "#fef3c7", border: "1px solid #fde68a", borderRadius: "8px", padding: "6px 14px" }}>
                            <div style={{ fontSize: "11px", fontWeight: 700, color: "#92400e", textTransform: "uppercase" }}>
                                To Verify
                            </div>
                            <div style={{ fontSize: "18px", fontWeight: 800, color: "#b45309" }}>
                                {pendingUnits.length} {pendingUnits.length === 1 ? "Unit" : "Units"}
                            </div>
                        </div>
                        <div style={{ textAlign: "right", background: "#f0fdf4", border: "1px solid #bbf7d0", borderRadius: "8px", padding: "6px 14px" }}>
                            <div style={{ fontSize: "11px", fontWeight: 700, color: "#166534", textTransform: "uppercase" }}>
                                Completed
                            </div>
                            <div style={{ fontSize: "18px", fontWeight: 800, color: "#15803d" }}>
                                {completedUnits.length} / {allUnits.length}
                            </div>
                        </div>
                    </div>
                </div>
            </div>

            {/* Units Inspection Queue */}
            {pendingUnits.length === 0 ? (
                <div className="empty-state-card" style={{ padding: "40px 20px" }}>
                    <div className="empty-state-icon">🎉</div>
                    <h2 className="empty-state-title">All Pending Deliveries Verified!</h2>
                    <p className="empty-state-text">
                        There are no more units awaiting delivery verification on this order.
                    </p>
                    <div style={{ display: "flex", gap: "10px", justifyContent: "center", marginTop: "16px", flexWrap: "wrap" }}>
                        <button
                            onClick={() => navigate("/executive-verify-orders")}
                            className="table-btn table-btn-default"
                        >
                            ← Verification Queue
                        </button>
                        <button
                            onClick={() => navigate("/executive-verify-reviews")}
                            className="table-btn table-btn-primary"
                            style={{ backgroundColor: "#7c3aed", borderColor: "#7c3aed", color: "#ffffff", fontWeight: 700 }}
                        >
                            ⭐ Go to Verify Reviews →
                        </button>
                        <button
                            onClick={() => navigate("/executive-completed-order")}
                            className="table-btn table-btn-primary"
                            style={{ backgroundColor: "#059669", borderColor: "#059669", color: "#ffffff", fontWeight: 700 }}
                        >
                            💰 Completed Orders →
                        </button>
                        <button
                            onClick={() => navigate(`/order/${order._id}`)}
                            className="table-btn table-btn-outline"
                        >
                            📄 Order Details
                        </button>
                    </div>
                </div>
            ) : (
                <div className="display-section-card">
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "10px", marginBottom: "16px" }}>
                        <h2 className="display-section-title" style={{ margin: 0 }}>
                            📋 Units Requiring Verification ({pendingUnits.length})
                        </h2>
                    </div>

                    {/* Unit Selector Tabs if more than 1 unit needs verification */}
                    {pendingUnits.length > 1 && (
                        <div className="unit-tabs-nav" style={{ marginBottom: "16px" }}>
                            <button
                                type="button"
                                className={`unit-tab-btn ${activeUnitTab === "all" ? "active" : ""}`}
                                onClick={() => setActiveUnitTab("all")}
                            >
                                All Pending Units ({pendingUnits.length})
                            </button>
                            {pendingUnits.map((u) => {
                                const originalIndex = allUnits.findIndex((orig) => orig._id === u._id);
                                const displayIndex = originalIndex >= 0 ? originalIndex + 1 : 1;
                                return (
                                    <button
                                        key={u._id}
                                        type="button"
                                        className={`unit-tab-btn ${activeUnitTab === u._id ? "active" : ""}`}
                                        onClick={() => setActiveUnitTab(u._id)}
                                    >
                                        Unit #{displayIndex} ⏳
                                    </button>
                                );
                            })}
                        </div>
                    )}

                    <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
                        {pendingUnits
                            .filter((u) => activeUnitTab === "all" || u._id?.toString() === activeUnitTab?.toString())
                            .map((unit, uIdx) => {
                                const originalIndex = allUnits.findIndex((orig) => orig._id?.toString() === unit._id?.toString());
                                const unitNumber = originalIndex >= 0 ? originalIndex + 1 : uIdx + 1;

                                return (
                                    <div
                                        key={unit._id || `unit-${uIdx}`}
                                        className={`unit-item-card ${unit.verificationRejectionReason ? "unit-card-revision" : ""}`}
                                        style={{
                                            border: "1.5px solid #c7d2fe",
                                            background: "#ffffff",
                                        }}
                                    >
                                        {/* Unit Header */}
                                        <div className="unit-item-header">
                                            <div className="unit-item-title">
                                                Unit #{unitNumber}
                                                <span className="unit-item-id">ID: {unit._id}</span>
                                            </div>
                                            <div style={{ display: "flex", alignItems: "center", gap: "6px", flexWrap: "wrap" }}>
                                                {isSuperAdmin && (
                                                    <button
                                                        type="button"
                                                        onClick={() => setSuperAdminUnitModal({
                                                            isOpen: true,
                                                            unit,
                                                            unitNumber,
                                                        })}
                                                        className="sa-override-trigger-btn"
                                                        title="Edit any field, order ID, or replace any proof screenshot/PDF for this unit"
                                                    >
                                                        👑 Edit Unit &amp; Proofs
                                                    </button>
                                                )}
                                                <button
                                                    type="button"
                                                    onClick={() => setEditorModal({ isOpen: true, unit, unitNumber })}
                                                    style={{
                                                        fontSize: "12px",
                                                        fontWeight: 700,
                                                        padding: "4px 10px",
                                                        borderRadius: "6px",
                                                        border: "1.5px solid #2563eb",
                                                        background: "#eff6ff",
                                                        color: "#1d4ed8",
                                                        cursor: "pointer",
                                                        display: "inline-flex",
                                                        alignItems: "center",
                                                        gap: "4px",
                                                    }}
                                                    title="Edit operational details for this unit (Order ID, price, reviewer, etc.)"
                                                >
                                                    ✏️ Edit Unit
                                                </button>
                                                <span className={`unit-spec-chip ${unit.unitType || "unclassified"}`}>
                                                    {unit.unitType === "warehouse" ? "🏢 Warehouse" : unit.unitType === "empty" ? "📦 Empty" : "⚪ Unclassified"}
                                                </span>
                                                <span className="status-badge status-badge-pending_verification">
                                                    ● Awaiting Verification
                                                </span>
                                                {unit.verificationRejectionReason && (
                                                    <span className="status-badge-revision">
                                                        ⚠️ Revision Resubmitted
                                                    </span>
                                                )}
                                            </div>
                                        </div>

                                        {/* Mediator & Order Context */}
                                        <div className="unit-mediator-box" style={{ background: "#f8fafc", border: "1px solid #e2e8f0" }}>
                                            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "8px" }}>
                                                <div>
                                                    <b>Assigned Mediator:</b>{" "}
                                                    {unit.mediatorId ? (
                                                        <span>
                                                            {unit.mediatorId.name || "Mediator"} (Code: <b>{unit.mediatorId.mediatorCode || "N/A"}</b>)
                                                        </span>
                                                    ) : (
                                                        <span style={{ color: "var(--slate-400)", fontStyle: "italic" }}>Not assigned</span>
                                                    )}
                                                </div>
                                                <div style={{ fontSize: "12px", color: "var(--slate-500)" }}>
                                                    {unit.submittedForVerificationAt && (
                                                        <span>Submitted: {new Date(unit.submittedForVerificationAt).toLocaleString()}</span>
                                                    )}
                                                </div>
                                            </div>
                                        </div>

                                        {/* Required Order Placement Specs */}
                                        <div className="unit-details-grid" style={{ marginBottom: "14px" }}>
                                            <div>
                                                <span className="unit-detail-label">Specification:</span>
                                                <div className="unit-detail-val" style={{ fontWeight: 700 }}>
                                                    {unit.unitType === "warehouse" ? (
                                                        <span style={{ color: "#4338ca" }}>🏢 Warehouse Order</span>
                                                    ) : unit.unitType === "empty" ? (
                                                        <span style={{ color: "#c2410c" }}>📦 Empty Box Order</span>
                                                    ) : (
                                                        <span style={{ color: "#64748b", fontStyle: "italic" }}>⚪ Unclassified</span>
                                                    )}
                                                </div>
                                            </div>
                                            <div>
                                                <span className="unit-detail-label">Amazon/Platform Order ID:</span>
                                                <div className="unit-detail-val" style={{ fontWeight: 700, color: "var(--primary-600)" }}>
                                                    {unit.orderId || "Not submitted"}
                                                </div>
                                            </div>
                                            <div>
                                                <span className="unit-detail-label">Reviewer Name:</span>
                                                <div className="unit-detail-val">{unit.reviewerName || "Not submitted"}</div>
                                            </div>
                                            <div>
                                                <span className="unit-detail-label">Expected Arrival:</span>
                                                <div className="unit-detail-val">
                                                    {unit.expectedArrivalDate ? new Date(unit.expectedArrivalDate).toLocaleDateString() : "N/A"}
                                                </div>
                                            </div>
                                            <div>
                                                <span className="unit-detail-label">Order Received On:</span>
                                                <div className="unit-detail-val">
                                                    {unit.orderReceivedOn ? new Date(unit.orderReceivedOn).toLocaleDateString() : "N/A"}
                                                </div>
                                            </div>
                                        </div>

                                        {/* Previous Revision Feedback Callout if resubmitted */}
                                        {unit.verificationRejectionReason && (
                                            <div className="revision-feedback-callout" style={{ marginBottom: "14px" }}>
                                                <div className="callout-header">
                                                    <span>⚠️ Previous Revision Requested by Executive:</span>
                                                </div>
                                                <p className="callout-reason">"{unit.verificationRejectionReason}"</p>
                                                <div className="callout-hint">
                                                    Mediator has resubmitted the corrected proofs below for your re-inspection.
                                                </div>
                                            </div>
                                        )}

                                        {/* 4-Tile Verification Proof Dossier */}
                                        <div style={{ background: "#f5f7ff", border: "1px solid #c7d2fe", borderRadius: "10px", padding: "14px", marginBottom: "14px" }}>
                                            <div style={{ fontSize: "13.5px", fontWeight: 800, color: "var(--slate-800)", marginBottom: "12px", display: "flex", alignItems: "center", gap: "6px" }}>
                                                📸 Submitted Verification Proofs (4 Required Tiles)
                                            </div>

                                            <div className="verification-dossier-grid">
                                                {/* Proof 1: Ordered Screenshot */}
                                                <div className="proof-dossier-card">
                                                    <div className="proof-dossier-header">
                                                        <span className="proof-dossier-label">🛒 1. Ordered Screenshot</span>
                                                        {unit.orderedScreenshot ? (
                                                            <span className="proof-tag-ok">Uploaded</span>
                                                        ) : (
                                                            <span className="proof-tag-na">Missing</span>
                                                        )}
                                                    </div>
                                                    <div className="proof-dossier-body">
                                                        {renderDossierPreview(unit.orderedScreenshot, `Unit #${unitNumber} Ordered Screenshot`)}
                                                    </div>
                                                </div>

                                                {/* Proof 2: Product Review */}
                                                <div className="proof-dossier-card">
                                                    <div className="proof-dossier-header">
                                                        <span className="proof-dossier-label">⭐ 2. Product Review</span>
                                                        {unit.postDeliveryDetails?.productReviewScreenshot ? (
                                                            <span className="proof-tag-ok">Uploaded</span>
                                                        ) : (
                                                            <span className="proof-tag-na">Missing</span>
                                                        )}
                                                    </div>
                                                    <div className="proof-dossier-body">
                                                        {renderDossierPreview(unit.postDeliveryDetails?.productReviewScreenshot, `Unit #${unitNumber} Review Proof`)}
                                                    </div>
                                                </div>

                                                {/* Proof 3: Invoice */}
                                                <div className="proof-dossier-card">
                                                    <div className="proof-dossier-header">
                                                        <span className="proof-dossier-label">🧾 3. Invoice</span>
                                                        {unit.postDeliveryDetails?.invoiceScreenshot ? (
                                                            <span className="proof-tag-ok">Uploaded</span>
                                                        ) : (
                                                            <span className="proof-tag-na">Missing</span>
                                                        )}
                                                    </div>
                                                    <div className="proof-dossier-body">
                                                        {renderDossierPreview(unit.postDeliveryDetails?.invoiceScreenshot, `Unit #${unitNumber} Invoice Proof`)}
                                                    </div>
                                                </div>

                                                {/* Proof 4: Seller Feedback */}
                                                <div className="proof-dossier-card">
                                                    <div className="proof-dossier-header">
                                                        <span className="proof-dossier-label">💬 4. Seller Feedback</span>
                                                        {unit.postDeliveryDetails?.sellerFeedbackScreenShot ? (
                                                            <span className="proof-tag-ok">Uploaded</span>
                                                        ) : (
                                                            <span className="proof-tag-na">Missing</span>
                                                        )}
                                                    </div>
                                                    <div className="proof-dossier-body">
                                                        {renderDossierPreview(unit.postDeliveryDetails?.sellerFeedbackScreenShot, `Unit #${unitNumber} Seller Feedback Proof`)}
                                                    </div>
                                                </div>
                                            </div>
                                        </div>

                                        {/* Action Controls Bar */}
                                        <div className="verification-action-bar">
                                            <div className="verification-action-note">
                                                Inspect the 4 submitted proof tiles above. Verify this delivery to mark as Completed, or request revision if proofs are unsatisfactory.
                                            </div>
                                            <div className="verification-btn-group">
                                                <button
                                                    type="button"
                                                    disabled={verifyingUnitId === unit._id || revisionModal.isOpen}
                                                    onClick={() => openRevisionModal(unit._id)}
                                                    className="table-btn table-btn-danger"
                                                >
                                                    ✕ Request Revision
                                                </button>
                                                <button
                                                    type="button"
                                                    disabled={verifyingUnitId === unit._id}
                                                    onClick={() => handleVerifyUnit(unit._id)}
                                                    className="table-btn table-btn-success"
                                                    style={{ fontWeight: 700 }}
                                                >
                                                    {verifyingUnitId === unit._id ? "Verifying..." : "✓ Verify & Mark Completed"}
                                                </button>
                                            </div>
                                        </div>
                                    </div>
                                );
                            })}
                    </div>
                </div>
            )}

            {/* Modal: Fullscreen Proof Preview (Supports Image & PDF) */}
            {previewImage && (
                <ProofPreviewModal
                    url={previewImage.url || previewImage}
                    title={previewImage.title || "Proof Document Preview"}
                    onClose={() => setPreviewImage(null)}
                />
            )}

            {/* Modal: Executive Request Revision */}
            {revisionModal.isOpen && (
                <div className="revision-modal-overlay" onClick={closeRevisionModal}>
                    <div className="revision-modal-card" onClick={(e) => e.stopPropagation()}>
                        <div className="revision-modal-header">
                            <div>
                                <h3 className="revision-modal-title">⚠️ Request Delivery Revision</h3>
                                <p className="revision-modal-subtitle">
                                    Return this delivery unit to the mediator for corrections. Choose where to send the order back.
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={closeRevisionModal}
                                style={{ background: "none", border: "none", fontSize: "18px", color: "var(--slate-400)", cursor: "pointer" }}
                            >
                                ✕
                            </button>
                        </div>

                        {/* Destination Choice Cards */}
                        <div className="revision-dest-options">
                            <div
                                className={`revision-dest-card ${revisionModal.targetStatus === "pending_refund" ? "selected" : ""}`}
                                onClick={() => setRevisionModal((prev) => ({ ...prev, targetStatus: "pending_refund" }))}
                            >
                                <div className="dest-radio-indicator" />
                                <div className="dest-card-info">
                                    <div className="dest-card-title">
                                        🔄 Pending Refund (Stage 3) — Recommended for Proof Issues
                                    </div>
                                    <div className="dest-card-desc">
                                        Mediator keeps their order placement details intact, but must re-upload review, invoice, or seller feedback screenshots.
                                    </div>
                                </div>
                            </div>

                            <div
                                className={`revision-dest-card ${revisionModal.targetStatus === "in_progress" ? "selected" : ""}`}
                                onClick={() => setRevisionModal((prev) => ({ ...prev, targetStatus: "in_progress" }))}
                            >
                                <div className="dest-radio-indicator" />
                                <div className="dest-card-info">
                                    <div className="dest-card-title">
                                        ⏪ Return to In Progress (Stage 2) — Re-enter Order Details
                                    </div>
                                    <div className="dest-card-desc">
                                        Mediator must re-enter Amazon Order ID, reviewer name, or order confirmation screenshot from scratch.
                                    </div>
                                </div>
                            </div>
                        </div>

                        {/* Reason / Feedback input */}
                        <div className="revision-reason-group">
                            <label className="revision-reason-label">
                                Feedback / Reason for Revision <span style={{ color: "#ef4444" }}>*</span>
                            </label>
                            <textarea
                                rows={3}
                                className="revision-reason-textarea"
                                placeholder="Explain what is wrong or missing with the submitted proofs (e.g. Review screenshot is blurry, invoice missing, 5-star rating not visible)..."
                                value={revisionModal.reason}
                                onChange={(e) => setRevisionModal((prev) => ({ ...prev, reason: e.target.value }))}
                            />
                            <div className="quick-reason-chips">
                                {[
                                    "Review screenshot is blurry or cropped",
                                    "5-star storefront rating not visible",
                                    "External Order ID does not match",
                                    "Platform invoice screenshot is missing",
                                    "Seller feedback proof incomplete",
                                    "Wrong order placed, re-place in progress",
                                ].map((chip) => (
                                    <button
                                        key={chip}
                                        type="button"
                                        className="quick-chip-btn"
                                        onClick={() =>
                                            setRevisionModal((prev) => ({
                                                ...prev,
                                                reason: prev.reason ? `${prev.reason}; ${chip}` : chip,
                                            }))
                                        }
                                    >
                                        + {chip}
                                    </button>
                                ))}
                            </div>
                        </div>

                        {/* Modal Footer */}
                        <div className="revision-modal-footer">
                            <button
                                type="button"
                                onClick={closeRevisionModal}
                                className="table-btn table-btn-outline"
                                disabled={revisionModal.isSubmitting}
                            >
                                Cancel
                            </button>
                            <button
                                type="button"
                                onClick={submitRevisionModal}
                                className="table-btn table-btn-danger"
                                disabled={revisionModal.isSubmitting || !revisionModal.reason.trim()}
                                style={{ fontWeight: 700 }}
                            >
                                {revisionModal.isSubmitting ? "Submitting..." : "Send Revision Request ⚠️"}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* SUPER ADMIN OVERRIDE UNIT MODAL */}
            {isSuperAdmin && superAdminUnitModal.isOpen && (
                <SuperAdminUnitEditorModal
                    isOpen={superAdminUnitModal.isOpen}
                    onClose={() => setSuperAdminUnitModal({ isOpen: false, unit: null, unitNumber: 1 })}
                    order={order}
                    unit={superAdminUnitModal.unit}
                    unitNumber={superAdminUnitModal.unitNumber}
                    onSuccess={handleSuperAdminUnitSaved}
                />
            )}

            {/* EXECUTIVE DELETE UNITS MODAL */}
            {deleteUnitsModalOpen && (
                <DeleteOrderUnitsModal
                    isOpen={deleteUnitsModalOpen}
                    order={order}
                    onClose={() => setDeleteUnitsModalOpen(false)}
                    onSuccess={(updatedOrder, isFullBatchDeleted) => {
                        if (isFullBatchDeleted) {
                            navigate("/executive-verify-orders");
                        } else if (updatedOrder) {
                            setOrder(updatedOrder);
                        }
                    }}
                />
            )}

            {/* EXECUTIVE ORDER UNIT SELECTOR MODAL */}
            {selectorModalOpen && (
                <OrderUnitSelectorModal
                    isOpen={selectorModalOpen}
                    order={order}
                    onClose={() => setSelectorModalOpen(false)}
                    onSelectUnit={(unit, unitNumber) => {
                        setEditorModal({ isOpen: true, unit, unitNumber });
                    }}
                />
            )}

            {/* EXECUTIVE OPERATIONAL UNIT EDITOR MODAL */}
            {editorModal.isOpen && (
                <ExecutiveUnitEditorModal
                    isOpen={editorModal.isOpen}
                    order={order}
                    unit={editorModal.unit}
                    unitNumber={editorModal.unitNumber}
                    onClose={() => setEditorModal({ isOpen: false, unit: null, unitNumber: 1 })}
                    onSuccess={(updatedOrder) => {
                        if (updatedOrder) setOrder(updatedOrder);
                    }}
                />
            )}
        </div>
    );
}
