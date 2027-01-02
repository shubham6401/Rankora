import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import {
    sendBalancePayment,
    fetchMyBalanceTransactions,
    verifyBalanceTransaction,
    rejectBalanceTransaction,
    fetchTeamMediators,
    fetchBalanceBrands,
} from "../../services/balance";
import ProofThumbnail from "../../component/common/ProofThumbnail";
import ProofPreviewModal from "../../component/common/ProofPreviewModal";
import PaymentHistoryModal from "../../component/common/PaymentHistoryModal";
import {
    HistoryIcon,
    UploadIcon,
    CheckIcon,
    SearchIcon,
    ArrowUpRightIcon,
    ArrowDownLeftIcon,
    AvatarInitial,
    XIcon,
    UsersIcon,
    BuildingIcon,
    CalendarIcon,
} from "../../component/common/Icons";
import "../../styles/ordersTable.css";

export default function ExecutiveBalance() {
    const navigate = useNavigate();
    const [partyMode, setPartyMode] = useState("mediator"); // "mediator" | "brand"
    const [transactions, setTransactions] = useState([]);
    const [summary, setSummary] = useState({});
    const [mediators, setMediators] = useState([]);
    const [brands, setBrands] = useState([]);
    const [loading, setLoading] = useState(true);
    const [submitting, setSubmitting] = useState(false);
    const [verifyingId, setVerifyingId] = useState(null);
    const [txFilter, setTxFilter] = useState("all");
    const [txSearch, setTxSearch] = useState("");
    const [dateFilter, setDateFilter] = useState("");
    const [showHistoryModal, setShowHistoryModal] = useState(false);

    // Form state
    const [selectedTargetId, setSelectedTargetId] = useState("");
    const [amount, setAmount] = useState("");
    const [reason, setReason] = useState("Price Increased (Reimbursement to Mediator)");
    const [customReason, setCustomReason] = useState("");
    const [message, setMessage] = useState("");
    const [paymentFile, setPaymentFile] = useState(null);
    const [previewUrl, setPreviewUrl] = useState(null);
    const [modalImage, setModalImage] = useState(null);

    const loadData = async () => {
        try {
            setLoading(true);
            const [txRes, medRes, brandRes] = await Promise.all([
                fetchMyBalanceTransactions(),
                fetchTeamMediators(),
                fetchBalanceBrands().catch(() => ({ data: { brands: [] } })),
            ]);
            setTransactions(txRes.data.transactions || []);
            setSummary(txRes.data.summary || {});
            setMediators(medRes.data.mediators || []);
            setBrands(brandRes.data?.brands || []);
        } catch (err) {
            console.error("Error loading balance data:", err);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        const t = setTimeout(() => {
            loadData();
        }, 0);
        return () => clearTimeout(t);
    }, []);

    useEffect(() => {
        const nextReason =
            partyMode === "brand"
                ? "Cancelled Order Refund Back to Brand"
                : "Price Increased (Reimbursement to Mediator)";
        const t = setTimeout(() => {
            setSelectedTargetId("");
            setReason(nextReason);
        }, 0);
        return () => clearTimeout(t);
    }, [partyMode]);

    const handleFileChange = (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        setPaymentFile(file);
        setPreviewUrl(URL.createObjectURL(file));
    };

    const handleClearFile = () => {
        setPaymentFile(null);
        if (previewUrl) URL.revokeObjectURL(previewUrl);
        setPreviewUrl(null);
    };

    const handleSendBalance = async (e) => {
        e.preventDefault();

        if (!selectedTargetId) {
            alert(partyMode === "brand" ? "Please select a brand partner" : "Please select a mediator");
            return;
        }

        const amtNum = Number(amount);
        if (!amtNum || amtNum <= 0) {
            alert("Please enter a valid amount greater than ₹0");
            return;
        }

        if (!paymentFile) {
            alert("Please attach a payment screenshot as proof");
            return;
        }

        const chosenReason = reason === "Other" ? customReason : reason;
        if (!chosenReason.trim()) {
            alert("Please specify a reason for this payment");
            return;
        }

        const selectedObj =
            partyMode === "brand"
                ? brands.find((b) => b._id === selectedTargetId)
                : mediators.find((m) => m._id === selectedTargetId);
        const labelName = selectedObj?.brand || selectedObj?.name || "";
        const confirmMsg = `Confirm sending ₹${amtNum.toLocaleString("en-IN")} balance payment to ${partyMode === "brand" ? "Brand" : "Mediator"} ${labelName}?`;
        if (!window.confirm(confirmMsg)) return;

        try {
            setSubmitting(true);
            const formData = new FormData();
            formData.append("partyType", partyMode);
            formData.append("receiverId", selectedTargetId);
            formData.append("amount", amtNum);
            formData.append("reason", chosenReason);
            formData.append("message", message);
            formData.append("paymentScreenshot", paymentFile);

            const res = await sendBalancePayment(formData);
            alert(res.data.message || "Balance payment sent successfully!");

            setSelectedTargetId("");
            setAmount("");
            setMessage("");
            setCustomReason("");
            handleClearFile();

            await loadData();
        } catch (err) {
            console.error("Error sending balance:", err);
            alert(err?.response?.data?.message || "Failed to send balance payment");
        } finally {
            setSubmitting(false);
        }
    };

    const handleVerify = async (txId, senderName, amt) => {
        if (!window.confirm(`Verify & accept payment of ₹${amt.toLocaleString("en-IN")} from ${senderName}?`)) return;
        try {
            setVerifyingId(txId);
            const res = await verifyBalanceTransaction(txId);
            alert(res.data.message || "Balance payment verified!");
            await loadData();
        } catch (err) {
            alert(err?.response?.data?.message || "Failed to verify balance payment");
        } finally {
            setVerifyingId(null);
        }
    };

    const handleReject = async (txId, senderName) => {
        const rejectReason = window.prompt(`Enter reason for rejecting payment from ${senderName}:`);
        if (rejectReason === null) return;
        try {
            setVerifyingId(txId);
            const res = await rejectBalanceTransaction(txId, { reason: rejectReason });
            alert(res.data.message || "Balance payment rejected.");
            await loadData();
        } catch (err) {
            alert(err?.response?.data?.message || "Failed to reject balance payment");
        } finally {
            setVerifyingId(null);
        }
    };

    const user = JSON.parse(localStorage.getItem("user") || "{}");
    const myUserId = String(user.id || user._id || "");

    const modeTransactions = transactions.filter((tx) => {
        const isBrandTx = ["executive_to_brand", "brand_to_executive"].includes(tx.direction);
        return partyMode === "brand" ? isBrandTx : !isBrandTx;
    });

    const incomingPending = modeTransactions.filter(
        (tx) => String(tx.receiver?._id || tx.receiver || "") === myUserId && tx.status === "pending"
    );

    const filteredTransactions = modeTransactions.filter((tx) => {
        if (txFilter !== "all" && tx.status !== txFilter) return false;
        if (dateFilter) {
            const dStr = tx.createdAt ? new Date(tx.createdAt).toISOString().split("T")[0] : "";
            if (dStr !== dateFilter) return false;
        }
        if (!txSearch.trim()) return true;
        const q = txSearch.toLowerCase().trim();
        const isSent = String(tx.sender?._id || tx.sender || "") === myUserId;
        const other = isSent ? tx.receiver : tx.sender;
        return (
            (other?.name || "").toLowerCase().includes(q) ||
            (other?.brand || "").toLowerCase().includes(q) ||
            (other?.mediatorCode || "").toLowerCase().includes(q) ||
            (tx.reason || "").toLowerCase().includes(q) ||
            (tx.message || "").toLowerCase().includes(q)
        );
    });

    const historyEvents = transactions.map((tx) => {
        const isSentByMe = String(tx.sender?._id || tx.sender || "") === myUserId;
        const other = isSentByMe ? tx.receiver : tx.sender;
        const isBrandTx = ["executive_to_brand", "brand_to_executive"].includes(tx.direction);
        const otherLabel = other?.brand || other?.name || (isBrandTx ? "Brand" : "Mediator");
        return {
            id: tx._id,
            type: isSentByMe ? "balance_sent" : "balance_returned",
            label: `[${isBrandTx ? "Brand" : "Mediator"}] ${tx.reason || (isSentByMe ? "Sent Out" : "Received In")}`,
            amount: tx.amount,
            status: tx.status,
            date: tx.verifiedAt || tx.createdAt,
            note: tx.message || "",
            screenshot: tx.paymentScreenshot || null,
            counterparty: `${otherLabel}${other?.mediatorCode ? ` (${other.mediatorCode})` : ""}`,
        };
    });

    if (loading) {
        return (
            <div className="table-page-container">
                <div className="empty-state-card">
                    <h2 className="empty-state-title">Loading Balance Settlement Ledger...</h2>
                </div>
            </div>
        );
    }

    return (
        <div className="table-page-container">
            <div className="table-page-header">
                <div className="table-header-info">
                    <span className="table-page-badge">Finance &amp; Two-Way Settlement</span>
                    <h1 className="table-page-title">Balance Settlement (Mediators &amp; Brands)</h1>
                    <p className="table-page-subtitle">
                        Reconcile advance adjustments with Mediators and send/receive balance settlements with Brand Partners.
                    </p>
                </div>
                <div className="table-header-actions">
                    <button
                        type="button"
                        onClick={() => setShowHistoryModal(true)}
                        className="nav-btn nav-btn-outline"
                    >
                        <HistoryIcon size={14} />
                        <span>Grouped History ({transactions.length})</span>
                    </button>
                    <button
                        type="button"
                        onClick={() => navigate("/dashboard-executive")}
                        className="nav-btn nav-btn-primary"
                    >
                        Dashboard
                    </button>
                </div>
            </div>

            {/* MODE SWITCHER: MEDIATOR BALANCE vs BRAND BALANCE PAYMENT */}
            <div style={{ display: "flex", gap: "8px", marginBottom: "16px", flexWrap: "wrap" }}>
                <button
                    type="button"
                    onClick={() => setPartyMode("mediator")}
                    className="saas-btn"
                    style={{
                        background: partyMode === "mediator" ? "#2563eb" : "#ffffff",
                        color: partyMode === "mediator" ? "#ffffff" : "#475569",
                        border: partyMode === "mediator" ? "1px solid #2563eb" : "1px solid #cbd5e1",
                        padding: "8px 16px",
                    }}
                >
                    <UsersIcon size={14} />
                    <span>Mediator Balance ({transactions.filter((tx) => !["executive_to_brand", "brand_to_executive"].includes(tx.direction)).length})</span>
                </button>
                <button
                    type="button"
                    onClick={() => setPartyMode("brand")}
                    className="saas-btn"
                    style={{
                        background: partyMode === "brand" ? "#059669" : "#ffffff",
                        color: partyMode === "brand" ? "#ffffff" : "#475569",
                        border: partyMode === "brand" ? "1px solid #059669" : "1px solid #cbd5e1",
                        padding: "8px 16px",
                    }}
                >
                    <BuildingIcon size={14} />
                    <span>Brand Balance Payment ({transactions.filter((tx) => ["executive_to_brand", "brand_to_executive"].includes(tx.direction)).length})</span>
                </button>
            </div>

            {/* Clean KPI Row */}
            <div className="table-metrics-bar">
                <div className="metric-card">
                    <span className="metric-label">
                        {partyMode === "brand" ? "Paid Back to Brands" : "Paid to Mediators"}
                    </span>
                    <span className="metric-value">
                        ₹{((partyMode === "brand" ? summary.brandSentVerified : summary.mediatorSentVerified) || 0).toLocaleString("en-IN")}
                    </span>
                </div>
                <div className="metric-card">
                    <span className="metric-label">
                        {partyMode === "brand" ? "Received from Brands" : "Refunds Received Back"}
                    </span>
                    <span className="metric-value" style={{ color: "#059669" }}>
                        ₹{((partyMode === "brand" ? summary.brandReceivedVerified : summary.mediatorReceivedVerified) || 0).toLocaleString("en-IN")}
                    </span>
                </div>
                <div className="metric-card">
                    <span className="metric-label">Awaiting Verification</span>
                    <span className="metric-value" style={{ color: incomingPending.length > 0 ? "#b45309" : "#0f172a" }}>
                        {incomingPending.length}
                    </span>
                </div>
                <div className="metric-card">
                    <span className="metric-label">Mode Entries</span>
                    <span className="metric-value">{modeTransactions.length}</span>
                </div>
            </div>

            <div className="split-workspace-grid">
                {/* Left Column: Sticky Transfer Form */}
                <div className="saas-card" style={{ padding: "20px", position: "sticky", top: "16px" }}>
                    <div style={{ marginBottom: "14px", paddingBottom: "12px", borderBottom: "1px solid #f1f5f9" }}>
                        <h2 style={{ margin: "0 0 2px", fontSize: "15.5px", fontWeight: 700, color: "#0f172a" }}>
                            {partyMode === "brand" ? "Send Balance / Refund to Brand" : "Send Balance Reimbursement"}
                        </h2>
                        <p style={{ margin: 0, fontSize: "12px", color: "#64748b" }}>
                            {partyMode === "brand"
                                ? "Record unused budget refund or settlement paid back to a Brand Partner."
                                : "Transfer direct capital top-ups or price-hike reimbursements to a mediator."}
                        </p>
                    </div>

                    <form onSubmit={handleSendBalance} style={{ display: "flex", flexDirection: "column", gap: "13px" }}>
                        <div>
                            <label style={{ display: "block", fontSize: "12px", fontWeight: 600, color: "#334155", marginBottom: "4px" }}>
                                {partyMode === "brand" ? "Select Brand Partner *" : "Select Mediator *"}
                            </label>
                            <select
                                value={selectedTargetId}
                                onChange={(e) => setSelectedTargetId(e.target.value)}
                                required
                                className="saas-select"
                            >
                                <option value="">Choose {partyMode === "brand" ? "brand" : "mediator"}...</option>
                                {partyMode === "brand"
                                    ? brands.map((b) => (
                                          <option key={b._id} value={b._id}>
                                              {b.brand || b.name} ({b.name})
                                          </option>
                                      ))
                                    : mediators.map((med) => (
                                          <option key={med._id} value={med._id}>
                                              {med.name} ({med.mediatorCode})
                                          </option>
                                      ))}
                            </select>
                        </div>

                        <div>
                            <label style={{ display: "block", fontSize: "12px", fontWeight: 600, color: "#334155", marginBottom: "4px" }}>
                                Amount (₹) *
                            </label>
                            <input
                                type="number"
                                min="1"
                                placeholder="e.g. 500"
                                value={amount}
                                onChange={(e) => setAmount(e.target.value)}
                                required
                                className="saas-input"
                            />
                        </div>

                        <div>
                            <label style={{ display: "block", fontSize: "12px", fontWeight: 600, color: "#334155", marginBottom: "4px" }}>
                                Reason *
                            </label>
                            <select value={reason} onChange={(e) => setReason(e.target.value)} className="saas-select">
                                {partyMode === "brand" ? (
                                    <>
                                        <option value="Cancelled Order Refund Back to Brand">Cancelled Order Refund Back to Brand</option>
                                        <option value="Unused Campaign Balance Return">Unused Campaign Balance Return</option>
                                        <option value="Price Drop / Rate Adjustment to Brand">Price Drop / Rate Adjustment to Brand</option>
                                        <option value="Other">Other (Custom reason)</option>
                                    </>
                                ) : (
                                    <>
                                        <option value="Price Increased (Reimbursement to Mediator)">Price Increased (Reimbursement)</option>
                                        <option value="Mediator Used Own Money">Mediator Used Own Money</option>
                                        <option value="Delivery / Platform Charges">Delivery / Platform Charges</option>
                                        <option value="Discrepancy Settlement">Discrepancy Settlement</option>
                                        <option value="Other">Other (Custom reason)</option>
                                    </>
                                )}
                            </select>
                        </div>

                        {reason === "Other" && (
                            <div>
                                <label style={{ display: "block", fontSize: "12px", fontWeight: 600, color: "#334155", marginBottom: "4px" }}>
                                    Custom Reason *
                                </label>
                                <input
                                    type="text"
                                    placeholder="Describe payment reason..."
                                    value={customReason}
                                    onChange={(e) => setCustomReason(e.target.value)}
                                    required
                                    className="saas-input"
                                />
                            </div>
                        )}

                        <div>
                            <label style={{ display: "block", fontSize: "12px", fontWeight: 600, color: "#334155", marginBottom: "4px" }}>
                                UTR / Reference Note (Optional)
                            </label>
                            <input
                                type="text"
                                placeholder="e.g. UPI ref #83728492"
                                value={message}
                                onChange={(e) => setMessage(e.target.value)}
                                className="saas-input"
                            />
                        </div>

                        <div>
                            <label style={{ display: "block", fontSize: "12px", fontWeight: 600, color: "#334155", marginBottom: "5px" }}>
                                Payment Proof (Image / PDF) *
                            </label>
                            <input
                                type="file"
                                accept="image/*,application/pdf"
                                id="exec-balance-file"
                                onChange={handleFileChange}
                                style={{ display: "none" }}
                            />
                            <label
                                htmlFor="exec-balance-file"
                                style={{
                                    display: "flex",
                                    alignItems: "center",
                                    justifyContent: "center",
                                    gap: "7px",
                                    padding: "10px 12px",
                                    background: paymentFile ? "#ecfdf5" : "#f8fafc",
                                    color: paymentFile ? "#047857" : "#475569",
                                    border: `1px dashed ${paymentFile ? "#10b981" : "#cbd5e1"}`,
                                    borderRadius: "8px",
                                    cursor: "pointer",
                                    fontWeight: 600,
                                    fontSize: "12.5px",
                                    textAlign: "center",
                                }}
                            >
                                <UploadIcon size={14} />
                                <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                                    {paymentFile ? paymentFile.name : "Upload Screenshot or PDF"}
                                </span>
                            </label>

                            {previewUrl && (
                                <div style={{ display: "flex", alignItems: "center", gap: "8px", marginTop: "8px", padding: "6px 8px", background: "#f8fafc", borderRadius: "7px", border: "1px solid #e2e8f0" }}>
                                    <ProofThumbnail src={previewUrl} fileName={paymentFile?.name} size={36} onClick={() => setModalImage(previewUrl)} />
                                    <button type="button" onClick={() => setModalImage(previewUrl)} className="table-btn table-btn-outline" style={{ fontSize: "11px" }}>
                                        Preview
                                    </button>
                                    <button type="button" onClick={handleClearFile} className="table-btn table-btn-danger" style={{ fontSize: "11px", marginLeft: "auto" }}>
                                        <XIcon size={12} /> Remove
                                    </button>
                                </div>
                            )}
                        </div>

                        <button
                            type="submit"
                            disabled={submitting}
                            className="saas-btn"
                            style={{
                                width: "100%",
                                padding: "10px 14px",
                                marginTop: "2px",
                                background: partyMode === "brand" ? "#059669" : "#2563eb",
                                color: "#ffffff",
                            }}
                        >
                            {submitting
                                ? "Submitting Transfer..."
                                : partyMode === "brand"
                                  ? "Send Balance Payment to Brand"
                                  : "Send Balance Payment to Mediator"}
                        </button>
                    </form>
                </div>

                {/* Right Column: Pending Verification + Ledger Table */}
                <div style={{ display: "flex", flexDirection: "column", gap: "18px", minWidth: 0 }}>
                    {incomingPending.length > 0 && (
                        <div className="saas-card" style={{ padding: "18px 20px", borderColor: "#fde68a", background: "#fffdf7" }}>
                            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "10px" }}>
                                <h2 style={{ margin: 0, fontSize: "15px", fontWeight: 700, color: "#0f172a" }}>
                                    Incoming Payments Awaiting Verification ({incomingPending.length})
                                </h2>
                                <span className="dot-pill" style={{ background: "#fffbeb", color: "#92400e", borderColor: "#fde68a" }}>
                                    <span className="dot" style={{ background: "#d97706" }} /> Action Needed
                                </span>
                            </div>
                            <div style={{ display: "grid", gap: "10px" }}>
                                {incomingPending.map((tx) => {
                                    const senderLabel = tx.sender?.brand || tx.sender?.name || "Sender";
                                    return (
                                        <div
                                            key={tx._id}
                                            style={{
                                                backgroundColor: "#ffffff",
                                                border: "1px solid #e2e8f0",
                                                borderRadius: "8px",
                                                padding: "12px 14px",
                                                display: "flex",
                                                justifyContent: "space-between",
                                                alignItems: "center",
                                                flexWrap: "wrap",
                                                gap: "12px",
                                            }}
                                        >
                                            <div style={{ display: "flex", gap: "12px", alignItems: "center" }}>
                                                <ProofThumbnail src={tx.paymentScreenshot} size={46} onClick={() => setModalImage(tx.paymentScreenshot)} />
                                                <div>
                                                    <div style={{ fontSize: "13.5px", fontWeight: 700, color: "#0f172a" }}>
                                                        {senderLabel}{" "}
                                                        {tx.sender?.mediatorCode && (
                                                            <span style={{ color: "#64748b", fontWeight: 500, fontFamily: "var(--mono)" }}>
                                                                ({tx.sender.mediatorCode})
                                                            </span>
                                                        )}
                                                    </div>
                                                    <div style={{ fontSize: "13px", fontWeight: 700, color: "#059669", marginTop: "2px" }}>
                                                        ₹{(tx.amount || 0).toLocaleString("en-IN")}{" "}
                                                        <span style={{ fontWeight: 500, color: "#64748b", fontSize: "12px" }}>· {tx.reason}</span>
                                                    </div>
                                                    {tx.message && <div style={{ fontSize: "11.5px", color: "#475569", marginTop: "2px" }}>{tx.message}</div>}
                                                </div>
                                            </div>
                                            <div style={{ display: "flex", gap: "6px" }}>
                                                <button
                                                    type="button"
                                                    onClick={() => handleVerify(tx._id, senderLabel, tx.amount)}
                                                    disabled={verifyingId === tx._id}
                                                    className="table-btn table-btn-primary"
                                                    style={{ background: "#059669", borderColor: "#059669" }}
                                                >
                                                    <CheckIcon size={12} />
                                                    <span>{verifyingId === tx._id ? "..." : "Accept"}</span>
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => handleReject(tx._id, senderLabel)}
                                                    disabled={verifyingId === tx._id}
                                                    className="table-btn table-btn-danger"
                                                >
                                                    Reject
                                                </button>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        </div>
                    )}

                    {/* Ledger Table with Date Filter */}
                    <div className="data-table-container" style={{ marginBottom: 0 }}>
                        <div style={{ padding: "14px 16px", borderBottom: "1px solid #eaecf0", display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "10px" }}>
                            <h2 style={{ margin: 0, fontSize: "15px", fontWeight: 700, color: "#0f172a" }}>
                                {partyMode === "brand" ? "Brand Balance Ledger" : "Mediator Settlement Ledger"} ({filteredTransactions.length})
                            </h2>
                            <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", alignItems: "center" }}>
                                <div style={{ display: "flex", alignItems: "center", gap: "4px", border: "1px solid #cbd5e1", borderRadius: "6px", padding: "3px 8px", background: "#fff" }}>
                                    <CalendarIcon size={12} style={{ color: "#2563eb" }} />
                                    <input
                                        type="date"
                                        value={dateFilter}
                                        onChange={(e) => setDateFilter(e.target.value)}
                                        style={{ border: "none", outline: "none", fontSize: "12px" }}
                                    />
                                    {dateFilter && (
                                        <button type="button" onClick={() => setDateFilter("")} style={{ border: "none", background: "transparent", cursor: "pointer", fontSize: "11px", color: "#dc2626" }}>✕</button>
                                    )}
                                </div>
                                <div style={{ position: "relative" }}>
                                    <SearchIcon size={13} style={{ position: "absolute", left: "10px", top: "50%", transform: "translateY(-50%)", color: "#94a3b8" }} />
                                    <input
                                        type="text"
                                        placeholder={`Search ${partyMode}...`}
                                        value={txSearch}
                                        onChange={(e) => setTxSearch(e.target.value)}
                                        className="saas-input"
                                        style={{ paddingLeft: "28px", minWidth: "170px", paddingTop: "6px", paddingBottom: "6px" }}
                                    />
                                </div>
                                <select
                                    value={txFilter}
                                    onChange={(e) => setTxFilter(e.target.value)}
                                    className="saas-select"
                                    style={{ width: "auto", paddingTop: "6px", paddingBottom: "6px" }}
                                >
                                    <option value="all">All Statuses</option>
                                    <option value="verified">Verified</option>
                                    <option value="pending">Pending</option>
                                    <option value="rejected">Rejected</option>
                                </select>
                            </div>
                        </div>

                        {filteredTransactions.length === 0 ? (
                            <div style={{ padding: "36px 20px", textAlign: "center", color: "#64748b", fontSize: "13px" }}>
                                No balance transactions match your filter.
                            </div>
                        ) : (
                            <div className="data-table-responsive">
                                <table className="data-table">
                                    <thead>
                                        <tr>
                                            <th>Date</th>
                                            <th>{partyMode === "brand" ? "Brand Partner" : "Mediator"}</th>
                                            <th>Type</th>
                                            <th style={{ textAlign: "right" }}>Amount</th>
                                            <th>Reason</th>
                                            <th style={{ textAlign: "center" }}>Proof</th>
                                            <th style={{ textAlign: "center" }}>Status</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {filteredTransactions.map((tx) => {
                                            const isSentByMe = String(tx.sender?._id || tx.sender) === String(user.id);
                                            const otherParty = isSentByMe ? tx.receiver : tx.sender;
                                            const otherName = otherParty?.brand || otherParty?.name || "Counterparty";

                                            const dotColor = tx.status === "verified" ? "#059669" : tx.status === "rejected" ? "#dc2626" : "#d97706";
                                            const pillBg = tx.status === "verified" ? "#ecfdf5" : tx.status === "rejected" ? "#fef2f2" : "#fffbeb";
                                            const pillColor = tx.status === "verified" ? "#065f46" : tx.status === "rejected" ? "#991b1b" : "#92400e";

                                            return (
                                                <tr key={tx._id}>
                                                    <td style={{ color: "#64748b", fontSize: "12px" }}>
                                                        {new Date(tx.createdAt).toLocaleDateString("en-IN")}
                                                    </td>
                                                    <td>
                                                        <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                                                            <AvatarInitial name={otherName} size={26} />
                                                            <div>
                                                                <div style={{ fontWeight: 600, color: "#0f172a" }}>{otherName}</div>
                                                                {otherParty?.mediatorCode && (
                                                                    <div style={{ fontSize: "11px", color: "#64748b", fontFamily: "var(--mono)" }}>{otherParty.mediatorCode}</div>
                                                                )}
                                                            </div>
                                                        </div>
                                                    </td>
                                                    <td>
                                                        <span style={{ display: "inline-flex", alignItems: "center", gap: "4px", fontSize: "12px", fontWeight: 600, color: isSentByMe ? "#2563eb" : "#059669" }}>
                                                            {isSentByMe ? <ArrowUpRightIcon size={13} /> : <ArrowDownLeftIcon size={13} />}
                                                            {isSentByMe ? "Paid Out" : "Received In"}
                                                        </span>
                                                    </td>
                                                    <td style={{ textAlign: "right", fontWeight: 700, color: "#0f172a" }}>
                                                        ₹{(tx.amount || 0).toLocaleString("en-IN")}
                                                    </td>
                                                    <td style={{ maxWidth: "230px", whiteSpace: "normal" }}>
                                                        <div style={{ color: "#0f172a", fontWeight: 500, fontSize: "12.5px" }}>{tx.reason}</div>
                                                        {tx.message && <div style={{ fontSize: "11px", color: "#64748b" }}>{tx.message}</div>}
                                                    </td>
                                                    <td style={{ textAlign: "center" }}>
                                                        {tx.paymentScreenshot ? (
                                                            <div style={{ display: "inline-flex" }}>
                                                                <ProofThumbnail src={tx.paymentScreenshot} size={30} onClick={() => setModalImage(tx.paymentScreenshot)} />
                                                            </div>
                                                        ) : "—"}
                                                    </td>
                                                    <td style={{ textAlign: "center" }}>
                                                        <span className="dot-pill" style={{ background: pillBg, color: pillColor, textTransform: "capitalize" }}>
                                                            <span className="dot" style={{ background: dotColor }} />
                                                            {tx.status}
                                                        </span>
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </div>
                </div>
            </div>

            <ProofPreviewModal isOpen={!!modalImage} onClose={() => setModalImage(null)} fileUrl={modalImage} title="Payment Proof" />

            <PaymentHistoryModal
                isOpen={showHistoryModal}
                onClose={() => setShowHistoryModal(false)}
                title="Executive Balance Payment History"
                subtitle="Date-filtered, grouped record of Mediator and Brand balance transfers & settlements"
                events={historyEvents}
            />
        </div>
    );
}
