/**
 * Shared Campaign Constants & Platform Fee Calculation Helpers
 */

export const SEASON_PRESETS = [
    "General / All-Season",
    "Summer",
    "Monsoon",
    "Festive / Diwali",
    "Winter",
    "Prime Day / Big Billion",
    "End of Season Sale",
    "Custom",
];

export const PLATFORM_OPTIONS = [
    "Amazon",
    "Flipkart",
    "Myntra",
    "Ajio",
    "Meesho",
    "Nykaa",
    "Other",
];

export const PLATFORM_FEE_DEFAULTS = {
    Amazon: 30,
    Flipkart: 25,
    Myntra: 35,
    Ajio: 35,
    Meesho: 20,
    Nykaa: 30,
    Other: 30,
};

export const PAYMENT_MODES = [
    "UPI",
    "Bank Transfer / NEFT / IMPS",
    "Card / Wallet",
    "Pay Later / Credit",
];

export const getDefaultPlatformFee = (platform) => {
    if (!platform) return PLATFORM_FEE_DEFAULTS.Other;
    const match = Object.keys(PLATFORM_FEE_DEFAULTS).find(
        (k) => k.toLowerCase() === String(platform).trim().toLowerCase()
    );
    return match ? PLATFORM_FEE_DEFAULTS[match] : PLATFORM_FEE_DEFAULTS.Other;
};

export const isUnitReviewVerified = (unit = {}) => {
    if (!unit) return false;
    if (unit.reviewStatus === "rejected") return false;
    return Boolean(
        unit.reviewLived === true ||
        unit.reviewStatus === "active" ||
        unit.reviewVerifiedAt ||
        unit.status === "completed"
    );
};

export const resolveInclusiveUnitPrice = (order = {}) => {
    if (!order) return 0;
    const pb = order.paymentBreakdown || {};
    if (pb.inclusiveUnitPrice && Number(pb.inclusiveUnitPrice) > 0) {
        return Number(pb.inclusiveUnitPrice);
    }
    const base = Number(order.basePrice ?? pb.unitPrice ?? order.price) || 0;
    const feeU = Number(pb.platformFeePerUnit) || 0;
    let addU = Number(pb.additionalFeePerUnit) || 0;
    if (!addU && pb.additionalFee && (order.quantity || pb.quantity)) {
        addU = Number(pb.additionalFee) / Math.max(1, Number(order.quantity || pb.quantity));
    }
    if (feeU > 0 || addU > 0) {
        return Number((base + feeU + addU).toFixed(2));
    }
    return Number(order.price) || 0;
};

export const getDisplayUnitPrice = (order = {}, unit = {}) => {
    const inclusiveOrd = resolveInclusiveUnitPrice(order);
    if (unit && unit.purchasePrice !== undefined && unit.purchasePrice !== null && unit.purchasePrice !== "") {
        return Number(unit.purchasePrice) || inclusiveOrd;
    }
    if (unit && unit.totalPurchasedAmount !== undefined && unit.totalPurchasedAmount !== null && unit.totalPurchasedAmount !== "") {
        return Number(unit.totalPurchasedAmount) || inclusiveOrd;
    }
    return inclusiveOrd || Number(order?.price) || 0;
};
