import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import {
    sendBalancePayment,
    fetchMyBalanceTransactions,
    verifyBalanceTransaction,
    rejectBalanceTransaction,
    fetchTeamMediators,
} from "../../services/balance";
import ProofThumbnail from "../../component/common/ProofThumbnail";
import ProofPreviewModal from "../../component/common/ProofPreviewModal";
import PaymentHistoryModal from "../../component/common/PaymentHistoryModal";
import {
    HistoryIcon,
    UploadIcon,
    SearchIcon,
    ArrowUpRightIcon,
    ArrowDownLeftIcon,
    AvatarInitial,
    CheckIcon,
    XIcon,
} from "../../component/common/Icons";
import "../../styles/ordersTable.css";

export default function ExecutiveBalance() {
    const navigate = useNavigate();
    const [loading, setLoading] = useState(true);
    const [submitting, setSubmitting] = useState(false);
    const [verifyingId, setVerifyingId] = useState(null);
    const [mediators, setMediators] = useState([]);
    const [transactions, setTransactions] = useState([]);
    const [summary, setSummary] = useState({
        totalSentVerified: 0,
        totalReceivedVerified: 0,
        netBalance: 0,
        pendingIncomingCount: 0,
        pendingOutgoingCount: 0,
    });
    const [txFilter, setTxFilter] = useState("all");
    const [txSearch, setTxSearch] = useState("");
    const [showHistoryModal, setShowHistoryModal] = useState(false);

    // Form state
    const [selectedMediatorId, setSelectedMediatorId] = useState("");
    const [amount, setAmount] = useState("");
    const [reason, setReason] = useState("Price Increased (Reimbursement to Mediator)");
    const [customReason, setCustomReason] = useState("");
    const [message, setMessage] = useState("");
    const [paymentFile, setPaymentFile] = useState(null);
    const [previewUrl, setPreviewUrl] = useState(null);
    const [modalImage, setModalImage] = useState(null);

    useEffect(() => {
        loadData();
    }, []);

    const loadData = async () => {
        try {
            setLoading(true);
            const [txRes, medRes] = await Promise.all([
                fetchMyBalanceTransactions(),
                fetchTeamMediators(),
            ]);
            setTransactions(txRes.data.transactions || []);
            setSummary(txRes.data.summary || {});
            setMediators(medRes.data.mediators || []);
        } catch (err) {
            console.error("Error loading balance data:", err);
        } finally {
            setLoading(false);
        }
    };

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

        if (!selectedMediatorId) {
            alert("Please select a mediator");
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

        const selectedMed = mediators.find((m) => m._id === selectedMediatorId);
        const confirmMsg = `Confirm sending balance payment of ₹${amtNum.toLocaleString()} to mediator ${selectedMed?.name || ""}?`;
        if (!window.confirm(confirmMsg)) return;

        try {
            setSubmitting(true);
            const formData = new FormData();
            formData.append("receiverId", selectedMediatorId);
            formData.append("amount", amtNum);
            formData.append("reason", chosenReason);
            formData.append("message", message);
            formData.append("paymentScreenshot", paymentFile);

            const res = await sendBalancePayment(formData);
            alert(res.data.message || "Balance payment sent successfully!");

            // Reset form
            setSelectedMediatorId("");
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
        const confirmMsg = `Verify & accept refund payment of ₹${amt.toLocaleString()} from ${senderName}?`;
        if (!window.confirm(confirmMsg)) return;

        try {
            setVerifyingId(txId);
            const res = await verifyBalanceTransaction(txId);
            alert(res.data.message || "Balance payment verified successfully!");
            await loadData();
        } catch (err) {
            console.error("Error verifying balance:", err);
            alert(err?.response?.data?.message || "Failed to verify balance payment");
        } finally {
            setVerifyingId(null);
        }
    };

    const handleReject = async (txId, senderName) => {
        const rejectReason = window.prompt(`Enter reason for rejecting payment from ${senderName}:`);
        if (rejectReason === null) return; // cancelled

        try {
            setVerifyingId(txId);
            const res = await rejectBalanceTransaction(txId, { reason: rejectReason });
            alert(res.data.message || "Balance payment rejected.");
            await loadData();
        } catch (err) {
            console.error("Error rejecting balance:", err);
            alert(err?.response?.data?.message || "Failed to reject balance payment");
        } finally {
            setVerifyingId(null);
        }
    };

    const user = JSON.parse(localStorage.getItem("user") || "{}");
    const incomingPending = transactions.filter(
        (tx) => tx.receiver?._id === user.id && tx.status === "pending"
    );
    const filteredTransactions = transactions.filter((tx) => {
        if (txFilter !== "all" && tx.status !== txFilter) return false;
        if (!txSearch.trim()) return true;
        const q = txSearch.toLowerCase().trim();
        const isSent = tx.sender?._id === user.id;
        const other = isSent ? tx.receiver : tx.sender;
        return (
            (other?.name || "").toLowerCase().includes(q) ||
            (other?.mediatorCode || "").toLowerCase().includes(q) ||
            (tx.reason || "").toLowerCase().includes(q) ||
            (tx.message || "").toLowerCase().includes(q)
        );
    });
    const historyEvents = transactions.map((tx) => {
        const isSentByMe = tx.sender?._id === user.id;
        const other = isSentByMe ? tx.receiver : tx.sender;
        return {
            id: tx._id,
            type: isSentByMe ? "balance_sent" : "balance_returned",
            label: tx.reason || (isSentByMe ? "Sent to Mediator" : "Refund from Mediator"),
            amount: tx.amount,
            status: tx.status,
            date: tx.verifiedAt || tx.createdAt,
            note: tx.message || "",
            screenshot: tx.paymentScreenshot || null,
            counterparty: `${other?.name || "Mediator"}${other?.mediatorCode ? ` (${other.mediatorCode})` : ""}`,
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
            {/* Editorial Finance Header */}
            <div className="table-page-header">
                <div className="table-header-info">
                    <span className="table-page-badge">Finance &amp; Reconciliation</span>
                    <h1 className="table-page-title">Balance Settlement</h1>
                    <p className="table-page-subtitle">
                        Reimburse mediators for price increases or verify leftover advance refunds with complete audit proof.
                    </p>
                </div>
                <div className="table-header-actions">
                    <button
                        type="button"
                        onClick={() => setShowHistoryModal(true)}
                        className="nav-btn nav-btn-outline"
                    >
                        <HistoryIcon size={14} />
                        <span>Payment History ({transactions.length})</span>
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

            {/* Clean KPI Row */}
            <div className="table-metrics-bar">
                <div className="metric-card">
                    <span className="metric-label">Paid to Mediators</span>
                    <span className="metric-value">₹{(summary.totalSentVerified || 0).toLocaleString("en-IN")}</span>
                </div>
                <div className="metric-card">
                    <span className="metric-label">Refunds Received Back</span>
                    <span className="metric-value" style={{ color: "#059669" }}>
                        ₹{(summary.totalReceivedVerified || 0).toLocaleString("en-IN")}
                    </span>
                </div>
                <div className="metric-card">
                    <span className="metric-label">Awaiting Verification</span>
                    <span className="metric-value" style={{ color: incomingPending.length > 0 ? "#b45309" : "#111827" }}>
                        {incomingPending.length}
                    </span>
                </div>
                <div className="metric-card">
                    <span className="metric-label">Total Ledger Entries</span>
                    <span className="metric-value">{transactions.length}</span>
                </div>
            </div>

            {/* Dribbble #6 Retro-Modern + #2 Finance 2-Column Workspace */}
            <div className="split-workspace-grid">
                {/* Left Column: Sticky Transfer Form */}
                <div className="saas-card" style={{ padding: "20px", position: "sticky", top: "16px" }}>
                    <div style={{ marginBottom: "14px", paddingBottom: "12px", borderBottom: "1px solid #f3f4f6" }}>
                        <h2 style={{ margin: "0 0 2px", fontSize: "15.5px", fontWeight: 700, color: "#111827" }}>
                            Send Balance Reimbursement
                        </h2>
                        <p style={{ margin: 0, fontSize: "12px", color: "#6b7280" }}>
                            Transfer direct capital top-ups or price-hike reimbursements to a mediator.
                        </p>
                    </div>

                    <form onSubmit={handleSendBalance} style={{ display: "flex", flexDirection: "column", gap: "13px" }}>
                        <div>
                            <label style={{ display: "block", fontSize: "12px", fontWeight: 600, color: "#374151", marginBottom: "4px" }}>
                                Select Mediator *
                            </label>
                            <select
                                value={selectedMediatorId}
                                onChange={(e) => setSelectedMediatorId(e.target.value)}
                                required
                                className="saas-select"
                            >
                                <option value="">Choose mediator...</option>
                                {mediators.map((med) => (
                                    <option key={med._id} value={med._id}>
                                        {med.name} ({med.mediatorCode})
                                    </option>
                                ))}
                            </select>
                        </div>

                        <div>
                            <label style={{ display: "block", fontSize: "12px", fontWeight: 600, color: "#374151", marginBottom: "4px" }}>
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
                            <label style={{ display: "block", fontSize: "12px", fontWeight: 600, color: "#374151", marginBottom: "4px" }}>
                                Reason *
                            </label>
                            <select value={reason} onChange={(e) => setReason(e.target.value)} className="saas-select">
                                <option value="Price Increased (Reimbursement to Mediator)">Price Increased (Reimbursement)</option>
                                <option value="Mediator Used Own Money">Mediator Used Own Money</option>
                                <option value="Delivery / Platform Charges">Delivery / Platform Charges</option>
                                <option value="Discrepancy Settlement">Discrepancy Settlement</option>
                                <option value="Other">Other (Custom reason)</option>
                            </select>
                        </div>

                        {reason === "Other" && (
                            <div>
                                <label style={{ display: "block", fontSize: "12px", fontWeight: 600, color: "#374151", marginBottom: "4px" }}>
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
                            <label style={{ display: "block", fontSize: "12px", fontWeight: 600, color: "#374151", marginBottom: "4px" }}>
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
                            <label style={{ display: "block", fontSize: "12px", fontWeight: 600, color: "#374151", marginBottom: "5px" }}>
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
                                    background: paymentFile ? "#ecfdf5" : "#f9fafb",
                                    color: paymentFile ? "#065f46" : "#4b5563",
                                    border: `1px dashed ${paymentFile ? "#10b981" : "#d1d5db"}`,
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
                                <div style={{ display: "flex", alignItems: "center", gap: "8px", marginTop: "8px", padding: "6px 8px", background: "#f9fafb", borderRadius: "7px", border: "1px solid #e5e7eb" }}>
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
                            className="saas-btn saas-btn-primary"
                            style={{ width: "100%", padding: "10px 14px", marginTop: "2px" }}
                        >
                            {submitting ? "Submitting Transfer..." : "Send Balance Payment"}
                        </button>
                    </form>
                </div>

                {/* Right Column: Pending Verification + Ledger Table */}
                <div style={{ display: "flex", flexDirection: "column", gap: "18px", minWidth: 0 }}>
                    {incomingPending.length > 0 && (
                        <div className="saas-card" style={{ padding: "18px 20px", borderColor: "#fde68a", background: "#fffdf7" }}>
                            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "10px" }}>
                                <h2 style={{ margin: 0, fontSize: "15px", fontWeight: 700, color: "#111827" }}>
                                    Incoming Refunds Awaiting Verification ({incomingPending.length})
                                </h2>
                                <span className="dot-pill" style={{ background: "#fffbeb", color: "#92400e", borderColor: "#fde68a" }}>
                                    <span className="dot" style={{ background: "#d97706" }} /> Action Needed
                                </span>
                            </div>
                            <div style={{ display: "grid", gap: "10px" }}>
                                {incomingPending.map((tx) => (
                                    <div
                                        key={tx._id}
                                        style={{
                                            backgroundColor: "#ffffff",
                                            border: "1px solid #e5e7eb",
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
                                                <div style={{ fontSize: "13.5px", fontWeight: 700, color: "#111827" }}>
                                                    {tx.sender?.name} <span style={{ color: "#6b7280", fontWeight: 500, fontFamily: "var(--mono)" }}>({tx.sender?.mediatorCode})</span>
                                                </div>
                                                <div style={{ fontSize: "13px", fontWeight: 700, color: "#111827", marginTop: "2px" }}>
                                                    ₹{(tx.amount || 0).toLocaleString("en-IN")}{" "}
                                                    <span style={{ fontWeight: 500, color: "#6b7280", fontSize: "12px" }}>· {tx.reason}</span>
                                                </div>
                                                {tx.message && <div style={{ fontSize: "11.5px", color: "#4b5563", marginTop: "2px" }}>{tx.message}</div>}
                                            </div>
                                        </div>
                                        <div style={{ display: "flex", gap: "6px" }}>
                                            <button
                                                type="button"
                                                onClick={() => handleVerify(tx._id, tx.sender?.name, tx.amount)}
                                                disabled={verifyingId === tx._id}
                                                className="table-btn table-btn-primary"
                                                style={{ background: "#059669", borderColor: "#059669" }}
                                            >
                                                <CheckIcon size={12} />
                                                <span>{verifyingId === tx._id ? "..." : "Accept"}</span>
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => handleReject(tx._id, tx.sender?.name)}
                                                disabled={verifyingId === tx._id}
                                                className="table-btn table-btn-danger"
                                            >
                                                Reject
                                            </button>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}

                    {/* Dribbble #6 DataGrid Ledger */}
                    <div className="data-table-container" style={{ marginBottom: 0 }}>
                        <div style={{ padding: "14px 16px", borderBottom: "1px solid #eaecf0", display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "10px" }}>
                            <div>
                                <h2 style={{ margin: 0, fontSize: "15px", fontWeight: 700, color: "#111827" }}>
                                    Settlement Ledger ({filteredTransactions.length})
                                </h2>
                            </div>
                            <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", alignItems: "center" }}>
                                <div style={{ position: "relative" }}>
                                    <SearchIcon size={13} style={{ position: "absolute", left: "10px", top: "50%", transform: "translateY(-50%)", color: "#9ca3af" }} />
                                    <input
                                        type="text"
                                        placeholder="Search mediator or reason..."
                                        value={txSearch}
                                        onChange={(e) => setTxSearch(e.target.value)}
                                        className="saas-input"
                                        style={{ paddingLeft: "28px", minWidth: "195px", paddingTop: "6px", paddingBottom: "6px" }}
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
                            <div style={{ padding: "36px 20px", textAlign: "center", color: "#6b7280", fontSize: "13px" }}>
                                No balance transactions match your filter.
                            </div>
                        ) : (
                            <div className="data-table-responsive">
                                <table className="data-table">
                                    <thead>
                                        <tr>
                                            <th>Date</th>
                                            <th>Mediator</th>
                                            <th>Type</th>
                                            <th style={{ textAlign: "right" }}>Amount</th>
                                            <th>Reason</th>
                                            <th style={{ textAlign: "center" }}>Proof</th>
                                            <th style={{ textAlign: "center" }}>Status</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {filteredTransactions.map((tx) => {
                                            const isSentByMe = tx.sender?._id === user.id;
                                            const otherParty = isSentByMe ? tx.receiver : tx.sender;

                                            const dotColor = tx.status === "verified" ? "#059669" : tx.status === "rejected" ? "#dc2626" : "#d97706";
                                            const pillBg = tx.status === "verified" ? "#ecfdf5" : tx.status === "rejected" ? "#fef2f2" : "#fffbeb";
                                            const pillColor = tx.status === "verified" ? "#065f46" : tx.status === "rejected" ? "#991b1b" : "#92400e";

                                            return (
                                                <tr key={tx._id}>
                                                    <td style={{ color: "#6b7280", fontSize: "12px" }}>
                                                        {new Date(tx.createdAt).toLocaleDateString("en-IN")}
                                                    </td>
                                                    <td>
                                                        <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                                                            <AvatarInitial name={otherParty?.name || "M"} size={26} />
                                                            <div>
                                                                <div style={{ fontWeight: 600, color: "#111827" }}>{otherParty?.name}</div>
                                                                <div style={{ fontSize: "11px", color: "#6b7280", fontFamily: "var(--mono)" }}>{otherParty?.mediatorCode}</div>
                                                            </div>
                                                        </div>
                                                    </td>
                                                    <td>
                                                        <span style={{ display: "inline-flex", alignItems: "center", gap: "4px", fontSize: "12px", fontWeight: 600, color: isSentByMe ? "#374151" : "#065f46" }}>
                                                            {isSentByMe ? <ArrowUpRightIcon size={13} /> : <ArrowDownLeftIcon size={13} />}
                                                            {isSentByMe ? "Sent Out" : "Refund In"}
                                                        </span>
                                                    </td>
                                                    <td style={{ textAlign: "right", fontWeight: 700, color: "#111827" }}>
                                                        ₹{(tx.amount || 0).toLocaleString("en-IN")}
                                                    </td>
                                                    <td style={{ maxWidth: "230px", whiteSpace: "normal" }}>
                                                        <div style={{ color: "#111827", fontWeight: 500, fontSize: "12.5px" }}>{tx.reason}</div>
                                                        {tx.message && <div style={{ fontSize: "11px", color: "#6b7280" }}>{tx.message}</div>}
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
                subtitle="Complete record of price-adjustment reimbursements sent and mediator refunds verified"
                events={historyEvents}
            />
        </div>
    );
}
