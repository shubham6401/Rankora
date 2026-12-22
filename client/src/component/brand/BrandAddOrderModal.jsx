import { useState } from "react";
import { createBrandOrder, resubmitBrandOrder } from "../../services/brand/orders";
import {
    PLATFORM_OPTIONS,
    getDefaultPlatformFee,
} from "../../utils/campaignConfig";

export default function BrandAddOrderModal({
    isOpen = true,
    variant = "modal", // "modal" | "page"
    onClose,
    onSuccess,
    brandUser = {},
    editOrder = null,
}) {
    if (variant === "modal" && !isOpen) return null;

    return (
        <BrandAddOrderModalContent
            key={editOrder?._id || "new"}
            variant={variant}
            onClose={onClose}
            onSuccess={onSuccess}
            brandUser={brandUser}
            editOrder={editOrder}
        />
    );
}

function BrandAddOrderModalContent({
    variant = "modal",
    onClose,
    onSuccess,
    brandUser = {},
    editOrder = null,
}) {
    const isPage = variant === "page";
    const isResubmit = Boolean(editOrder?._id);

    const [productName, setProductName] = useState(editOrder?.productName || "");
    const [productLink, setProductLink] = useState(editOrder?.productLink || "");
    const [orderPlatform, setOrderPlatform] = useState(editOrder?.orderPlatform || "Amazon");
    const [quantity, setQuantity] = useState(editOrder?.quantity || 1);
    const [price, setPrice] = useState(
        editOrder?.basePrice ?? editOrder?.paymentBreakdown?.unitPrice ?? editOrder?.price ?? ""
    );
    const [initialRating, setInitialRating] = useState(
        editOrder?.initialRating !== null && editOrder?.initialRating !== undefined
            ? String(editOrder.initialRating)
            : ""
    );

    const [season, setSeason] = useState(
        editOrder?.season && !isNaN(Number(editOrder.season)) ? String(editOrder.season) : ""
    );

    const [platformFeePerUnit, setPlatformFeePerUnit] = useState(
        editOrder?.paymentBreakdown?.platformFeePerUnit ?? getDefaultPlatformFee(editOrder?.orderPlatform || "Amazon")
    );
    const initAddPerUnit =
        editOrder?.paymentBreakdown?.additionalFeePerUnit ??
        (editOrder?.paymentBreakdown?.additionalFee && editOrder?.quantity
            ? Number((editOrder.paymentBreakdown.additionalFee / Math.max(1, editOrder.quantity)).toFixed(2))
            : 0);
    const [additionalFeePerUnit, setAdditionalFeePerUnit] = useState(initAddPerUnit);

    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState("");

    const handlePlatformChange = (nextPlatform) => {
        setOrderPlatform(nextPlatform);
        setPlatformFeePerUnit(getDefaultPlatformFee(nextPlatform));
    };

    const qtyNum = Math.max(0, Number(quantity) || 0);
    const unitPriceNum = Math.max(0, Number(price) || 0);
    const feePerUnitNum = Math.max(0, Number(platformFeePerUnit) || 0);
    const addFeePerUnitNum = Math.max(0, Number(additionalFeePerUnit) || 0);
    const productSubtotal = Math.round(qtyNum * unitPriceNum);
    const platformFeeTotal = Math.round(qtyNum * feePerUnitNum);
    const addFeeTotal = Math.round(qtyNum * addFeePerUnitNum);
    const inclusiveUnitPrice = Number((unitPriceNum + feePerUnitNum + addFeePerUnitNum).toFixed(2));
    const totalPayable = productSubtotal + platformFeeTotal + addFeeTotal;

    const seasonNum = Number(season);
    const finalSeason = season !== "" && Number.isFinite(seasonNum) && seasonNum >= 1 ? String(seasonNum) : "";

    const handleSubmit = async (e) => {
        e.preventDefault();
        setError("");

        if (!productName.trim() || !productLink.trim() || qtyNum < 1 || price === "") {
            setError("Please fill all required order fields (Product Name, Link, Quantity, Price).");
            return;
        }

        if (initialRating !== "") {
            const r = Number(initialRating);
            if (isNaN(r) || r < 0 || r > 5) {
                setError("Initial Rating must be between 0 and 5 (e.g., 2.3).");
                return;
            }
        }

        if (!finalSeason) {
            setError("Campaign Season must be a valid positive number (e.g., 1, 2, 3).");
            return;
        }

        try {
            setSubmitting(true);
            const fd = new FormData();
            fd.append("productName", productName.trim());
            fd.append("productLink", productLink.trim());
            fd.append("orderPlatform", orderPlatform);
            fd.append("quantity", String(qtyNum));
            fd.append("price", String(unitPriceNum));
            fd.append("season", finalSeason);
            if (initialRating !== "") fd.append("initialRating", String(initialRating));
            fd.append("platformFeePerUnit", String(feePerUnitNum));
            fd.append("additionalFeePerUnit", String(addFeePerUnitNum));
            fd.append("additionalFee", String(addFeePerUnitNum));

            const res = isResubmit
                ? await resubmitBrandOrder(editOrder._id, fd)
                : await createBrandOrder(fd);

            if (res.data?.success) {
                if (onSuccess) onSuccess(res.data.order);
                onClose();
            }
        } catch (err) {
            console.error("Brand order submit failed:", err);
            setError(err.response?.data?.message || "Failed to create order batch.");
        } finally {
            setSubmitting(false);
        }
    };

    const cardContent = (
        <div
            style={{
                background: "#ffffff",
                borderRadius: "16px",
                width: "100%",
                maxWidth: isPage ? "760px" : "700px",
                margin: isPage ? "0 auto" : undefined,
                maxHeight: isPage ? undefined : "92vh",
                overflowY: isPage ? undefined : "auto",
                boxShadow: isPage ? "0 8px 28px rgba(15, 23, 42, 0.08)" : "0 24px 50px rgba(15, 23, 42, 0.25)",
                border: "1px solid #e2e8f0",
            }}
            onClick={isPage ? undefined : (e) => e.stopPropagation()}
        >
            {/* Header */}
            <div
                style={{
                    padding: "18px 22px",
                    borderBottom: "1px solid #e2e8f0",
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    position: isPage ? undefined : "sticky",
                    top: 0,
                    background: "#ffffff",
                    zIndex: 5,
                }}
            >
                <div>
                    <span
                        style={{
                            fontSize: "11px",
                            fontWeight: "800",
                            textTransform: "uppercase",
                            color: "#2563eb",
                            letterSpacing: "0.05em",
                        }}
                    >
                        Step 1 of 3 • Add New Order Batch • {brandUser.brand || brandUser.name || "Brand"}
                    </span>
                    <h2 style={{ margin: "2px 0 0", fontSize: "19px", fontWeight: "800", color: "#0f172a" }}>
                        {isResubmit ? "Update & Resubmit Campaign Batch" : "➕ Add New Order Batch"}
                    </h2>
                </div>
                {onClose && (
                    <button
                        type="button"
                        onClick={onClose}
                        style={{
                            border: "1px solid #e2e8f0",
                            background: "#f8fafc",
                            padding: isPage ? "6px 12px" : undefined,
                            width: isPage ? undefined : "34px",
                            height: isPage ? undefined : "34px",
                            borderRadius: "8px",
                            cursor: "pointer",
                            fontSize: isPage ? "12.5px" : "16px",
                            fontWeight: isPage ? "700" : undefined,
                            color: "#475569",
                        }}
                    >
                        {isPage ? "← Back to Dashboard" : "✕"}
                    </button>
                )}
            </div>

                <form onSubmit={handleSubmit} style={{ padding: "20px 22px" }}>
                    {/* Mini Pipeline Context */}
                    <div
                        style={{
                            background: "#eff6ff",
                            border: "1px solid #bfdbfe",
                            borderRadius: "10px",
                            padding: "10px 14px",
                            marginBottom: "16px",
                            fontSize: "12.5px",
                            color: "#1e40af",
                            display: "flex",
                            alignItems: "center",
                            gap: "8px",
                        }}
                    >
                        <span>🧭</span>
                        <span>
                            Pipeline: <b>1. Add Batch</b> → <b>2. Payment Pending</b> → <b>3. Anuj Kashyap Verification & Transfer</b>
                        </span>
                    </div>

                    {isResubmit && editOrder?.rejectionReason && (
                        <div
                            style={{
                                background: "#fef2f2",
                                border: "1px solid #fecaca",
                                borderRadius: "10px",
                                padding: "10px 14px",
                                marginBottom: "16px",
                                fontSize: "12.5px",
                                color: "#b91c1c",
                            }}
                        >
                            <strong>Previous Rejection Note:</strong> {editOrder.rejectionReason}
                        </div>
                    )}

                    {error && (
                        <div
                            style={{
                                background: "#fff1f2",
                                border: "1px solid #fecdd3",
                                color: "#be123c",
                                borderRadius: "8px",
                                padding: "10px 12px",
                                fontSize: "13px",
                                fontWeight: "600",
                                marginBottom: "14px",
                            }}
                        >
                            {error}
                        </div>
                    )}

                    {/* Product Name & Link */}
                    <div style={{ display: "grid", gap: "12px", marginBottom: "14px" }}>
                        <div>
                            <label style={{ display: "block", fontSize: "12.5px", fontWeight: "700", color: "#334155", marginBottom: "5px" }}>
                                Product Name <span style={{ color: "#e11d48" }}>*</span>
                            </label>
                            <input
                                type="text"
                                required
                                value={productName}
                                onChange={(e) => setProductName(e.target.value)}
                                placeholder="e.g. MIKANIX Alloy Wheel Cleaner 500ml"
                                style={{ width: "100%", padding: "9px 12px", borderRadius: "8px", border: "1px solid #cbd5e1", fontSize: "13.5px" }}
                            />
                        </div>

                        <div>
                            <label style={{ display: "block", fontSize: "12.5px", fontWeight: "700", color: "#334155", marginBottom: "5px" }}>
                                Product Link <span style={{ color: "#e11d48" }}>*</span>
                            </label>
                            <input
                                type="url"
                                required
                                value={productLink}
                                onChange={(e) => setProductLink(e.target.value)}
                                placeholder="https://www.amazon.in/dp/..."
                                style={{ width: "100%", padding: "9px 12px", borderRadius: "8px", border: "1px solid #cbd5e1", fontSize: "13.5px" }}
                            />
                        </div>
                    </div>

                    {/* Platform, Qty, Price */}
                    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: "12px", marginBottom: "14px" }}>
                        <div>
                            <label style={{ display: "block", fontSize: "12.5px", fontWeight: "700", color: "#334155", marginBottom: "5px" }}>
                                Platform <span style={{ color: "#e11d48" }}>*</span>
                            </label>
                            <select
                                value={orderPlatform}
                                onChange={(e) => handlePlatformChange(e.target.value)}
                                style={{ width: "100%", padding: "9px 10px", borderRadius: "8px", border: "1px solid #cbd5e1", fontSize: "13.5px", background: "#fff" }}
                            >
                                {PLATFORM_OPTIONS.map((p) => (
                                    <option key={p} value={p}>
                                        {p} (Fee: ₹{getDefaultPlatformFee(p)}/unit)
                                    </option>
                                ))}
                            </select>
                        </div>

                        <div>
                            <label style={{ display: "block", fontSize: "12.5px", fontWeight: "700", color: "#334155", marginBottom: "5px" }}>
                                Unit Quantity <span style={{ color: "#e11d48" }}>*</span>
                            </label>
                            <input
                                type="number"
                                min="1"
                                required
                                value={quantity}
                                onChange={(e) => setQuantity(e.target.value)}
                                style={{ width: "100%", padding: "9px 12px", borderRadius: "8px", border: "1px solid #cbd5e1", fontSize: "13.5px" }}
                            />
                        </div>

                        <div>
                            <label style={{ display: "block", fontSize: "12.5px", fontWeight: "700", color: "#334155", marginBottom: "5px" }}>
                                Product Price / Unit (₹) <span style={{ color: "#e11d48" }}>*</span>
                            </label>
                            <input
                                type="number"
                                min="0"
                                step="any"
                                required
                                value={price}
                                onChange={(e) => setPrice(e.target.value)}
                                placeholder="e.g. 699"
                                style={{ width: "100%", padding: "9px 12px", borderRadius: "8px", border: "1px solid #cbd5e1", fontSize: "13.5px" }}
                            />
                        </div>
                    </div>

                    {/* Initial Star Rating & Fixed Season Selector */}
                    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "12px", marginBottom: "16px" }}>
                        <div>
                            <label style={{ display: "block", fontSize: "12.5px", fontWeight: "700", color: "#334155", marginBottom: "5px" }}>
                                Initial Product Rating (Out of 5)
                            </label>
                            <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                                <input
                                    type="number"
                                    min="0"
                                    max="5"
                                    step="0.1"
                                    value={initialRating}
                                    onChange={(e) => setInitialRating(e.target.value)}
                                    placeholder="e.g. 2.3"
                                    style={{ flex: 1, padding: "9px 12px", borderRadius: "8px", border: "1px solid #cbd5e1", fontSize: "13.5px" }}
                                />
                                <span
                                    style={{
                                        padding: "8px 11px",
                                        borderRadius: "8px",
                                        background: "#fef3c7",
                                        color: "#92400e",
                                        fontWeight: "800",
                                        fontSize: "12.5px",
                                        whiteSpace: "nowrap",
                                    }}
                                >
                                    <span>Rating: {initialRating !== "" ? `${Number(initialRating).toFixed(1)} / 5` : "— / 5"}</span>
                                </span>
                            </div>
                        </div>

                        <div>
                            <label style={{ display: "block", fontSize: "12.5px", fontWeight: "700", color: "#334155", marginBottom: "5px" }}>
                                Campaign Season (Number) <span style={{ color: "#e11d48" }}>*</span>
                            </label>
                            <input
                                type="number"
                                min="1"
                                step="1"
                                required
                                value={season}
                                onChange={(e) => setSeason(e.target.value)}
                                placeholder="e.g. 1, 2, 3"
                                style={{ width: "100%", padding: "9px 12px", borderRadius: "8px", border: "1px solid #cbd5e1", fontSize: "13.5px" }}
                            />
                        </div>
                    </div>

                    {/* Platform Fees & Cost Breakdown Preview Card */}
                    <div
                        style={{
                            background: "#f8fafc",
                            border: "1px solid #cbd5e1",
                            borderRadius: "12px",
                            padding: "16px",
                            marginBottom: "18px",
                        }}
                    >
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "12px", flexWrap: "wrap", gap: "8px" }}>
                            <div>
                                <h3 style={{ margin: 0, fontSize: "14.5px", fontWeight: "800", color: "#0f172a" }}>
                                    {orderPlatform} Fees & Inclusive Unit Pricing
                                </h3>
                                <p style={{ margin: "2px 0 0", fontSize: "11.5px", color: "#64748b" }}>
                                    First verified by Anuj Kashyap (Am11) / Admin, then unlocked in Payment Pending.
                                </p>
                            </div>
                            <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                                <span
                                    style={{
                                        background: "#eff6ff",
                                        color: "#1d4ed8",
                                        border: "1px solid #bfdbfe",
                                        padding: "4px 10px",
                                        borderRadius: "999px",
                                        fontSize: "12px",
                                        fontWeight: "800",
                                    }}
                                >
                                    Price / Product: ₹{inclusiveUnitPrice.toLocaleString("en-IN")}
                                </span>
                                <span
                                    style={{
                                        background: "#ecfdf5",
                                        color: "#065f46",
                                        border: "1px solid #a7f3d0",
                                        padding: "4px 10px",
                                        borderRadius: "999px",
                                        fontSize: "12px",
                                        fontWeight: "800",
                                    }}
                                >
                                    Total Payable: ₹{totalPayable.toLocaleString("en-IN")}
                                </span>
                            </div>
                        </div>

                        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))", gap: "10px", marginBottom: "12px" }}>
                            <div>
                                <label style={{ display: "block", fontSize: "11.5px", fontWeight: "700", color: "#475569", marginBottom: "4px" }}>
                                    {orderPlatform} Fee / Unit (₹)
                                </label>
                                <input
                                    type="number"
                                    min="0"
                                    value={platformFeePerUnit}
                                    onChange={(e) => setPlatformFeePerUnit(e.target.value)}
                                    style={{ width: "100%", padding: "7px 10px", borderRadius: "7px", border: "1px solid #cbd5e1", fontSize: "13px", background: "#fff" }}
                                />
                            </div>

                            <div>
                                <label style={{ display: "block", fontSize: "11.5px", fontWeight: "700", color: "#475569", marginBottom: "4px" }}>
                                    Additional / Handling Fee / Unit (₹)
                                </label>
                                <input
                                    type="number"
                                    min="0"
                                    value={additionalFeePerUnit}
                                    onChange={(e) => setAdditionalFeePerUnit(e.target.value)}
                                    style={{ width: "100%", padding: "7px 10px", borderRadius: "7px", border: "1px solid #cbd5e1", fontSize: "13px", background: "#fff" }}
                                />
                            </div>
                        </div>

                        <div
                            style={{
                                background: "#ffffff",
                                border: "1px solid #e2e8f0",
                                borderRadius: "8px",
                                padding: "10px 12px",
                                fontSize: "12.5px",
                                display: "grid",
                                gap: "4px",
                                fontVariantNumeric: "tabular-nums",
                            }}
                        >
                            <div style={{ display: "flex", justifyContent: "space-between", color: "#475569" }}>
                                <span>Base Product Cost ({qtyNum} × ₹{unitPriceNum.toLocaleString("en-IN")}):</span>
                                <b>₹{productSubtotal.toLocaleString("en-IN")}</b>
                            </div>
                            <div style={{ display: "flex", justifyContent: "space-between", color: "#475569" }}>
                                <span>{orderPlatform} Platform Fees ({qtyNum} × ₹{feePerUnitNum.toLocaleString("en-IN")}):</span>
                                <b>₹{platformFeeTotal.toLocaleString("en-IN")}</b>
                            </div>
                            {addFeePerUnitNum > 0 && (
                                <div style={{ display: "flex", justifyContent: "space-between", color: "#475569" }}>
                                    <span>Additional Fees ({qtyNum} × ₹{addFeePerUnitNum.toLocaleString("en-IN")}):</span>
                                    <b>₹{addFeeTotal.toLocaleString("en-IN")}</b>
                                </div>
                            )}
                            <div style={{ display: "flex", justifyContent: "space-between", color: "#1d4ed8", fontWeight: "700" }}>
                                <span>All-Inclusive Price Per Product:</span>
                                <span>₹{inclusiveUnitPrice.toLocaleString("en-IN")}</span>
                            </div>
                            <div style={{ display: "flex", justifyContent: "space-between", borderTop: "1px dashed #cbd5e1", paddingTop: "5px", marginTop: "3px", fontSize: "13.5px", fontWeight: "800", color: "#0f172a" }}>
                                <span>Batch Total Payable (Next: Anuj/Admin Verify → Pay):</span>
                                <span>₹{totalPayable.toLocaleString("en-IN")}</span>
                            </div>
                        </div>
                    </div>

                    {/* Footer Buttons */}
                    <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px" }}>
                        <button
                            type="button"
                            onClick={onClose}
                            style={{
                                padding: "9px 18px",
                                borderRadius: "8px",
                                border: "1px solid #cbd5e1",
                                background: "#ffffff",
                                color: "#475569",
                                fontWeight: "700",
                                cursor: "pointer",
                            }}
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            disabled={submitting}
                            style={{
                                padding: "9px 20px",
                                borderRadius: "8px",
                                border: "none",
                                background: "#2563eb",
                                color: "#ffffff",
                                fontWeight: "700",
                                cursor: submitting ? "not-allowed" : "pointer",
                            }}
                        >
                            {submitting
                                ? "Submitting Batch..."
                                : isResubmit
                                ? "Update & Send to Anuj Verification →"
                                : "Create Batch → Send for Verification →"}
                        </button>
                    </div>
                </form>
        </div>
    );

    if (isPage) {
        return <div style={{ padding: "12px 4px 40px" }}>{cardContent}</div>;
    }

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
                zIndex: 1100,
                padding: "16px",
            }}
            onClick={onClose}
        >
            {cardContent}
        </div>
    );
}
