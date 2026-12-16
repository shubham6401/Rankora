export const INDIAN_STATES_WITH_REGIONS = [
    { state: "Andhra Pradesh", region: "South", aliases: ["ap"] },
    { state: "Arunachal Pradesh", region: "North-East", aliases: ["ar"] },
    { state: "Assam", region: "North-East", aliases: ["as"] },
    { state: "Bihar", region: "East", aliases: ["br"] },
    { state: "Chandigarh", region: "North", aliases: ["ch"] },
    { state: "Chhattisgarh", region: "Central", aliases: ["cg", "chattisgarh"] },
    { state: "Dadra & Nagar Haveli and Daman & Diu", region: "West", aliases: ["daman", "diu", "dadra", "dnhdd"] },
    { state: "Delhi", region: "North", aliases: ["dl", "newdelhi", "delhi ncr", "ncr"] },
    { state: "Goa", region: "West", aliases: ["ga"] },
    { state: "Gujarat", region: "West", aliases: ["gj", "gujrat"] },
    { state: "Haryana", region: "North", aliases: ["hr", "hariyana"] },
    { state: "Himachal Pradesh", region: "North", aliases: ["hp", "himachal"] },
    { state: "Jammu & Kashmir", region: "North", aliases: ["jk", "jammu", "kashmir", "jammuandkashmir"] },
    { state: "Jharkhand", region: "East", aliases: ["jh", "jarkhand"] },
    { state: "Karnataka", region: "South", aliases: ["ka", "karnatka", "bangalore", "bengaluru"] },
    { state: "Kerala", region: "South", aliases: ["kl", "kerela"] },
    { state: "Ladakh", region: "North", aliases: ["la"] },
    { state: "Lakshadweep", region: "South", aliases: ["ld"] },
    { state: "Madhya Pradesh", region: "Central", aliases: ["mp"] },
    { state: "Maharashtra", region: "West", aliases: ["mh", "maharastra", "mumbai", "pune"] },
    { state: "Manipur", region: "North-East", aliases: ["mn"] },
    { state: "Meghalaya", region: "North-East", aliases: ["ml"] },
    { state: "Mizoram", region: "North-East", aliases: ["mz"] },
    { state: "Nagaland", region: "North-East", aliases: ["nl"] },
    { state: "Odisha", region: "East", aliases: ["or", "od", "orissa"] },
    { state: "Puducherry", region: "South", aliases: ["py", "pondicherry"] },
    { state: "Punjab", region: "North", aliases: ["pb"] },
    { state: "Rajasthan", region: "North", aliases: ["rj", "rajsthan"] },
    { state: "Sikkim", region: "East", aliases: ["sk"] },
    { state: "Tamil Nadu", region: "South", aliases: ["tn", "tamilnadu", "chennai"] },
    { state: "Telangana", region: "South", aliases: ["ts", "tg", "hyderabad"] },
    { state: "Tripura", region: "North-East", aliases: ["tr"] },
    { state: "Uttar Pradesh", region: "North", aliases: ["up", "uttarpradesh", "uttarpreadesh", "uttarpredesh"] },
    { state: "Uttarakhand", region: "North", aliases: ["uk", "ua", "uttranchal", "uttaranchal"] },
    { state: "West Bengal", region: "East", aliases: ["wb", "bengal", "westbengal", "kolkata"] },
    { state: "Andaman & Nicobar Islands", region: "South", aliases: ["an", "andaman"] },
];

export const REGION_OPTIONS = ["North", "South", "East", "West", "Central", "North-East", "Other"];
export const REASON_OPTIONS = ["Warehouse", "Office Hub", "Client Delivery", "Return Desk", "Personal / Reviewer", "Other"];

const levenshtein = (a, b) => {
    const m = a.length;
    const n = b.length;
    const dp = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
    for (let i = 0; i <= m; i++) dp[i][0] = i;
    for (let j = 0; j <= n; j++) dp[0][j] = j;
    for (let i = 1; i <= m; i++) {
        for (let j = 1; j <= n; j++) {
            dp[i][j] = Math.min(
                dp[i - 1][j] + 1,
                dp[i][j - 1] + 1,
                dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)
            );
        }
    }
    return dp[m][n];
};

export const normalizeIndianState = (raw = "") => {
    const trimmed = String(raw || "").trim();
    if (!trimmed) return "";
    const stripped = trimmed.toLowerCase().replace(/[^a-z]/g, "");
    if (!stripped) return trimmed;

    // 1. Exact stripped state name or alias match
    for (const item of INDIAN_STATES_WITH_REGIONS) {
        const canonicalStripped = item.state.toLowerCase().replace(/[^a-z]/g, "");
        if (stripped === canonicalStripped) return item.state;
        if (item.aliases.some((al) => stripped === al.toLowerCase().replace(/[^a-z]/g, ""))) {
            return item.state;
        }
    }

    // 2. Substring match for longer names
    if (stripped.length >= 5) {
        for (const item of INDIAN_STATES_WITH_REGIONS) {
            const canonicalStripped = item.state.toLowerCase().replace(/[^a-z]/g, "");
            if (stripped.includes(canonicalStripped) || canonicalStripped.includes(stripped)) {
                return item.state;
            }
        }
    }

    // 3. Typo-tolerant fuzzy match (handles "uttarpreadesh", "maharastra", etc.)
    if (stripped.length >= 5) {
        let bestMatch = null;
        let bestDist = Infinity;
        for (const item of INDIAN_STATES_WITH_REGIONS) {
            const canonicalStripped = item.state.toLowerCase().replace(/[^a-z]/g, "");
            const dist = levenshtein(stripped, canonicalStripped);
            const maxAllowed = canonicalStripped.length >= 10 ? 3 : 2;
            if (dist <= maxAllowed && dist < bestDist) {
                bestDist = dist;
                bestMatch = item.state;
            }
        }
        if (bestMatch) return bestMatch;
    }

    return trimmed;
};

export const deriveRegionFromState = (rawState = "") => {
    const canonical = normalizeIndianState(rawState);
    const found = INDIAN_STATES_WITH_REGIONS.find(
        (item) => item.state.toLowerCase() === canonical.toLowerCase()
    );
    return found ? found.region : "Other";
};
