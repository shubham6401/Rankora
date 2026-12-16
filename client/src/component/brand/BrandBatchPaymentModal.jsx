import { useState } from "react";
import { submitBrandBatchPayment } from "../../services/brand/orders";
import { PAYMENT_MODES } from "../../utils/campaignConfig";

export default function BrandBatchPaymentModal({
    isOpen,
    order,
    onClose,
    onSuccess,
}) {
    if (!isOpen || !order) return null;

    const pb = order.paymentBreakdown || {};
    const qty = order.quantity || pb.quantity || 1;
    const unitPrice = Number(order.price) || pb.unitPrice || 0;
    const feePerUnit = pb.platformFeePerUnit || 0;
    const addFee = pb.additionalFee || 0;
    const productSubtotal = pb.productSubtotal ?? Math.round(qty * unitPrice);
    const platformFeeTotal = pb.platformFeeTotal ?? Math.round(qty * feePerUnit);
    const totalPayable = pb.totalPayable ?? (productSubtotal + platformFeeTotal + addFee);

    const [paidAmount, setPaidAmount] = useState(
        pb.paidAmount > 0 ? String(pb.paidAmount) : String(totalPayable)
    );
    const [paymentMode, setPaymentMode] = useState(
        pb.paymentMode && pb.paymentMode !== "Payment Pending" ? pb.paymentMode : "UPI"
    );
    const [transactionId, setTransactionId] = useState(pb.transactionId || "");
    const [paymentNotes, setPaymentNotes] = useState(pb.paymentNotes || "");
    const [paymentScreenshot, setPaymentScreenshot] = useState(null);
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState("");

    const paidNum = Math.max(0, Number(paidAmount) || 0);
    const balanceDue = Math.max(0, totalPayable - paidNum);

    const handleSubmit = async (e) => {
        e.preventDefault();
        setError("");

        if (paidNum <= 0 && !transactionId.trim() && !paymentScreenshot) {
            setError("Please enter paid amount, UTR/reference ID, or upload a payment proof screenshot.");
            return;
        }

        try {
            setSubmitting(true);
            const fd = new FormData();
            fd.append("paidAmount", String(paidNum));
            fd.append("paymentMode", paymentMode);
            if (transactionId.trim()) fd.append("transactionId", transactionId.trim());
            if (paymentNotes.trim()) fd.append("paymentNotes", paymentNotes.trim());
            if (paymentScreenshot) fd.append("paymentScreenshot", paymentScreenshot);

            const res = await submitBrandBatchPayment(order._id, fd);
            if (res.data?.success) {
                if (onSuccess) onSuccess(res.data.order);
                onClose();
            }
        } catch (err) {
            console.error("Failed to submit batch payment:", err);
            setError(err.response?.data?.message || "Failed to submit payment.");
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <div
            style={{
                position: "fixed",
                inset: 0,
                backgroundColor: "rgba(15, 23, 42, 0.6)",
                backdropFilter: "blur(3px)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                zIndex: 1150,
                padding: "16px",
            }}
            onClick={onClose}
        >
            <div
                style={{
                    background: "#ffffff",
                    borderRadius: "16px",
                    width: "100%",
                    maxWidth: "560px",
                    maxHeight: "90vh",
                    overflowY: "auto",
                    boxShadow: "0 24px 50px rgba(15, 23, 42, 0.25)",
                    border: "1px solid #e2e8f0",
                }}
                onClick={(e) => e.stopPropagation()}
            >
                <div
                    style={{
                        padding: "16px 20px",
                        borderBottom: "1px solid #e2e8f0",
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                    }}
                >
                    <div>
                        <span style={{ fontSize: "11px", fontWeight: "800", textTransform: "uppercase", color: "#d97706" }}>
                            Step 2 of 3 • Payment Pending → Submit for Anuj Verification
                        </span>
                        <h3 style={{ margin: "2px 0 0", fontSize: "18px", fontWeight: "800", color: "#0f172a" }}>
                            💳 Submit Batch Payment
                        </h3>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        style={{
                            border: "1px solid #e2e8f0",
                            background: "#f8fafc",
                            width: "32px",
                            height: "32px",
                            borderRadius: "8px",
                            cursor: "pointer",
                            fontSize: "15px",
                        }}
                    >
                        ✕
                    </button>
                </div>

                <form onSubmit={handleSubmit} style={{ padding: "18px 20px" }}>
                    {/* Batch & Fee Breakdown */}
                    <div
                        style={{
                            background: "#f8fafc",
                            border: "1px solid #cbd5e1",
                            borderRadius: "10px",
                            padding: "12px 14px",
                            marginBottom: "14px",
                            fontSize: "12.5px",
                        }}
                    >
                        <div style={{ fontWeight: "800", color: "#0f172a", marginBottom: "6px" }}>
                            {order.productName} ({order.orderPlatform})
                        </div>
                        <div style={{ display: "grid", gap: "4px", color: "#475569" }}>
                            <div style={{ display: "flex", justifyContent: "space-between" }}>
                                <span>Product Cost ({qty} × ₹{unitPrice.toLocaleString("en-IN")}):</span>
                                <b>₹{productSubtotal.toLocaleString("en-IN")}</b>
                            </div>
                            <div style={{ display: "flex", justifyContent: "space-between" }}>
                                <span>{order.orderPlatform} Platform Fees ({qty} × ₹{feePerUnit.toLocaleString("en-IN")}):</span>
                                <b>₹{platformFeeTotal.toLocaleString("en-IN")}</b>
                            </div>
                            {addFee > 0 && (
                                <div style={{ display: "flex", justifyContent: "space-between" }}>
                                    <span>Additional Fee:</span>
                                    <b>₹{addFee.toLocaleString("en-IN")}</b>
                                </div>
                            )}
                            <div style={{ display: "flex", justifyContent: "space-between", borderTop: "1px dashed #cbd5e1", paddingTop: "5px", marginTop: "3px", color: "#0f172a", fontWeight: "800", fontSize: "13.5px" }}>
                                <span>Total Payable:</span>
                                <span>₹{totalPayable.toLocaleString("en-IN")}</span>
                            </div>
                        </div>
                    </div>

                    {error && (
                        <div style={{ background: "#fff1f2", border: "1px solid #fecdd3", color: "#be123c", padding: "9px 12px", borderRadius: "8px", fontSize: "12.5px", fontWeight: "700", marginBottom: "12px" }}>
                            {error}
                        </div>
                    )}

                    <div style={{ display: "grid", gap: "12px" }}>
                        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px" }}>
                            <div>
                                <label style={{ display: "block", fontSize: "12px", fontWeight: "700", color: "#334155", marginBottom: "4px" }}>
                                    Paid Amount (₹) <span style={{ color: "#e11d48" }}>*</span>
                                </label>
                                <input
                                    type="number"
                                    min="0"
                                    required
                                    value={paidAmount}
                                    onChange={(e) => setPaidAmount(e.target.value)}
                                    style={{ width: "100%", padding: "8px 10px", borderRadius: "8px", border: "1px solid #cbd5e1", fontSize: "13.5px" }}
                                />
                                <span style={{ fontSize: "11px", color: balanceDue > 0 ? "#d97706" : "#059669", fontWeight: "700" }}>
                                    Balance Due: ₹{balanceDue.toLocaleString("en-IN")}
                                </span>
                            </div>

                            <div>
                                <label style={{ display: "block", fontSize: "12px", fontWeight: "700", color: "#334155", marginBottom: "4px" }}>
                                    Payment Mode
                                </label>
                                <select
                                    value={paymentMode}
                                    onChange={(e) => setPaymentMode(e.target.value)}
                                    style={{ width: "100%", padding: "8px 10px", borderRadius: "8px", border: "1px solid #cbd5e1", fontSize: "13.5px", background: "#fff" }}
                                >
                                    {PAYMENT_MODES.map((m) => (
                                        <option key={m} value={m}>{m}</option>
                                    ))}
                                </select>
                            </div>
                        </div>

                        <div>
                            <label style={{ display: "block", fontSize: "12px", fontWeight: "700", color: "#334155", marginBottom: "4px" }}>
                                Transaction / UTR Reference ID
                            </label>
                            <input
                                type="text"
                                value={transactionId}
                                onChange={(e) => setTransactionId(e.target.value)}
                                placeholder="e.g. UTR1234567890"
                                style={{ width: "100%", padding: "8px 10px", borderRadius: "8px", border: "1px solid #cbd5e1", fontSize: "13.5px" }}
                            />
                        </div>

                        <div>
                            <label style={{ display: "block", fontSize: "12px", fontWeight: "700", color: "#334155", marginBottom: "4px" }}>
                                Upload Payment Proof Screenshot (Image / PDF)
                            </label>
                            <input
                                type="file"
                                accept="image/*,.pdf"
                                onChange={(e) => setPaymentScreenshot(e.target.files?.[0] || null)}
                                style={{ width: "100%", fontSize: "12.5px" }}
                            />
                        </div>

                        <div>
                            <label style={{ display: "block", fontSize: "12px", fontWeight: "700", color: "#334155", marginBottom: "4px" }}>
                                Payment Note for Anuj Kashyap (Optional)
                            </label>
                            <input
                                type="text"
                                value={paymentNotes}
                                onChange={(e) => setPaymentNotes(e.target.value)}
                                placeholder="Optional remarks..."
                                style={{ width: "100%", padding: "8px 10px", borderRadius: "8px", border: "1px solid #cbd5e1", fontSize: "13px" }}
                            />
                        </div>
                    </div>

                    <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", marginTop: "18px" }}>
                        <button
                            type="button"
                            onClick={onClose}
                            style={{ padding: "8px 16px", borderRadius: "8px", border: "1px solid #cbd5e1", background: "#fff", color: "#475569", fontWeight: "700", cursor: "pointer" }}
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            disabled={submitting}
                            style={{ padding: "8px 18px", borderRadius: "8px", border: "none", background: "#059669", color: "#fff", fontWeight: "700", cursor: submitting ? "not-allowed" : "pointer" }}
                        >
                            {submitting ? "Submitting..." : "Submit Payment → Anuj Verification →"}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}
