import axios from "axios";
import { clearSession, restoreSessionIfNeeded } from "../utils/authSession";

let rawApiUrl = import.meta.env.VITE_API_URL || (typeof window !== "undefined" && window.location.hostname !== "localhost" && window.location.hostname !== "127.0.0.1" ? "https://rankora-xbvm.onrender.com/api" : "http://localhost:8000/api");
rawApiUrl = rawApiUrl.trim();
if (!rawApiUrl.startsWith("http://") && !rawApiUrl.startsWith("https://")) {
    rawApiUrl = "https://" + rawApiUrl;
}
if (!rawApiUrl.endsWith("/api")) {
    rawApiUrl = rawApiUrl.replace(/\/+$/, "") + "/api";
}

const api = axios.create({
    baseURL: rawApiUrl,
    timeout: 30000,
});

api.interceptors.request.use((config) => {
    restoreSessionIfNeeded();
    const token = localStorage.getItem("token");
    if (token) {
        config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
});

api.interceptors.response.use(
    (response) => response,
    (error) => {
        const status = error?.response?.status;
        const reqUrl = String(error?.config?.url || "");
        const isAuthAttempt = reqUrl.includes("/auth/login") || reqUrl.includes("/auth/signup") || reqUrl.includes("/admin/login");
        const isHealthPing = reqUrl.includes("/health");
        if (status === 401 && !isAuthAttempt && !isHealthPing && typeof window !== "undefined") {
            const sentAuth = String(error?.config?.headers?.Authorization || error?.config?.headers?.authorization || "");
            const currentToken = localStorage.getItem("token") || "";
            const isStaleTokenError = Boolean(sentAuth && currentToken && sentAuth !== `Bearer ${currentToken}`);
            const isMissingHeaderRace = !sentAuth && Boolean(currentToken);

            if (!isStaleTokenError && !isMissingHeaderRace) {
                clearSession();
                clearApiReadCache();
                if (!["/role-selection", "/login-mediator", "/login-executive", "/login-brand", "/admin/login"].includes(window.location.pathname)) {
                    window.location.replace("/role-selection");
                }
            }
        }
        return Promise.reject(error);
    }
);

// Global short-TTL client read cache + in-flight request deduplication
const clientGetCache = new Map();
const inFlightGets = new Map();
const DEFAULT_GET_TTL_MS = 10000;
const COMM_GET_TTL_MS = 5000;
let cacheEpoch = 0;

export const getCacheEpoch = () => cacheEpoch;

export const clearApiReadCache = () => {
    cacheEpoch += 1;
    clientGetCache.clear();
};

const rawGet = api.get.bind(api);
const rawPost = api.post.bind(api);
const rawPut = api.put.bind(api);
const rawPatch = api.patch.bind(api);
const rawDelete = api.delete.bind(api);

const isCacheSkippedGet = (url, config = {}) => {
    if (!url || config?.noCache || config?.responseType === "blob") return true;
    if (url === "/health" || url.startsWith("/comm/messages")) return true;
    return false;
};

api.get = (url, config = {}) => {
    if (isCacheSkippedGet(url, config)) {
        return rawGet(url, config);
    }

    const token = localStorage.getItem("token") || "";
    const paramsKey = config?.params ? JSON.stringify(config.params) : "";
    const key = `${token}::${url}::${paramsKey}`;
    const ttl = url.startsWith("/comm/unread") ? COMM_GET_TTL_MS : DEFAULT_GET_TTL_MS;
    const now = Date.now();

    const cached = clientGetCache.get(key);
    if (cached && now - cached.ts < ttl) {
        return Promise.resolve(cached.res);
    }

    if (inFlightGets.has(key)) {
        return inFlightGets.get(key);
    }

    const reqPromise = rawGet(url, config)
        .then((res) => {
            clientGetCache.set(key, { res, ts: Date.now() });
            return res;
        })
        .finally(() => {
            inFlightGets.delete(key);
        });

    inFlightGets.set(key, reqPromise);
    return reqPromise;
};

api.post = async (url, data, config) => {
    const res = await rawPost(url, data, config);
    if (url !== "/executive/orders" && !String(url).startsWith("/auth/login")) {
        clearApiReadCache();
    }
    return res;
};

api.put = async (url, data, config) => {
    const res = await rawPut(url, data, config);
    clearApiReadCache();
    return res;
};

api.patch = async (url, data, config) => {
    const res = await rawPatch(url, data, config);
    clearApiReadCache();
    return res;
};

api.delete = async (url, config) => {
    const res = await rawDelete(url, config);
    clearApiReadCache();
    return res;
};

// Non-blocking background health check to pre-warm backend connection
if (typeof window !== "undefined") {
    setTimeout(() => {
        rawGet("/health").catch(() => {});
    }, 50);
}

export default api;