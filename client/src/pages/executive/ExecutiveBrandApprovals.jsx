import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import {
    fetchExecutiveBrandApprovals,
    verifyExecutiveBrandOrder,
    rejectExecutiveBrandOrder,
    fetchAllMediators,
} from "../../services/executive/order";
import AssignMediatorModal from "../../component/executive/AssignMediatorModal";
import ProofPreviewModal from "../../component/common/ProofPreviewModal";
import "../../styles/ordersTable.css";

export default function ExecutiveBrandApprovals() {
    const navigate = useNavigate();
    const [orders, setOrders] = useState([]);
    const [mediators, setMediators] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [filterTab, setFilterTab] = useState("pending_verification"); // "pending_verification" | "approved" | "rejected" | "all"
    const [processingId, setProcessingId] = useState(null);
    const [feeOverrides, setFeeOverrides] = useState({});
    const [rejectingOrder, setRejectingOrder] = useState(null);
    const [rejectionReason, setRejectionReason] = useState("");
    const [allocateOrder, setAllocateOrder] = useState(null);
    const [previewProof, setPreviewProof] = useState(null);

    const user = JSON.parse(localStorage.getItem("user") || "{}");
    const isVerifier = Boolean(
        user?.isVerifierExecutive ||
        user?.teamCode === "Am11" ||
        /^Anuj Kashyap$/i.test(user?.name || "") ||
        user?.isSuperAdmin ||
        user?.role === "admin"
    );

    const loadData = async () => {
        try {
            setLoading(true);
            setError("");
            const [approvalsRes, medRes] = await Promise.all([
                fetchExecutiveBrandApprovals(),
                fetchAllMediators(),
            ]);
            setOrders(approvalsRes.data?.orders || []);
            setMediators(medRes.data?.mediators || []);
        } catch (err) {
            console.error("Failed to load brand approvals:", err);
            setError(err.response?.data?.message || "Failed to load brand approvals queue.");
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        loadData();
    }, []);

    const handleFeeFieldChange = (orderId, field, value) => {
        setFeeOverrides((prev) => ({
            ...prev,
            [orderId]: {
                ...(prev[orderId] || {}),
                [field]: value,
            },
        }));
    };

    const handleVerifyAndApprove = async (order) => {
        const override = feeOverrides[order._id] || {};
        const pb = order.paymentBreakdown || {};
        const platformFeePerUnit =
            override.platformFeePerUnit !== undefined ? override.platformFeePerUnit : pb.platformFeePerUnit;
        const additionalFee =
            override.additionalFee !== undefined ? override.additionalFee : pb.additionalFee;
        const paidAmount =
            override.paidAmount !== undefined ? override.paidAmount : pb.paidAmount;

        if (
            !window.confirm(
                `Verify and approve "${order.productName}" (${order.quantity} units) from ${order.brand}?\n\nOnce approved, these ${order.quantity} units enter your Unassigned queue for mediator assignment or transfer to other executives.`
            )
        ) {
            return;
        }

        try {
            setProcessingId(order._id);
            const res = await verifyExecutiveBrandOrder(order._id, {
                platformFeePerUnit,
                additionalFee,
                paidAmount,
            });
            if (res.data?.success) {
                await loadData();
            }
        } catch (err) {
            console.error("Verify failed:", err);
            alert(err.response?.data?.message || "Failed to verify brand batch.");
        } finally {
            setProcessingId(null);
        }
    };

    const handleConfirmReject = async () => {
        if (!rejectingOrder) return;
        try {
            setProcessingId(rejectingOrder._id);
            const res = await rejectExecutiveBrandOrder(
                rejectingOrder._id,
                rejectionReason.trim() || "Payment breakdown or batch details incomplete. Please revise & resubmit."
            );
            if (res.data?.success) {
                setRejectingOrder(null);
                setRejectionReason("");
                await loadData();
            }
        } catch (err) {
            console.error("Reject failed:", err);
            alert(err.response?.data?.message || "Failed to reject brand batch.");
        } finally {
            setProcessingId(null);
        }
    };

    const pendingCount = orders.filter((o) => o.approvalStatus === "pending_verification").length;
    const paymentPendingCount = orders.filter((o) => o.approvalStatus === "payment_pending").length;
    const approvedCount = orders.filter((o) => o.approvalStatus === "approved").length;
    const rejectedCount = orders.filter((o) => o.approvalStatus === "rejected").length;

    const displayedOrders = orders.filter((o) => {
        if (filterTab === "all") return true;
        return o.approvalStatus === filterTab;
    });

    if (!isVerifier) {
        return (
            <div className="table-page-container">
                <div className="empty-state-card">
                    <div className="empty-state-icon">🛡️</div>
                    <h2 className="empty-state-title">Restricted to Anuj Kashyap (Am11)</h2>
                    <p className="empty-state-text">
                        Only the Lead Verifier Executive (Anuj Kashyap • Team Am11) can verify incoming Brand order batches before allocation.
                    </p>
                    <button
                        type="button"
                        className="nav-btn nav-btn-primary"
                        onClick={() => navigate("/dashboard-executive")}
                    >
                        ← Back to Executive Dashboard
                    </button>
                </div>
            </div>
        );
    }

    return (
        <div className="table-page-container">
            {/* Header */}
            <div className="table-page-header">
                <div className="table-header-info">
                    <span className="table-page-badge">Lead Verifier • Team {user.teamCode || "Am11"}</span>
                    <h1 className="table-page-title">🛡️ Brand Order Batch Approvals</h1>
                    <p className="table-page-subtitle">
                        Verify payment breakdown, initial rating, and season before allocating to mediators or transferring quantities to other executives.
                    </p>
                </div>
                <div className="table-header-actions">
                    <button
                        type="button"
                        className="nav-btn nav-btn-default"
                        onClick={() => navigate("/executive-pending-order")}
                    >
                        📦 Unassigned Pool →
                    </button>
                    <button
                        type="button"
                        className="nav-btn nav-btn-primary"
                        onClick={loadData}
                    >
                        ↻ Refresh
                    </button>
                </div>
            </div>

            {error && (
                <div style={{ background: "#fef2f2", border: "1px solid #fecaca", color: "#b91c1c", padding: "12px 16px", borderRadius: "10px", marginBottom: "16px", fontWeight: "700" }}>
                    {error}
                </div>
            )}

            {/* Tabs */}
            <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", marginBottom: "18px" }}>
                {[
                    { key: "pending_verification", label: `⏳ Pending Your Verification (${pendingCount})` },
                    { key: "payment_pending", label: `💳 Brand Payment Pending (${paymentPendingCount})` },
                    { key: "approved", label: `✅ Approved (${approvedCount})` },
                    { key: "rejected", label: `❌ Rejected (${rejectedCount})` },
                    { key: "all", label: `All Brand Batches (${orders.length})` },
                ].map((t) => (
                    <button
                        key={t.key}
                        type="button"
                        onClick={() => setFilterTab(t.key)}
                        style={{
                            padding: "8px 14px",
                            borderRadius: "999px",
                            border: filterTab === t.key ? "1px solid #2563eb" : "1px solid #cbd5e1",
                            background: filterTab === t.key ? "#eff6ff" : "#ffffff",
                            color: filterTab === t.key ? "#1d4ed8" : "#475569",
                            fontSize: "13px",
                            fontWeight: "700",
                            cursor: "pointer",
                        }}
                    >
                        {t.label}
                    </button>
                ))}
            </div>

            {loading ? (
                <div style={{ textAlign: "center", padding: "50px 0", color: "#64748b", fontWeight: "700" }}>
                    Loading brand approval batches...
                </div>
            ) : displayedOrders.length === 0 ? (
                <div className="empty-state-card">
                    <div className="empty-state-icon">✅</div>
                    <h3 className="empty-state-title">No Batches in This View</h3>
                    <p className="empty-state-text">
                        All brand-submitted order batches in this filter have been processed.
                    </p>
                </div>
            ) : (
                <div style={{ display: "grid", gap: "16px" }}>
                    {displayedOrders.map((ord) => {
                        const pb = ord.paymentBreakdown || {};
                        const override = feeOverrides[ord._id] || {};
                        const qty = ord.quantity || (ord.orderUnits || []).length || 1;
                        const unitPrice = Number(ord.price) || pb.unitPrice || 0;
                        const feePerUnit = override.platformFeePerUnit !== undefined ? Number(override.platformFeePerUnit) || 0 : (pb.platformFeePerUnit || 0);
                        const addFee = override.additionalFee !== undefined ? Number(override.additionalFee) || 0 : (pb.additionalFee || 0);
                        const subtotal = Math.round(unitPrice * qty);
                        const feeTotal = Math.round(feePerUnit * qty);
                        const totalPayable = subtotal + feeTotal + addFee;
                        const paidAmount = override.paidAmount !== undefined ? Number(override.paidAmount) || 0 : (pb.paidAmount || 0);
                        const unassignedCount = (ord.orderUnits || []).filter((u) => u.status === "unassigned" && (!u.assignedExecutiveId || u.assignedExecutiveId.toString() === user.id)).length;
                        const isPending = ord.approvalStatus === "pending_verification";
                        const isApproved = ord.approvalStatus === "approved";

                        return (
                            <div
                                key={ord._id}
                                style={{
                                    background: "#ffffff",
                                    borderRadius: "14px",
                                    border: isPending ? "1.5px solid #f59e0b" : "1px solid #e2e8f0",
                                    padding: "18px 20px",
                                    boxShadow: "0 4px 12px rgba(15, 23, 42, 0.04)",
                                }}
                            >
                                {/* Top Summary */}
                                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "12px", flexWrap: "wrap", marginBottom: "14px" }}>
                                    <div>
                                        <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap", marginBottom: "4px" }}>
                                            <span style={{ background: "#f1f5f9", color: "#0f172a", padding: "3px 9px", borderRadius: "6px", fontWeight: "800", fontSize: "12px" }}>
                                                🏢 {ord.brand}
                                            </span>
                                            <span style={{ background: "#eff6ff", color: "#1d4ed8", padding: "3px 9px", borderRadius: "6px", fontWeight: "700", fontSize: "12px" }}>
                                                {ord.orderPlatform}
                                            </span>
                                            {ord.initialRating !== null && ord.initialRating !== undefined && (
                                                <span style={{ background: "#fef3c7", color: "#92400e", padding: "3px 9px", borderRadius: "6px", fontWeight: "800", fontSize: "12px" }}>
                                                    ⭐ Initial Rating: {Number(ord.initialRating).toFixed(1)} / 5
                                                </span>
                                            )}
                                            <span style={{ background: "#f5f3ff", color: "#6d28d9", padding: "3px 9px", borderRadius: "6px", fontWeight: "700", fontSize: "12px" }}>
                                                🏷️ Season: {ord.season || "General"}
                                            </span>
                                            <span
                                                style={{
                                                    padding: "3px 9px",
                                                    borderRadius: "6px",
                                                    fontWeight: "700",
                                                    fontSize: "11.5px",
                                                    background: (ord.brandCampaignStatus || "active") === "active" ? "#ecfdf5" : "#e2e8f0",
                                                    color: (ord.brandCampaignStatus || "active") === "active" ? "#065f46" : "#475569",
                                                }}
                                            >
                                                {(ord.brandCampaignStatus || "active") === "active" ? "🟢 Campaign Active" : "⚫ Campaign Inactive"}
                                            </span>
                                        </div>

                                        <h3 style={{ margin: "4px 0", fontSize: "16px", fontWeight: "800", color: "#0f172a" }}>
                                            {ord.productName}
                                        </h3>
                                        <div style={{ fontSize: "12.5px", color: "#475569", display: "flex", gap: "12px", flexWrap: "wrap" }}>
                                            <span>Quantity: <b>{qty} units</b></span>
                                            <span>Unit Price: <b>₹{unitPrice.toLocaleString("en-IN")}</b></span>
                                            <span>Submitted: <b>{new Date(ord.createdAt).toLocaleString("en-IN")}</b></span>
                                            {ord.productLink && (
                                                <a href={ord.productLink} target="_blank" rel="noreferrer" style={{ color: "#2563eb", fontWeight: "700" }}>
                                                    Open Product Listing ↗
                                                </a>
                                            )}
                                        </div>
                                    </div>

                                    <div>
                                        {ord.approvalStatus === "payment_pending" ? (
                                            <span style={{ background: "#fffbeb", color: "#b45309", border: "1px solid #fcd34d", padding: "5px 12px", borderRadius: "999px", fontSize: "12px", fontWeight: "800" }}>
                                                💳 Awaiting Brand Payment
                                            </span>
                                        ) : isPending ? (
                                            <span style={{ background: "#fef3c7", color: "#92400e", border: "1px solid #fde68a", padding: "5px 12px", borderRadius: "999px", fontSize: "12px", fontWeight: "800" }}>
                                                ⏳ Pending Your Verification
                                            </span>
                                        ) : isApproved ? (
                                            <span style={{ background: "#ecfdf5", color: "#065f46", border: "1px solid #a7f3d0", padding: "5px 12px", borderRadius: "999px", fontSize: "12px", fontWeight: "800" }}>
                                                ✅ Verified & Approved
                                            </span>
                                        ) : (
                                            <span style={{ background: "#fef2f2", color: "#b91c1c", border: "1px solid #fecaca", padding: "5px 12px", borderRadius: "999px", fontSize: "12px", fontWeight: "800" }}>
                                                ❌ Rejected
                                            </span>
                                        )}
                                    </div>
                                </div>

                                {/* Payment Details Breakdown Panel */}
                                <div
                                    style={{
                                        background: "#f8fafc",
                                        border: "1px solid #e2e8f0",
                                        borderRadius: "10px",
                                        padding: "12px 14px",
                                        marginBottom: "14px",
                                    }}
                                >
                                    <div style={{ fontSize: "12.5px", fontWeight: "800", color: "#1e293b", marginBottom: "8px" }}>
                                        💳 Payment Details Breakdown ({ord.orderPlatform})
                                    </div>
                                    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: "10px", fontSize: "12.5px", alignItems: "end" }}>
                                        <div>
                                            <span style={{ color: "#64748b", fontSize: "11px", display: "block" }}>Product Subtotal</span>
                                            <b>₹{subtotal.toLocaleString("en-IN")}</b>
                                        </div>
                                        <div>
                                            <label style={{ color: "#64748b", fontSize: "11px", display: "block", marginBottom: "2px" }}>
                                                Platform Fee / Unit (₹)
                                            </label>
                                            {isPending ? (
                                                <input
                                                    type="number"
                                                    min="0"
                                                    value={feePerUnit}
                                                    onChange={(e) => handleFeeFieldChange(ord._id, "platformFeePerUnit", e.target.value)}
                                                    style={{ width: "100%", padding: "5px 8px", borderRadius: "6px", border: "1px solid #cbd5e1", fontSize: "12.5px" }}
                                                />
                                            ) : (
                                                <b>₹{feePerUnit} (Total: ₹{feeTotal.toLocaleString("en-IN")})</b>
                                            )}
                                        </div>
                                        <div>
                                            <label style={{ color: "#64748b", fontSize: "11px", display: "block", marginBottom: "2px" }}>
                                                Additional Fee (₹)
                                            </label>
                                            {isPending ? (
                                                <input
                                                    type="number"
                                                    min="0"
                                                    value={addFee}
                                                    onChange={(e) => handleFeeFieldChange(ord._id, "additionalFee", e.target.value)}
                                                    style={{ width: "100%", padding: "5px 8px", borderRadius: "6px", border: "1px solid #cbd5e1", fontSize: "12.5px" }}
                                                />
                                            ) : (
                                                <b>₹{addFee.toLocaleString("en-IN")}</b>
                                            )}
                                        </div>
                                        <div>
                                            <span style={{ color: "#64748b", fontSize: "11px", display: "block" }}>Total Payable</span>
                                            <b style={{ color: "#0f172a", fontSize: "14px" }}>₹{totalPayable.toLocaleString("en-IN")}</b>
                                        </div>
                                        <div>
                                            <label style={{ color: "#64748b", fontSize: "11px", display: "block", marginBottom: "2px" }}>
                                                Paid by Brand (₹)
                                            </label>
                                            {isPending ? (
                                                <input
                                                    type="number"
                                                    min="0"
                                                    value={paidAmount}
                                                    onChange={(e) => handleFeeFieldChange(ord._id, "paidAmount", e.target.value)}
                                                    style={{ width: "100%", padding: "5px 8px", borderRadius: "6px", border: "1px solid #cbd5e1", fontSize: "12.5px" }}
                                                />
                                            ) : (
                                                <b style={{ color: "#059669" }}>₹{paidAmount.toLocaleString("en-IN")}</b>
                                            )}
                                        </div>
                                        <div>
                                            <span style={{ color: "#64748b", fontSize: "11px", display: "block" }}>Mode & UTR</span>
                                            <b>{pb.paymentMode || "Pay Later"}</b>
                                            {pb.transactionId && <div style={{ fontSize: "11px", fontFamily: "monospace" }}>{pb.transactionId}</div>}
                                        </div>
                                        {pb.paymentScreenshot && (
                                            <div>
                                                <button
                                                    type="button"
                                                    onClick={() => setPreviewProof({ url: pb.paymentScreenshot, title: `${ord.brand} Payment Proof` })}
                                                    style={{
                                                        padding: "6px 10px",
                                                        borderRadius: "7px",
                                                        background: "#eff6ff",
                                                        border: "1px solid #bfdbfe",
                                                        color: "#2563eb",
                                                        fontSize: "12px",
                                                        fontWeight: "700",
                                                        cursor: "pointer",
                                                    }}
                                                >
                                                    🧾 Preview Payment SS
                                                </button>
                                            </div>
                                        )}
                                    </div>
                                    {pb.paymentNotes && (
                                        <div style={{ marginTop: "8px", fontSize: "12px", color: "#475569" }}>
                                            <b>Brand Note:</b> {pb.paymentNotes}
                                        </div>
                                    )}
                                </div>

                                {ord.rejectionReason && ord.approvalStatus === "rejected" && (
                                    <div style={{ background: "#fff1f2", border: "1px solid #fecdd3", color: "#be123c", padding: "8px 12px", borderRadius: "8px", fontSize: "12.5px", marginBottom: "12px" }}>
                                        <b>Rejection Reason:</b> {ord.rejectionReason}
                                    </div>
                                )}

                                {/* Actions */}
                                <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", flexWrap: "wrap" }}>
                                    {isPending && (
                                        <>
                                            <button
                                                type="button"
                                                disabled={processingId === ord._id}
                                                onClick={() => {
                                                    setRejectingOrder(ord);
                                                    setRejectionReason("");
                                                }}
                                                className="table-btn table-btn-danger"
                                            >
                                                ✕ Reject Batch
                                            </button>
                                            <button
                                                type="button"
                                                disabled={processingId === ord._id}
                                                onClick={() => handleVerifyAndApprove(ord)}
                                                className="table-btn table-btn-primary"
                                                style={{ background: "#059669", borderColor: "#059669" }}
                                            >
                                                {processingId === ord._id ? "Verifying..." : "✅ Verify & Approve Batch"}
                                            </button>
                                        </>
                                    )}
                                    {isApproved && (
                                        <>
                                            <button
                                                type="button"
                                                onClick={() => navigate(`/order/${ord._id}`)}
                                                className="table-btn table-btn-outline"
                                            >
                                                View Batch Details
                                            </button>
                                            <button
                                                type="button"
                                                disabled={unassignedCount <= 0}
                                                onClick={() =>
                                                    setAllocateOrder({
                                                        ...ord,
                                                        summary: {
                                                            ...(ord.summary || {}),
                                                            unassigned: unassignedCount,
                                                        },
                                                    })
                                                }
                                                className="table-btn table-btn-primary"
                                            >
                                                🤝 Transfer / Assign ({unassignedCount} Left)
                                            </button>
                                        </>
                                    )}
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}

            {/* Reject Reason Modal */}
            {rejectingOrder && (
                <div
                    style={{
                        position: "fixed",
                        inset: 0,
                        background: "rgba(15, 23, 42, 0.55)",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        zIndex: 1200,
                        padding: "16px",
                    }}
                    onClick={() => setRejectingOrder(null)}
                >
                    <div
                        style={{
                            background: "#fff",
                            borderRadius: "14px",
                            padding: "20px",
                            width: "100%",
                            maxWidth: "460px",
                        }}
                        onClick={(e) => e.stopPropagation()}
                    >
                        <h3 style={{ margin: "0 0 8px", fontSize: "17px", fontWeight: "800" }}>
                            Reject Brand Order Batch
                        </h3>
                        <p style={{ fontSize: "13px", color: "#64748b", margin: "0 0 12px" }}>
                            Provide feedback for <b>{rejectingOrder.brand}</b> so they can fix and resubmit "{rejectingOrder.productName}".
                        </p>
                        <textarea
                            rows={3}
                            value={rejectionReason}
                            onChange={(e) => setRejectionReason(e.target.value)}
                            placeholder="e.g. Incorrect platform fee or missing payment screenshot..."
                            style={{ width: "100%", padding: "10px", borderRadius: "8px", border: "1px solid #cbd5e1", fontSize: "13px", marginBottom: "14px" }}
                        />
                        <div style={{ display: "flex", justifyContent: "flex-end", gap: "8px" }}>
                            <button type="button" onClick={() => setRejectingOrder(null)} className="table-btn table-btn-outline">
                                Cancel
                            </button>
                            <button
                                type="button"
                                onClick={handleConfirmReject}
                                disabled={processingId === rejectingOrder._id}
                                className="table-btn table-btn-danger"
                            >
                                Confirm Reject
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Allocate / Transfer Modal directly after approval */}
            {allocateOrder && (
                <AssignMediatorModal
                    order={allocateOrder}
                    mediators={mediators}
                    onClose={() => setAllocateOrder(null)}
                    onSuccess={() => loadData()}
                />
            )}

            {/* Payment Proof Lightbox */}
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
