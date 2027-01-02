import { useEffect, useMemo, useState } from "react";
import {
    FetchAllPendingVerificationOrders,
    resubmitMediatorUnitReview,
} from "../../services/mediator/orders";
import { useNavigate } from "react-router-dom";
import PipelineStepper from "../../component/layout/PipelineStepper";
import ProofThumbnail from "../../component/common/ProofThumbnail";
import ProofPreviewModal from "../../component/common/ProofPreviewModal";
import { resolveInclusiveUnitPrice } from "../../utils/campaignConfig";
import { compactProductName } from "../../utils/formatters";
import {
    ShieldCheckIcon,
    ClockIcon,
    AlertTriangleIcon,
    RefreshIcon,
    ArrowUpRightIcon,
    ImageIcon,
    LinkIcon,
    AvatarInitial,
    SearchIcon,
    XIcon,
} from "../../component/common/Icons";
import "../../styles/ordersTable.css";

export default function MediatorPendingVerification() {
    const navigate = useNavigate();
    const [orders, setOrders] = useState([]);
    const [loading, setLoading] = useState(true);
    const [selectedProof, setSelectedProof] = useState(null);
    const [activeTab, setActiveTab] = useState("all"); // "all" | "delivery" | "review" | "rejected_review"
    const [searchQuery, setSearchQuery] = useState("");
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

    useEffect(() => {
        const timer = setTimeout(() => {
            void loadPendingVerificationOrders();
        }, 0);
        return () => clearTimeout(timer);
    }, []);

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
            setResubmitModal((p) => ({
                ...p,
                error: "Please attach a new review screenshot or update the profile/live review link.",
            }));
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
            setToastMsg("Updated review submitted! Both previous and updated reviews are queued for Executive check.");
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

    const allUnits = useMemo(() => {
        const list = [];
        orders.forEach((order) => {
            (order.orderUnits || []).forEach((u, idx) => {
                if (["pending_verification", "pending_review_verification"].includes(u.status)) {
                    list.push({ order, unit: u, idx });
                }
            });
        });
        return list;
    }, [orders]);

    const deliveryUnits = useMemo(
        () => allUnits.filter((x) => x.unit.status === "pending_verification"),
        [allUnits]
    );
    const reviewUnits = useMemo(
        () => allUnits.filter((x) => x.unit.status === "pending_review_verification"),
        [allUnits]
    );
    const rejectedReviewUnits = useMemo(
        () => reviewUnits.filter((x) => x.unit.reviewStatus === "rejected" || Boolean(x.unit.reviewRejectionReason)),
        [reviewUnits]
    );

    const visibleUnits = useMemo(() => {
        const q = searchQuery.toLowerCase().trim();
        return allUnits.filter(({ order, unit }) => {
            if (activeTab === "delivery" && unit.status !== "pending_verification") return false;
            if (activeTab === "review" && unit.status !== "pending_review_verification") return false;
            if (
                activeTab === "rejected_review" &&
                !(unit.status === "pending_review_verification" && (unit.reviewStatus === "rejected" || Boolean(unit.reviewRejectionReason)))
            ) {
                return false;
            }
            if (!q) return true;
            return (
                (order.productName || "").toLowerCase().includes(q) ||
                (order.brand || "").toLowerCase().includes(q) ||
                (unit.orderId || order._id || "").toLowerCase().includes(q) ||
                (unit.reviewerName || "").toLowerCase().includes(q) ||
                (unit.reviewRejectionReason || "").toLowerCase().includes(q)
            );
        });
    }, [allUnits, activeTab, searchQuery]);

    const totalValue = useMemo(
        () => allUnits.reduce((acc, x) => acc + (parseFloat(x.unit.purchasePrice ?? x.order.price) || 0), 0),
        [allUnits]
    );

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

    return (
        <div className="table-page-container">
            <PipelineStepper role="mediator" />

            {/* Header */}
            <div className="table-page-header">
                <div className="table-header-info">
                    <span className="table-page-badge">Stage 4 · Verification</span>
                    <h1 className="table-page-title">Pending Delivery &amp; Review Verification</h1>
                    <p className="table-page-subtitle">
                        Track proofs awaiting Executive approval and resubmit rejected reviews.
                    </p>
                </div>
                <div className="table-header-actions">
                    <button
                        type="button"
                        onClick={loadPendingVerificationOrders}
                        className="nav-btn nav-btn-default"
                    >
                        <RefreshIcon size={13} /> Refresh
                    </button>
                    <button
                        type="button"
                        onClick={() => navigate("/mediator-completed-orders")}
                        className="nav-btn nav-btn-default"
                    >
                        Completed
                    </button>
                    <button
                        type="button"
                        onClick={() => navigate("/mediator-settled-orders")}
                        className="nav-btn nav-btn-primary"
                    >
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
                        borderRadius: "10px",
                        padding: "10px 14px",
                        marginBottom: "14px",
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        flexWrap: "wrap",
                        gap: "10px",
                    }}
                >
                    <div style={{ color: "#9f1239", fontSize: "12.5px", fontWeight: 600, display: "flex", alignItems: "center", gap: "8px" }}>
                        <AlertTriangleIcon size={15} style={{ flexShrink: 0 }} />
                        <span><b>{rejectedReviewUnits.length} Review(s) Rejected</b> — update &amp; resubmit proof or link.</span>
                    </div>
                    <button
                        type="button"
                        onClick={() => setActiveTab("rejected_review")}
                        className="table-btn table-btn-danger"
                        style={{ padding: "5px 10px", fontSize: "11.5px", whiteSpace: "nowrap" }}
                    >
                        View Resubmit ({rejectedReviewUnits.length})
                    </button>
                </div>
            )}

            {/* Compact 2x2 Mobile / 4-col Desktop Metrics Strip */}
            <div className="table-metrics-bar">
                <div className="metric-card">
                    <span className="metric-label">Delivery Queue</span>
                    <span className="metric-value metric-value-primary">{deliveryUnits.length}</span>
                </div>
                <div className="metric-card">
                    <span className="metric-label">Review Check</span>
                    <span className="metric-value">{reviewUnits.length}</span>
                </div>
                <div className="metric-card">
                    <span className="metric-label">Need Resubmit</span>
                    <span className="metric-value" style={{ color: rejectedReviewUnits.length > 0 ? "#dc2626" : "#111827" }}>
                        {rejectedReviewUnits.length}
                    </span>
                </div>
                <div className="metric-card">
                    <span className="metric-label">Queue Value</span>
                    <span className="metric-value metric-value-emerald">₹{Math.round(totalValue).toLocaleString("en-IN")}</span>
                </div>
            </div>

            {/* Unified Tabs + Search Bar */}
            <div className="data-table-container">
                <div
                    style={{
                        padding: "10px 14px",
                        borderBottom: "1px solid #eaecf0",
                        background: "#ffffff",
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        flexWrap: "wrap",
                        gap: "10px",
                    }}
                >
                    <div className="studio-tabs-bar" style={{ marginBottom: 0, borderBottom: "none", flex: "1 1 320px" }}>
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

                    <div style={{ position: "relative", flex: "1 1 220px", maxWidth: "320px", minWidth: "180px" }}>
                        <SearchIcon size={13} style={{ position: "absolute", left: "10px", top: "50%", transform: "translateY(-50%)", color: "#94a3b8" }} />
                        <input
                            type="text"
                            placeholder="Search product, order ID, reviewer..."
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            className="saas-input"
                            style={{ paddingLeft: "30px" }}
                        />
                    </div>
                </div>

                {visibleUnits.length === 0 ? (
                    <div style={{ padding: "44px 20px", textAlign: "center" }}>
                        <div className="empty-state-icon"><ShieldCheckIcon size={20} /></div>
                        <h2 className="empty-state-title">No Units in This View</h2>
                        <p className="empty-state-text">
                            {searchQuery
                                ? "No units matched your search filter."
                                : "No orders currently await verification in this tab."}
                        </p>
                        {(searchQuery || activeTab !== "all") && (
                            <button
                                type="button"
                                onClick={() => {
                                    setSearchQuery("");
                                    setActiveTab("all");
                                }}
                                className="table-btn table-btn-outline"
                                style={{ marginTop: "10px" }}
                            >
                                Show All Units
                            </button>
                        )}
                    </div>
                ) : (
                    <div className="data-table-responsive">
                        <table className="data-table">
                            <thead>
                                <tr>
                                    <th>Order &amp; Reviewer</th>
                                    <th>Product &amp; Links</th>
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
                                    const productHref = order.productLink
                                        ? order.productLink.startsWith("http")
                                            ? order.productLink
                                            : `https://${order.productLink}`
                                        : "";
                                    const displayPrice = Number(resolveInclusiveUnitPrice(order) || unit.purchasePrice || order.price || 0);

                                    return (
                                        <tr key={unit._id}>
                                            <td>
                                                <div style={{ display: "inline-flex", alignItems: "center", gap: "8px" }}>
                                                    <AvatarInitial name={unit.reviewerName || order.brand || "R"} size={26} />
                                                    <div className="unx-cell-stack">
                                                        <span style={{ fontFamily: "var(--mono)", fontSize: "12px", fontWeight: 700, color: "#1d4ed8" }}>
                                                            {unit.orderId || `#${String(order._id || "").slice(-8)}`}
                                                        </span>
                                                        <span style={{ fontSize: "11px", color: "#64748b" }}>
                                                            {unit.reviewerName ? `${unit.reviewerName} · ` : ""}
                                                            {unit.submittedForVerificationAt
                                                                ? new Date(unit.submittedForVerificationAt).toLocaleDateString("en-IN")
                                                                : new Date(order.createdAt).toLocaleDateString("en-IN")}
                                                        </span>
                                                    </div>
                                                </div>
                                            </td>

                                            <td className="unx-td-stack">
                                                <div className="unx-cell-stack" style={{ gap: "4px" }}>
                                                    {productHref ? (
                                                        <a
                                                            href={productHref}
                                                            target="_blank"
                                                            rel="noreferrer"
                                                            title={order.productName}
                                                            style={{
                                                                display: "inline-flex",
                                                                alignItems: "center",
                                                                gap: "4px",
                                                                textDecoration: "none",
                                                                maxWidth: "100%",
                                                            }}
                                                        >
                                                            <span className="unx-product-title">
                                                                {compactProductName(order.productName, 44)}
                                                            </span>
                                                            <ArrowUpRightIcon size={12} style={{ color: "#64748b", flexShrink: 0 }} />
                                                        </a>
                                                    ) : (
                                                        <span className="unx-product-title" title={order.productName}>
                                                            {compactProductName(order.productName, 44)}
                                                        </span>
                                                    )}

                                                    <div style={{ display: "flex", alignItems: "center", gap: "6px", flexWrap: "wrap" }}>
                                                        <span className="brand-tag" style={{ padding: "1px 6px", fontSize: "10.5px" }}>
                                                            {order.brand}
                                                        </span>
                                                        <span className="platform-badge" style={{ padding: "1px 6px", fontSize: "10.5px" }}>
                                                            {order.orderPlatform || "Amazon"}
                                                        </span>
                                                        {profileUrl && (
                                                            <a
                                                                href={profileUrl.startsWith("http") ? profileUrl : `https://${profileUrl}`}
                                                                target="_blank"
                                                                rel="noreferrer"
                                                                style={{ fontSize: "11px", color: "#4338ca", fontWeight: 700, textDecoration: "none", display: "inline-flex", alignItems: "center", gap: "3px" }}
                                                            >
                                                                <LinkIcon size={11} /> Review Link
                                                            </a>
                                                        )}
                                                    </div>
                                                </div>
                                            </td>

                                            <td style={{ textAlign: "right", fontWeight: 800, color: "#0f172a", whiteSpace: "nowrap" }}>
                                                ₹{displayPrice.toLocaleString("en-IN")}
                                            </td>

                                            <td className="unx-td-stack">
                                                <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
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
                                                                    <span style={{ color: "#9f1239", fontWeight: 600 }}>Old #{i + 1}:</span>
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
                                                                        <span style={{ color: "#881337", overflowWrap: "anywhere" }}>({h.rejectionReason})</span>
                                                                    )}
                                                                </div>
                                                            ))}
                                                        </div>
                                                    )}
                                                </div>
                                            </td>

                                            <td className="unx-td-stack">
                                                <div className="unx-cell-stack" style={{ gap: "4px" }}>
                                                    {!isReviewStage ? (
                                                        <span className="dot-pill" style={{ background: "#eef2ff", color: "#4338ca", borderColor: "#c7d2fe" }}>
                                                            <span className="dot" style={{ background: "#4f46e5" }} /> Delivery Check
                                                        </span>
                                                    ) : isReviewRejected ? (
                                                        <>
                                                            <span className="dot-pill" style={{ background: "#fff1f2", color: "#be123c", borderColor: "#fecdd3" }}>
                                                                <span className="dot" style={{ background: "#e11d48" }} /> Resubmit Needed
                                                            </span>
                                                            {unit.reviewRejectionReason && (
                                                                <span style={{ fontSize: "11px", color: "#9f1239", overflowWrap: "anywhere" }}>
                                                                    {unit.reviewRejectionReason}
                                                                </span>
                                                            )}
                                                        </>
                                                    ) : historyList.length > 0 ? (
                                                        <>
                                                            <span className="dot-pill" style={{ background: "#ecfdf5", color: "#047857", borderColor: "#a7f3d0" }}>
                                                                <span className="dot" style={{ background: "#059669" }} /> Resubmitted · Queued
                                                            </span>
                                                            {(unit.reviewResubmittedAt || unit.reviewSubmittedAt) && (
                                                                <span style={{ fontSize: "10.5px", color: "#047857" }}>
                                                                    Updated {new Date(unit.reviewResubmittedAt || unit.reviewSubmittedAt).toLocaleDateString("en-IN")}
                                                                </span>
                                                            )}
                                                        </>
                                                    ) : (
                                                        <span className="dot-pill" style={{ background: "#ecfeff", color: "#0e7490", borderColor: "#a5f3fc" }}>
                                                            <span className="dot" style={{ background: "#0891b2" }} /> Review Check
                                                        </span>
                                                    )}
                                                </div>
                                            </td>

                                            <td className="unx-td-actions" style={{ textAlign: "right" }}>
                                                <div style={{ display: "inline-flex", gap: "6px", alignItems: "center", flexWrap: "wrap", justifyContent: "flex-end" }}>
                                                    {isReviewStage && (
                                                        <button
                                                            type="button"
                                                            onClick={() => openResubmitModal(order, unit)}
                                                            className={isReviewRejected ? "table-btn" : "table-btn table-btn-outline"}
                                                            style={
                                                                isReviewRejected
                                                                    ? { background: "#059669", borderColor: "#059669", color: "#ffffff", fontWeight: 700, padding: "5px 10px", fontSize: "11.5px" }
                                                                    : { borderColor: "#bfdbfe", color: "#1d4ed8", background: "#eff6ff", padding: "5px 10px", fontSize: "11.5px" }
                                                            }
                                                        >
                                                            <RefreshIcon size={12} />
                                                            <span>
                                                                {isReviewRejected
                                                                    ? "Resubmit Review"
                                                                    : historyList.length > 0
                                                                      ? "Edit Resubmit"
                                                                      : "Edit Review"}
                                                            </span>
                                                        </button>
                                                    )}
                                                    {productHref && (
                                                        <a
                                                            href={productHref}
                                                            target="_blank"
                                                            rel="noopener noreferrer"
                                                            className="table-btn table-btn-outline"
                                                            style={{ padding: "5px 9px", fontSize: "11.5px" }}
                                                        >
                                                            <span>Listing</span>
                                                            <ArrowUpRightIcon size={11} />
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
                <div
                    className="image-modal-overlay"
                    style={{ zIndex: 9999 }}
                    onClick={() => setResubmitModal((p) => ({ ...p, isOpen: false }))}
                >
                    <div
                        className="image-modal-content"
                        onClick={(e) => e.stopPropagation()}
                        style={{
                            maxWidth: "min(500px, 95vw)",
                            width: "100%",
                            maxHeight: "90dvh",
                            overflowY: "auto",
                            padding: "20px",
                            borderRadius: "14px",
                            background: "#fff",
                            alignItems: "stretch",
                        }}
                    >
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "10px", marginBottom: "8px" }}>
                            <div style={{ minWidth: 0 }}>
                                <div style={{ fontSize: "11px", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.05em", color: "#6b7280" }}>
                                    Review Update
                                </div>
                                <h3 style={{ margin: "2px 0 0", fontSize: "17px", fontWeight: 700, color: "#111827" }}>
                                    Resubmit Review Proof &amp; Link
                                </h3>
                            </div>
                            <button
                                type="button"
                                aria-label="Close modal"
                                onClick={() => setResubmitModal((p) => ({ ...p, isOpen: false }))}
                                style={{ border: "1px solid #e5e7eb", background: "#fff", borderRadius: "8px", width: "30px", height: "30px", display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer", color: "#6b7280", flexShrink: 0 }}
                            >
                                <XIcon size={14} />
                            </button>
                        </div>

                        <p style={{ margin: "0 0 12px", fontSize: "12.5px", color: "#6b7280", overflowWrap: "anywhere" }}>
                            Product: <b style={{ color: "#111827" }}>{compactProductName(resubmitModal.order?.productName, 60)}</b><br />
                            Your previous review stays archived so both old and new versions remain visible during executive verification.
                        </p>

                        {resubmitModal.unit?.reviewRejectionReason && (
                            <div style={{ background: "#fff1f2", border: "1px solid #fecdd3", padding: "9px 12px", borderRadius: "7px", marginBottom: "12px", fontSize: "12px", color: "#9f1239", overflowWrap: "anywhere" }}>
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

                            <div style={{ display: "flex", justifyContent: "flex-end", gap: "8px", flexWrap: "wrap", marginTop: "6px" }}>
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
