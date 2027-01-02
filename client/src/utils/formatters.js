/**
 * Shared display formatting helpers across tables and cards.
 */
export function compactProductName(name, maxLen = 42) {
    const clean = String(name || "").replace(/\s+/g, " ").trim();
    if (!clean) return "—";
    if (clean.length <= maxLen) return clean;
    const slice = clean.slice(0, maxLen).trimEnd();
    const lastSpace = slice.lastIndexOf(" ");
    const shortened = lastSpace > Math.floor(maxLen * 0.55) ? slice.slice(0, lastSpace) : slice;
    return `${shortened.replace(/[,\-–|/:]+$/g, "").trimEnd()}…`;
}
