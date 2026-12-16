import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import {
    verifyExecutiveOrderUnit,
    rejectExecutiveOrderUnitVerification,
    deleteExecutiveOrderBatch,
    deleteSingleExecutiveOrderUnit,
    bulkDeleteExecutiveOrderUnits,
} from "../services/executive/order";
import { isSuperAdminSessionActive } from "../utils/authUtils";
import SuperAdminUnitEditorModal from "./admin/SuperAdminUnitEditorModal";
import SuperAdminOrderEditorModal from "./admin/SuperAdminOrderEditorModal";
import ExecutiveUnitEditorModal from "./executive/ExecutiveUnitEditorModal";
import DeleteOrderUnitsModal from "./executive/DeleteOrderUnitsModal";
import OrderUnitSelectorModal from "./executive/OrderUnitSelectorModal";
import ProofThumbnail from "./common/ProofThumbnail";
import ProofPreviewModal from "./common/ProofPreviewModal";
import PriceDisplay from "./common/PriceDisplay";
import "../styles/displayOrder.css";
import "../styles/ordersTable.css";

export default function DisplayOrder({ order }) {
    const navigate = useNavigate();

    const currentUser = JSON.parse(localStorage.getItem("user") || "{}");
    const isExecutive = currentUser.role === "executive" || currentUser.role === "admin";
    const isSuperAdmin = isSuperAdminSessionActive();

    const [statusFilter, setStatusFilter] = useState("all");
    const [specFilter, setSpecFilter] = useState("all");
    const [selectedMediatorFilter, setSelectedMediatorFilter] = useState("all");
    const [searchOrderId, setSearchOrderId] = useState("");
    const [searchReviewer, setSearchReviewer] = useState("");
    const [activeUnitTab, setActiveUnitTab] = useState("all");
    const [currentOrder, setCurrentOrder] = useState(order);
    const [unitsList, setUnitsList] = useState(order?.orderUnits || []);
    const [previewImage, setPreviewImage] = useState(null);
    const [verifyingUnitId, setVerifyingUnitId] = useState(null);
    const [revisionModal, setRevisionModal] = useState({
        isOpen: false,
        unitId: null,
        orderId: null,
        targetStatus: "pending_refund",
        reason: "",
        isSubmitting: false,
    });

    // Super Admin Overrides Modals
    const [superAdminUnitModal, setSuperAdminUnitModal] = useState({
        isOpen: false,
        unit: null,
        unitNumber: 1,
    });
    const [superAdminOrderModal, setSuperAdminOrderModal] = useState({
        isOpen: false,
    });

    // Executive Unit Editing & Deletion
    const [selectedUnitIds, setSelectedUnitIds] = useState([]);
    const [executiveUnitModal, setExecutiveUnitModal] = useState({
        isOpen: false,
        unit: null,
        unitNumber: 1,
    });
    const [deletingUnitId, setDeletingUnitId] = useState(null);
    const [bulkDeleting, setBulkDeleting] = useState(false);
    const [deleteUnitsModalOpen, setDeleteUnitsModalOpen] = useState(false);
    const [selectorModalOpen, setSelectorModalOpen] = useState(false);

    useEffect(() => {
        if (order) {
            setCurrentOrder(order);
            if (order.orderUnits) {
                setUnitsList(order.orderUnits);
            }
        }
    }, [order]);

    const handleSuperAdminUnitSaved = (updatedOrder, updatedUnit) => {
        if (updatedOrder) {
            setCurrentOrder(updatedOrder);
            setUnitsList(updatedOrder.orderUnits || []);
        } else if (updatedUnit) {
            setUnitsList((prev) =>
                prev.map((u) => (u._id === updatedUnit._id ? updatedUnit : u))
            );
        }
    };

    const handleSuperAdminOrderSaved = (updatedOrder) => {
        if (updatedOrder) {
            setCurrentOrder(updatedOrder);
            if (updatedOrder.orderUnits) {
                setUnitsList(updatedOrder.orderUnits);
            }
        }
    };

    const handleExecutiveUnitSaved = (updatedOrder, updatedUnit) => {
        if (updatedOrder) {
            setCurrentOrder(updatedOrder);
            setUnitsList(updatedOrder.orderUnits || []);
        } else if (updatedUnit) {
            setUnitsList((prev) =>
                prev.map((u) => (u._id === updatedUnit._id ? updatedUnit : u))
            );
        }
    };

    const handleToggleSelectUnit = (unitId) => {
        setSelectedUnitIds((prev) =>
            prev.includes(unitId) ? prev.filter((id) => id !== unitId) : [...prev, unitId]
        );
    };

    const handleSelectAllVisible = (visibleList) => {
        const visibleIds = visibleList.map((u) => u._id);
        const allSelected = visibleIds.length > 0 && visibleIds.every((id) => selectedUnitIds.includes(id));
        if (allSelected) {
            setSelectedUnitIds((prev) => prev.filter((id) => !visibleIds.includes(id)));
        } else {
            setSelectedUnitIds((prev) => Array.from(new Set([...prev, ...visibleIds])));
        }
    };

    const handleDeleteSingleUnit = async (unit, unitNumber) => {
        const confirmMsg = `Are you sure you want to permanently delete Unit #${unitNumber} (ID: ${unit._id})?\n\nThe order batch total quantity will be reduced by 1, and financials recalculated.`;
        if (!window.confirm(confirmMsg)) return;

        try {
            setDeletingUnitId(unit._id);
            const res = await deleteSingleExecutiveOrderUnit(activeOrder._id, unit._id);
            if (res.data?.success) {
                alert(`✓ Unit #${unitNumber} deleted successfully.`);
                setUnitsList((prev) => prev.filter((u) => u._id !== unit._id));
                if (res.data.order) {
                    setCurrentOrder(res.data.order);
                }
                setSelectedUnitIds((prev) => prev.filter((id) => id !== unit._id));
            }
        } catch (err) {
            console.error("Failed to delete unit:", err);
            alert(err.response?.data?.message || "Failed to delete order unit.");
        } finally {
            setDeletingUnitId(null);
        }
    };

    const handleBulkDeleteUnits = async () => {
        if (selectedUnitIds.length === 0) return;
        const confirmMsg = `Are you sure you want to permanently delete ${selectedUnitIds.length} selected unit(s)?\n\nThis will reduce total order quantity by ${selectedUnitIds.length} and recalculate batch totals.`;
        if (!window.confirm(confirmMsg)) return;

        try {
            setBulkDeleting(true);
            const res = await bulkDeleteExecutiveOrderUnits(activeOrder._id, selectedUnitIds);
            if (res.data?.success) {
                alert(`✓ ${res.data.deletedCount || selectedUnitIds.length} unit(s) deleted successfully.`);
                setUnitsList((prev) => prev.filter((u) => !selectedUnitIds.includes(u._id)));
                if (res.data.order) {
                    setCurrentOrder(res.data.order);
                }
                setSelectedUnitIds([]);
            }
        } catch (err) {
            console.error("Failed to bulk delete units:", err);
            alert(err.response?.data?.message || "Failed to delete selected units.");
        } finally {
            setBulkDeleting(false);
        }
    };

    const activeOrder = currentOrder || order;

    if (!activeOrder) {
        return (
            <div className="display-order-page">
                <div className="empty-state-card">
                    <div className="empty-state-icon">⚠️</div>
                    <h2 className="empty-state-title">No Order Details Found</h2>
                    <p className="empty-state-text">The requested order does not exist or could not be loaded.</p>
                </div>
            </div>
        );
    }

    const units = unitsList || order?.orderUnits || [];
    const summary = {
        unassigned: units.filter((u) => u.status === "unassigned").length,
        pendingPayment: units.filter((u) => u.status === "pending_payment").length,
        assigned: units.filter((u) => u.status === "assigned").length,
        inProgress: units.filter((u) => u.status === "in_progress").length,
        pendingRefund: units.filter((u) => u.status === "pending_refund").length,
        pendingVerification: units.filter((u) => u.status === "pending_verification").length,
        completed: units.filter((u) => u.status === "completed").length,
    };

    const specStats = {
        warehouse: units.filter((u) => u.unitType === "warehouse").length,
        empty: units.filter((u) => u.unitType === "empty").length,
        unclassified: units.filter((u) => !u.unitType).length,
    };

    const handleVerifyUnit = async (unitId) => {
        if (!window.confirm("Verify submitted review proofs and mark this unit as Completed?")) return;
        try {
            setVerifyingUnitId(unitId);
            const res = await verifyExecutiveOrderUnit({ orderId: order._id, unitId });
            if (res.data?.success) {
                alert("Unit verified successfully and marked as Completed!");
                setUnitsList((prev) =>
                    prev.map((u) =>
                        u._id === unitId ? { ...u, status: "completed", completedAt: new Date(), settlementStatus: "unsettled" } : u
                    )
                );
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
            orderId: order._id,
            targetStatus: "pending_refund",
            reason: "",
            isSubmitting: false,
        });
    };

    const closeRevisionModal = () => {
        setRevisionModal({
            isOpen: false,
            unitId: null,
            orderId: null,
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
                orderId: revisionModal.orderId,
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
                setUnitsList((prev) =>
                    prev.map((u) =>
                        u._id === revisionModal.unitId
                            ? {
                                  ...u,
                                  status: revisionModal.targetStatus,
                                  verificationRejectionReason: revisionModal.reason.trim(),
                                  rejectedAt: new Date(),
                              }
                            : u
                    )
                );
                closeRevisionModal();
            }
        } catch (err) {
            console.error("Error requesting revision:", err);
            alert(err?.response?.data?.message || "Failed to request revision");
            setRevisionModal((prev) => ({ ...prev, isSubmitting: false }));
        }
    };

    // Extract all unique mediators assigned to this order
    const assignedMediatorMap = {};
    const mediatorPaymentMap = {};

    units.forEach((unit) => {
        if (unit.mediatorId) {
            const mId = unit.mediatorId._id || unit.mediatorId;
            if (!assignedMediatorMap[mId]) {
                assignedMediatorMap[mId] = {
                    id: mId,
                    name: unit.mediatorId.name || "Mediator",
                    mediatorCode: unit.mediatorId.mediatorCode || "N/A",
                    teamCode: unit.mediatorId.teamCode || order.teamCode,
                    count: 0,
                };
            }
            assignedMediatorMap[mId].count++;

            if (!mediatorPaymentMap[mId]) {
                mediatorPaymentMap[mId] = {
                    id: mId,
                    name: unit.mediatorId.name || "Mediator",
                    mediatorCode: unit.mediatorId.mediatorCode || "N/A",
                    teamCode: unit.mediatorId.teamCode || order.teamCode,
                    unitsCount: 0,
                    statuses: {},
                    executivePayments: [],
                    mediatorRefunds: [],
                };
            }
            mediatorPaymentMap[mId].unitsCount++;
            mediatorPaymentMap[mId].statuses[unit.status] = (mediatorPaymentMap[mId].statuses[unit.status] || 0) + 1;

            if (unit.paymentScreenshot) {
                const alreadyExists = mediatorPaymentMap[mId].executivePayments.some(
                    (p) => p.url === unit.paymentScreenshot && p.message === unit.paymentMessage
                );
                if (!alreadyExists) {
                    mediatorPaymentMap[mId].executivePayments.push({
                        url: unit.paymentScreenshot,
                        message: unit.paymentMessage,
                        sentAt: unit.paymentSentAt,
                    });
                }
            }

            if (unit.mediatorPaymentScreenshot) {
                const alreadyExists = mediatorPaymentMap[mId].mediatorRefunds.some(
                    (p) => p.url === unit.mediatorPaymentScreenshot && p.message === unit.mediatorMessage
                );
                if (!alreadyExists) {
                    mediatorPaymentMap[mId].mediatorRefunds.push({
                        url: unit.mediatorPaymentScreenshot,
                        message: unit.mediatorMessage,
                        sentAt: unit.mediatorPaymentSentAt,
                    });
                }
            }
        }
    });
    const assignedMediators = Object.values(assignedMediatorMap);
    const mediatorPaymentList = Object.values(mediatorPaymentMap);

    // Filter units based on applied filters
    const filteredUnits = units.filter((unit) => {
        if (statusFilter !== "all" && unit.status !== statusFilter) {
            return false;
        }

        if (isExecutive && specFilter !== "all") {
            if (specFilter === "warehouse" && unit.unitType !== "warehouse") return false;
            if (specFilter === "empty" && unit.unitType !== "empty") return false;
            if (specFilter === "unclassified" && (unit.unitType === "warehouse" || unit.unitType === "empty")) return false;
        }

        if (selectedMediatorFilter !== "all") {
            if (selectedMediatorFilter === "unassigned") {
                if (unit.mediatorId) return false;
            } else {
                const unitMedId = unit.mediatorId?._id || unit.mediatorId;
                if (!unitMedId || unitMedId.toString() !== selectedMediatorFilter) {
                    return false;
                }
            }
        }

        if (searchOrderId.trim()) {
            const query = searchOrderId.toLowerCase().trim();
            const orderIdStr = (unit.orderId || "").toLowerCase();
            if (!orderIdStr.includes(query)) {
                return false;
            }
        }

        if (searchReviewer.trim()) {
            const query = searchReviewer.toLowerCase().trim();
            const reviewerStr = (unit.reviewerName || "").toLowerCase();
            if (!reviewerStr.includes(query)) {
                return false;
            }
        }

        return true;
    });

    const resetFilters = () => {
        setStatusFilter("all");
        setSpecFilter("all");
        setSelectedMediatorFilter("all");
        setSearchOrderId("");
        setSearchReviewer("");
    };

    const [isDeletingBatch, setIsDeletingBatch] = useState(false);

    const handleDeleteOrderBatch = async () => {
        const unitsCount = units.length;
        const confirmMsg =
            `Are you sure you want to permanently delete this order batch?\n\n` +
            `Product: ${order.productName}\n` +
            `Brand: ${order.brand}\n` +
            `Total Units: ${unitsCount}\n` +
            `Status Breakdown:\n` +
            `• Completed: ${summary.completed}\n` +
            `• In Progress: ${summary.inProgress}\n` +
            `• Pending Refund: ${summary.pendingRefund}\n` +
            `• Pending Verification: ${summary.pendingVerification}\n` +
            `• Pending Payment: ${summary.pendingPayment}\n` +
            `• Unassigned: ${summary.unassigned}\n\n` +
            `WARNING: This will permanently delete the entire batch and all associated units. This action cannot be undone!`;

        if (!window.confirm(confirmMsg)) return;

        try {
            setIsDeletingBatch(true);
            const res = await deleteExecutiveOrderBatch(order._id);
            if (res.data?.success) {
                alert(`✓ Order batch "${order.productName}" deleted successfully!`);
                navigate("/executive-pending-order", { replace: true });
            }
        } catch (err) {
            console.error("Error deleting order batch:", err);
            alert(err?.response?.data?.message || "Failed to delete order batch.");
        } finally {
            setIsDeletingBatch(false);
        }
    };

    return (
        <div className="display-order-page">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "14px", flexWrap: "wrap", gap: "10px" }}>
                <button
                    onClick={() => navigate(-1)}
                    className="display-order-back-btn"
                    style={{ margin: 0 }}
                >
                    ← Go Back
                </button>

                {isExecutive && (
                    <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
                        <button
                            type="button"
                            onClick={() => {
                                if ((currentOrder?.orderUnits || []).length <= 1) {
                                    setExecutiveUnitModal({ isOpen: true, unit: currentOrder?.orderUnits?.[0] || {}, unitNumber: 1 });
                                } else {
                                    setSelectorModalOpen(true);
                                }
                            }}
                            className="table-btn"
                            style={{
                                padding: "8px 16px",
                                fontWeight: 700,
                                fontSize: "13px",
                                display: "flex",
                                alignItems: "center",
                                gap: "6px",
                                backgroundColor: "#eff6ff",
                                color: "#1d4ed8",
                                border: "1.5px solid #bfdbfe",
                                borderRadius: "6px",
                                cursor: "pointer",
                            }}
                            title="Edit operational details (Order ID, price, reviewer name, etc.)"
                        >
                            ✏️ Edit Order Units
                        </button>
                        <button
                            type="button"
                            onClick={() => setDeleteUnitsModalOpen(true)}
                            className="table-btn table-btn-danger"
                            style={{
                                padding: "8px 16px",
                                fontWeight: 700,
                                fontSize: "13px",
                                display: "flex",
                                alignItems: "center",
                                gap: "6px",
                                cursor: "pointer",
                            }}
                            title="Delete specific units or entire order batch"
                        >
                            🗑️ Delete Units / Batch
                        </button>
                    </div>
                )}
            </div>

            {/* VERIFICATION CALLOUT FOR EXECUTIVES */}
            {isExecutive && summary.pendingVerification > 0 && (
                <div
                    style={{
                        background: "linear-gradient(135deg, #eef2ff 0%, #f5f3ff 100%)",
                        border: "1.5px solid #c7d2fe",
                        borderRadius: "10px",
                        padding: "14px 18px",
                        marginBottom: "16px",
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        flexWrap: "wrap",
                        gap: "12px",
                    }}
                >
                    <div>
                        <div style={{ fontWeight: 800, color: "#3730a3", fontSize: "14px", display: "flex", alignItems: "center", gap: "6px" }}>
                            ⏳ Delivery Verification Required
                        </div>
                        <div style={{ fontSize: "12.5px", color: "#4338ca", marginTop: "2px" }}>
                            This order has <b>{summary.pendingVerification}</b> unit(s) awaiting delivery proof verification.
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={() => navigate(`/executive-verify-order/${order._id}`)}
                        className="table-btn table-btn-primary"
                        style={{ background: "#4f46e5", fontWeight: 700, padding: "8px 16px" }}
                    >
                        🔍 Open Verification Inspection ({summary.pendingVerification}) →
                    </button>
                </div>
            )}

            {/* MASTER ORDER HEADER CARD */}
            <div className="master-order-card">
                <div className="master-order-top">
                    <div>
                        <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
                            <h1 className="master-order-title" style={{ margin: 0 }}>{activeOrder.productName}</h1>
                            {isSuperAdmin && (
                                <button
                                    type="button"
                                    onClick={() => setSuperAdminOrderModal({ isOpen: true })}
                                    className="sa-override-trigger-btn"
                                    title="Edit master order properties (Super Admin Only)"
                                >
                                    👑 Edit Master Order
                                </button>
                            )}
                        </div>
                        <div className="master-order-meta" style={{ marginTop: "6px" }}>
                            <span>Brand: <b>{activeOrder.brand}</b></span>
                            <span>•</span>
                            <span>Platform: <b>{activeOrder.orderPlatform}</b></span>
                            <span>•</span>
                            <span>
                                Price:{" "}
                                <PriceDisplay
                                    basePrice={activeOrder.price}
                                    actualPrice={
                                        (activeOrder.orderUnits || []).find((u) => u.purchasePrice && Number(u.purchasePrice) > Number(activeOrder.price))?.purchasePrice
                                    }
                                />
                            </span>
                        </div>
                        {isExecutive && (
                            <div className="unit-spec-summary-bar" style={{ marginTop: "10px" }}>
                                <span style={{ fontWeight: 700, color: "var(--slate-700)" }}>Specification:</span>
                                <span className="unit-spec-chip warehouse">🏢 {specStats.warehouse} Warehouse</span>
                                <span className="unit-spec-chip empty">📦 {specStats.empty} Empty</span>
                                {specStats.unclassified > 0 && (
                                    <span className="unit-spec-chip unclassified">⚪ {specStats.unclassified} Unclassified</span>
                                )}
                            </div>
                        )}
                    </div>
                    {activeOrder.productLink && (
                        <a
                            href={activeOrder.productLink}
                            target="_blank"
                            rel="noreferrer"
                            className="master-order-link"
                        >
                            View Product Page ↗
                        </a>
                    )}
                </div>

                <hr className="master-order-divider" />

                <div className="master-order-grid">
                    <div>
                        <span className="master-spec-label">Executive</span>
                        <div className="master-spec-val">{activeOrder.executiveName || "N/A"}</div>
                    </div>
                    <div>
                        <span className="master-spec-label">Team Code</span>
                        <div className="master-spec-val">{activeOrder.teamCode || "N/A"}</div>
                    </div>
                    <div>
                        <span className="master-spec-label">Total Quantity</span>
                        <div className="master-spec-val">{activeOrder.quantity || units.length} Units</div>
                    </div>
                    <div>
                        <span className="master-spec-label">Created On</span>
                        <div className="master-spec-val">
                            {activeOrder.createdAt ? new Date(activeOrder.createdAt).toLocaleString() : "N/A"}
                        </div>
                    </div>
                </div>

                {/* SUMMARY STATUS METRICS (CLICKABLE FILTERS) */}
                <div className="filter-pills-section">
                    <span className="filter-pills-label">
                        Filter Units by Status:
                    </span>
                    <div className="filter-pills-row">
                        <button
                            type="button"
                            onClick={() => setStatusFilter("all")}
                            className={`status-pill-btn ${statusFilter === "all" ? "active" : ""}`}
                        >
                            All ({units.length})
                        </button>
                        <button
                            type="button"
                            onClick={() => setStatusFilter("unassigned")}
                            className={`status-pill-btn ${statusFilter === "unassigned" ? "active active-unassigned" : ""}`}
                        >
                            Unassigned ({summary.unassigned})
                        </button>
                        <button
                            type="button"
                            onClick={() => setStatusFilter("pending_payment")}
                            className={`status-pill-btn ${statusFilter === "pending_payment" ? "active active-pending_payment" : ""}`}
                        >
                            Pending Payment ({summary.pendingPayment || 0})
                        </button>
                        <button
                            type="button"
                            onClick={() => setStatusFilter("assigned")}
                            className={`status-pill-btn ${statusFilter === "assigned" ? "active active-assigned" : ""}`}
                        >
                            Assigned ({summary.assigned})
                        </button>
                        <button
                            type="button"
                            onClick={() => setStatusFilter("in_progress")}
                            className={`status-pill-btn ${statusFilter === "in_progress" ? "active active-in_progress" : ""}`}
                        >
                            In Progress ({summary.inProgress})
                        </button>
                        <button
                            type="button"
                            onClick={() => setStatusFilter("pending_refund")}
                            className={`status-pill-btn ${statusFilter === "pending_refund" ? "active active-pending_refund" : ""}`}
                        >
                            Pending Refund ({summary.pendingRefund})
                        </button>
                        <button
                            type="button"
                            onClick={() => setStatusFilter("pending_verification")}
                            className={`status-pill-btn ${statusFilter === "pending_verification" ? "active active-pending_verification" : ""}`}
                        >
                            Pending Verification ({summary.pendingVerification})
                        </button>
                        <button
                            type="button"
                            onClick={() => setStatusFilter("completed")}
                            className={`status-pill-btn ${statusFilter === "completed" ? "active active-completed" : ""}`}
                        >
                            Completed ({summary.completed})
                        </button>
                    </div>
                </div>
            </div>

            {/* ASSIGNED MEDIATORS OVERVIEW */}
            <div className="display-section-card">
                <h2 className="display-section-title">
                    👥 Assigned Mediators Overview ({assignedMediators.length})
                </h2>

                {assignedMediators.length === 0 ? (
                    <p style={{ color: "var(--slate-400)", fontStyle: "italic", margin: 0 }}>
                        No mediators have been assigned to this order yet.
                    </p>
                ) : (
                    <div className="mediators-grid">
                        {assignedMediators.map((med) => (
                            <div
                                key={med.id}
                                onClick={() => setSelectedMediatorFilter(med.id.toString())}
                                className={`mediator-filter-card ${selectedMediatorFilter === med.id.toString() ? "selected" : ""}`}
                            >
                                <div className="mediator-name-title">{med.name}</div>
                                <div className="mediator-meta-item">
                                    Code: <b>{med.mediatorCode}</b>
                                </div>
                                <div className="mediator-meta-item">
                                    Assigned Units: <b>{med.count}</b>
                                </div>
                                <div className="mediator-filter-hint">
                                    {selectedMediatorFilter === med.id.toString() ? "✓ Filtering by this mediator" : "Click to filter"}
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </div>

            {/* MEDIATOR-WISE PAYMENT & PROOF DETAILS */}
            <div className="display-section-card">
                <h2 className="display-section-title">
                    💳 Mediator-Wise Payment & Proof Details ({mediatorPaymentList.length})
                </h2>
                <p className="display-section-subtitle">
                    Executive advance payment screenshots sent to mediators and refund payment screenshots sent back by mediators
                </p>

                {mediatorPaymentList.length === 0 ? (
                    <p style={{ color: "var(--slate-400)", fontStyle: "italic", margin: 0 }}>
                        No mediators assigned or no payment transactions recorded yet.
                    </p>
                ) : (
                    <div>
                        {mediatorPaymentList.map((med) => {
                            const totalAmount = (order.price || 0) * med.unitsCount;
                            return (
                                <div key={med.id} className="mediator-payment-box">
                                    {/* Mediator Header */}
                                    <div className="mediator-payment-header">
                                        <div style={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: "6px" }}>
                                            <span className="mediator-payment-name">
                                                {med.name}
                                            </span>
                                            <span className="mediator-code-pill">
                                                Code: {med.mediatorCode}
                                            </span>
                                        </div>
                                        <div style={{ display: "flex", gap: "16px", alignItems: "center", flexWrap: "wrap" }}>
                                            <span style={{ fontSize: "14px", color: "var(--slate-600)" }}>
                                                Assigned Units: <b>{med.unitsCount}</b>
                                            </span>
                                            <span style={{ fontSize: "15px", color: "#059669", fontWeight: "bold" }}>
                                                Total Amount: ₹{totalAmount.toLocaleString()}
                                            </span>
                                        </div>
                                    </div>

                                    {/* Status breakdown for this mediator */}
                                    <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", marginBottom: "14px" }}>
                                        {Object.entries(med.statuses).map(([st, cnt]) => (
                                            <span
                                                key={st}
                                                className="status-badge status-badge-pending"
                                            >
                                                {st.replace("_", " ")}: {cnt}
                                            </span>
                                        ))}
                                    </div>

                                    {/* Proofs Grid */}
                                    <div className="proofs-columns">
                                        {/* Executive Payment Proof */}
                                        <div className="proof-column-card">
                                            <div className="proof-column-title proof-column-title-advance">
                                                📤 Executive Advance Payment Proof
                                            </div>
                                            {med.executivePayments.length === 0 ? (
                                                <p style={{ color: "var(--slate-400)", fontSize: "13px", fontStyle: "italic", margin: 0 }}>
                                                    No executive payment screenshot recorded.
                                                </p>
                                            ) : (
                                                med.executivePayments.map((execPay, pIdx) => (
                                                    <div key={pIdx} className="proof-card-preview">
                                                        <div
                                                            style={{ cursor: "pointer", display: "inline-block" }}
                                                            onClick={() => setPreviewImage(execPay.url)}
                                                        >
                                                            <ProofThumbnail
                                                                src={execPay.url}
                                                                size={70}
                                                                onClick={() => setPreviewImage(execPay.url)}
                                                            />
                                                            <div style={{ fontSize: "11px", color: "var(--primary-600)", marginTop: "3px", fontWeight: "600" }}>
                                                                🔍 Click to enlarge
                                                            </div>
                                                        </div>
                                                        {execPay.message && (
                                                            <div className="proof-note-bubble">
                                                                <b>Note:</b> {execPay.message}
                                                            </div>
                                                        )}
                                                        {execPay.sentAt && (
                                                            <div className="proof-timestamp">
                                                                Sent on: {new Date(execPay.sentAt).toLocaleString()}
                                                            </div>
                                                        )}
                                                    </div>
                                                ))
                                            )}
                                        </div>

                                        {/* Mediator Refund Proof */}
                                        <div className="proof-column-card">
                                            <div className="proof-column-title proof-column-title-refund">
                                                📥 Mediator Refund Proof (On Reject)
                                            </div>
                                            {med.mediatorRefunds.length === 0 ? (
                                                <p style={{ color: "var(--slate-400)", fontSize: "13px", fontStyle: "italic", margin: 0 }}>
                                                    No mediator refund screenshot recorded.
                                                </p>
                                            ) : (
                                                med.mediatorRefunds.map((medRefund, rIdx) => (
                                                    <div key={rIdx} className="proof-card-preview">
                                                        <div
                                                            style={{ cursor: "pointer", display: "inline-block" }}
                                                            onClick={() => setPreviewImage(medRefund.url)}
                                                        >
                                                            <ProofThumbnail
                                                                src={medRefund.url}
                                                                size={70}
                                                                onClick={() => setPreviewImage(medRefund.url)}
                                                            />
                                                            <div style={{ fontSize: "11px", color: "var(--primary-600)", marginTop: "3px", fontWeight: "600" }}>
                                                                🔍 Click to enlarge
                                                            </div>
                                                        </div>
                                                        {medRefund.message && (
                                                            <div className="proof-note-bubble" style={{ background: "#fff7ed", color: "#9a3412" }}>
                                                                <b>Note:</b> {medRefund.message}
                                                            </div>
                                                        )}
                                                        {medRefund.sentAt && (
                                                            <div className="proof-timestamp">
                                                                Sent on: {new Date(medRefund.sentAt).toLocaleString()}
                                                            </div>
                                                        )}
                                                    </div>
                                                ))
                                            )}
                                        </div>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                )}
            </div>

            {/* FILTER BAR FOR INDIVIDUAL UNITS */}
            <div className="units-filter-bar">
                <div className="units-filter-header">
                    <h3 className="units-filter-title">🔍 Filter Order Units</h3>
                    {(statusFilter !== "all" || selectedMediatorFilter !== "all" || searchOrderId || searchReviewer) && (
                        <button
                            onClick={resetFilters}
                            className="table-btn table-btn-outline"
                        >
                            Reset All Filters ✕
                        </button>
                    )}
                </div>

                <div className="units-filter-grid">
                    {/* Status Dropdown */}
                    <div>
                        <label className="filter-group-label">
                            Filter by Status
                        </label>
                        <select
                            value={statusFilter}
                            onChange={(e) => setStatusFilter(e.target.value)}
                            className="filter-select"
                        >
                            <option value="all">All Statuses ({units.length})</option>
                            <option value="unassigned">Unassigned ({summary.unassigned})</option>
                            <option value="pending_payment">Pending Payment ({summary.pendingPayment || 0})</option>
                            <option value="assigned">Assigned ({summary.assigned})</option>
                            <option value="in_progress">In Progress ({summary.inProgress})</option>
                            <option value="pending_refund">Pending Refund ({summary.pendingRefund})</option>
                            <option value="pending_verification">Pending Verification ({summary.pendingVerification})</option>
                            <option value="completed">Completed ({summary.completed})</option>
                        </select>
                    </div>

                    {/* Executive Only: Specification Dropdown */}
                    {isExecutive && (
                        <div>
                            <label className="filter-group-label">
                                Filter Specification
                            </label>
                            <select
                                value={specFilter}
                                onChange={(e) => setSpecFilter(e.target.value)}
                                className="filter-select"
                            >
                                <option value="all">All Specifications ({units.length})</option>
                                <option value="warehouse">🏢 Warehouse ({specStats.warehouse})</option>
                                <option value="empty">📦 Empty ({specStats.empty})</option>
                                <option value="unclassified">⚪ Unclassified ({specStats.unclassified})</option>
                            </select>
                        </div>
                    )}

                    {/* Mediator Dropdown */}
                    <div>
                        <label className="filter-group-label">
                            Filter by Mediator
                        </label>
                        <select
                            value={selectedMediatorFilter}
                            onChange={(e) => setSelectedMediatorFilter(e.target.value)}
                            className="filter-select"
                        >
                            <option value="all">All Mediators ({units.length})</option>
                            <option value="unassigned">Unassigned Units</option>
                            {assignedMediators.map((med) => (
                                <option key={med.id} value={med.id.toString()}>
                                    {med.name} ({med.mediatorCode}) - {med.count} Units
                                </option>
                            ))}
                        </select>
                    </div>

                    {/* Search by Order ID */}
                    <div>
                        <label className="filter-group-label">
                            Search Order ID
                        </label>
                        <input
                            type="text"
                            placeholder="e.g. Amazon ID..."
                            value={searchOrderId}
                            onChange={(e) => setSearchOrderId(e.target.value)}
                            className="filter-input"
                        />
                    </div>

                    {/* Search by Reviewer Name */}
                    <div>
                        <label className="filter-group-label">
                            Search Reviewer Name
                        </label>
                        <input
                            type="text"
                            placeholder="e.g. Reviewer name..."
                            value={searchReviewer}
                            onChange={(e) => setSearchReviewer(e.target.value)}
                            className="filter-input"
                        />
                    </div>
                </div>

                <div style={{ marginTop: "12px", fontSize: "13px", color: "var(--slate-500)", fontWeight: "600" }}>
                    Showing <b>{filteredUnits.length}</b> of <b>{units.length}</b> units matching criteria.
                </div>
            </div>

            {/* INDIVIDUAL ORDER UNITS LIST */}
            <div className="display-section-card">
                <h2 className="display-section-title">
                    📋 Order Units Breakdown ({filteredUnits.length} Displayed)
                </h2>

                {/* Bulk Actions Bar for Executive */}
                {isExecutive && filteredUnits.length > 0 && (
                    <div style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        flexWrap: "wrap",
                        gap: "10px",
                        background: selectedUnitIds.length > 0 ? "#fff1f2" : "#f8fafc",
                        border: selectedUnitIds.length > 0 ? "1px solid #fecdd3" : "1px solid #e2e8f0",
                        borderRadius: "8px",
                        padding: "10px 14px",
                        marginBottom: "14px",
                        transition: "all 0.15s ease"
                    }}>
                        <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                            <label style={{ display: "flex", alignItems: "center", gap: "6px", cursor: "pointer", fontSize: "13px", fontWeight: 700, color: "#334155" }}>
                                <input
                                    type="checkbox"
                                    checked={filteredUnits.length > 0 && filteredUnits.every((u) => selectedUnitIds.includes(u._id))}
                                    onChange={() => handleSelectAllVisible(filteredUnits)}
                                    style={{ width: "16px", height: "16px", cursor: "pointer" }}
                                />
                                <span>Select All Visible Units ({filteredUnits.length})</span>
                            </label>
                            {selectedUnitIds.length > 0 && (
                                <span style={{ fontSize: "12px", fontWeight: 700, color: "#be123c", background: "#ffe4e6", padding: "2px 8px", borderRadius: "10px" }}>
                                    {selectedUnitIds.length} Selected
                                </span>
                            )}
                        </div>

                        {selectedUnitIds.length > 0 && (
                            <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                                <button
                                    type="button"
                                    disabled={bulkDeleting}
                                    onClick={handleBulkDeleteUnits}
                                    style={{
                                        padding: "6px 14px",
                                        fontSize: "12.5px",
                                        fontWeight: 700,
                                        backgroundColor: "#dc2626",
                                        color: "#ffffff",
                                        border: "none",
                                        borderRadius: "6px",
                                        cursor: bulkDeleting ? "not-allowed" : "pointer"
                                    }}
                                >
                                    {bulkDeleting ? "Deleting..." : `🗑️ Delete Selected Units (${selectedUnitIds.length})`}
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setSelectedUnitIds([])}
                                    style={{
                                        padding: "6px 10px",
                                        fontSize: "12px",
                                        color: "#64748b",
                                        background: "transparent",
                                        border: "1px solid #cbd5e1",
                                        borderRadius: "6px",
                                        cursor: "pointer"
                                    }}
                                >
                                    Clear Selection
                                </button>
                            </div>
                        )}
                    </div>
                )}

                {/* Unit Selector Tabs for multi-unit orders */}
                {filteredUnits.length > 1 && (
                    <div className="unit-tabs-nav">
                        <button
                            type="button"
                            className={`unit-tab-btn ${activeUnitTab === "all" ? "active" : ""}`}
                            onClick={() => setActiveUnitTab("all")}
                        >
                            All Units ({filteredUnits.length})
                        </button>
                        {filteredUnits.map((u, i) => {
                            const originalIndex = units.findIndex((orig) => orig._id === u._id);
                            const displayIndex = originalIndex >= 0 ? originalIndex + 1 : i + 1;
                            return (
                                <button
                                    key={u._id || i}
                                    type="button"
                                    className={`unit-tab-btn ${activeUnitTab === (u._id || String(i)) ? "active" : ""}`}
                                    onClick={() => setActiveUnitTab(u._id || String(i))}
                                >
                                    Unit #{displayIndex}
                                    {u.status === "pending_verification" && " ⏳"}
                                    {u.status === "completed" && " ✓"}
                                </button>
                            );
                        })}
                    </div>
                )}

                {filteredUnits.length === 0 ? (
                    <div className="empty-state-card">
                        <div className="empty-state-icon">🔍</div>
                        <h2 className="empty-state-title">No Units Found</h2>
                        <p className="empty-state-text">No order units matched your selected filters.</p>
                        <button
                            onClick={resetFilters}
                            className="table-btn table-btn-primary"
                        >
                            Clear Filters
                        </button>
                    </div>
                ) : (
                    <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
                        {filteredUnits
                            .filter((u, i) => activeUnitTab === "all" || (u._id || String(i)) === activeUnitTab)
                            .map((unit, index) => {
                                const originalIndex = units.findIndex((orig) => orig._id === unit._id);
                                const unitNumber = originalIndex >= 0 ? originalIndex + 1 : index + 1;
                                return (
                                <div
                                    key={unit._id || index}
                                    className={`unit-item-card ${unit.verificationRejectionReason && (unit.status === "in_progress" || unit.status === "pending_refund") ? "unit-card-revision" : ""}`}
                                    style={unit.verificationRejectionReason && (unit.status === "in_progress" || unit.status === "pending_refund") ? { borderColor: "#fca5a5", background: "#fffdfd", boxShadow: "0 0 0 1.5px rgba(239, 68, 68, 0.2)" } : {}}
                                >
                                    {/* Unit Header */}
                                    <div className="unit-item-header">
                                        <div className="unit-item-title" style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                                            {isExecutive && (
                                                <input
                                                    type="checkbox"
                                                    checked={selectedUnitIds.includes(unit._id)}
                                                    onChange={() => handleToggleSelectUnit(unit._id)}
                                                    style={{ width: "16px", height: "16px", cursor: "pointer" }}
                                                    title="Select unit for bulk actions"
                                                />
                                            )}
                                            <span>Unit #{unitNumber}</span>
                                            <span className="unit-item-id">
                                                ID: {unit._id}
                                            </span>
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
                                            {isExecutive && (
                                                <>
                                                    <button
                                                        type="button"
                                                        onClick={() => setExecutiveUnitModal({ isOpen: true, unit, unitNumber })}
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
                                                    <button
                                                        type="button"
                                                        disabled={deletingUnitId === unit._id}
                                                        onClick={() => handleDeleteSingleUnit(unit, unitNumber)}
                                                        style={{
                                                            fontSize: "12px",
                                                            fontWeight: 700,
                                                            padding: "4px 10px",
                                                            borderRadius: "6px",
                                                            border: "1.5px solid #f87171",
                                                            background: "#fff1f2",
                                                            color: "#be123c",
                                                            cursor: deletingUnitId === unit._id ? "not-allowed" : "pointer",
                                                            display: "inline-flex",
                                                            alignItems: "center",
                                                            gap: "4px",
                                                        }}
                                                        title="Permanently delete this individual unit"
                                                    >
                                                        {deletingUnitId === unit._id ? "..." : "🗑️ Delete Unit"}
                                                    </button>
                                                </>
                                            )}
                                            {isExecutive && (
                                                <span className={`unit-spec-chip ${unit.unitType || "unclassified"}`}>
                                                    {unit.unitType === "warehouse" ? "🏢 Warehouse" : unit.unitType === "empty" ? "📦 Empty" : "⚪ Unclassified"}
                                                </span>
                                            )}
                                            <span className={`status-badge status-badge-${unit.status}`}>
                                                ● {unit.status.replace("_", " ")}
                                            </span>
                                            {unit.verificationRejectionReason && (unit.status === "in_progress" || unit.status === "pending_refund") && (
                                                <span className="status-badge-revision">
                                                    ⚠️ Revision Needed
                                                </span>
                                            )}
                                        </div>
                                    </div>

                                    {/* Mediator Info */}
                                    <div className="unit-mediator-box">
                                        <b>Assigned Mediator:</b>{" "}
                                        {unit.mediatorId ? (
                                            <span>
                                                {unit.mediatorId.name || "Mediator"} (Code: <b>{unit.mediatorId.mediatorCode || "N/A"}</b>)
                                            </span>
                                        ) : (
                                            <span style={{ color: "var(--slate-400)", fontStyle: "italic" }}>Not assigned yet</span>
                                        )}
                                        {unit.assignedAt && (
                                            <span style={{ color: "var(--slate-500)", fontSize: "12px", marginLeft: "12px" }}>
                                                Assigned on: {new Date(unit.assignedAt).toLocaleDateString()}
                                            </span>
                                        )}
                                    </div>

                                    {/* Order Placement Details Grid */}
                                    <div className="unit-details-grid">
                                        {isExecutive && (
                                            <div>
                                                <span className="unit-detail-label">Classification:</span>
                                                <div className="unit-detail-val" style={{ fontWeight: 700 }}>
                                                    {unit.unitType === "warehouse" ? (
                                                        <span style={{ color: "#4338ca" }}>🏢 Warehouse</span>
                                                    ) : unit.unitType === "empty" ? (
                                                        <span style={{ color: "#c2410c" }}>📦 Empty</span>
                                                    ) : (
                                                        <span style={{ color: "#64748b", fontStyle: "italic" }}>⚪ Unclassified</span>
                                                    )}
                                                </div>
                                            </div>
                                        )}
                                        {/* Unit Price */}
                                        <div>
                                            <span className="unit-detail-label">Unit Price:</span>
                                            <div className="unit-detail-val" style={{ marginTop: "2px" }}>
                                                <PriceDisplay
                                                    basePrice={order.price}
                                                    actualPrice={unit.purchasePrice || unit.totalPurchasedAmount}
                                                    layout="stack"
                                                />
                                            </div>
                                        </div>
                                        <div>
                                            <span className="unit-detail-label">Order ID:</span>
                                            <div className="unit-detail-val">{unit.orderId || "Not submitted"}</div>
                                        </div>
                                        <div>
                                            <span className="unit-detail-label">Reviewer Name:</span>
                                            <div className="unit-detail-val">{unit.reviewerName || "Not submitted"}</div>
                                        </div>
                                        <div>
                                            <span className="unit-detail-label">Expected Arrival:</span>
                                            <div className="unit-detail-val">
                                                {unit.expectedArrivalDate ? new Date(unit.expectedArrivalDate).toLocaleDateString() : "Not submitted"}
                                            </div>
                                        </div>
                                        <div>
                                            <span className="unit-detail-label">Order Received On:</span>
                                            <div className="unit-detail-val">
                                                {unit.orderReceivedOn ? new Date(unit.orderReceivedOn).toLocaleDateString() : "Not submitted"}
                                            </div>
                                        </div>
                                        <div>
                                            <span className="unit-detail-label">Season:</span>
                                            <div className="unit-detail-val">{unit.season || order.season || "General"}</div>
                                        </div>
                                        <div>
                                            <span className="unit-detail-label">Shipping Address:</span>
                                            <div className="unit-detail-val">
                                                {unit.deliveryAddress || unit.address ? (
                                                    <div>
                                                        {unit.addressType === "executive_provided" && (
                                                            <span className="saas-badge" style={{ background: "#eff6ff", color: "#2563eb", border: "1px solid #bfdbfe", marginBottom: "4px", display: "inline-block", fontSize: "10.5px" }}>
                                                                📍 Executive Assigned Address
                                                            </span>
                                                        )}
                                                        {unit.addressType === "yourself" && (
                                                            <span className="saas-badge" style={{ background: "#f8fafc", color: "#64748b", border: "1px solid #cbd5e1", marginBottom: "4px", display: "inline-block", fontSize: "10.5px" }}>
                                                                👤 Mediator (Yourself)
                                                            </span>
                                                        )}
                                                        <div style={{ fontWeight: "600", color: "var(--slate-800)", marginTop: "2px" }}>
                                                            {unit.deliveryAddress || unit.address}
                                                        </div>
                                                    </div>
                                                ) : (
                                                    <span style={{ color: "var(--slate-400)", fontStyle: "italic" }}>Not configured / Yourself</span>
                                                )}
                                            </div>
                                        </div>
                                    </div>

                                    {/* Payment Screenshot (Uploaded by Executive) */}
                                    {unit.paymentScreenshot && (
                                        <div className="proof-upload-box" style={{ background: "#f0fdf4", borderColor: "#bbf7d0", marginBottom: "12px" }}>
                                            <b style={{ color: "#166534", fontSize: "13px", display: "block", marginBottom: "6px" }}>
                                                💳 Executive Advance Payment Proof:
                                            </b>
                                            <div style={{ cursor: "pointer", display: "inline-block" }} onClick={() => setPreviewImage(unit.paymentScreenshot)}>
                                                <ProofThumbnail
                                                    src={unit.paymentScreenshot}
                                                    size={80}
                                                    onClick={() => setPreviewImage(unit.paymentScreenshot)}
                                                />
                                                <div style={{ fontSize: "11px", color: "var(--primary-600)", marginTop: "2px", fontWeight: "600" }}>🔍 Click to enlarge</div>
                                            </div>
                                            {unit.paymentMessage && (
                                                <div className="proof-note-bubble" style={{ background: "#ffffff" }}>
                                                    <b>Executive Note:</b> {unit.paymentMessage}
                                                </div>
                                            )}
                                            {unit.paymentSentAt && (
                                                <div className="proof-timestamp">
                                                    Proof sent on: {new Date(unit.paymentSentAt).toLocaleString()}
                                                </div>
                                            )}
                                        </div>
                                    )}

                                    {/* Mediator Refund Proof (Uploaded by Mediator on Reject) */}
                                    {unit.mediatorPaymentScreenshot && (
                                        <div className="proof-upload-box" style={{ background: "#fffaf0", borderColor: "#fed7aa", marginBottom: "12px" }}>
                                            <b style={{ color: "#c2410c", fontSize: "13px", display: "block", marginBottom: "6px" }}>
                                                💳 Mediator Refund Payment Proof:
                                            </b>
                                            <div style={{ cursor: "pointer", display: "inline-block" }} onClick={() => setPreviewImage(unit.mediatorPaymentScreenshot)}>
                                                <ProofThumbnail
                                                    src={unit.mediatorPaymentScreenshot}
                                                    size={80}
                                                    onClick={() => setPreviewImage(unit.mediatorPaymentScreenshot)}
                                                />
                                                <div style={{ fontSize: "11px", color: "var(--primary-600)", marginTop: "2px", fontWeight: "600" }}>🔍 Click to enlarge</div>
                                            </div>
                                            {unit.mediatorMessage && (
                                                <div className="proof-note-bubble" style={{ background: "#fff7ed", color: "#9a3412" }}>
                                                    <b>Mediator Note:</b> {unit.mediatorMessage}
                                                </div>
                                            )}
                                            {unit.mediatorPaymentSentAt && (
                                                <div className="proof-timestamp">
                                                    Refund sent on: {new Date(unit.mediatorPaymentSentAt).toLocaleString()}
                                                </div>
                                            )}
                                        </div>
                                    )}

                                    {/* Executive Final Settlement Payout Proof (Stage 8) */}
                                    {unit.settlementScreenshot && (
                                        <div className="proof-upload-box" style={{ background: "#f0fdf4", borderColor: "#86efac", marginBottom: "12px" }}>
                                            <b style={{ color: "#15803d", fontSize: "13px", display: "block", marginBottom: "6px" }}>
                                                💰 Executive Settlement Payout: ₹{unit.settlementAmount !== undefined ? unit.settlementAmount : 0} (Stage 8)
                                            </b>
                                            <div style={{ cursor: "pointer", display: "inline-block" }} onClick={() => setPreviewImage(unit.settlementScreenshot)}>
                                                <ProofThumbnail
                                                    src={unit.settlementScreenshot}
                                                    size={80}
                                                    onClick={() => setPreviewImage(unit.settlementScreenshot)}
                                                />
                                                <div style={{ fontSize: "11px", color: "var(--primary-600)", marginTop: "2px", fontWeight: "600" }}>🔍 Click to enlarge</div>
                                            </div>
                                            {unit.settlementMessage && (
                                                <div className="proof-note-bubble" style={{ background: "#ffffff", color: "#15803d", marginTop: "6px" }}>
                                                    <b>Settlement Note / UTR:</b> {unit.settlementMessage}
                                                </div>
                                            )}
                                            {unit.settledAt && (
                                                <div className="proof-timestamp">
                                                    Settled on: {new Date(unit.settledAt).toLocaleString()}
                                                </div>
                                            )}
                                        </div>
                                    )}

                                    {/* Ordered Screenshot (Standalone view when not in verification/completed) */}
                                    {unit.orderedScreenshot && !(unit.postDeliveryDetails?.success || unit.status === "pending_verification" || unit.status === "completed") && (
                                        <div style={{ marginTop: "10px", marginBottom: "12px" }}>
                                            <b style={{ color: "var(--slate-600)", fontSize: "13px", display: "block", marginBottom: "6px" }}>
                                                Ordered Screenshot:
                                            </b>
                                            <div style={{ cursor: "pointer", display: "inline-block" }} onClick={() => setPreviewImage(unit.orderedScreenshot)}>
                                                <ProofThumbnail
                                                    src={unit.orderedScreenshot}
                                                    size={80}
                                                    onClick={() => setPreviewImage(unit.orderedScreenshot)}
                                                />
                                                <div style={{ fontSize: "11px", color: "var(--primary-600)", marginTop: "2px", fontWeight: "600" }}>🔍 Click to enlarge</div>
                                            </div>
                                        </div>
                                    )}

                                    {/* Post Delivery / Refund Proofs / Verification */}
                                    {(unit.postDeliveryDetails?.success || unit.status === "pending_verification" || unit.status === "completed") && (
                                        <div
                                            className="post-delivery-box"
                                            style={{
                                                border: unit.status === "pending_verification" ? "1.5px solid #c7d2fe" : undefined,
                                                background: unit.status === "pending_verification" ? "#f5f7ff" : undefined,
                                            }}
                                        >
                                            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "8px", marginBottom: "10px" }}>
                                                <div className="post-delivery-title" style={{ margin: 0 }}>
                                                    {unit.status === "pending_verification"
                                                        ? "⏳ Submitted Verification Proofs"
                                                        : "✓ Post-Delivery & Verification Details"}
                                                </div>
                                                {unit.status === "pending_verification" && (
                                                    <span className="status-badge status-badge-pending_verification">
                                                        ● Awaiting Executive Verification
                                                    </span>
                                                )}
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
                                                        {unit.orderedScreenshot ? (
                                                            <div
                                                                style={{ cursor: "pointer", width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center" }}
                                                                onClick={() => setPreviewImage(unit.orderedScreenshot)}
                                                            >
                                                                <ProofThumbnail
                                                                    src={unit.orderedScreenshot}
                                                                    size={110}
                                                                    onClick={() => setPreviewImage(unit.orderedScreenshot)}
                                                                />
                                                            </div>
                                                        ) : (
                                                            <div className="proof-dossier-empty">No screenshot provided</div>
                                                        )}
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
                                                        {unit.postDeliveryDetails?.productReviewScreenshot ? (
                                                            <div
                                                                style={{ cursor: "pointer", width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center" }}
                                                                onClick={() => setPreviewImage(unit.postDeliveryDetails.productReviewScreenshot)}
                                                            >
                                                                <ProofThumbnail
                                                                    src={unit.postDeliveryDetails.productReviewScreenshot}
                                                                    size={110}
                                                                    onClick={() => setPreviewImage(unit.postDeliveryDetails.productReviewScreenshot)}
                                                                />
                                                            </div>
                                                        ) : (
                                                            <div className="proof-dossier-empty">No screenshot provided</div>
                                                        )}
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
                                                        {unit.postDeliveryDetails?.invoiceScreenshot ? (
                                                            <div
                                                                style={{ cursor: "pointer", width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center" }}
                                                                onClick={() => setPreviewImage(unit.postDeliveryDetails.invoiceScreenshot)}
                                                            >
                                                                <ProofThumbnail
                                                                    src={unit.postDeliveryDetails.invoiceScreenshot}
                                                                    size={110}
                                                                    onClick={() => setPreviewImage(unit.postDeliveryDetails.invoiceScreenshot)}
                                                                />
                                                            </div>
                                                        ) : (
                                                            <div className="proof-dossier-empty">No screenshot provided</div>
                                                        )}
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
                                                        {unit.postDeliveryDetails?.sellerFeedbackScreenShot ? (
                                                            <div
                                                                style={{ cursor: "pointer", width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center" }}
                                                                onClick={() => setPreviewImage(unit.postDeliveryDetails.sellerFeedbackScreenShot)}
                                                            >
                                                                <ProofThumbnail
                                                                    src={unit.postDeliveryDetails.sellerFeedbackScreenShot}
                                                                    size={110}
                                                                    onClick={() => setPreviewImage(unit.postDeliveryDetails.sellerFeedbackScreenShot)}
                                                                />
                                                            </div>
                                                        ) : (
                                                            <div className="proof-dossier-empty">No screenshot provided</div>
                                                        )}
                                                    </div>
                                                </div>
                                            </div>

                                            {unit.submittedForVerificationAt && (
                                                <div className="proof-timestamp" style={{ marginTop: "10px" }}>
                                                    Submitted for verification on: {new Date(unit.submittedForVerificationAt).toLocaleString()}
                                                </div>
                                            )}

                                            {unit.completedAt && (
                                                <div className="proof-timestamp">
                                                    Completed & Verified on: {new Date(unit.completedAt).toLocaleString()}
                                                </div>
                                            )}

                                            {/* EXECUTIVE ACTION BAR FOR PENDING VERIFICATION */}
                                            {unit.status === "pending_verification" && isExecutive && (
                                                <div className="verification-action-bar">
                                                    <div className="verification-action-note">
                                                        Inspect submitted proofs above and verify this delivery to mark as Completed.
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
                                                        >
                                                            {verifyingUnitId === unit._id ? "Verifying..." : "✓ Verify & Mark Completed"}
                                                        </button>
                                                    </div>
                                                </div>
                                            )}

                                            {/* MEDIATOR STATUS HINT */}
                                            {unit.status === "pending_verification" && !isExecutive && (
                                                <div style={{ marginTop: "10px", fontSize: "12px", color: "#6366f1", fontStyle: "italic" }}>
                                                    ⏳ Your review proofs are under review by the Executive. Status will automatically update to Completed once approved.
                                                </div>
                                            )}
                                        </div>
                                    )}

                                    {/* REVISION FEEDBACK CALLOUT IF PREVIOUSLY REJECTED */}
                                    {unit.verificationRejectionReason && (unit.status === "pending_refund" || unit.status === "in_progress") && (
                                        <div className="revision-feedback-callout" style={{ marginTop: "12px" }}>
                                            <div className="callout-header">
                                                <span>⚠️ Executive Requested Revision</span>
                                                {unit.status === "in_progress" ? (
                                                    <span className="callout-badge" style={{ background: "#dbeafe", color: "#1e40af" }}>
                                                        Returned to In Progress (Stage 2)
                                                    </span>
                                                ) : (
                                                    <span className="callout-badge" style={{ background: "#fef3c7", color: "#92400e" }}>
                                                        Returned to Pending Refund (Stage 3)
                                                    </span>
                                                )}
                                            </div>
                                            <div className="callout-message">
                                                "{unit.verificationRejectionReason}"
                                            </div>
                                            <div className="callout-action-hint">
                                                {unit.status === "in_progress"
                                                    ? "👉 Please correct the order placement details/screenshots in In Progress Orders."
                                                    : "👉 Please correct the refund proof screenshots in Pending Refund."}
                                            </div>
                                        </div>
                                    )}
                                </div>
                            );
                        })}
                    </div>
                )}
            </div>

            {/* REVISION REQUEST MODAL (EXECUTIVE SELECTS DESTINATION STAGE & FEEDBACK) */}
            {revisionModal.isOpen && (
                <div className="revision-modal-overlay" onClick={closeRevisionModal}>
                    <div className="revision-modal-card" onClick={(e) => e.stopPropagation()}>
                        <div className="revision-modal-header">
                            <div>
                                <h3 className="revision-modal-title">
                                    ↩️ Request Revision / Reject Delivery Proofs
                                </h3>
                                <p className="revision-modal-subtitle">
                                    Select which stage the mediator must return to and specify what needs correction.
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={closeRevisionModal}
                                className="image-modal-close-btn"
                            >
                                ✕
                            </button>
                        </div>

                        {/* Destination Stage Selector */}
                        <div>
                            <label style={{ display: "block", fontSize: "13px", fontWeight: 700, color: "var(--slate-800)", marginBottom: "6px" }}>
                                Return Unit To Which Stage?
                            </label>
                            <div className="revision-dest-options">
                                <div
                                    className={`revision-dest-card ${revisionModal.targetStatus === "pending_refund" ? "selected" : ""}`}
                                    onClick={() => setRevisionModal((prev) => ({ ...prev, targetStatus: "pending_refund" }))}
                                >
                                    <input
                                        type="radio"
                                        name="displayOrderTargetStatus"
                                        checked={revisionModal.targetStatus === "pending_refund"}
                                        onChange={() => setRevisionModal((prev) => ({ ...prev, targetStatus: "pending_refund" }))}
                                        className="revision-dest-radio"
                                    />
                                    <div className="revision-dest-content">
                                        <span className="revision-dest-title">
                                            🔄 Pending Refund (Stage 3)
                                        </span>
                                        <span className="revision-dest-desc">
                                            Return for new review screenshots, invoice screenshots, or seller feedback.
                                        </span>
                                    </div>
                                </div>

                                <div
                                    className={`revision-dest-card ${revisionModal.targetStatus === "in_progress" ? "selected" : ""}`}
                                    onClick={() => setRevisionModal((prev) => ({ ...prev, targetStatus: "in_progress" }))}
                                >
                                    <input
                                        type="radio"
                                        name="displayOrderTargetStatus"
                                        checked={revisionModal.targetStatus === "in_progress"}
                                        onChange={() => setRevisionModal((prev) => ({ ...prev, targetStatus: "in_progress" }))}
                                        className="revision-dest-radio"
                                    />
                                    <div className="revision-dest-content">
                                        <span className="revision-dest-title">
                                            ⏪ Return to In Progress (Stage 2)
                                        </span>
                                        <span className="revision-dest-desc">
                                            Mediator must re-enter order placement details, order ID, or order confirmation screenshot.
                                        </span>
                                    </div>
                                </div>
                            </div>
                        </div>

                        {/* Feedback / Reason Input */}
                        <div>
                            <label style={{ display: "block", fontSize: "13px", fontWeight: 700, color: "var(--slate-800)", marginBottom: "6px" }}>
                                Rejection Feedback for Mediator:
                            </label>
                            <textarea
                                rows={3}
                                placeholder="Describe what is wrong and what the mediator needs to fix..."
                                value={revisionModal.reason}
                                onChange={(e) => setRevisionModal((prev) => ({ ...prev, reason: e.target.value }))}
                                className="filter-input"
                                style={{ width: "100%", boxSizing: "border-box", resize: "vertical", minHeight: "75px" }}
                            />

                            <div style={{ marginTop: "6px" }}>
                                <span style={{ fontSize: "11px", color: "var(--slate-500)", fontWeight: 600 }}>
                                    Quick suggestions:
                                </span>
                                <div className="revision-suggestion-chips">
                                    {[
                                        "Review screenshot is blurry or cropped",
                                        "5-star storefront rating not visible",
                                        "External Order ID does not match",
                                        "Platform invoice screenshot is missing",
                                        "Seller feedback proof incomplete",
                                        "Wrong order placed, re-place in progress",
                                    ].map((suggestion) => (
                                        <button
                                            key={suggestion}
                                            type="button"
                                            className="revision-chip-btn"
                                            onClick={() => setRevisionModal((prev) => ({ ...prev, reason: suggestion }))}
                                        >
                                            + {suggestion}
                                        </button>
                                    ))}
                                </div>
                            </div>
                        </div>

                        {/* Modal Actions */}
                        <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", marginTop: "8px" }}>
                            <button
                                type="button"
                                onClick={closeRevisionModal}
                                className="table-btn table-btn-outline"
                            >
                                Cancel
                            </button>
                            <button
                                type="button"
                                disabled={revisionModal.isSubmitting}
                                onClick={submitRevisionModal}
                                className="table-btn table-btn-danger"
                                style={{ fontWeight: 700, padding: "8px 18px" }}
                            >
                                {revisionModal.isSubmitting ? "Returning Unit..." : "Confirm & Return Unit"}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* SUPER ADMIN OVERRIDE MODALS */}
            {isSuperAdmin && superAdminUnitModal.isOpen && (
                <SuperAdminUnitEditorModal
                    isOpen={superAdminUnitModal.isOpen}
                    onClose={() => setSuperAdminUnitModal({ isOpen: false, unit: null, unitNumber: 1 })}
                    order={activeOrder}
                    unit={superAdminUnitModal.unit}
                    unitNumber={superAdminUnitModal.unitNumber}
                    onSuccess={handleSuperAdminUnitSaved}
                />
            )}

            {/* EXECUTIVE OPERATIONAL UNIT EDITOR MODAL */}
            {isExecutive && executiveUnitModal.isOpen && (
                <ExecutiveUnitEditorModal
                    isOpen={executiveUnitModal.isOpen}
                    onClose={() => setExecutiveUnitModal({ isOpen: false, unit: null, unitNumber: 1 })}
                    order={activeOrder}
                    unit={executiveUnitModal.unit}
                    unitNumber={executiveUnitModal.unitNumber}
                    onSuccess={handleExecutiveUnitSaved}
                />
            )}

            {/* EXECUTIVE DELETE UNITS MODAL */}
            {deleteUnitsModalOpen && (
                <DeleteOrderUnitsModal
                    isOpen={deleteUnitsModalOpen}
                    order={activeOrder}
                    onClose={() => setDeleteUnitsModalOpen(false)}
                    onSuccess={(updatedOrder, isFullBatchDeleted) => {
                        if (isFullBatchDeleted) {
                            navigate(-1);
                        } else if (updatedOrder) {
                            setCurrentOrder(updatedOrder);
                            if (updatedOrder.orderUnits) {
                                setUnitsList(updatedOrder.orderUnits);
                            }
                        }
                    }}
                />
            )}

            {/* EXECUTIVE ORDER UNIT SELECTOR MODAL */}
            {selectorModalOpen && (
                <OrderUnitSelectorModal
                    isOpen={selectorModalOpen}
                    order={activeOrder}
                    onClose={() => setSelectorModalOpen(false)}
                    onSelectUnit={(unit, unitNumber) => {
                        setExecutiveUnitModal({ isOpen: true, unit, unitNumber });
                    }}
                />
            )}

            {isSuperAdmin && superAdminOrderModal.isOpen && (
                <SuperAdminOrderEditorModal
                    isOpen={superAdminOrderModal.isOpen}
                    onClose={() => setSuperAdminOrderModal({ isOpen: false })}
                    order={activeOrder}
                    onSuccess={handleSuperAdminOrderSaved}
                />
            )}

            {/* FULLSCREEN PROOF PREVIEW MODAL */}
            <ProofPreviewModal
                isOpen={!!previewImage}
                onClose={() => setPreviewImage(null)}
                fileUrl={previewImage}
                title="Proof Preview"
            />
        </div>
    );
}