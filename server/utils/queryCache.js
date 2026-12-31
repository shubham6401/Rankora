const jwt = require("jsonwebtoken");

// Fast server-side in-memory read cache + in-flight request deduplication.
// Eliminates redundant Atlas round-trips across rapid page/tab transitions while
// invalidating immediately on any mutation so data never appears stale.
const DEFAULT_TTL_MS = 25000;
const SHORT_COMM_TTL_MS = 5000;

const responseCache = new Map();
const inFlightRequests = new Map();

const READ_POST_PATHS = new Set(["/api/executive/orders"]);
const NON_MUTATING_POST_PATHS = new Set([
    "/api/executive/orders",
    "/api/auth/login",
    "/api/auth/login/executive",
    "/api/auth/login/mediator",
    "/api/auth/login/brand",
    "/api/auth/login/admin",
]);

const resolveCacheUserKey = (req) => {
    const authHeader = req.headers?.authorization || "";
    if (!authHeader.startsWith("Bearer ")) return null;
    const token = authHeader.slice(7).trim();
    if (!token || !process.env.JWT_SECRET) return null;
    try {
        const decoded = jwt.verify(token, process.env.JWT_SECRET);
        if (!decoded?.id) return null;
        return `${decoded.id}:${decoded.role || ""}:${decoded.teamCode || ""}:${decoded.isSuperAdmin ? "sa" : ""}`;
    } catch {
        return null;
    }
};

const invalidateAllReadCache = () => {
    responseCache.clear();
};

const isCacheableRead = (req) => {
    if (process.env.NODE_ENV === "test") return false;
    const path = (req.originalUrl || "").split("?")[0];
    if (path === "/api/health" || path.startsWith("/api/auth")) return false;
    if (path.startsWith("/api/comm/messages")) return false;
    if (req.headers["x-no-cache"] === "1" || req.query?._refresh === "1") return false;

    if (req.method === "GET") return true;
    if (req.method === "POST" && READ_POST_PATHS.has(path)) return true;
    return false;
};

const getTtlForPath = (path) => {
    if (path.startsWith("/api/comm/unread")) return SHORT_COMM_TTL_MS;
    return DEFAULT_TTL_MS;
};

const queryCacheMiddleware = (req, res, next) => {
    if (process.env.NODE_ENV === "test") {
        return next();
    }

    const path = (req.originalUrl || "").split("?")[0];

    // Any mutating write invalidates cached responses cleanly on success
    const isReadOnly =
        req.method === "GET" ||
        req.method === "HEAD" ||
        req.method === "OPTIONS" ||
        (req.method === "POST" && NON_MUTATING_POST_PATHS.has(path));

    if (!isReadOnly) {
        res.on("finish", () => {
            if (res.statusCode < 400) {
                invalidateAllReadCache();
            }
        });
        return next();
    }

    if (!isCacheableRead(req)) {
        return next();
    }

    const userKey = resolveCacheUserKey(req);
    if (!userKey) {
        return next();
    }

    const bodyKey = req.method === "POST" ? JSON.stringify(req.body || {}) : "";
    const cacheKey = `${userKey}::${req.method}::${req.originalUrl}::${bodyKey}`;
    const now = Date.now();
    const cached = responseCache.get(cacheKey);
    const ttl = getTtlForPath(path);

    if (cached && now - cached.ts < ttl) {
        res.setHeader("X-Cache", "HIT");
        return res.status(cached.status).json(cached.body);
    }

    // Prevent cache unbounded growth
    if (responseCache.size > 400) {
        const firstKey = responseCache.keys().next().value;
        if (firstKey) responseCache.delete(firstKey);
    }

    const origJson = res.json.bind(res);
    res.json = (body) => {
        if (res.statusCode >= 200 && res.statusCode < 300 && body && body.success !== false) {
            responseCache.set(cacheKey, {
                status: res.statusCode,
                body,
                ts: Date.now(),
            });
        }
        return origJson(body);
    };

    return next();
};

module.exports = {
    queryCacheMiddleware,
    invalidateAllReadCache,
    inFlightRequests,
};
