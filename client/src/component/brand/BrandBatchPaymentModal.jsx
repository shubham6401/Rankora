import { useState, useMemo } from "react";
import { submitBrandBatchPayment, submitCombinedBrandBatchPayment } from "../../services/brand/orders";
import { PAYMENT_MODES, resolveInclusiveUnitPrice } from "../../utils/campaignConfig";

export default function BrandBatchPaymentModal({
    isOpen,
    order = null,
    orders = null, // Support paying multiple selected batches together ("Select & Pay Together")
    onClose,
    onSuccess,
}) {
    if (!isOpen) return null;
    const targetOrders = Array.isArray(orders) && orders.length > 0 ? orders : order ? [order] : [];
    if (targetOrders.length === 0) return null;

    const modalKey = targetOrders.map((o) => o._id).join("-");
    return (
        <BrandBatchPaymentModalContent
            key={modalKey}
            targetOrders={targetOrders}
            onClose={onClose}
            onSuccess={onSuccess}
        />
    );
}

function BrandBatchPaymentModalContent({ targetOrders, onClose, onSuccess }) {
    const isCombined = targetOrders.length > 1;
    const primaryOrder = targetOrders[0] || {};

    const batchSummaries = useMemo(() => {
        return targetOrders.map((ord) => {
            const pb = ord.paymentBreakdown || {};
            const qty = ord.quantity || pb.quantity || 1;
            const baseUnit = Number(ord.basePrice ?? pb.unitPrice ?? ord.price) || 0;
            const feePerUnit = Number(pb.platformFeePerUnit) || 0;
            const addPerUnit =
                Number(pb.additionalFeePerUnit) ||
                (qty > 0 && pb.additionalFee ? Number((pb.additionalFee / qty).toFixed(2)) : 0);
            const inclusiveUnit = resolveInclusiveUnitPrice(ord) || Number((baseUnit + feePerUnit + addPerUnit).toFixed(2));
            const productSubtotal = pb.productSubtotal ?? Math.round(qty * baseUnit);
            const platformFeeTotal = pb.platformFeeTotal ?? Math.round(qty * feePerUnit);
            const additionalFeeTotal = pb.additionalFee ?? Math.round(qty * addPerUnit);
            const totalPayable = pb.totalPayable ?? (productSubtotal + platformFeeTotal + additionalFeeTotal);
            return {
                ord,
                qty,
                baseUnit,
                feePerUnit,
                addPerUnit,
                inclusiveUnit,
                productSubtotal,
                platformFeeTotal,
                additionalFeeTotal,
                totalPayable,
            };
        });
    }, [targetOrders]);

    const grandTotalPayable = batchSummaries.reduce((acc, b) => acc + b.totalPayable, 0);
    const totalUnitsSum = batchSummaries.reduce((acc, b) => acc + b.qty, 0);

    const [paidAmount, setPaidAmount] = useState(
        !isCombined && primaryOrder?.paymentBreakdown?.paidAmount > 0
            ? String(primaryOrder.paymentBreakdown.paidAmount)
            : String(grandTotalPayable)
    );
    const [paymentMode, setPaymentMode] = useState(
        !isCombined &&
        primaryOrder?.paymentBreakdown?.paymentMode &&
        !["Payment Pending", "Awaiting Spec Verification"].includes(primaryOrder.paymentBreakdown.paymentMode)
            ? primaryOrder.paymentBreakdown.paymentMode
            : "UPI"
    );
    const [transactionId, setTransactionId] = useState(
        !isCombined ? primaryOrder?.paymentBreakdown?.transactionId || "" : ""
    );
    const [paymentNotes, setPaymentNotes] = useState(
        isCombined ? `Combined settlement for ${targetOrders.length} batches (${totalUnitsSum} units)` : primaryOrder?.paymentBreakdown?.paymentNotes || ""
    );
    const [paymentScreenshot, setPaymentScreenshot] = useState(null);
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState("");

    const paidNum = Math.max(0, Number(paidAmount) || 0);
    const balanceDue = Math.max(0, grandTotalPayable - paidNum);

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

            let res;
            if (isCombined) {
                fd.append("orderIds", JSON.stringify(targetOrders.map((o) => o._id)));
                res = await submitCombinedBrandBatchPayment(fd);
            } else {
                res = await submitBrandBatchPayment(primaryOrder._id, fd);
            }

            if (res.data?.success) {
                if (onSuccess) onSuccess(res.data.order || res.data.orders);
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
                backgroundColor: "rgba(15, 23, 42, 0.55)",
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
                    borderRadius: "14px",
                    width: "100%",
                    maxWidth: isCombined ? "660px" : "560px",
                    maxHeight: "90vh",
                    overflowY: "auto",
                    boxShadow: "0 20px 45px rgba(15, 23, 42, 0.22)",
                    border: "1px solid #e2e8f0",
                    fontVariantNumeric: "tabular-nums",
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
                        <span style={{ fontSize: "11px", fontWeight: "700", textTransform: "uppercase", letterSpacing: "0.05em", color: "#2563eb" }}>
                            {isCombined ? `Combined Payment (${targetOrders.length} Batches • ${totalUnitsSum} Units)` : "Single Batch Invoice Settlement"}
                        </span>
                        <h3 style={{ margin: "2px 0 0", fontSize: "17px", fontWeight: "800", color: "#0f172a" }}>
                            {isCombined ? "Select & Pay Together — Combined Invoice" : "Submit Batch Payment"}
                        </h3>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        style={{
                            border: "1px solid #e2e8f0",
                            background: "#f8fafc",
                            width: "30px",
                            height: "30px",
                            borderRadius: "8px",
                            cursor: "pointer",
                            fontSize: "14px",
                            color: "#475569",
                        }}
                    >
                        ✕
                    </button>
                </div>

                <form onSubmit={handleSubmit} style={{ padding: "18px 20px" }}>
                    {/* HomBee-style Invoice Summary Table */}
                    <div
                        style={{
                            background: "#f8fafc",
                            border: "1px solid #e2e8f0",
                            borderRadius: "10px",
                            padding: "12px 14px",
                            marginBottom: "14px",
                            fontSize: "12.5px",
                        }}
                    >
                        {isCombined ? (
                            <div style={{ overflowX: "auto" }}>
                                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "12px" }}>
                                    <thead>
                                        <tr style={{ borderBottom: "1px solid #cbd5e1", textAlign: "left", color: "#64748b" }}>
                                            <th style={{ padding: "5px 4px" }}>Product Batch</th>
                                            <th style={{ padding: "5px 4px" }}>Qty</th>
                                            <th style={{ padding: "5px 4px" }}>Price / Product</th>
                                            <th style={{ padding: "5px 4px", textAlign: "right" }}>Batch Total</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {batchSummaries.map((b) => (
                                            <tr key={b.ord._id} style={{ borderBottom: "1px solid #e2e8f0" }}>
                                                <td style={{ padding: "6px 4px", fontWeight: "600", color: "#0f172a", maxWidth: "240px", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={b.ord.productName}>
                                                    {b.ord.productName} <span style={{ color: "#64748b", fontWeight: 500 }}>({b.ord.orderPlatform})</span>
                                                </td>
                                                <td style={{ padding: "6px 4px", color: "#334155" }}>{b.qty}</td>
                                                <td style={{ padding: "6px 4px", color: "#2563eb", fontWeight: "700" }}>₹{b.inclusiveUnit.toLocaleString("en-IN")}</td>
                                                <td style={{ padding: "6px 4px", textAlign: "right", fontWeight: "700", color: "#0f172a" }}>₹{b.totalPayable.toLocaleString("en-IN")}</td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                                <div style={{ display: "flex", justifyContent: "space-between", paddingTop: "8px", marginTop: "6px", fontWeight: "800", fontSize: "14px", color: "#0f172a" }}>
                                    <span>Combined Total Payable ({targetOrders.length} Batches • {totalUnitsSum} Units):</span>
                                    <span style={{ color: "#059669" }}>₹{grandTotalPayable.toLocaleString("en-IN")}</span>
                                </div>
                            </div>
                        ) : (
                            (() => {
                                const b = batchSummaries[0];
                                return (
                                    <>
                                        <div style={{ fontWeight: "700", color: "#0f172a", marginBottom: "8px" }}>
                                            {b.ord.productName} <span style={{ color: "#64748b", fontWeight: 500 }}>({b.ord.orderPlatform})</span>
                                        </div>
                                        <div style={{ display: "grid", gap: "4px", color: "#475569" }}>
                                            <div style={{ display: "flex", justifyContent: "space-between" }}>
                                                <span>Base Cost ({b.qty} × ₹{b.baseUnit.toLocaleString("en-IN")}):</span>
                                                <b>₹{b.productSubtotal.toLocaleString("en-IN")}</b>
                                            </div>
                                            <div style={{ display: "flex", justifyContent: "space-between" }}>
                                                <span>{b.ord.orderPlatform} Fees ({b.qty} × ₹{b.feePerUnit.toLocaleString("en-IN")}):</span>
                                                <b>₹{b.platformFeeTotal.toLocaleString("en-IN")}</b>
                                            </div>
                                            {b.additionalFeeTotal > 0 && (
                                                <div style={{ display: "flex", justifyContent: "space-between" }}>
                                                    <span>Additional Fees ({b.qty} × ₹{b.addPerUnit.toLocaleString("en-IN")}):</span>
                                                    <b>₹{b.additionalFeeTotal.toLocaleString("en-IN")}</b>
                                                </div>
                                            )}
                                            <div style={{ display: "flex", justifyContent: "space-between", color: "#2563eb", fontWeight: "700" }}>
                                                <span>All-Inclusive Price Per Product:</span>
                                                <span>₹{b.inclusiveUnit.toLocaleString("en-IN")}</span>
                                            </div>
                                            <div style={{ display: "flex", justifyContent: "space-between", borderTop: "1px dashed #cbd5e1", paddingTop: "6px", marginTop: "3px", color: "#0f172a", fontWeight: "800", fontSize: "13.5px" }}>
                                                <span>Total Payable:</span>
                                                <span>₹{b.totalPayable.toLocaleString("en-IN")}</span>
                                            </div>
                                        </div>
                                    </>
                                );
                            })()
                        )}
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
                            style={{ padding: "8px 18px", borderRadius: "8px", border: "none", background: "linear-gradient(135deg, #2563eb, #1d4ed8)", color: "#fff", fontWeight: "700", cursor: submitting ? "not-allowed" : "pointer", boxShadow: "0 4px 12px rgba(37, 99, 235, 0.25)" }}
                        >
                            {submitting
                                ? "Submitting..."
                                : isCombined
                                ? `Submit Combined Payment (₹${paidNum.toLocaleString("en-IN")}) →`
                                : "Submit Payment → Anuj Confirmation →"}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}
