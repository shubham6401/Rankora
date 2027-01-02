import { useState, useEffect, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import {
    fetchMediatorPendingPaymentOrders,
    submitMediatorPaymentProof,
} from "../../services/mediator/orders";
import ProofThumbnail from "../../component/common/ProofThumbnail";
import ProofPreviewModal from "../../component/common/ProofPreviewModal";
import { compactProductName } from "../../utils/formatters";
import {
    ClockIcon,
    CheckCircleIcon,
    RefreshIcon,
    SearchIcon,
    UploadIcon,
    ArrowUpRightIcon,
    XIcon,
    AlertTriangleIcon,
    ImageIcon,
} from "../../component/common/Icons";
import "../../styles/ordersTable.css";

export default function MediatorPendingPayment() {
    const navigate = useNavigate();
    const [orders, setOrders] = useState([]);
    const [verifiedOrders, setVerifiedOrders] = useState([]);
    const [activeTab, setActiveTab] = useState("pending"); // "pending" | "verified"
    const [pendingSubFilter, setPendingSubFilter] = useState("all"); // "all" | "needs_proof" | "submitted"
    const [searchQuery, setSearchQuery] = useState("");
    const [loading, setLoading] = useState(true);
    const [activeUploadOrder, setActiveUploadOrder] = useState(null);
    const [uploadFile, setUploadFile] = useState(null);
    const [uploadPreview, setUploadPreview] = useState(null);
    const [uploadMessage, setUploadMessage] = useState("");
    const [submitting, setSubmitting] = useState(false);
    const [modalImage, setModalImage] = useState(null);

    const loadPendingPayments = async () => {
        try {
            setLoading(true);
            const res = await fetchMediatorPendingPaymentOrders();
            const rawOrders = res.data?.orders || [];
            const rawVerified = res.data?.verifiedOrders || [];

            const pendingList = [];
            const extraVerified = [];

            rawOrders.forEach((order) => {
                const pendingUnits = (order.orderUnits || []).filter(
                    (u) => u.mediatorPaymentStatus !== "verified" && u.status === "pending_payment"
                );
                const verifiedUnits = (order.orderUnits || []).filter(
                    (u) => u.mediatorPaymentStatus === "verified"
                );

                if (pendingUnits.length > 0) {
                    pendingList.push({ ...order, orderUnits: pendingUnits });
                }
                if (verifiedUnits.length > 0) {
                    extraVerified.push({ ...order, orderUnits: verifiedUnits });
                }
            });

            const verifiedMap = new Map();
            [...rawVerified, ...extraVerified].forEach((order) => {
                const verifiedUnits = (order.orderUnits || []).filter((u) => u.mediatorPaymentStatus === "verified");
                if (verifiedUnits.length === 0) return;

                const existing = verifiedMap.get(order._id);
                if (!existing) {
                    verifiedMap.set(order._id, {
                        ...order,
                        orderUnits: verifiedUnits,
                    });
                } else {
                    const existingUnitIds = new Set(existing.orderUnits.map((u) => String(u._id)));
                    const newUnits = verifiedUnits.filter((u) => !existingUnitIds.has(String(u._id)));
                    existing.orderUnits.push(...newUnits);
                }
            });

            setOrders(pendingList);
            setVerifiedOrders(Array.from(verifiedMap.values()).filter((o) => o.orderUnits.length > 0));
        } catch (err) {
            console.error("Error fetching pending payment orders:", err);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        const timer = setTimeout(() => {
            void loadPendingPayments();
        }, 0);
        return () => clearTimeout(timer);
    }, []);

    const handleOpenUploadModal = (order) => {
        setActiveUploadOrder(order);
        setUploadFile(null);
        setUploadPreview(null);
        setUploadMessage("");
    };

    const handleCloseUploadModal = () => {
        if (uploadPreview) URL.revokeObjectURL(uploadPreview);
        setActiveUploadOrder(null);
        setUploadFile(null);
        setUploadPreview(null);
        setUploadMessage("");
    };

    const handleFileChange = (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        setUploadFile(file);
        setUploadPreview(URL.createObjectURL(file));
    };

    const handleSubmitPayment = async (e) => {
        e.preventDefault();
        if (!uploadFile || !activeUploadOrder) {
            alert("Please attach your refund payment screenshot.");
            return;
        }

        const orderId = activeUploadOrder._id;
        const units = activeUploadOrder.orderUnits || [];
        const priceNum = Number(activeUploadOrder.price) || 0;
        const totalAmount = priceNum * units.length;

        try {
            setSubmitting(true);
            const formData = new FormData();
            formData.append("mediatorPaymentScreenshot", uploadFile);
            formData.append("message", uploadMessage);

            const res = await submitMediatorPaymentProof(orderId, formData);
            alert(res.data?.message || `Refund proof of ₹${totalAmount.toLocaleString("en-IN")} sent to executive.`);
            handleCloseUploadModal();
            await loadPendingPayments();
        } catch (err) {
            console.error("Error submitting payment proof:", err);
            alert(err?.response?.data?.message || "Failed to submit payment proof");
        } finally {
            setSubmitting(false);
        }
    };

    const computeOrderRefundTotal = (order) => {
        const units = order.orderUnits || [];
        const basePrice = Number(order.price) || 0;
        return units.reduce((sum, u) => sum + (Number(u.actualRefundAmount ?? basePrice) || 0), 0);
    };

    const stats = useMemo(() => {
        let pendingDue = 0;
        let pendingUnits = 0;
        let proofNeededOrders = 0;
        let submittedOrders = 0;
        orders.forEach((o) => {
            const units = o.orderUnits || [];
            pendingUnits += units.length;
            pendingDue += computeOrderRefundTotal(o);
            const allProof = units.length > 0 && units.every((u) => Boolean(u.mediatorPaymentScreenshot));
            if (allProof) submittedOrders++;
            else proofNeededOrders++;
        });

        let verifiedTotal = 0;
        let verifiedUnits = 0;
        verifiedOrders.forEach((o) => {
            const units = o.orderUnits || [];
            verifiedUnits += units.length;
            verifiedTotal += computeOrderRefundTotal(o);
        });

        return {
            pendingDue,
            pendingUnits,
            proofNeededOrders,
            submittedOrders,
            verifiedTotal,
            verifiedUnits,
        };
    }, [orders, verifiedOrders]);

    const filteredList = useMemo(() => {
        const source = activeTab === "pending" ? orders : verifiedOrders;
        const q = searchQuery.toLowerCase().trim();
        return source.filter((order) => {
            if (activeTab === "pending" && pendingSubFilter !== "all") {
                const units = order.orderUnits || [];
                const allProof = units.length > 0 && units.every((u) => Boolean(u.mediatorPaymentScreenshot));
                if (pendingSubFilter === "needs_proof" && allProof) return false;
                if (pendingSubFilter === "submitted" && !allProof) return false;
            }
            if (!q) return true;
            const execName = order.executiveName || order.createdBy?.name || "";
            const reasonStr = (order.orderUnits || []).map((u) => u.returnReason || "").join(" ");
            return (
                (order.productName || "").toLowerCase().includes(q) ||
                (order.brand || "").toLowerCase().includes(q) ||
                (order._id || "").toLowerCase().includes(q) ||
                execName.toLowerCase().includes(q) ||
                reasonStr.toLowerCase().includes(q)
            );
        });
    }, [activeTab, orders, verifiedOrders, pendingSubFilter, searchQuery]);

    if (loading) {
        return (
            <div className="table-page-container">
                <div className="empty-state-card">
                    <div className="empty-state-icon"><ClockIcon size={20} /></div>
                    <h2 className="empty-state-title">Loading Return Refunds...</h2>
                </div>
            </div>
        );
    }

    return (
        <div className="table-page-container">
            {/* TOP HEADER */}
            <div className="table-page-header">
                <div className="table-header-info">
                    <span className="table-page-badge" style={{ background: "#fffbeb", color: "#b45309", borderColor: "#fde68a" }}>
                        Rejections &amp; Return Refunds
                    </span>
                    <h1 className="table-page-title">Return Refunds</h1>
                    <p className="table-page-subtitle">
                        Upload return proofs for rejected orders and track verified settlements.
                    </p>
                </div>
                <div className="table-header-actions">
                    <button
                        type="button"
                        onClick={loadPendingPayments}
                        className="nav-btn nav-btn-outline"
                    >
                        <RefreshIcon size={13} />
                        <span>Refresh</span>
                    </button>
                    <button
                        type="button"
                        onClick={() => navigate("/mediator-earnings")}
                        className="nav-btn nav-btn-primary"
                    >
                        <span>Earnings Ledger</span>
                        <ArrowUpRightIcon size={13} />
                    </button>
                </div>
            </div>

            {/* 2x2 COMPACT METRICS STRIP */}
            <div className="table-metrics-bar">
                <div className="metric-card">
                    <span className="metric-label">Active Pending</span>
                    <span className="metric-value metric-value-amber">
                        {orders.length} <span style={{ fontSize: "12px", fontWeight: 600, color: "#64748b" }}>({stats.pendingUnits} u)</span>
                    </span>
                </div>
                <div className="metric-card">
                    <span className="metric-label">Pending Refund Due</span>
                    <span className="metric-value metric-value-rose">₹{stats.pendingDue.toLocaleString("en-IN")}</span>
                </div>
                <div className="metric-card">
                    <span className="metric-label">Awaiting Exec Verify</span>
                    <span className="metric-value" style={{ color: "#2563eb" }}>{stats.submittedOrders}</span>
                </div>
                <div className="metric-card">
                    <span className="metric-label">Verified Refunded</span>
                    <span className="metric-value metric-value-emerald">
                        ₹{stats.verifiedTotal.toLocaleString("en-IN")} <span style={{ fontSize: "12px", fontWeight: 600, color: "#64748b" }}>({stats.verifiedUnits} u)</span>
                    </span>
                </div>
            </div>

            {/* UNIFIED TABS + SEARCH / FILTER TOOLBAR */}
            <div
                className="saas-card"
                style={{
                    padding: "12px 14px",
                    marginBottom: "16px",
                    display: "flex",
                    flexDirection: "column",
                    gap: "10px",
                }}
            >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "10px" }}>
                    <div className="studio-tabs-bar" style={{ marginBottom: 0 }}>
                        <button
                            type="button"
                            onClick={() => setActiveTab("pending")}
                            className={`studio-tab-btn ${activeTab === "pending" ? "active" : ""}`}
                        >
                            <ClockIcon size={13} />
                            <span>Active Pending</span>
                            <span className="studio-tab-count">{orders.length}</span>
                        </button>
                        <button
                            type="button"
                            onClick={() => setActiveTab("verified")}
                            className={`studio-tab-btn ${activeTab === "verified" ? "active" : ""}`}
                        >
                            <CheckCircleIcon size={13} />
                            <span>Verified History</span>
                            <span className="studio-tab-count">{verifiedOrders.length}</span>
                        </button>
                    </div>

                    <div style={{ display: "flex", gap: "8px", alignItems: "center", flexWrap: "wrap", flex: "1 1 240px", justifyContent: "flex-end" }}>
                        <div style={{ position: "relative", flex: "1 1 210px", maxWidth: "340px" }}>
                            <SearchIcon size={13} style={{ position: "absolute", left: "10px", top: "50%", transform: "translateY(-50%)", color: "#94a3b8" }} />
                            <input
                                type="text"
                                placeholder="Search product, brand, reason..."
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                className="saas-input"
                                style={{ paddingLeft: "30px" }}
                            />
                        </div>

                        {activeTab === "pending" && orders.length > 0 && (
                            <div style={{ display: "flex", gap: "5px", flexWrap: "wrap" }}>
                                {[
                                    { key: "all", label: `All (${orders.length})` },
                                    { key: "needs_proof", label: `Proof Needed (${stats.proofNeededOrders})` },
                                    { key: "submitted", label: `Submitted (${stats.submittedOrders})` },
                                ].map((f) => (
                                    <button
                                        key={f.key}
                                        type="button"
                                        onClick={() => setPendingSubFilter(f.key)}
                                        style={{
                                            padding: "5px 10px",
                                            borderRadius: "999px",
                                            fontSize: "11.5px",
                                            fontWeight: 700,
                                            cursor: "pointer",
                                            border: pendingSubFilter === f.key ? "1px solid #2563eb" : "1px solid #cbd5e1",
                                            background: pendingSubFilter === f.key ? "#eff6ff" : "#ffffff",
                                            color: pendingSubFilter === f.key ? "#1d4ed8" : "#475569",
                                        }}
                                    >
                                        {f.label}
                                    </button>
                                ))}
                            </div>
                        )}
                    </div>
                </div>
            </div>

            {/* LIST / EMPTY STATE */}
            {filteredList.length === 0 ? (
                <div className="empty-state-card">
                    <div className="empty-state-icon">
                        {activeTab === "pending" ? <CheckCircleIcon size={22} style={{ color: "#059669" }} /> : <RefreshIcon size={22} />}
                    </div>
                    <h2 className="empty-state-title">
                        {searchQuery || pendingSubFilter !== "all"
                            ? "No Matching Return Records"
                            : activeTab === "pending"
                            ? "No Active Pending Return Refunds"
                            : "No Verified Return Refunds Yet"}
                    </h2>
                    <p className="empty-state-text">
                        {activeTab === "pending"
                            ? "All rejected order advances are settled or submitted."
                            : "Verified return refunds and archived returns will appear here."}
                    </p>
                    {(searchQuery || pendingSubFilter !== "all") && (
                        <button
                            type="button"
                            onClick={() => {
                                setSearchQuery("");
                                setPendingSubFilter("all");
                            }}
                            className="nav-btn nav-btn-outline"
                            style={{ marginTop: "12px" }}
                        >
                            Reset Filters
                        </button>
                    )}
                </div>
            ) : (
                <div className="data-table-container">
                    <div className="data-table-responsive">
                        <table className="data-table data-table-compact">
                            <thead>
                                <tr>
                                    <th>Order ID &amp; Date</th>
                                    <th>Product &amp; Return Reason</th>
                                    <th>Platform</th>
                                    <th>Units &amp; Rate</th>
                                    <th style={{ textAlign: "right" }}>{activeTab === "verified" ? "Refunded" : "Refund Due"}</th>
                                    <th>Executive</th>
                                    <th>Status</th>
                                    <th style={{ textAlign: "center" }}>Actions</th>
                                </tr>
                            </thead>
                            <tbody>
                                {filteredList.map((order) => {
                                    const units = order.orderUnits || [];
                                    const unitCount = units.length;
                                    const priceNum = Number(order.price) || 0;
                                    const totalOrderRefund = computeOrderRefundTotal(order);
                                    const submittedUnit = units.find((u) => u.mediatorPaymentScreenshot) || units[0];
                                    const unsubmittedCount = units.filter((u) => !u.mediatorPaymentScreenshot).length;
                                    const allProofSubmitted = units.length > 0 && unsubmittedCount === 0;
                                    const proofUrl = submittedUnit?.mediatorPaymentScreenshot;
                                    const sentDate = submittedUnit?.mediatorPaymentSentAt;
                                    const isVerified = activeTab === "verified" || units.every((u) => u.mediatorPaymentStatus === "verified");
                                    const isReassignedHistorical = units.some((u) => u.isReassignedHistoricalReturn);

                                    const uniqueReasons = Array.from(
                                        new Set(
                                            units
                                                .map((u) => {
                                                    const rr = String(u.returnReason || "").trim();
                                                    if (!rr) return "";
                                                    const parts = rr.split(":");
                                                    const cat = parts[0]?.trim() || rr;
                                                    const note = parts.slice(1).join(":").trim();
                                                    return note && !note.toLowerCase().includes("no additional notes")
                                                        ? `${cat}: ${note}`
                                                        : cat;
                                                })
                                                .filter(Boolean)
                                        )
                                    );
                                    const rawReason = units.map((u) => u.returnReason).filter(Boolean).join(" | ");
                                    const cleanReason = uniqueReasons.join(" • ");

                                    const displayDate = isVerified && sentDate ? sentDate : order.createdAt;
                                    const productHref = order.productLink
                                        ? order.productLink.startsWith("http")
                                            ? order.productLink
                                            : `https://${order.productLink}`
                                        : null;

                                    return (
                                        <tr key={order._id}>
                                            <td>
                                                <div className="unx-cell-stack">
                                                    <span style={{ fontFamily: "var(--mono)", fontSize: "12px", fontWeight: 700, color: "#1d4ed8" }}>
                                                        #{String(order._id || "").slice(-8)}
                                                    </span>
                                                    <span style={{ fontSize: "11px", color: "#64748b" }}>
                                                        {displayDate
                                                            ? new Date(displayDate).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })
                                                            : "—"}
                                                    </span>
                                                </div>
                                            </td>

                                            <td style={{ maxWidth: "260px" }}>
                                                <div className="unx-cell-stack" style={{ gap: "4px" }}>
                                                    <span
                                                        title={order.productName}
                                                        style={{
                                                            fontWeight: 700,
                                                            fontSize: "12.5px",
                                                            color: "#0f172a",
                                                            display: "-webkit-box",
                                                            WebkitLineClamp: 2,
                                                            WebkitBoxOrient: "vertical",
                                                            overflow: "hidden",
                                                            overflowWrap: "anywhere",
                                                        }}
                                                    >
                                                        {compactProductName(order.productName, 44)}
                                                    </span>
                                                    <div style={{ display: "flex", gap: "6px", flexWrap: "wrap", alignItems: "center" }}>
                                                        <span className="brand-tag" style={{ fontSize: "10.5px", padding: "1px 6px" }}>
                                                            {order.brand}
                                                        </span>
                                                        {isReassignedHistorical && (
                                                            <span style={{ fontSize: "10.5px", padding: "1px 6px", borderRadius: "4px", background: "#eff6ff", color: "#1d4ed8", border: "1px solid #bfdbfe", fontWeight: 600 }}>
                                                                Reassigned
                                                            </span>
                                                        )}
                                                    </div>
                                                    {cleanReason && (
                                                        <div
                                                            title={rawReason}
                                                            style={{
                                                                fontSize: "11px",
                                                                color: isVerified ? "#475569" : "#b91c1c",
                                                                background: isVerified ? "#f1f5f9" : "#fef2f2",
                                                                border: `1px solid ${isVerified ? "#cbd5e1" : "#fecaca"}`,
                                                                padding: "2px 7px",
                                                                borderRadius: "5px",
                                                                maxWidth: "100%",
                                                                overflowWrap: "anywhere",
                                                                fontWeight: 600,
                                                            }}
                                                        >
                                                            {cleanReason}
                                                        </div>
                                                    )}
                                                </div>
                                            </td>

                                            <td>
                                                <span className="platform-badge" style={{ fontSize: "11px", padding: "2px 7px" }}>
                                                    {order.orderPlatform || "Amazon"}
                                                </span>
                                            </td>

                                            <td>
                                                <div className="unx-cell-stack">
                                                    <span style={{ fontSize: "12px", fontWeight: 700, color: isVerified ? "#047857" : "#b91c1c" }}>
                                                        {unitCount} {unitCount === 1 ? "Unit" : "Units"}
                                                    </span>
                                                    <span style={{ fontSize: "11px", color: "#64748b" }}>
                                                        ₹{priceNum.toLocaleString("en-IN")} / u
                                                    </span>
                                                </div>
                                            </td>

                                            <td style={{ textAlign: "right" }}>
                                                <span style={{ fontWeight: 800, fontSize: "13.5px", color: isVerified ? "#059669" : "#dc2626", whiteSpace: "nowrap" }}>
                                                    ₹{totalOrderRefund.toLocaleString("en-IN")}
                                                </span>
                                            </td>

                                            <td>
                                                <div className="unx-cell-stack">
                                                    <span style={{ fontSize: "12px", fontWeight: 600, color: "#0f172a" }}>
                                                        {order.executiveName || order.createdBy?.name || "Executive"}
                                                    </span>
                                                    {order.teamCode && (
                                                        <span style={{ fontSize: "10.5px", color: "#64748b" }}>
                                                            {order.teamCode}
                                                        </span>
                                                    )}
                                                </div>
                                            </td>

                                            <td>
                                                <div className="unx-cell-stack" style={{ gap: "4px" }}>
                                                    {isVerified ? (
                                                        <span className="dot-pill" style={{ background: "#ecfdf5", color: "#047857", borderColor: "#a7f3d0" }}>
                                                            <span className="dot" style={{ background: "#059669" }} />
                                                            Verified
                                                        </span>
                                                    ) : allProofSubmitted && proofUrl ? (
                                                        <span className="dot-pill" style={{ background: "#eff6ff", color: "#1d4ed8", borderColor: "#bfdbfe" }}>
                                                            <span className="dot" style={{ background: "#2563eb" }} />
                                                            Awaiting Verify
                                                        </span>
                                                    ) : (
                                                        <span className="dot-pill" style={{ background: "#fff7ed", color: "#c2410c", borderColor: "#fed7aa" }}>
                                                            <span className="dot" style={{ background: "#ea580c" }} />
                                                            {unsubmittedCount > 0 && unsubmittedCount < unitCount
                                                                ? `Proof Needed (${unsubmittedCount}/${unitCount})`
                                                                : "Proof Needed"}
                                                        </span>
                                                    )}
                                                    {sentDate && (
                                                        <span style={{ fontSize: "10.5px", color: "#64748b" }}>
                                                            {isVerified ? "Verified" : "Sent"}: {new Date(sentDate).toLocaleDateString("en-IN")}
                                                        </span>
                                                    )}
                                                    {submittedUnit?.mediatorMessage && (
                                                        <span style={{ fontSize: "10.5px", color: "#475569", overflowWrap: "anywhere" }}>
                                                            Note: {submittedUnit.mediatorMessage}
                                                        </span>
                                                    )}
                                                </div>
                                            </td>

                                            <td style={{ textAlign: "center" }}>
                                                <div style={{ display: "inline-flex", gap: "6px", flexWrap: "wrap", justifyContent: "center", alignItems: "center" }}>
                                                    {proofUrl && (
                                                        <ProofThumbnail
                                                            url={proofUrl}
                                                            alt="Refund Proof"
                                                            size={28}
                                                            onClick={() => setModalImage(proofUrl)}
                                                        />
                                                    )}
                                                    {!isVerified && (
                                                        <button
                                                            type="button"
                                                            onClick={() => handleOpenUploadModal(order)}
                                                            className={allProofSubmitted ? "table-btn table-btn-outline" : "table-btn table-btn-primary"}
                                                            style={{ padding: "5px 10px", fontSize: "11.5px", fontWeight: 700, whiteSpace: "nowrap" }}
                                                        >
                                                            <UploadIcon size={12} />
                                                            <span>{allProofSubmitted ? "Update Proof" : "Upload Refund"}</span>
                                                        </button>
                                                    )}
                                                    {productHref && (
                                                        <a
                                                            href={productHref}
                                                            target="_blank"
                                                            rel="noopener noreferrer"
                                                            className="table-btn table-btn-outline"
                                                            style={{ padding: "5px 8px", fontSize: "11.5px", whiteSpace: "nowrap" }}
                                                        >
                                                            <span>Product</span>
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
                </div>
            )}

            {/* UPLOAD REFUND PROOF MODAL */}
            {activeUploadOrder && (
                <div className="app-modal-overlay" onClick={handleCloseUploadModal}>
                    <div
                        className="app-modal-dialog"
                        style={{ maxWidth: "500px" }}
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="app-modal-header">
                            <div style={{ minWidth: 0 }}>
                                <h3 className="app-modal-title">Upload Return Refund Proof</h3>
                                <p style={{ margin: "2px 0 0", fontSize: "12px", color: "#64748b", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                                    {compactProductName(activeUploadOrder.productName, 48)} ({activeUploadOrder.brand})
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={handleCloseUploadModal}
                                className="app-modal-close"
                                aria-label="Close modal"
                            >
                                <XIcon size={15} />
                            </button>
                        </div>

                        <form onSubmit={handleSubmitPayment}>
                            <div className="app-modal-body">
                                <div
                                    style={{
                                        display: "flex",
                                        justifyContent: "space-between",
                                        alignItems: "center",
                                        padding: "12px 14px",
                                        background: "#ecfdf5",
                                        border: "1px solid #a7f3d0",
                                        borderRadius: "8px",
                                        flexWrap: "wrap",
                                        gap: "8px",
                                    }}
                                >
                                    <div>
                                        <span style={{ fontSize: "10.5px", color: "#065f46", fontWeight: 700, textTransform: "uppercase" }}>
                                            Refund Due
                                        </span>
                                        <div style={{ fontSize: "20px", fontWeight: 800, color: "#047857" }}>
                                            ₹{computeOrderRefundTotal(activeUploadOrder).toLocaleString("en-IN")}
                                        </div>
                                    </div>
                                    <div style={{ textAlign: "right", fontSize: "12px", color: "#334155" }}>
                                        <div><b>{activeUploadOrder.orderUnits?.length || 1}</b> unit(s)</div>
                                        <div>To: <b>{activeUploadOrder.executiveName || "Executive"}</b></div>
                                    </div>
                                </div>

                                <div>
                                    <label style={{ display: "block", fontSize: "12.5px", fontWeight: 700, color: "#334155", marginBottom: "6px" }}>
                                        Payment Screenshot (Image or PDF) <span style={{ color: "#dc2626" }}>*</span>
                                    </label>

                                    {!uploadPreview ? (
                                        <label
                                            style={{
                                                display: "flex",
                                                flexDirection: "column",
                                                alignItems: "center",
                                                justifyContent: "center",
                                                padding: "20px 14px",
                                                border: "2px dashed #cbd5e1",
                                                borderRadius: "10px",
                                                backgroundColor: "#f8fafc",
                                                cursor: "pointer",
                                                textAlign: "center",
                                                gap: "6px",
                                            }}
                                        >
                                            <ImageIcon size={24} style={{ color: "#2563eb" }} />
                                            <div style={{ fontSize: "13px", fontWeight: 700, color: "#0f172a" }}>
                                                Tap to upload payment proof
                                            </div>
                                            <div style={{ fontSize: "11px", color: "#64748b" }}>
                                                PNG, JPG, WEBP, or PDF
                                            </div>
                                            <input
                                                type="file"
                                                accept="image/*,application/pdf"
                                                required
                                                onChange={handleFileChange}
                                                style={{ display: "none" }}
                                            />
                                        </label>
                                    ) : (
                                        <div
                                            style={{
                                                display: "flex",
                                                alignItems: "center",
                                                justifyContent: "space-between",
                                                padding: "10px 12px",
                                                border: "1px solid #a7f3d0",
                                                borderRadius: "8px",
                                                backgroundColor: "#ecfdf5",
                                                gap: "10px",
                                            }}
                                        >
                                            <div style={{ display: "flex", alignItems: "center", gap: "10px", minWidth: 0 }}>
                                                <ProofThumbnail
                                                    url={uploadFile || uploadPreview}
                                                    alt="Upload Preview"
                                                    size={48}
                                                    onClick={() => setModalImage(uploadPreview)}
                                                />
                                                <div style={{ minWidth: 0 }}>
                                                    <div style={{ fontSize: "12.5px", fontWeight: 700, color: "#047857" }}>
                                                        Screenshot Ready
                                                    </div>
                                                    <div style={{ fontSize: "11px", color: "#475569", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                                                        {uploadFile?.name}
                                                    </div>
                                                </div>
                                            </div>
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    if (uploadPreview) URL.revokeObjectURL(uploadPreview);
                                                    setUploadFile(null);
                                                    setUploadPreview(null);
                                                }}
                                                className="table-btn table-btn-outline"
                                                style={{ padding: "4px 8px", fontSize: "11px", color: "#dc2626", borderColor: "#fecaca" }}
                                            >
                                                Remove
                                            </button>
                                        </div>
                                    )}
                                </div>

                                <div>
                                    <label style={{ display: "block", fontSize: "12.5px", fontWeight: 700, color: "#334155", marginBottom: "6px" }}>
                                        UTR / Note (Optional)
                                    </label>
                                    <textarea
                                        rows="2"
                                        placeholder="e.g. Returned via UPI UTR: 4098712398"
                                        value={uploadMessage}
                                        onChange={(e) => setUploadMessage(e.target.value)}
                                        className="saas-input"
                                        style={{ resize: "vertical" }}
                                    />
                                </div>
                            </div>

                            <div className="app-modal-footer">
                                <button
                                    type="button"
                                    onClick={handleCloseUploadModal}
                                    className="nav-btn nav-btn-outline"
                                >
                                    Cancel
                                </button>
                                <button
                                    type="submit"
                                    disabled={submitting || !uploadFile}
                                    className="nav-btn"
                                    style={{ background: "#059669", color: "#ffffff", borderColor: "#059669" }}
                                >
                                    <UploadIcon size={13} />
                                    <span>{submitting ? "Uploading..." : "Submit Refund Proof"}</span>
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* FULL IMAGE / PDF ZOOM MODAL */}
            {modalImage && (
                <ProofPreviewModal
                    url={modalImage}
                    title="Payment Proof Preview"
                    onClose={() => setModalImage(null)}
                />
            )}

            {stats.proofNeededOrders === 0 && orders.length > 0 && activeTab === "pending" && (
                <div className="desk-tip-note" style={{ marginTop: "10px", fontSize: "12px", color: "#475569", display: "inline-flex", alignItems: "center", gap: "6px" }}>
                    <AlertTriangleIcon size={13} style={{ color: "#2563eb" }} />
                    <span>All active pending refunds have proof attached and await Executive confirmation.</span>
                </div>
            )}
        </div>
    );
}
