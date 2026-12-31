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
    additionalFeePerUnit,
    additionalFee = undefined,
    additionalFeeIsTotal = false,
    paidAmount = 0,
    paymentMode = null,
    transactionId = null,
    paymentScreenshot = null,
    paymentNotes = null,
    paymentStatus = "pending",
    submittedAt = null,
    combinedPaymentGroupId = null,
    combinedOrderIds = [],
    specVerifiedBy = null,
    specVerifiedAt = null,
}) => {
    const qtyNum = Math.max(1, Number(quantity) || 1);
    const priceNum = Math.max(0, Number(unitPrice) || 0);
    const feePerUnit = resolvePlatformFeePerUnit(orderPlatform, platformFeePerUnit);

    let addFeePerUnit = 0;
    let addFeeTotal = 0;
    if (additionalFeePerUnit !== undefined && additionalFeePerUnit !== null && additionalFeePerUnit !== "") {
        addFeePerUnit = Math.max(0, Number(additionalFeePerUnit) || 0);
        addFeeTotal = Math.round(addFeePerUnit * qtyNum);
    } else if (additionalFee !== undefined && additionalFee !== null && additionalFee !== "") {
        const parsedAdd = Math.max(0, Number(additionalFee) || 0);
        if (additionalFeeIsTotal) {
            addFeeTotal = parsedAdd;
            addFeePerUnit = qtyNum > 0 ? Number((parsedAdd / qtyNum).toFixed(2)) : 0;
        } else {
            // New formula: additional amount entered is per-product and multiplies with quantity
            addFeePerUnit = parsedAdd;
            addFeeTotal = Math.round(parsedAdd * qtyNum);
        }
    }

    const productSubtotal = Math.round(priceNum * qtyNum);
    const platformFeeTotal = Math.round(feePerUnit * qtyNum);
    const totalPayable = productSubtotal + platformFeeTotal + addFeeTotal;
    const inclusiveUnitPrice = Number((priceNum + feePerUnit + addFeePerUnit).toFixed(2));

    return {
        unitPrice: priceNum,
        quantity: qtyNum,
        productSubtotal,
        platformFeePerUnit: feePerUnit,
        platformFeeTotal,
        additionalFeePerUnit: addFeePerUnit,
        additionalFee: addFeeTotal,
        inclusiveUnitPrice,
        totalPayable,
        paidAmount: Math.max(0, Number(paidAmount) || 0),
        paymentMode: paymentMode ? String(paymentMode).trim() : null,
        transactionId: transactionId ? String(transactionId).trim() : null,
        paymentScreenshot: paymentScreenshot || null,
        paymentNotes: paymentNotes ? String(paymentNotes).trim() : null,
        paymentStatus,
        submittedAt,
        combinedPaymentGroupId,
        combinedOrderIds: Array.isArray(combinedOrderIds) ? combinedOrderIds : [],
        specVerifiedBy,
        specVerifiedAt,
    };
};

const isUnitReviewVerified = (unit = {}) => {
    if (!unit) return false;
    if (unit.reviewStatus === "rejected") return false;
    return Boolean(
        unit.reviewLived === true ||
        unit.reviewStatus === "active" ||
        unit.reviewVerifiedAt ||
        unit.status === "completed"
    );
};

const resolveInclusiveUnitPrice = (order = {}) => {
    const pb = order?.paymentBreakdown || {};
    if (pb.inclusiveUnitPrice && Number(pb.inclusiveUnitPrice) > 0) {
        return Number(pb.inclusiveUnitPrice);
    }
    const feeU = Number(pb.platformFeePerUnit) || 0;
    let addU = Number(pb.additionalFeePerUnit) || 0;
    if (!addU && pb.additionalFee && (order?.quantity || pb.quantity)) {
        addU = Number(pb.additionalFee) / Math.max(1, Number(order?.quantity || pb.quantity));
    }

    // Legacy executive batches created before inclusiveUnitPrice stored order.price === pb.unitPrice
    // as the actual advance price already sent to mediators without adding Brand platform fees on top.
    if (
        order?.source !== "brand" &&
        (order?.basePrice === undefined || order?.basePrice === null) &&
        Number(order?.price) > 0 &&
        Number(pb.unitPrice) === Number(order?.price) &&
        addU === 0
    ) {
        return Number(order.price);
    }

    const base = Number(order?.basePrice ?? pb.unitPrice ?? order?.price) || 0;
    if (feeU > 0 || addU > 0) {
        return Number((base + feeU + addU).toFixed(2));
    }
    return Number(order?.price) || 0;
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
    isUnitReviewVerified,
    resolveInclusiveUnitPrice,
    resolveNumericSeason,
};
