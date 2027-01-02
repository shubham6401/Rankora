import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { FetchAllSettledOrders } from "../../services/mediator/orders";
import PipelineStepper from "../../component/layout/PipelineStepper";
import ProofThumbnail from "../../component/common/ProofThumbnail";
import ProofPreviewModal from "../../component/common/ProofPreviewModal";
import { compactProductName } from "../../utils/formatters";
import {
    CheckCircleIcon,
    ClockIcon,
    CreditCardIcon,
    FileTextIcon,
    SearchIcon,
    WalletIcon,
    RefreshIcon,
    ArrowUpRightIcon,
} from "../../component/common/Icons";
import "../../styles/ordersTable.css";

export default function MediatorSettledOrders() {
    const navigate = useNavigate();
    const [orders, setOrders] = useState([]);
    const [loading, setLoading] = useState(true);
    const [selectedProof, setSelectedProof] = useState(null);
    const [searchQuery, setSearchQuery] = useState("");
    const [viewMode, setViewMode] = useState("batches"); // "batches" | "table"

    const loadSettledOrders = async () => {
        try {
            setLoading(true);
            const res = await FetchAllSettledOrders();
            setOrders(res.data?.orders || []);
        } catch (err) {
            console.error("Failed to fetch settled orders:", err);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        const timer = setTimeout(() => {
            void loadSettledOrders();
        }, 0);
        return () => clearTimeout(timer);
    }, []);

    const { allSettledUnits, payoutBatches, totalSettledPayout } = useMemo(() => {
        const unitsList = [];
        orders.forEach((order) => {
            (order.orderUnits || []).forEach((unit) => {
                if (unit.status === "completed" && unit.settlementStatus === "settled") {
                    unitsList.push({
                        ...unit,
                        orderDocId: order._id,
                        productName: order.productName,
                        brand: order.brand,
                        orderPlatform: order.orderPlatform,
                        productLink: order.productLink,
                        orderPrice: unit.purchasePrice || order.price,
                        teamCode: order.teamCode,
                    });
                }
            });
        });

        const batchesMap = {};
        unitsList.forEach((u) => {
            const batchKey =
                u.settlementBatchId ||
                (u.settlementScreenshot ? `${u.settlementScreenshot}_${u.settledAt}` : `single_${u._id}`);

            if (!batchesMap[batchKey]) {
                batchesMap[batchKey] = {
                    batchKey,
                    screenshot: u.settlementScreenshot,
                    utr: u.settlementMessage,
                    settledAt: u.settledAt,
                    mediatorConfirmedAt: u.mediatorConfirmedAt,
                    settledBy: u.settledBy?.name || "Executive",
                    totalPayout: 0,
                    units: [],
                };
            }
            batchesMap[batchKey].units.push(u);
            batchesMap[batchKey].totalPayout += parseFloat(u.settlementAmount || 0);
        });

        const batches = Object.values(batchesMap).sort(
            (a, b) => new Date(b.mediatorConfirmedAt || b.settledAt || 0) - new Date(a.mediatorConfirmedAt || a.settledAt || 0)
        );
        const total = unitsList.reduce((sum, u) => sum + parseFloat(u.settlementAmount || 0), 0);

        return { allSettledUnits: unitsList, payoutBatches: batches, totalSettledPayout: total };
    }, [orders]);

    const filteredUnits = useMemo(() => {
        const q = searchQuery.toLowerCase().trim();
        if (!q) return allSettledUnits;
        return allSettledUnits.filter(
            (u) =>
                (u.productName && u.productName.toLowerCase().includes(q)) ||
                (u.brand && u.brand.toLowerCase().includes(q)) ||
                (u.orderId && u.orderId.toLowerCase().includes(q)) ||
                (u.reviewerName && u.reviewerName.toLowerCase().includes(q)) ||
                (u.settlementMessage && u.settlementMessage.toLowerCase().includes(q))
        );
    }, [allSettledUnits, searchQuery]);

    const filteredBatches = useMemo(() => {
        const q = searchQuery.toLowerCase().trim();
        if (!q) return payoutBatches;
        return payoutBatches.filter(
            (b) =>
                (b.utr && b.utr.toLowerCase().includes(q)) ||
                b.units.some(
                    (u) =>
                        (u.productName && u.productName.toLowerCase().includes(q)) ||
                        (u.brand && u.brand.toLowerCase().includes(q)) ||
                        (u.orderId && u.orderId.toLowerCase().includes(q)) ||
                        (u.reviewerName && u.reviewerName.toLowerCase().includes(q))
                )
        );
    }, [payoutBatches, searchQuery]);

    return (
        <div className="table-page-container">
            <PipelineStepper role="mediator" />

            {/* Header */}
            <div className="table-page-header">
                <div className="table-header-info">
                    <span className="table-page-badge" style={{ background: "#ecfdf5", color: "#059669", borderColor: "#a7f3d0" }}>
                        Stage 6 · Settled Archive
                    </span>
                    <h1 className="table-page-title">Settled Orders</h1>
                    <p className="table-page-subtitle">
                        Archived orders with payouts confirmed by you.
                    </p>
                </div>
                <div className="table-header-actions">
                    <button
                        type="button"
                        onClick={loadSettledOrders}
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
                        onClick={() => navigate("/mediator-earnings")}
                        className="nav-btn nav-btn-primary"
                    >
                        <WalletIcon size={13} /> Earnings
                    </button>
                </div>
            </div>

            {/* Metrics */}
            <div className="table-metrics-bar">
                <div className="metric-card">
                    <span className="metric-label">Settled Units</span>
                    <span className="metric-value metric-value-emerald">{allSettledUnits.length} Units</span>
                </div>
                <div className="metric-card">
                    <span className="metric-label">Total Received</span>
                    <span className="metric-value metric-value-emerald">₹{totalSettledPayout.toLocaleString("en-IN")}</span>
                </div>
                <div className="metric-card">
                    <span className="metric-label">Payout Batches</span>
                    <span className="metric-value metric-value-primary">{payoutBatches.length}</span>
                </div>
            </div>

            {/* Unified Tabs + Search Controls */}
            <div
                className="saas-card"
                style={{
                    padding: "10px 14px",
                    marginBottom: "16px",
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    flexWrap: "wrap",
                    gap: "10px",
                }}
            >
                <div className="studio-tabs-bar" style={{ marginBottom: 0, borderBottom: "none" }}>
                    <button
                        type="button"
                        onClick={() => setViewMode("batches")}
                        className={`studio-tab-btn ${viewMode === "batches" ? "active" : ""}`}
                    >
                        <CreditCardIcon size={13} />
                        <span>Payout Batches</span>
                        <span className="studio-tab-count">{filteredBatches.length}</span>
                    </button>
                    <button
                        type="button"
                        onClick={() => setViewMode("table")}
                        className={`studio-tab-btn ${viewMode === "table" ? "active" : ""}`}
                    >
                        <FileTextIcon size={13} />
                        <span>Order List</span>
                        <span className="studio-tab-count">{filteredUnits.length}</span>
                    </button>
                </div>

                <div style={{ position: "relative", flex: "1 1 220px", maxWidth: "340px", minWidth: "160px" }}>
                    <SearchIcon size={13} style={{ position: "absolute", left: "10px", top: "50%", transform: "translateY(-50%)", color: "#94a3b8" }} />
                    <input
                        type="text"
                        placeholder="Search Order ID, brand, product, UTR..."
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        className="saas-input"
                        style={{ paddingLeft: "30px" }}
                    />
                </div>
            </div>

            {loading ? (
                <div className="empty-state-card">
                    <div className="empty-state-icon"><ClockIcon size={20} /></div>
                    <h2 className="empty-state-title">Loading Settled Orders...</h2>
                </div>
            ) : allSettledUnits.length === 0 ? (
                <div className="empty-state-card">
                    <div className="empty-state-icon"><CheckCircleIcon size={22} style={{ color: "#059669" }} /></div>
                    <h2 className="empty-state-title">No Settled Orders Yet</h2>
                    <p className="empty-state-text">
                        When you confirm receipt of payments in Completed Orders, they are archived here.
                    </p>
                    <button
                        type="button"
                        onClick={() => navigate("/mediator-completed-orders")}
                        className="table-btn table-btn-primary"
                        style={{ marginTop: "12px" }}
                    >
                        Go to Completed Orders
                    </button>
                </div>
            ) : viewMode === "batches" ? (
                filteredBatches.length === 0 ? (
                    <div className="empty-state-card">
                        <div className="empty-state-icon"><SearchIcon size={20} /></div>
                        <h2 className="empty-state-title">No Matching Payout Batches</h2>
                        <p className="empty-state-text">Try adjusting your search query.</p>
                    </div>
                ) : (
                    <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
                        {filteredBatches.map((batch, bIdx) => (
                            <div
                                key={batch.batchKey || bIdx}
                                style={{
                                    background: "#ffffff",
                                    borderRadius: "12px",
                                    border: "1px solid #cbd5e1",
                                    padding: "14px",
                                    boxShadow: "0 1px 3px rgba(15, 23, 42, 0.04)",
                                }}
                            >
                                {/* Batch Header */}
                                <div
                                    style={{
                                        display: "flex",
                                        justifyContent: "space-between",
                                        alignItems: "center",
                                        flexWrap: "wrap",
                                        gap: "10px",
                                        paddingBottom: "10px",
                                        borderBottom: "1px solid #f1f5f9",
                                        marginBottom: "10px",
                                    }}
                                >
                                    <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap", minWidth: 0 }}>
                                        <div
                                            style={{
                                                background: "#ecfdf5",
                                                color: "#059669",
                                                fontWeight: 800,
                                                fontSize: "15.5px",
                                                padding: "5px 11px",
                                                borderRadius: "8px",
                                                border: "1px solid #a7f3d0",
                                                whiteSpace: "nowrap",
                                            }}
                                        >
                                            ₹{batch.totalPayout.toLocaleString("en-IN")}
                                        </div>
                                        <div style={{ minWidth: 0 }}>
                                            <div style={{ fontSize: "13.5px", fontWeight: 700, color: "#0f172a" }}>
                                                Settlement for {batch.units.length} Unit{batch.units.length === 1 ? "" : "s"}
                                            </div>
                                            <div style={{ fontSize: "11.5px", color: "#64748b", marginTop: "2px", display: "flex", gap: "8px", flexWrap: "wrap" }}>
                                                <span>Paid by: <b>{batch.settledBy}</b></span>
                                                {batch.utr && (
                                                    <span>UTR: <b style={{ color: "#334155" }}>{batch.utr}</b></span>
                                                )}
                                                {batch.mediatorConfirmedAt && (
                                                    <span>Confirmed: {new Date(batch.mediatorConfirmedAt).toLocaleDateString("en-IN")}</span>
                                                )}
                                            </div>
                                        </div>
                                    </div>

                                    {batch.screenshot && (
                                        <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                                            <ProofThumbnail
                                                url={batch.screenshot}
                                                alt="Payout Proof"
                                                size={32}
                                                onClick={() =>
                                                    setSelectedProof({
                                                        url: batch.screenshot,
                                                        title: `Settlement Proof (₹${batch.totalPayout.toLocaleString("en-IN")})`,
                                                    })
                                                }
                                            />
                                            <button
                                                type="button"
                                                onClick={() =>
                                                    setSelectedProof({
                                                        url: batch.screenshot,
                                                        title: `Settlement Proof (₹${batch.totalPayout.toLocaleString("en-IN")})`,
                                                    })
                                                }
                                                className="table-btn table-btn-outline"
                                                style={{ fontSize: "11.5px", padding: "5px 9px" }}
                                            >
                                                View Proof
                                            </button>
                                        </div>
                                    )}
                                </div>

                                {/* Batch Orders Table */}
                                <div className="data-table-responsive" style={{ border: "1px solid #e2e8f0", borderRadius: "8px" }}>
                                    <table className="data-table" style={{ fontSize: "12px" }}>
                                        <thead>
                                            <tr style={{ background: "#f8fafc" }}>
                                                <th>Product</th>
                                                <th>Brand</th>
                                                <th>Platform</th>
                                                <th>Order ID</th>
                                                <th>Reviewer</th>
                                                <th style={{ textAlign: "right" }}>Payout</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {batch.units.map((unit) => (
                                                <tr key={unit._id}>
                                                    <td className="product-name-cell">
                                                        <span className="unx-product-title" title={unit.productName}>
                                                            {compactProductName(unit.productName, 42)}
                                                        </span>
                                                    </td>
                                                    <td>{unit.brand}</td>
                                                    <td>{unit.orderPlatform || "Amazon"}</td>
                                                    <td style={{ color: "#1d4ed8", fontWeight: 700, fontFamily: "var(--mono)", fontSize: "11.5px" }}>
                                                        {unit.orderId || "N/A"}
                                                    </td>
                                                    <td>{unit.reviewerName || "N/A"}</td>
                                                    <td style={{ textAlign: "right", fontWeight: 800, color: "#059669" }}>
                                                        ₹{unit.settlementAmount || 0}
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            </div>
                        ))}
                    </div>
                )
            ) : filteredUnits.length === 0 ? (
                <div className="empty-state-card">
                    <div className="empty-state-icon"><SearchIcon size={20} /></div>
                    <h2 className="empty-state-title">No Matching Units</h2>
                    <p className="empty-state-text">Try adjusting your search query.</p>
                </div>
            ) : (
                <div className="data-table-container">
                    <div className="data-table-responsive">
                        <table className="data-table">
                            <thead>
                                <tr>
                                    <th>Order ID &amp; Date</th>
                                    <th>Product &amp; Brand</th>
                                    <th>Platform</th>
                                    <th>Reviewer</th>
                                    <th style={{ textAlign: "right" }}>Payout</th>
                                    <th>Ref / UTR</th>
                                    <th style={{ textAlign: "center" }}>Proof</th>
                                </tr>
                            </thead>
                            <tbody>
                                {filteredUnits.map((unit) => {
                                    const href = unit.productLink
                                        ? unit.productLink.startsWith("http")
                                            ? unit.productLink
                                            : `https://${unit.productLink}`
                                        : "";
                                    return (
                                        <tr key={unit._id}>
                                            <td>
                                                <div className="unx-cell-stack">
                                                    <span style={{ fontWeight: 700, color: "#1d4ed8", fontFamily: "var(--mono)", fontSize: "12px" }}>
                                                        {unit.orderId || "N/A"}
                                                    </span>
                                                    <span style={{ fontSize: "11px", color: "#64748b" }}>
                                                        {unit.mediatorConfirmedAt
                                                            ? new Date(unit.mediatorConfirmedAt).toLocaleDateString("en-IN")
                                                            : "—"}
                                                    </span>
                                                </div>
                                            </td>
                                            <td className="product-name-cell unx-td-stack">
                                                <div className="unx-cell-stack" style={{ gap: "3px" }}>
                                                    {href ? (
                                                        <a
                                                            href={href}
                                                            target="_blank"
                                                            rel="noreferrer"
                                                            title={unit.productName}
                                                            style={{ display: "inline-flex", alignItems: "center", gap: "4px", textDecoration: "none" }}
                                                        >
                                                            <span className="unx-product-title">
                                                                {compactProductName(unit.productName, 42)}
                                                            </span>
                                                            <ArrowUpRightIcon size={11} style={{ color: "#64748b", flexShrink: 0 }} />
                                                        </a>
                                                    ) : (
                                                        <span className="unx-product-title" title={unit.productName}>
                                                            {compactProductName(unit.productName, 42)}
                                                        </span>
                                                    )}
                                                    <span className="brand-tag" style={{ fontSize: "10.5px", padding: "1px 6px", width: "fit-content" }}>
                                                        {unit.brand}
                                                    </span>
                                                </div>
                                            </td>
                                            <td>
                                                <span className="platform-badge" style={{ fontSize: "11px", padding: "2px 7px" }}>
                                                    {unit.orderPlatform || "Amazon"}
                                                </span>
                                            </td>
                                            <td>{unit.reviewerName || "N/A"}</td>
                                            <td style={{ textAlign: "right", fontWeight: 800, color: "#059669", whiteSpace: "nowrap" }}>
                                                ₹{unit.settlementAmount || 0}
                                            </td>
                                            <td style={{ fontSize: "12px", color: "#475569" }}>{unit.settlementMessage || "—"}</td>
                                            <td className="unx-td-actions" style={{ textAlign: "center" }}>
                                                {unit.settlementScreenshot ? (
                                                    <div style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
                                                        <ProofThumbnail
                                                            url={unit.settlementScreenshot}
                                                            alt="Proof"
                                                            size={26}
                                                            onClick={() =>
                                                                setSelectedProof({
                                                                    url: unit.settlementScreenshot,
                                                                    title: `Proof: Order ${unit.orderId || ""}`,
                                                                })
                                                            }
                                                        />
                                                        <button
                                                            type="button"
                                                            onClick={() =>
                                                                setSelectedProof({
                                                                    url: unit.settlementScreenshot,
                                                                    title: `Proof: Order ${unit.orderId || ""}`,
                                                                })
                                                            }
                                                            className="table-btn table-btn-outline"
                                                            style={{ fontSize: "11px", padding: "4px 8px" }}
                                                        >
                                                            View Proof
                                                        </button>
                                                    </div>
                                                ) : (
                                                    <span style={{ color: "#94a3b8" }}>—</span>
                                                )}
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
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
