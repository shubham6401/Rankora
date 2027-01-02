import { useState, useEffect, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { fetchMediatorSummary } from "../../services/mediator/orders";
import { compactProductName } from "../../utils/formatters";
import {
    RefreshIcon,
    SearchIcon,
    ArrowUpRightIcon,
} from "../../component/common/Icons";
import "../../styles/ordersTable.css";

const FILTER_OPTIONS = [
    { key: "all", label: "All" },
    { key: "assigned", label: "New Offers" },
    { key: "in_progress", label: "In Progress" },
    { key: "pending_refund", label: "Pending Refund" },
    { key: "pending_verification", label: "Verify Delivery" },
    { key: "pending_review_verification", label: "Verify Review" },
    { key: "completed", label: "Completed" },
    { key: "pending_payment", label: "Return Refund" },
];

export default function MediatorDetailedOrdersBreakdown() {
    const navigate = useNavigate();
    const user = JSON.parse(localStorage.getItem("user") || "{}");

    const [loading, setLoading] = useState(true);
    const [summary, setSummary] = useState({});
    const [orders, setOrders] = useState([]);
    const [searchQuery, setSearchQuery] = useState("");
    const [statusFilter, setStatusFilter] = useState("all");

    const loadData = async () => {
        try {
            setLoading(true);
            const res = await fetchMediatorSummary();
            if (res.data?.success) {
                setSummary(res.data.summary || {});
                setOrders(res.data.orders || []);
            }
        } catch (err) {
            console.error("Error loading mediator detailed orders:", err);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        const timer = setTimeout(() => {
            void loadData();
        }, 0);
        return () => clearTimeout(timer);
    }, []);

    const filterCounts = useMemo(() => {
        const counts = {
            all: orders.length,
            assigned: 0,
            in_progress: 0,
            pending_refund: 0,
            pending_verification: 0,
            pending_review_verification: 0,
            completed: 0,
            pending_payment: 0,
        };
        orders.forEach((ord) => {
            const units = ord.orderUnits || [];
            if (units.some((u) => u.status === "assigned")) counts.assigned++;
            if (units.some((u) => u.status === "in_progress")) counts.in_progress++;
            if (units.some((u) => u.status === "pending_refund")) counts.pending_refund++;
            if (units.some((u) => u.status === "pending_verification")) counts.pending_verification++;
            if (units.some((u) => u.status === "pending_review_verification")) counts.pending_review_verification++;
            if (units.some((u) => u.status === "completed")) counts.completed++;
            if (units.some((u) => u.status === "pending_payment")) counts.pending_payment++;
        });
        return counts;
    }, [orders]);

    const filteredOrders = useMemo(() => {
        const query = searchQuery.toLowerCase().trim();
        return orders.filter((ord) => {
            const matchesQuery =
                !query ||
                (ord.productName && ord.productName.toLowerCase().includes(query)) ||
                (ord.brand && ord.brand.toLowerCase().includes(query)) ||
                (ord.brandUserId?.brand && ord.brandUserId.brand.toLowerCase().includes(query)) ||
                (ord.executiveName && ord.executiveName.toLowerCase().includes(query)) ||
                (ord.createdBy?.name && ord.createdBy.name.toLowerCase().includes(query)) ||
                (ord._id && ord._id.toLowerCase().includes(query));

            if (!matchesQuery) return false;
            if (statusFilter === "all") return true;

            const myUnits = ord.orderUnits || [];
            return myUnits.some((u) => u.status === statusFilter);
        });
    }, [orders, searchQuery, statusFilter]);

    const totalUnits = summary.totalUnits || 0;
    const completedUnits = summary.completedUnits || 0;
    const completionRate = totalUnits > 0 ? Math.round((completedUnits / totalUnits) * 100) : 0;
    const activeInFlight =
        (summary.inProgressUnits || 0) +
        (summary.pendingRefundUnits || 0) +
        (summary.pendingVerificationUnits || 0) +
        (summary.pendingReviewVerificationUnits || 0);

    return (
        <div className="table-page-container">
            {/* HEADER */}
            <div className="table-page-header">
                <div className="table-header-info">
                    <span className="table-page-badge">Assigned Orders Overview</span>
                    <h1 className="table-page-title">Assigned Orders Breakdown</h1>
                    <p className="table-page-subtitle keep-mobile">
                        <b>{user.name || "Mediator"}</b> ({user.mediatorCode || "—"}) · Team <b>{user.teamCode || "—"}</b>
                    </p>
                </div>

                <div className="table-header-actions">
                    <button
                        type="button"
                        onClick={loadData}
                        disabled={loading}
                        className="nav-btn nav-btn-outline"
                    >
                        <RefreshIcon size={13} />
                        <span>{loading ? "Syncing..." : "Refresh"}</span>
                    </button>
                    <button
                        type="button"
                        onClick={() => navigate("/panel-mediator")}
                        className="nav-btn nav-btn-primary"
                    >
                        Dashboard
                    </button>
                </div>
            </div>

            {/* 2x2 COMPACT METRIC CARDS */}
            <div className="table-metrics-bar">
                <div className="metric-card">
                    <span className="metric-label">Total Orders</span>
                    <span className="metric-value">{summary.totalOrders || 0}</span>
                </div>

                <div className="metric-card">
                    <span className="metric-label">Assigned Units</span>
                    <span className="metric-value metric-value-primary">
                        {totalUnits} <span style={{ fontSize: "12px", fontWeight: 600, color: "#64748b" }}>pcs</span>
                    </span>
                </div>

                <div className="metric-card">
                    <span className="metric-label">Total Value</span>
                    <span className="metric-value metric-value-emerald">
                        ₹{(summary.totalValue || 0).toLocaleString("en-IN")}
                        <span style={{ display: "block", fontSize: "11px", fontWeight: 600, color: "#64748b" }}>
                            {completionRate}% completed
                        </span>
                    </span>
                </div>

                <div className="metric-card">
                    <span className="metric-label">Active In-Flight</span>
                    <span className="metric-value metric-value-amber">
                        {activeInFlight} <span style={{ fontSize: "12px", fontWeight: 600, color: "#64748b" }}>pcs</span>
                    </span>
                </div>
            </div>

            {/* SEARCH & PIPELINE FILTER BAR */}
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
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
                    <div style={{ position: "relative", flex: "1 1 240px", maxWidth: "420px" }}>
                        <SearchIcon size={13} style={{ position: "absolute", left: "10px", top: "50%", transform: "translateY(-50%)", color: "#94a3b8" }} />
                        <input
                            type="text"
                            placeholder="Search product, brand, executive, or ID..."
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            className="saas-input"
                            style={{ paddingLeft: "30px" }}
                        />
                    </div>
                    <span style={{ fontSize: "12px", color: "#64748b", fontWeight: 600 }}>
                        Showing {filteredOrders.length} of {orders.length} batches
                    </span>
                </div>

                <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
                    {FILTER_OPTIONS.map((f) => {
                        const count = filterCounts[f.key] || 0;
                        const active = statusFilter === f.key;
                        return (
                            <button
                                key={f.key}
                                type="button"
                                onClick={() => setStatusFilter(f.key)}
                                style={{
                                    padding: "5px 10px",
                                    borderRadius: "999px",
                                    fontSize: "11.5px",
                                    fontWeight: 700,
                                    cursor: "pointer",
                                    border: active ? "1px solid #2563eb" : "1px solid #cbd5e1",
                                    background: active ? "#2563eb" : "#ffffff",
                                    color: active ? "#ffffff" : "#475569",
                                }}
                            >
                                {f.label} ({count})
                            </button>
                        );
                    })}
                </div>
            </div>

            {/* DETAILED ORDERS TABLE / MOBILE CARDS */}
            <div className="data-table-container">
                <div className="data-table-responsive">
                    <table className="data-table data-table-compact">
                        <thead>
                            <tr>
                                <th>Product &amp; Brand</th>
                                <th>Executive &amp; Team</th>
                                <th style={{ textAlign: "right" }}>Unit Price</th>
                                <th style={{ textAlign: "center" }}>My Units</th>
                                <th>Stage Breakdown</th>
                                <th style={{ textAlign: "right" }}>Total Value</th>
                                <th style={{ textAlign: "center" }}>Actions</th>
                            </tr>
                        </thead>
                        <tbody>
                            {loading ? (
                                <tr>
                                    <td colSpan="7" style={{ padding: "36px", textAlign: "center", color: "#64748b" }}>
                                        Loading assigned orders...
                                    </td>
                                </tr>
                            ) : filteredOrders.length === 0 ? (
                                <tr>
                                    <td colSpan="7" style={{ padding: "36px", textAlign: "center", color: "#64748b" }}>
                                        No assigned orders match your filters.
                                    </td>
                                </tr>
                            ) : (
                                filteredOrders.map((ord, idx) => {
                                    const price = parseFloat(ord.price) || 0;
                                    const myUnits = ord.orderUnits || [];
                                    const myUnitsCount = myUnits.length;
                                    const myVal = price * myUnitsCount;

                                    const newAssigned = myUnits.filter((u) => u.status === "assigned").length;
                                    const inProg = myUnits.filter((u) => u.status === "in_progress").length;
                                    const pendRef = myUnits.filter((u) => u.status === "pending_refund").length;
                                    const pendDelivVerify = myUnits.filter((u) => u.status === "pending_verification").length;
                                    const pendRevVerify = myUnits.filter((u) => u.status === "pending_review_verification").length;
                                    const completed = myUnits.filter((u) => u.status === "completed").length;
                                    const pendPay = myUnits.filter((u) => u.status === "pending_payment").length;
                                    const otherCancelled = myUnits.filter((u) => u.status === "unassigned").length;

                                    const stagePills = [
                                        { count: newAssigned, label: "New", path: "/mediator-neworders", bg: "#eff6ff", color: "#1d4ed8", border: "#bfdbfe" },
                                        { count: inProg, label: "In Prog", path: "/mediator-pending-orders", bg: "#e0f2fe", color: "#0369a1", border: "#bae6fd" },
                                        { count: pendRef, label: "Refund", path: "/mediator-refund_pending-orders", bg: "#f5f3ff", color: "#6d28d9", border: "#ddd6fe" },
                                        { count: pendDelivVerify, label: "Delivery Check", path: "/mediator-pending-verification", bg: "#eef2ff", color: "#4338ca", border: "#c7d2fe" },
                                        { count: pendRevVerify, label: "Review Check", path: "/mediator-pending-verification", bg: "#ecfeff", color: "#0e7490", border: "#a5f3fc" },
                                        { count: completed, label: "Completed", path: "/mediator-completed-orders", bg: "#ecfdf5", color: "#047857", border: "#a7f3d0" },
                                        { count: pendPay, label: "Return Refund", path: "/mediator-pending-payment", bg: "#fff7ed", color: "#c2410c", border: "#fed7aa" },
                                        { count: otherCancelled, label: "Returned", path: "/mediator-earnings", bg: "#f1f5f9", color: "#475569", border: "#cbd5e1" },
                                    ].filter((p) => p.count > 0);

                                    const productHref = ord.productLink
                                        ? ord.productLink.startsWith("http")
                                            ? ord.productLink
                                            : `https://${ord.productLink}`
                                        : null;

                                    return (
                                        <tr key={ord._id || idx}>
                                            <td style={{ maxWidth: "260px" }}>
                                                <div className="unx-cell-stack" style={{ gap: "4px" }}>
                                                    <span
                                                        title={ord.productName}
                                                        style={{
                                                            fontWeight: 700,
                                                            color: "#0f172a",
                                                            fontSize: "13px",
                                                            display: "-webkit-box",
                                                            WebkitLineClamp: 2,
                                                            WebkitBoxOrient: "vertical",
                                                            overflow: "hidden",
                                                            overflowWrap: "anywhere",
                                                        }}
                                                    >
                                                        {compactProductName(ord.productName, 44) || "Unnamed Product"}
                                                    </span>
                                                    <div style={{ display: "flex", gap: "6px", flexWrap: "wrap", alignItems: "center" }}>
                                                        <span className="brand-tag" style={{ fontSize: "10.5px", padding: "1px 6px" }}>
                                                            {ord.brand || ord.brandUserId?.brand || "N/A"}
                                                        </span>
                                                        {ord.orderPlatform && (
                                                            <span className="platform-badge" style={{ fontSize: "10.5px", padding: "1px 6px" }}>
                                                                {ord.orderPlatform}
                                                            </span>
                                                        )}
                                                    </div>
                                                </div>
                                            </td>

                                            <td>
                                                <div className="unx-cell-stack">
                                                    <span style={{ fontWeight: 600, color: "#0f172a", fontSize: "12.5px" }}>
                                                        {ord.executiveName || ord.createdBy?.name || "Executive"}
                                                    </span>
                                                    <span style={{ fontSize: "11px", color: "#64748b" }}>
                                                        Team: <b style={{ color: "#2563eb" }}>{ord.teamCode || ord.createdBy?.teamCode || "N/A"}</b>
                                                    </span>
                                                    {ord.createdAt && (
                                                        <span style={{ fontSize: "10.5px", color: "#94a3b8" }}>
                                                            {new Date(ord.createdAt).toLocaleDateString("en-IN")}
                                                        </span>
                                                    )}
                                                </div>
                                            </td>

                                            <td style={{ textAlign: "right", fontWeight: 700, color: "#0f172a" }}>
                                                ₹{price.toLocaleString("en-IN")}
                                            </td>

                                            <td style={{ textAlign: "center" }}>
                                                <span style={{ fontWeight: 800, color: "#2563eb" }}>{myUnitsCount} pcs</span>
                                            </td>

                                            <td>
                                                <div style={{ display: "flex", gap: "5px", flexWrap: "wrap", justifyContent: "flex-end" }}>
                                                    {stagePills.map((sp) => (
                                                        <button
                                                            key={sp.label}
                                                            type="button"
                                                            onClick={() => navigate(sp.path)}
                                                            style={{
                                                                padding: "2px 8px",
                                                                borderRadius: "999px",
                                                                fontSize: "11px",
                                                                fontWeight: 700,
                                                                background: sp.bg,
                                                                color: sp.color,
                                                                border: `1px solid ${sp.border}`,
                                                                cursor: "pointer",
                                                                whiteSpace: "nowrap",
                                                            }}
                                                        >
                                                            {sp.label}: {sp.count}
                                                        </button>
                                                    ))}
                                                </div>
                                            </td>

                                            <td style={{ textAlign: "right", fontWeight: 800, color: "#059669" }}>
                                                ₹{myVal.toLocaleString("en-IN")}
                                            </td>

                                            <td style={{ textAlign: "center" }}>
                                                <div style={{ display: "inline-flex", gap: "6px", flexWrap: "wrap", justifyContent: "center" }}>
                                                    {productHref && (
                                                        <a
                                                            href={productHref}
                                                            target="_blank"
                                                            rel="noopener noreferrer"
                                                            className="table-btn table-btn-outline"
                                                            style={{ padding: "5px 9px", fontSize: "11.5px", whiteSpace: "nowrap" }}
                                                        >
                                                            <span>Product</span>
                                                            <ArrowUpRightIcon size={11} />
                                                        </a>
                                                    )}
                                                    <button
                                                        type="button"
                                                        onClick={() => navigate(`/order/${ord._id}`)}
                                                        className="table-btn table-btn-primary"
                                                        style={{ padding: "5px 9px", fontSize: "11.5px", whiteSpace: "nowrap" }}
                                                    >
                                                        Details
                                                    </button>
                                                </div>
                                            </td>
                                        </tr>
                                    );
                                })
                            )}
                        </tbody>
                    </table>
                </div>
            </div>
        </div>
    );
}
