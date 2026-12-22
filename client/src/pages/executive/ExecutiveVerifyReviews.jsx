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
import { resolveInclusiveUnitPrice } from "../../utils/campaignConfig";
import {
    StarIcon,
    ClockIcon,
    SearchIcon,
    CheckIcon,
    ArrowUpRightIcon,
    AvatarInitial,
    XIcon,
    HistoryIcon,
} from "../../component/common/Icons";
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
    const [historyCompareItem, setHistoryCompareItem] = useState(null);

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
                    <div className="empty-state-icon"><ClockIcon size={20} /></div>
                    <h2 className="empty-state-title">Loading Review Verification Queue...</h2>
                    <p className="empty-state-text">Fetching verified deliveries awaiting live review verification.</p>
                </div>
            </div>
        );
    }

    return (
        <div className="table-page-container">
            <PipelineStepper role="executive" />

            {/* Clean Editorial Header */}
            <div className="table-page-header">
                <div className="table-header-info">
                    <span className="table-page-badge">Stage 7 · Review Verification</span>
                    <h1 className="table-page-title">Verify Reviews</h1>
                    <p className="table-page-subtitle">
                        Confirm the reviewer profile or live review link is active to complete units, or reject to request mediator resubmission.
                    </p>
                </div>
                <div className="table-header-actions">
                    <button
                        type="button"
                        className="nav-btn nav-btn-default"
                        onClick={() => navigate("/executive-verify-orders")}
                    >
                        Verify Deliveries
                    </button>
                    <button
                        type="button"
                        className="nav-btn nav-btn-primary"
                        onClick={() => navigate("/executive-completed-order")}
                    >
                        Completed Orders
                    </button>
                </div>
            </div>

            {/* Segmented KPI Bento Strip */}
            <div className="table-metrics-bar">
                <div className="metric-card">
                    <span className="metric-label">Awaiting Verification</span>
                    <span className="metric-value">{allReviewUnits.length}</span>
                </div>
                <div className="metric-card">
                    <span className="metric-label">Resubmitted (Old vs New)</span>
                    <span className="metric-value">{resubmittedCount}</span>
                </div>
                <div className="metric-card">
                    <span className="metric-label">Awaiting Resubmit</span>
                    <span className="metric-value" style={{ color: rejectedCount > 0 ? "#dc2626" : "#111827" }}>
                        {rejectedCount}
                    </span>
                </div>
                <div className="metric-card">
                    <span className="metric-label">Filtered Queue Value</span>
                    <span className="metric-value">₹{Math.round(totalPendingValue).toLocaleString("en-IN")}</span>
                </div>
            </div>

            {/* Dribbble #3 High-Density Unified DataGrid Container */}
            <div className="data-table-container" style={{ fontVariantNumeric: "tabular-nums" }}>
                {/* Integrated DataGrid Toolbar */}
                <div
                    style={{
                        padding: "12px 16px",
                        borderBottom: "1px solid #eaecf0",
                        background: "#ffffff",
                        display: "flex",
                        flexDirection: "column",
                        gap: "10px",
                    }}
                >
                    <div className="studio-tabs-bar" style={{ marginBottom: 0 }}>
                        {[
                            { key: "all", label: "All Queue", count: allReviewUnits.length },
                            { key: "pending", label: "Ready to Verify", count: Math.max(0, allReviewUnits.length - rejectedCount) },
                            { key: "resubmitted", label: "Resubmitted", count: resubmittedCount },
                            { key: "rejected", label: "Awaiting Resubmit", count: rejectedCount },
                        ].map((tab) => (
                            <button
                                key={tab.key}
                                type="button"
                                onClick={() => setReviewStateFilter(tab.key)}
                                className={`studio-tab-btn ${reviewStateFilter === tab.key ? "active" : ""}`}
                            >
                                <span>{tab.label}</span>
                                <span className="studio-tab-count">{tab.count}</span>
                            </button>
                        ))}
                    </div>

                    <div style={{ display: "flex", gap: "10px", flexWrap: "wrap", alignItems: "center" }}>
                        <div style={{ position: "relative", flex: "2 1 240px" }}>
                            <SearchIcon size={14} style={{ position: "absolute", left: "11px", top: "50%", transform: "translateY(-50%)", color: "#9ca3af" }} />
                            <input
                                type="text"
                                placeholder="Search order ID, product, reviewer, mediator, profile link..."
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                className="saas-input"
                                style={{ paddingLeft: "32px" }}
                            />
                        </div>

                        <select
                            value={selectedMediator}
                            onChange={(e) => setSelectedMediator(e.target.value)}
                            className="saas-select"
                            style={{ flex: "1 1 165px" }}
                        >
                            <option value="all">All Mediators ({mediatorList.length})</option>
                            {mediatorList.map((m) => (
                                <option key={m.id} value={m.id}>{m.name} ({m.code})</option>
                            ))}
                        </select>

                        <select
                            value={selectedBrand}
                            onChange={(e) => setSelectedBrand(e.target.value)}
                            className="saas-select"
                            style={{ flex: "1 1 150px" }}
                        >
                            <option value="all">All Brands ({brandList.length})</option>
                            {brandList.map((b) => (
                                <option key={b} value={b}>{b}</option>
                            ))}
                        </select>
                    </div>
                </div>

                {filteredUnits.length === 0 ? (
                    <div style={{ padding: "48px 24px", textAlign: "center" }}>
                        <div className="empty-state-icon"><StarIcon size={20} /></div>
                        <h2 className="empty-state-title">No Reviews Pending Verification</h2>
                        <p className="empty-state-text">
                            All verified deliveries either have their reviews approved or none match your active filters.
                        </p>
                    </div>
                ) : (
                    <div className="data-table-responsive" style={{ maxHeight: "72vh", overflowY: "auto" }}>
                        <table className="data-table" style={{ width: "100%", borderCollapse: "collapse", fontSize: "12.5px" }}>
                            <thead style={{ position: "sticky", top: 0, zIndex: 10 }}>
                                <tr>
                                    <th>Order ID &amp; Date</th>
                                    <th>Product &amp; Brand</th>
                                    <th>Mediator &amp; Reviewer</th>
                                    <th style={{ textAlign: "right" }}>Price</th>
                                    <th style={{ minWidth: "240px" }}>Profile / Live Review URL</th>
                                    <th>Proofs &amp; History</th>
                                    <th style={{ textAlign: "right" }}>Actions</th>
                                </tr>
                            </thead>
                            <tbody>
                                {filteredUnits.map(({ order, unit, unitNumber, totalUnitsInOrder, hasHistory, isRejected, isResubmitted }) => {
                                    const activeProfileUrl =
                                        editedUrls[unit._id] !== undefined
                                            ? editedUrls[unit._id]
                                            : (unit.liveReviewUrl || unit.reviewerProfileUrl || "");
                                    const clickableProfileHref = formatLink(activeProfileUrl);
                                    const clickableProductHref = formatLink(order.productLink);
                                    const historyList = Array.isArray(unit.reviewHistory) ? unit.reviewHistory : [];
                                    const displayPrice = resolveInclusiveUnitPrice(order) || unit.purchasePrice || order.price || 0;

                                    return (
                                        <tr
                                            key={unit._id}
                                            style={{
                                                background: isRejected ? "#fffafa" : "#ffffff",
                                            }}
                                        >
                                            <td style={{ whiteSpace: "nowrap" }}>
                                                <div style={{ fontWeight: 600, color: "#111827", fontFamily: "var(--mono)", fontSize: "12px" }}>
                                                    {unit.orderId || `#${order._id?.slice(-6)}`}
                                                </div>
                                                <div style={{ fontSize: "11px", color: "#6b7280", marginTop: "2px", display: "flex", alignItems: "center", gap: "6px" }}>
                                                    <span>Unit {unitNumber}/{totalUnitsInOrder} · {new Date(unit.reviewSubmittedAt || unit.submittedForVerificationAt || order.createdAt).toLocaleDateString("en-IN")}</span>
                                                    {isRejected && (
                                                        <span className="dot-pill" style={{ background: "#fff1f2", color: "#be123c", borderColor: "#fecdd3", padding: "0 6px", fontSize: "10px" }}>
                                                            Rejected
                                                        </span>
                                                    )}
                                                    {isResubmitted && (
                                                        <span className="dot-pill" style={{ background: "#eef2ff", color: "#3730a3", borderColor: "#c7d2fe", padding: "0 6px", fontSize: "10px" }}>
                                                            Resubmitted
                                                        </span>
                                                    )}
                                                </div>
                                            </td>

                                            <td style={{ maxWidth: "225px" }}>
                                                <div
                                                    style={{
                                                        fontWeight: 600,
                                                        color: "#111827",
                                                        overflow: "hidden",
                                                        textOverflow: "ellipsis",
                                                        whiteSpace: "nowrap",
                                                    }}
                                                    title={order.productName}
                                                >
                                                    {order.productName}
                                                </div>
                                                <div style={{ display: "flex", alignItems: "center", gap: "6px", marginTop: "3px" }}>
                                                    <span className="dot-pill" style={{ fontSize: "10.5px", padding: "1px 7px" }}>{order.brand}</span>
                                                    <span style={{ fontSize: "11px", color: "#6b7280" }}>{order.orderPlatform}</span>
                                                    {clickableProductHref && (
                                                        <a
                                                            href={clickableProductHref}
                                                            target="_blank"
                                                            rel="noreferrer"
                                                            style={{ fontSize: "11px", color: "#4338ca", fontWeight: 600, textDecoration: "none", display: "inline-flex", alignItems: "center", gap: "2px" }}
                                                        >
                                                            Listing <ArrowUpRightIcon size={11} />
                                                        </a>
                                                    )}
                                                </div>
                                            </td>

                                            <td style={{ whiteSpace: "nowrap" }}>
                                                <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                                                    <AvatarInitial name={unit.mediatorId?.name || "M"} size={26} />
                                                    <div>
                                                        <div style={{ fontWeight: 600, color: "#111827" }}>{unit.mediatorId?.name || "N/A"}</div>
                                                        <div style={{ fontSize: "11px", color: "#6b7280" }}>
                                                            <span style={{ fontFamily: "var(--mono)" }}>{unit.mediatorId?.mediatorCode || "—"}</span> · {unit.reviewerName || "N/A"}
                                                        </div>
                                                    </div>
                                                </div>
                                            </td>

                                            <td style={{ fontWeight: 700, color: "#111827", whiteSpace: "nowrap", textAlign: "right" }}>
                                                ₹{Number(displayPrice).toLocaleString("en-IN")}
                                            </td>

                                            <td>
                                                <div style={{ display: "flex", gap: "6px", alignItems: "center" }}>
                                                    <input
                                                        type="text"
                                                        className="saas-input"
                                                        value={activeProfileUrl}
                                                        onChange={(e) => setEditedUrls((prev) => ({ ...prev, [unit._id]: e.target.value }))}
                                                        placeholder="https://www.amazon.in/gp/profile/..."
                                                        style={{ flex: 1, fontSize: "11.5px", padding: "5px 8px", minWidth: "155px" }}
                                                    />
                                                    {clickableProfileHref ? (
                                                        <a
                                                            href={clickableProfileHref}
                                                            target="_blank"
                                                            rel="noreferrer"
                                                            className="table-btn table-btn-primary"
                                                            style={{ padding: "5px 9px", fontSize: "11px" }}
                                                        >
                                                            <span>Open</span>
                                                            <ArrowUpRightIcon size={11} />
                                                        </a>
                                                    ) : (
                                                        <span style={{ fontSize: "11px", color: "#dc2626", fontWeight: 600, whiteSpace: "nowrap" }}>Missing</span>
                                                    )}
                                                </div>
                                            </td>

                                            <td>
                                                <div style={{ display: "flex", alignItems: "center", gap: "6px", flexWrap: "wrap" }}>
                                                    {unit.postDeliveryDetails?.productReviewScreenshot && (
                                                        <button
                                                            type="button"
                                                            onClick={() => setPreviewProof({ url: unit.postDeliveryDetails.productReviewScreenshot, title: `${order.productName} · Review Proof` })}
                                                            className="table-btn table-btn-outline"
                                                            style={{ padding: "3px 8px", fontSize: "11px" }}
                                                        >
                                                            <ProofThumbnail url={unit.postDeliveryDetails.productReviewScreenshot} size={18} />
                                                            <span>Proof</span>
                                                        </button>
                                                    )}
                                                    {(hasHistory || isRejected) && (
                                                        <button
                                                            type="button"
                                                            onClick={() => setHistoryCompareItem({ order, unit, historyList, clickableProfileHref, isRejected })}
                                                            className="table-btn"
                                                            style={{
                                                                padding: "4px 8px",
                                                                border: "1px solid #fde68a",
                                                                background: "#fffbeb",
                                                                color: "#92400e",
                                                                fontSize: "11px",
                                                            }}
                                                        >
                                                            <HistoryIcon size={11} />
                                                            <span>Old vs New ({historyList.length})</span>
                                                        </button>
                                                    )}
                                                </div>
                                            </td>

                                            <td style={{ textAlign: "right", whiteSpace: "nowrap" }}>
                                                <div style={{ display: "inline-flex", gap: "6px" }}>
                                                    <button
                                                        type="button"
                                                        disabled={verifyingUnitId === unit._id}
                                                        onClick={() => handleApproveReview(order._id, unit)}
                                                        className="table-btn table-btn-primary"
                                                        style={{ background: "#059669", borderColor: "#059669", padding: "5px 10px" }}
                                                    >
                                                        <CheckIcon size={12} />
                                                        <span>{verifyingUnitId === unit._id ? "..." : "Live"}</span>
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => openRejectModal(order, unit)}
                                                        className="table-btn table-btn-danger"
                                                        style={{ padding: "5px 9px" }}
                                                    >
                                                        Reject
                                                    </button>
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

            {/* Old vs New Side-by-Side Comparison Modal */}
            {historyCompareItem && (
                <div className="image-modal-overlay" onClick={() => setHistoryCompareItem(null)}>
                    <div
                        className="image-modal-content"
                        onClick={(e) => e.stopPropagation()}
                        style={{ maxWidth: "720px", width: "94vw", padding: "22px", borderRadius: "12px", background: "#fff", maxHeight: "88vh", overflowY: "auto", alignItems: "stretch" }}
                    >
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "14px" }}>
                            <div>
                                <span style={{ fontSize: "11px", fontWeight: 700, color: "#92400e", textTransform: "uppercase", letterSpacing: "0.05em" }}>Review Revision Audit</span>
                                <h3 style={{ margin: "2px 0 0", fontSize: "16.5px", fontWeight: 700, color: "#111827" }}>
                                    Old vs New Review — {historyCompareItem.order.productName}
                                </h3>
                            </div>
                            <button type="button" onClick={() => setHistoryCompareItem(null)} style={{ border: "1px solid #e5e7eb", background: "#fff", width: "28px", height: "28px", borderRadius: "6px", display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer", color: "#6b7280" }}>
                                <XIcon size={14} />
                            </button>
                        </div>

                        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(270px, 1fr))", gap: "12px" }}>
                            {historyCompareItem.historyList.map((hist, hIdx) => {
                                const oldHref = formatLink(hist.liveReviewUrl || hist.reviewerProfileUrl);
                                return (
                                    <div key={hist._id || hIdx} style={{ background: "#fff1f2", border: "1px solid #fecdd3", borderRadius: "9px", padding: "12px" }}>
                                        <div style={{ fontSize: "11px", fontWeight: 700, color: "#be123c", textTransform: "uppercase", marginBottom: "6px" }}>
                                            Old Review #{hIdx + 1} (Rejected)
                                        </div>
                                        {hist.rejectionReason && (
                                            <div style={{ fontSize: "12px", color: "#881337", marginBottom: "8px" }}>
                                                <b>Reason:</b> {hist.rejectionReason}
                                            </div>
                                        )}
                                        <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
                                            {hist.productReviewScreenshot && (
                                                <button type="button" onClick={() => setPreviewProof({ url: hist.productReviewScreenshot, title: `Old Review #${hIdx + 1}` })} className="table-btn table-btn-danger" style={{ background: "#fff", fontSize: "11px" }}>
                                                    <ProofThumbnail url={hist.productReviewScreenshot} size={22} />
                                                    <span>View Old SS</span>
                                                </button>
                                            )}
                                            {oldHref && (
                                                <a href={oldHref} target="_blank" rel="noreferrer" style={{ fontSize: "12px", color: "#be123c", fontWeight: 600, display: "inline-flex", alignItems: "center", gap: "3px" }}>
                                                    Old Link <ArrowUpRightIcon size={12} />
                                                </a>
                                            )}
                                        </div>
                                    </div>
                                );
                            })}

                            <div style={{ background: historyCompareItem.isRejected ? "#f9fafb" : "#ecfdf5", border: `1px solid ${historyCompareItem.isRejected ? "#e5e7eb" : "#a7f3d0"}`, borderRadius: "9px", padding: "12px" }}>
                                <div style={{ fontSize: "11px", fontWeight: 700, color: historyCompareItem.isRejected ? "#4b5563" : "#065f46", textTransform: "uppercase", marginBottom: "6px" }}>
                                    {historyCompareItem.isRejected ? "Awaiting New Review Resubmit" : "Current Submission"}
                                </div>
                                <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
                                    {historyCompareItem.unit.postDeliveryDetails?.productReviewScreenshot && (
                                        <button type="button" onClick={() => setPreviewProof({ url: historyCompareItem.unit.postDeliveryDetails.productReviewScreenshot, title: "Current Resubmitted Review" })} className="table-btn table-btn-success" style={{ background: "#fff", fontSize: "11px" }}>
                                            <ProofThumbnail url={historyCompareItem.unit.postDeliveryDetails.productReviewScreenshot} size={22} />
                                            <span>View New SS</span>
                                        </button>
                                    )}
                                    {historyCompareItem.clickableProfileHref && (
                                        <a href={historyCompareItem.clickableProfileHref} target="_blank" rel="noreferrer" style={{ fontSize: "12px", color: "#065f46", fontWeight: 600, display: "inline-flex", alignItems: "center", gap: "3px" }}>
                                            New Profile / Review Link <ArrowUpRightIcon size={12} />
                                        </a>
                                    )}
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* Reject Review Modal */}
            {rejectModal.isOpen && (
                <div className="image-modal-overlay" onClick={() => setRejectModal((p) => ({ ...p, isOpen: false }))}>
                    <div
                        className="image-modal-content"
                        onClick={(e) => e.stopPropagation()}
                        style={{ maxWidth: "460px", width: "92vw", padding: "22px", borderRadius: "12px", background: "#fff", alignItems: "stretch" }}
                    >
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "6px" }}>
                            <h3 style={{ margin: 0, fontSize: "16.5px", fontWeight: 700, color: "#111827" }}>
                                Reject Review &amp; Request Resubmit
                            </h3>
                            <button type="button" onClick={() => setRejectModal((p) => ({ ...p, isOpen: false }))} style={{ border: "1px solid #e5e7eb", background: "#fff", borderRadius: "6px", width: "26px", height: "26px", display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer", color: "#6b7280" }}>
                                <XIcon size={13} />
                            </button>
                        </div>
                        <p style={{ margin: "0 0 14px", fontSize: "12.5px", color: "#6b7280" }}>
                            Product: <b style={{ color: "#111827" }}>{rejectModal.productName}</b> ({rejectModal.reviewerName})<br />
                            The current review stays archived in history so both old and new versions remain visible.
                        </p>

                        <form onSubmit={handleRejectReviewSubmit}>
                            <label style={{ display: "block", fontSize: "12px", fontWeight: 600, color: "#374151", marginBottom: "5px" }}>
                                Rejection Reason / Instructions *
                            </label>
                            <textarea
                                rows={3}
                                required
                                className="saas-input"
                                placeholder="e.g. Review not visible on profile link, please repost or attach live review link"
                                value={rejectModal.reason}
                                onChange={(e) => setRejectModal((p) => ({ ...p, reason: e.target.value }))}
                                style={{ width: "100%", marginBottom: "14px" }}
                            />
                            <div style={{ display: "flex", justifyContent: "flex-end", gap: "8px" }}>
                                <button type="button" className="table-btn table-btn-outline" onClick={() => setRejectModal((p) => ({ ...p, isOpen: false }))}>
                                    Cancel
                                </button>
                                <button type="submit" disabled={rejectModal.isSubmitting} className="table-btn" style={{ background: "#dc2626", color: "#fff", border: "none" }}>
                                    {rejectModal.isSubmitting ? "Sending..." : "Reject & Ask Resubmit"}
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
