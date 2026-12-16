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
