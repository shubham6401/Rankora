import { useState, useEffect } from "react";
import {
    sendBalancePayment,
    fetchMyBalanceTransactions,
    verifyBalanceTransaction,
    rejectBalanceTransaction,
    fetchBalanceExecutives,
} from "../../services/balance";
import ProofThumbnail from "../common/ProofThumbnail";
import ProofPreviewModal from "../common/ProofPreviewModal";
import PaymentHistoryModal from "../common/PaymentHistoryModal";
import {
    UploadIcon,
    CheckIcon,
    HistoryIcon,
    CalendarIcon,
    ArrowUpRightIcon,
    ArrowDownLeftIcon,
    XIcon,
} from "../common/Icons";

export default function BrandBalancePanel() {
    const user = JSON.parse(localStorage.getItem("user") || "{}");
    const [transactions, setTransactions] = useState([]);
    const [summary, setSummary] = useState({});
    const [executives, setExecutives] = useState([]);
    const [loading, setLoading] = useState(true);
    const [submitting, setSubmitting] = useState(false);
    const [verifyingId, setVerifyingId] = useState(null);
    const [dateFilter, setDateFilter] = useState("");
    const [statusFilter, setStatusFilter] = useState("all");
    const [showHistoryModal, setShowHistoryModal] = useState(false);

    const [selectedExecId, setSelectedExecId] = useState("");
    const [amount, setAmount] = useState("");
    const [reason, setReason] = useState("Campaign Balance Payment to Executive");
    const [message, setMessage] = useState("");
    const [paymentFile, setPaymentFile] = useState(null);
    const [previewUrl, setPreviewUrl] = useState(null);
    const [modalImage, setModalImage] = useState(null);

    const loadData = async () => {
        try {
            setLoading(true);
            const [txRes, execRes] = await Promise.all([
                fetchMyBalanceTransactions("brand"),
                fetchBalanceExecutives().catch(() => ({ data: { executives: [] } })),
            ]);
            setTransactions(txRes.data?.transactions || []);
            setSummary(txRes.data?.summary || {});
            const execList = execRes.data?.executives || [];
            setExecutives(execList);
            if (!selectedExecId && execList.length > 0) {
                setSelectedExecId(execList[0]._id);
            }
        } catch (err) {
            console.error("Failed to fetch brand balance data:", err);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        const timer = setTimeout(() => {
            void loadData();
        }, 0);
        return () => clearTimeout(timer);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const handleFileChange = (e) => {
        const f = e.target.files?.[0];
        if (!f) return;
        setPaymentFile(f);
        setPreviewUrl(URL.createObjectURL(f));
    };

    const handleSend = async (e) => {
        e.preventDefault();
        const amt = Number(amount);
        if (!amt || amt <= 0) {
            alert("Enter a valid positive amount (₹).");
            return;
        }
        if (!paymentFile) {
            alert("Please attach payment proof screenshot.");
            return;
        }
        try {
            setSubmitting(true);
            const fd = new FormData();
            if (selectedExecId) fd.append("receiverId", selectedExecId);
            fd.append("partyType", "brand");
            fd.append("amount", amt);
            fd.append("reason", reason);
            fd.append("message", message);
            fd.append("paymentScreenshot", paymentFile);

            const res = await sendBalancePayment(fd);
            alert(res.data?.message || "Brand balance payment sent to Executive!");
            setAmount("");
            setMessage("");
            setPaymentFile(null);
            if (previewUrl) URL.revokeObjectURL(previewUrl);
            setPreviewUrl(null);
            await loadData();
        } catch (err) {
            alert(err?.response?.data?.message || "Failed to send brand balance payment");
        } finally {
            setSubmitting(false);
        }
    };

    const handleVerify = async (tx) => {
        if (!window.confirm(`Verify incoming refund/balance of ₹${(tx.amount || 0).toLocaleString("en-IN")}?`)) return;
        try {
            setVerifyingId(tx._id);
            await verifyBalanceTransaction(tx._id);
            await loadData();
        } catch (err) {
            alert(err?.response?.data?.message || "Verification failed");
        } finally {
            setVerifyingId(null);
        }
    };

    const handleReject = async (tx) => {
        const r = window.prompt("Enter reason for rejection:");
        if (r === null) return;
        try {
            setVerifyingId(tx._id);
            await rejectBalanceTransaction(tx._id, { reason: r });
            await loadData();
        } catch (err) {
            alert(err?.response?.data?.message || "Rejection failed");
        } finally {
            setVerifyingId(null);
        }
    };

    const incomingPending = transactions.filter(
        (tx) => String(tx.receiver?._id || tx.receiver) === String(user.id) && tx.status === "pending"
    );

    const filteredTx = transactions.filter((tx) => {
        if (statusFilter !== "all" && tx.status !== statusFilter) return false;
        if (dateFilter) {
            const dStr = tx.createdAt ? new Date(tx.createdAt).toISOString().split("T")[0] : "";
            if (dStr !== dateFilter) return false;
        }
        return true;
    });

    const myUserId = String(user.id || user._id || "");
    const historyEvents = transactions.map((tx) => {
        const isSent = String(tx.sender?._id || tx.sender || "") === myUserId;
        const other = isSent ? tx.receiver : tx.sender;
        return {
            id: tx._id,
            type: isSent ? "balance_sent" : "balance_returned",
            label: tx.reason || (isSent ? "Paid to Executive" : "Refund from Executive"),
            amount: tx.amount,
            status: tx.status,
            date: tx.verifiedAt || tx.createdAt,
            note: tx.message || "",
            screenshot: tx.paymentScreenshot || null,
            counterparty: other?.name || "Executive",
        };
    });

    return (
        <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))", gap: "12px" }}>
                <div className="saas-card" style={{ padding: "14px 16px" }}>
                    <div style={{ fontSize: "11px", fontWeight: 700, color: "#64748b", textTransform: "uppercase" }}>Paid to Executive</div>
                    <div style={{ fontSize: "21px", fontWeight: 800, color: "#2563eb", marginTop: "3px" }}>
                        ₹{(summary.brandSentVerified || summary.totalSentVerified || 0).toLocaleString("en-IN")}
                    </div>
                </div>
                <div className="saas-card" style={{ padding: "14px 16px" }}>
                    <div style={{ fontSize: "11px", fontWeight: 700, color: "#64748b", textTransform: "uppercase" }}>Refunds Received</div>
                    <div style={{ fontSize: "21px", fontWeight: 800, color: "#059669", marginTop: "3px" }}>
                        ₹{(summary.brandReceivedVerified || summary.totalReceivedVerified || 0).toLocaleString("en-IN")}
                    </div>
                </div>
                <div className="saas-card" style={{ padding: "14px 16px" }}>
                    <div style={{ fontSize: "11px", fontWeight: 700, color: "#64748b", textTransform: "uppercase" }}>Pending Verification</div>
                    <div style={{ fontSize: "21px", fontWeight: 800, color: incomingPending.length > 0 ? "#d97706" : "#0f172a", marginTop: "3px" }}>
                        {incomingPending.length}
                    </div>
                </div>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "flex-end" }}>
                    <button
                        type="button"
                        onClick={() => setShowHistoryModal(true)}
                        className="saas-btn"
                        style={{ background: "#eff6ff", color: "#1d4ed8", border: "1px solid #bfdbfe" }}
                    >
                        <HistoryIcon size={14} /> Grouped Balance History ({transactions.length})
                    </button>
                </div>
            </div>

            <div className="split-workspace-grid">
                {/* Send Brand Balance Payment to Executive */}
                <div className="saas-card" style={{ padding: "18px 20px" }}>
                    <h3 style={{ margin: "0 0 4px", fontSize: "15.5px", fontWeight: 800, color: "#0f172a" }}>
                        Pay Balance to Executive
                    </h3>
                    <p style={{ margin: "0 0 12px", fontSize: "12px", color: "#64748b" }}>
                        Settle additional campaign dues, platform adjustments, or reimbursements directly with Executive.
                    </p>

                    <form onSubmit={handleSend} style={{ display: "flex", flexDirection: "column", gap: "11px" }}>
                        <div>
                            <label style={{ fontSize: "12px", fontWeight: 600, color: "#334155", display: "block", marginBottom: "4px" }}>Executive Recipient *</label>
                            <select value={selectedExecId} onChange={(e) => setSelectedExecId(e.target.value)} className="saas-select" required>
                                <option value="">Select Executive...</option>
                                {executives.map((ex) => (
                                    <option key={ex._id} value={ex._id}>
                                        {ex.name} ({ex.teamCode})
                                    </option>
                                ))}
                            </select>
                        </div>
                        <div>
                            <label style={{ fontSize: "12px", fontWeight: 600, color: "#334155", display: "block", marginBottom: "4px" }}>Amount (₹) *</label>
                            <input type="number" min="1" className="saas-input" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="e.g. 2500" required />
                        </div>
                        <div>
                            <label style={{ fontSize: "12px", fontWeight: 600, color: "#334155", display: "block", marginBottom: "4px" }}>Reason *</label>
                            <select value={reason} onChange={(e) => setReason(e.target.value)} className="saas-select">
                                <option value="Campaign Balance Payment to Executive">Campaign Balance Payment to Executive</option>
                                <option value="Additional Campaign Charges Settlement">Additional Campaign Charges Settlement</option>
                                <option value="Price Difference Adjustment">Price Difference Adjustment</option>
                                <option value="Advance Fund Deposit">Advance Fund Deposit</option>
                            </select>
                        </div>
                        <div>
                            <label style={{ fontSize: "12px", fontWeight: 600, color: "#334155", display: "block", marginBottom: "4px" }}>UTR / Ref Note</label>
                            <input type="text" className="saas-input" value={message} onChange={(e) => setMessage(e.target.value)} placeholder="UTR / Ref..." />
                        </div>
                        <div>
                            <input type="file" id="brand-bal-file" accept="image/*,application/pdf" onChange={handleFileChange} style={{ display: "none" }} />
                            <label
                                htmlFor="brand-bal-file"
                                style={{
                                    display: "flex",
                                    alignItems: "center",
                                    justifyContent: "center",
                                    gap: "6px",
                                    padding: "9px 12px",
                                    borderRadius: "8px",
                                    border: `1px dashed ${paymentFile ? "#10b981" : "#cbd5e1"}`,
                                    background: paymentFile ? "#ecfdf5" : "#f8fafc",
                                    color: paymentFile ? "#047857" : "#475569",
                                    cursor: "pointer",
                                    fontSize: "12.5px",
                                    fontWeight: 600,
                                }}
                            >
                                <UploadIcon size={14} /> {paymentFile ? paymentFile.name : "Upload Payment Proof *"}
                            </label>
                            {previewUrl && (
                                <div style={{ display: "flex", gap: "8px", alignItems: "center", marginTop: "8px" }}>
                                    <ProofThumbnail src={previewUrl} size={34} onClick={() => setModalImage(previewUrl)} />
                                    <button
                                        type="button"
                                        onClick={() => { setPaymentFile(null); setPreviewUrl(null); }}
                                        style={{ border: "none", background: "transparent", color: "#dc2626", fontSize: "11.5px", fontWeight: 700, cursor: "pointer" }}
                                    >
                                        <XIcon size={12} /> Clear
                                    </button>
                                </div>
                            )}
                        </div>
                        <button type="submit" disabled={submitting} className="saas-btn" style={{ background: "#2563eb", color: "#ffffff", padding: "10px" }}>
                            {submitting ? "Submitting..." : "Send Balance Payment to Executive"}
                        </button>
                    </form>
                </div>

                {/* Incoming Refunds & Ledger */}
                <div style={{ display: "flex", flexDirection: "column", gap: "16px", minWidth: 0 }}>
                    {incomingPending.length > 0 && (
                        <div className="saas-card" style={{ padding: "16px 18px", borderColor: "#fde68a", background: "#fffdf7" }}>
                            <h3 style={{ margin: "0 0 10px", fontSize: "14.5px", fontWeight: 800, color: "#0f172a" }}>
                                Refunds / Payments From Executive Awaiting Your Confirmation ({incomingPending.length})
                            </h3>
                            <div style={{ display: "grid", gap: "10px" }}>
                                {incomingPending.map((tx) => (
                                    <div key={tx._id} style={{ background: "#ffffff", border: "1px solid #e2e8f0", borderRadius: "8px", padding: "10px 14px", display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "10px" }}>
                                        <div style={{ display: "flex", gap: "10px", alignItems: "center" }}>
                                            <ProofThumbnail src={tx.paymentScreenshot} size={42} onClick={() => setModalImage(tx.paymentScreenshot)} />
                                            <div>
                                                <div style={{ fontWeight: 700, fontSize: "13px", color: "#0f172a" }}>
                                                    ₹{(tx.amount || 0).toLocaleString("en-IN")} from {tx.sender?.name || "Executive"}
                                                </div>
                                                <div style={{ fontSize: "11.5px", color: "#64748b" }}>{tx.reason} {tx.message ? `· ${tx.message}` : ""}</div>
                                            </div>
                                        </div>
                                        <div style={{ display: "flex", gap: "6px" }}>
                                            <button type="button" onClick={() => handleVerify(tx)} disabled={verifyingId === tx._id} className="saas-btn" style={{ background: "#059669", color: "#ffffff", padding: "6px 11px", fontSize: "12px" }}>
                                                <CheckIcon size={12} /> Confirm
                                            </button>
                                            <button type="button" onClick={() => handleReject(tx)} disabled={verifyingId === tx._id} className="saas-btn saas-btn-danger" style={{ padding: "6px 10px", fontSize: "12px" }}>
                                                Reject
                                            </button>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}

                    <div className="data-table-container" style={{ marginBottom: 0 }}>
                        <div style={{ padding: "12px 16px", borderBottom: "1px solid #eaecf0", display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "8px" }}>
                            <h3 style={{ margin: 0, fontSize: "14.5px", fontWeight: 700, color: "#0f172a" }}>
                                Brand Balance Ledger ({filteredTx.length})
                            </h3>
                            <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
                                <div style={{ display: "flex", alignItems: "center", gap: "4px", border: "1px solid #cbd5e1", borderRadius: "6px", padding: "3px 8px", background: "#fff" }}>
                                    <CalendarIcon size={12} style={{ color: "#2563eb" }} />
                                    <input type="date" value={dateFilter} onChange={(e) => setDateFilter(e.target.value)} style={{ border: "none", outline: "none", fontSize: "12px" }} />
                                    {dateFilter && <button type="button" onClick={() => setDateFilter("")} style={{ border: "none", background: "transparent", cursor: "pointer", fontSize: "11px" }}>✕</button>}
                                </div>
                                <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="saas-select" style={{ width: "auto", paddingTop: "5px", paddingBottom: "5px" }}>
                                    <option value="all">All Statuses</option>
                                    <option value="verified">Verified</option>
                                    <option value="pending">Pending</option>
                                    <option value="rejected">Rejected</option>
                                </select>
                            </div>
                        </div>

                        {loading ? (
                            <div style={{ padding: "32px", textAlign: "center", color: "#64748b" }}>Loading ledger...</div>
                        ) : filteredTx.length === 0 ? (
                            <div style={{ padding: "36px", textAlign: "center", color: "#64748b", fontSize: "13px" }}>
                                No brand balance settlements recorded yet.
                            </div>
                        ) : (
                            <div className="data-table-responsive">
                                <table className="data-table">
                                    <thead>
                                        <tr>
                                            <th>Date</th>
                                            <th>Counterparty</th>
                                            <th>Direction</th>
                                            <th style={{ textAlign: "right" }}>Amount</th>
                                            <th>Reason</th>
                                            <th style={{ textAlign: "center" }}>Proof</th>
                                            <th style={{ textAlign: "center" }}>Status</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {filteredTx.map((tx) => {
                                            const isSent = String(tx.sender?._id || tx.sender) === String(user.id);
                                            const other = isSent ? tx.receiver : tx.sender;
                                            return (
                                                <tr key={tx._id}>
                                                    <td style={{ fontSize: "12px", color: "#64748b" }}>{new Date(tx.createdAt).toLocaleDateString("en-IN")}</td>
                                                    <td style={{ fontWeight: 600, color: "#0f172a" }}>{other?.name || "Executive"}</td>
                                                    <td>
                                                        <span style={{ display: "inline-flex", alignItems: "center", gap: "4px", fontSize: "12px", fontWeight: 600, color: isSent ? "#2563eb" : "#059669" }}>
                                                            {isSent ? <ArrowUpRightIcon size={13} /> : <ArrowDownLeftIcon size={13} />}
                                                            {isSent ? "Paid to Exec" : "Refund from Exec"}
                                                        </span>
                                                    </td>
                                                    <td style={{ textAlign: "right", fontWeight: 700, color: "#0f172a" }}>₹{(tx.amount || 0).toLocaleString("en-IN")}</td>
                                                    <td style={{ fontSize: "12px", color: "#334155" }}>{tx.reason}</td>
                                                    <td style={{ textAlign: "center" }}>
                                                        {tx.paymentScreenshot ? <ProofThumbnail src={tx.paymentScreenshot} size={28} onClick={() => setModalImage(tx.paymentScreenshot)} /> : "—"}
                                                    </td>
                                                    <td style={{ textAlign: "center", fontWeight: 700, fontSize: "11.5px", color: tx.status === "verified" ? "#059669" : tx.status === "rejected" ? "#dc2626" : "#d97706", textTransform: "capitalize" }}>
                                                        {tx.status}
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

            <ProofPreviewModal isOpen={!!modalImage} onClose={() => setModalImage(null)} fileUrl={modalImage} title="Balance Payment Proof" />
            <PaymentHistoryModal
                isOpen={showHistoryModal}
                onClose={() => setShowHistoryModal(false)}
                title={`${user.brand || user.name || "Brand"} — Balance Settlement History`}
                subtitle="Grouped & date-filtered history of all balance payments between Brand and Executive"
                events={historyEvents}
            />
        </div>
    );
}
