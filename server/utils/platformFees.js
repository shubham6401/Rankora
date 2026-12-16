/**
 * Shared Platform Fee Defaults & Calculation Helpers
 */
const PLATFORM_DEFAULT_FEES = {
    amazon: 30,
    flipkart: 25,
    myntra: 35,
    ajio: 35,
    meesho: 20,
    nykaa: 30,
    other: 30,
};

const resolvePlatformFeePerUnit = (platform, providedFee) => {
    if (providedFee !== undefined && providedFee !== null && providedFee !== "") {
        const parsed = Number(providedFee);
        if (!isNaN(parsed) && parsed >= 0) return parsed;
    }
    const key = String(platform || "other").trim().toLowerCase();
    return PLATFORM_DEFAULT_FEES[key] ?? PLATFORM_DEFAULT_FEES.other;
};

const buildPaymentBreakdown = ({
    orderPlatform,
    unitPrice,
    quantity,
    platformFeePerUnit,
    additionalFee = 0,
    paidAmount = 0,
    paymentMode = null,
    transactionId = null,
    paymentScreenshot = null,
    paymentNotes = null,
    paymentStatus = "pending",
    submittedAt = null,
}) => {
    const qtyNum = Math.max(1, Number(quantity) || 1);
    const priceNum = Math.max(0, Number(unitPrice) || 0);
    const feePerUnit = resolvePlatformFeePerUnit(orderPlatform, platformFeePerUnit);
    const addFee = Math.max(0, Number(additionalFee) || 0);
    const productSubtotal = Math.round(priceNum * qtyNum);
    const platformFeeTotal = Math.round(feePerUnit * qtyNum);
    const totalPayable = productSubtotal + platformFeeTotal + addFee;

    return {
        unitPrice: priceNum,
        quantity: qtyNum,
        productSubtotal,
        platformFeePerUnit: feePerUnit,
        platformFeeTotal,
        additionalFee: addFee,
        totalPayable,
        paidAmount: Math.max(0, Number(paidAmount) || 0),
        paymentMode: paymentMode ? String(paymentMode).trim() : null,
        transactionId: transactionId ? String(transactionId).trim() : null,
        paymentScreenshot: paymentScreenshot || null,
        paymentNotes: paymentNotes ? String(paymentNotes).trim() : null,
        paymentStatus,
        submittedAt,
    };
};

const resolveNumericSeason = (rawSeason, { defaultVal = "1", required = false } = {}) => {
    if (rawSeason === undefined || rawSeason === null || String(rawSeason).trim() === "") {
        if (required) {
            return { error: "Campaign Season must be a positive numeric value (e.g., 1, 2, 3)" };
        }
        return { value: defaultVal };
    }
    const parsed = Number(String(rawSeason).trim());
    if (!Number.isFinite(parsed) || parsed < 1) {
        return { error: "Campaign Season must be a valid positive number (e.g., 1, 2, 3)" };
    }
    return { value: String(parsed) };
};

module.exports = {
    PLATFORM_DEFAULT_FEES,
    resolvePlatformFeePerUnit,
    buildPaymentBreakdown,
    resolveNumericSeason,
};
