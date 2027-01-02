import { useEffect, useMemo, useState } from "react";
import { fetchSettledOrders } from "../../services/executive/order";
import { useNavigate } from "react-router-dom";
import PipelineStepper from "../../component/layout/PipelineStepper";
import ProofThumbnail from "../../component/common/ProofThumbnail";
import ProofPreviewModal from "../../component/common/ProofPreviewModal";
import { compactProductName } from "../../utils/formatters";
import {
    ClockIcon,
    CreditCardIcon,
    FileTextIcon,
    SearchIcon,
    WalletIcon,
    RefreshIcon,
} from "../../component/common/Icons";
import "../../styles/ordersTable.css";

export default function SettledOrders() {
    const navigate = useNavigate();
    const [orders, setOrders] = useState([]);
    const [loading, setLoading] = useState(true);
    const [previewProof, setPreviewProof] = useState(null);
    const [searchQuery, setSearchQuery] = useState("");
    const [brandFilter, setBrandFilter] = useState("all");
    const [mediatorFilter, setMediatorFilter] = useState("all");
    const [viewMode, setViewMode] = useState("batches"); // "batches" | "table"

    const loadOrders = async () => {
        try {
            setLoading(true);
            const response = await fetchSettledOrders();
            setOrders(response.data?.orders || []);
        } catch (err) {
            console.error("Error loading settled orders:", err);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        const timer = setTimeout(() => {
            void loadOrders();
        }, 0);
        return () => clearTimeout(timer);
    }, []);

    const { settledUnits, payoutBatches, uniqueMediators, uniqueBrands, warehouseSettled, emptySettled, totalSettledAmount } = useMemo(() => {
        const unitsList = [];
        orders.forEach((order) => {
            (order.orderUnits || []).forEach((unit) => {
                if (unit.settlementStatus === "settled") {
                    unitsList.push({
                        ...unit,
                        orderId: unit.orderId || order.orderId || "N/A",
                        productName: order.productName,
                        brand: order.brand,
                        orderPlatform: order.orderPlatform,
                        masterPrice: order.price,
                        teamCode: order.teamCode,
                        orderCreatedAt: order.createdAt,
                        parentOrder: order,
                    });
                }
            });
        });

        const batchesMap = {};
        const medMap = {};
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
                    mediatorName: u.mediatorId?.name || "Mediator",
                    mediatorCode: u.mediatorId?.mediatorCode || "",
                    teamCode: u.teamCode || "",
                    totalPayout: 0,
                    units: [],
                };
            }
            batchesMap[batchKey].units.push(u);
            batchesMap[batchKey].totalPayout += parseFloat(u.settlementAmount || 0);

            const mId = u.mediatorId?._id?.toString() || u.mediatorId?.toString();
            if (mId && !medMap[mId]) {
                medMap[mId] = {
                    id: mId,
                    name: u.mediatorId?.name || "Mediator",
                    mediatorCode: u.mediatorId?.mediatorCode || "",
                };
            }
        });

        const batches = Object.values(batchesMap).sort(
            (a, b) => new Date(b.mediatorConfirmedAt || b.settledAt || 0) - new Date(a.mediatorConfirmedAt || a.settledAt || 0)
        );

        return {
            settledUnits: unitsList,
            payoutBatches: batches,
            uniqueMediators: Object.values(medMap),
            uniqueBrands: Array.from(new Set(unitsList.map((u) => u.brand).filter(Boolean))),
            warehouseSettled: unitsList.filter((u) => u.unitType === "warehouse").length,
            emptySettled: unitsList.filter((u) => u.unitType === "empty").length,
            totalSettledAmount: unitsList.reduce((acc, u) => acc + (parseFloat(u.settlementAmount) || 0), 0),
        };
    }, [orders]);

    const filteredUnits = useMemo(() => {
        const q = searchQuery.toLowerCase().trim();
        return settledUnits.filter((u) => {
            if (brandFilter !== "all" && u.brand?.toLowerCase() !== brandFilter.toLowerCase()) return false;
            if (mediatorFilter !== "all") {
                const mId = u.mediatorId?._id?.toString() || u.mediatorId?.toString();
                if (mId !== mediatorFilter) return false;
            }
            if (!q) return true;
            return (
                (u.orderId && u.orderId.toLowerCase().includes(q)) ||
                (u.productName && u.productName.toLowerCase().includes(q)) ||
                (u.mediatorId?.name && u.mediatorId.name.toLowerCase().includes(q)) ||
                (u.mediatorId?.mediatorCode && u.mediatorId.mediatorCode.toLowerCase().includes(q)) ||
                (u.settlementMessage && u.settlementMessage.toLowerCase().includes(q))
            );
        });
    }, [settledUnits, brandFilter, mediatorFilter, searchQuery]);

    const filteredBatches = useMemo(() => {
        const q = searchQuery.toLowerCase().trim();
        return payoutBatches.filter((b) => {
            if (mediatorFilter !== "all") {
                const matchesMed = b.units.some(
                    (u) => (u.mediatorId?._id?.toString() || u.mediatorId?.toString()) === mediatorFilter
                );
                if (!matchesMed) return false;
            }
            if (brandFilter !== "all") {
                const matchesBrand = b.units.some((u) => u.brand?.toLowerCase() === brandFilter.toLowerCase());
                if (!matchesBrand) return false;
            }
            if (!q) return true;
            return (
                (b.utr && b.utr.toLowerCase().includes(q)) ||
                (b.mediatorName && b.mediatorName.toLowerCase().includes(q)) ||
                (b.mediatorCode && b.mediatorCode.toLowerCase().includes(q)) ||
                b.units.some(
                    (u) =>
                        (u.productName && u.productName.toLowerCase().includes(q)) ||
                        (u.orderId && u.orderId.toLowerCase().includes(q)) ||
                        (u.reviewerName && u.reviewerName.toLowerCase().includes(q))
                )
            );
        });
    }, [payoutBatches, brandFilter, mediatorFilter, searchQuery]);

    return (
        <div className="table-page-container">
            <PipelineStepper role="executive" />

            {/* Header */}
            <div className="table-page-header">
                <div className="table-header-info">
                    <span className="table-page-badge" style={{ background: "#ecfdf5", color: "#059669", borderColor: "#a7f3d0" }}>
                        Stage 8 · Executive Settled
                    </span>
                    <h1 className="table-page-title">Settled Orders</h1>
                    <p className="table-page-subtitle">
                        Archived payouts settled and confirmed by mediators.
                    </p>
                </div>
                <div className="table-header-actions">
                    <button type="button" className="nav-btn nav-btn-default" onClick={loadOrders}>
                        <RefreshIcon size={13} /> Refresh
                    </button>
                    <button
                        type="button"
                        className="nav-btn nav-btn-default"
                        onClick={() => navigate("/dashboard-executive")}
                    >
                        Dashboard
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

            {/* Metrics */}
            <div className="table-metrics-bar">
                <div className="metric-card">
                    <span className="metric-label">Settled Units</span>
                    <span className="metric-value metric-value-emerald">{settledUnits.length} Units</span>
                </div>
                <div className="metric-card">
                    <span className="metric-label">Payout Settled</span>
                    <span className="metric-value metric-value-emerald">₹{totalSettledAmount.toLocaleString("en-IN")}</span>
                </div>
                <div className="metric-card">
                    <span className="metric-label">Payout Batches</span>
                    <span className="metric-value metric-value-primary">{payoutBatches.length} Batches</span>
                </div>
                <div className="metric-card">
                    <span className="metric-label">Classification</span>
                    <div style={{ display: "flex", gap: "6px", flexWrap: "wrap", marginTop: "4px" }}>
                        <span className="unit-spec-chip warehouse">{warehouseSettled} WH</span>
                        <span className="unit-spec-chip empty">{emptySettled} Empty</span>
                    </div>
                </div>
            </div>

            {/* Filters Toolbar */}
            <div
                className="saas-card"
                style={{
                    padding: "10px 14px",
                    marginBottom: "16px",
                    display: "flex",
                    flexDirection: "column",
                    gap: "10px",
                }}
            >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "10px" }}>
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
                            <span>All Units</span>
                            <span className="studio-tab-count">{filteredUnits.length}</span>
                        </button>
                    </div>

                    <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap", flex: "1 1 280px", justifyContent: "flex-end" }}>
                        <div style={{ position: "relative", flex: "1 1 200px", minWidth: "160px" }}>
                            <SearchIcon size={13} style={{ position: "absolute", left: "10px", top: "50%", transform: "translateY(-50%)", color: "#94a3b8" }} />
                            <input
                                type="text"
                                placeholder="Search orders, UTR, mediator..."
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                className="saas-input"
                                style={{ paddingLeft: "30px" }}
                            />
                        </div>

                        <select
                            value={mediatorFilter}
                            onChange={(e) => setMediatorFilter(e.target.value)}
                            className="saas-select"
                            style={{ flex: "1 1 150px", maxWidth: "200px" }}
                        >
                            <option value="all">All Mediators ({uniqueMediators.length})</option>
                            {uniqueMediators.map((m) => (
                                <option key={m.id} value={m.id}>
                                    {m.name} {m.mediatorCode ? `(${m.mediatorCode})` : ""}
                                </option>
                            ))}
                        </select>

                        <select
                            value={brandFilter}
                            onChange={(e) => setBrandFilter(e.target.value)}
                            className="saas-select"
                            style={{ flex: "1 1 130px", maxWidth: "180px" }}
                        >
                            <option value="all">All Brands ({uniqueBrands.length})</option>
                            {uniqueBrands.map((b) => (
                                <option key={b} value={b}>
                                    {b}
                                </option>
                            ))}
                        </select>

                        {(brandFilter !== "all" || mediatorFilter !== "all" || searchQuery.trim()) && (
                            <button
                                type="button"
                                onClick={() => {
                                    setBrandFilter("all");
                                    setMediatorFilter("all");
                                    setSearchQuery("");
                                }}
                                className="table-btn table-btn-danger"
                                style={{ padding: "5px 10px", fontSize: "11.5px" }}
                            >
                                Reset
                            </button>
                        )}
                    </div>
                </div>
            </div>

            {loading ? (
                <div className="empty-state-card">
                    <div className="empty-state-icon"><ClockIcon size={20} /></div>
                    <h2 className="empty-state-title">Loading Settled Orders...</h2>
                </div>
            ) : viewMode === "batches" ? (
                filteredBatches.length === 0 ? (
                    <div className="empty-state-card">
                        <div className="empty-state-icon"><WalletIcon size={20} /></div>
                        <h3 className="empty-state-title">No Settled Payouts Found</h3>
                        <p className="empty-state-text">No settled payouts matched your search/filter.</p>
                    </div>
                ) : (
                    <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
                        {filteredBatches.map((batch, idx) => (
                            <div
                                key={batch.batchKey || idx}
                                style={{
                                    background: "#ffffff",
                                    borderRadius: "12px",
                                    border: "1.5px solid #a7f3d0",
                                    padding: "14px",
                                    boxShadow: "0 2px 6px rgba(16, 185, 129, 0.05)",
                                }}
                            >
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
                                                padding: "5px 12px",
                                                borderRadius: "8px",
                                                border: "1px solid #a7f3d0",
                                                whiteSpace: "nowrap",
                                            }}
                                        >
                                            ₹{batch.totalPayout.toLocaleString("en-IN")}
                                        </div>
                                        <div style={{ minWidth: 0 }}>
                                            <div style={{ fontSize: "13.5px", fontWeight: 700, color: "#0f172a" }}>
                                                {batch.mediatorName} {batch.mediatorCode ? `(${batch.mediatorCode})` : ""} • {batch.units.length} Order{batch.units.length === 1 ? "" : "s"}
                                            </div>
                                            <div style={{ fontSize: "11.5px", color: "#64748b", marginTop: "2px", display: "flex", gap: "8px", flexWrap: "wrap" }}>
                                                {batch.settledAt && (
                                                    <span>Settled: <b>{new Date(batch.settledAt).toLocaleDateString("en-IN")}</b></span>
                                                )}
                                                {batch.mediatorConfirmedAt && (
                                                    <span style={{ color: "#059669", fontWeight: 600 }}>
                                                        Confirmed: {new Date(batch.mediatorConfirmedAt).toLocaleDateString("en-IN")}
                                                    </span>
                                                )}
                                                {batch.utr && (
                                                    <span>UTR: <b style={{ color: "#334155" }}>{batch.utr}</b></span>
                                                )}
                                            </div>
                                        </div>
                                    </div>

                                    {batch.screenshot && (
                                        <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                                            <ProofThumbnail
                                                url={batch.screenshot}
                                                alt="Payout Receipt"
                                                size={32}
                                                onClick={() =>
                                                    setPreviewProof({
                                                        url: batch.screenshot,
                                                        title: `Payout Proof: ₹${batch.totalPayout.toLocaleString("en-IN")}`,
                                                    })
                                                }
                                            />
                                            <button
                                                type="button"
                                                onClick={() =>
                                                    setPreviewProof({
                                                        url: batch.screenshot,
                                                        title: `Payout Proof: ₹${batch.totalPayout.toLocaleString("en-IN")}`,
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
                                                        {unit.orderId}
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
                    <div className="empty-state-icon"><WalletIcon size={20} /></div>
                    <h3 className="empty-state-title">No Settled Orders Found</h3>
                    <p className="empty-state-text">No settled orders matched your criteria.</p>
                </div>
            ) : (
                <div className="data-table-container">
                    <div className="data-table-responsive">
                        <table className="data-table">
                            <thead>
                                <tr>
                                    <th>Order ID &amp; Date</th>
                                    <th>Product &amp; Brand</th>
                                    <th>Mediator</th>
                                    <th>Reviewer</th>
                                    <th style={{ textAlign: "right" }}>Payout</th>
                                    <th>Proof</th>
                                    <th>UTR</th>
                                </tr>
                            </thead>
                            <tbody>
                                {filteredUnits.map((unit) => {
                                    const proofUrl = unit.settlementScreenshot;
                                    return (
                                        <tr key={unit._id}>
                                            <td>
                                                <div className="unx-cell-stack">
                                                    <span style={{ fontWeight: 700, color: "#1d4ed8", fontFamily: "var(--mono)", fontSize: "12px" }}>
                                                        {unit.orderId}
                                                    </span>
                                                    <span style={{ fontSize: "11px", color: "#64748b" }}>
                                                        {unit.settledAt ? new Date(unit.settledAt).toLocaleDateString("en-IN") : "—"}
                                                    </span>
                                                </div>
                                            </td>
                                            <td className="product-name-cell unx-td-stack">
                                                <div className="unx-cell-stack" style={{ gap: "3px" }}>
                                                    <span className="unx-product-title" title={unit.productName}>
                                                        {compactProductName(unit.productName, 42)}
                                                    </span>
                                                    <span style={{ fontSize: "11px", color: "#64748b" }}>
                                                        {unit.brand} · {unit.orderPlatform || "Amazon"}
                                                    </span>
                                                </div>
                                            </td>
                                            <td>
                                                <div className="unx-cell-stack">
                                                    <span style={{ fontWeight: 600 }}>{unit.mediatorId?.name || "Mediator"}</span>
                                                    <span style={{ fontSize: "11px", color: "#64748b" }}>{unit.mediatorId?.mediatorCode || "N/A"}</span>
                                                </div>
                                            </td>
                                            <td>{unit.reviewerName || "N/A"}</td>
                                            <td style={{ textAlign: "right", color: "#059669", fontWeight: 800, whiteSpace: "nowrap" }}>
                                                ₹{unit.settlementAmount !== undefined ? unit.settlementAmount : 0}
                                            </td>
                                            <td>
                                                {proofUrl ? (
                                                    <ProofThumbnail
                                                        url={proofUrl}
                                                        alt="Proof"
                                                        size={28}
                                                        onClick={() =>
                                                            setPreviewProof({
                                                                url: proofUrl,
                                                                title: `Payout Proof: Order ${unit.orderId}`,
                                                            })
                                                        }
                                                    />
                                                ) : (
                                                    <span style={{ fontSize: "11px", color: "#94a3b8" }}>—</span>
                                                )}
                                            </td>
                                            <td>
                                                {unit.settlementMessage ? (
                                                    <span style={{ fontSize: "11.5px", background: "#f1f5f9", padding: "2px 6px", borderRadius: "4px" }}>
                                                        {unit.settlementMessage}
                                                    </span>
                                                ) : (
                                                    "—"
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
