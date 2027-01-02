/**
 * Resilient multi-layer session persistence for Web & Capacitor Android APK.
 * Prevents unexpected auto-logouts when Android WebView evicts DOM storage
 * or relaunches at root ("/") by syncing sessions across:
 *   1. localStorage (fast primary read)
 *   2. Android Native SharedPreferences (via UniversalNexusAndroid bridge)
 *   3. Persistent 90-day cookie fallback (for WebView & live-synced APKs)
 */

const COOKIE_TOKEN_KEY = "unx_auth_token";
const COOKIE_USER_KEY = "unx_auth_user_b64";
const COOKIE_MAX_AGE_SEC = 90 * 24 * 60 * 60; // 90 days

export function parseJwtPayload(token) {
    try {
        const parts = String(token || "").split(".");
        if (parts.length !== 3) return null;
        const base64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
        const json = decodeURIComponent(
            atob(base64)
                .split("")
                .map((c) => "%" + ("00" + c.charCodeAt(0).toString(16)).slice(-2))
                .join("")
        );
        return JSON.parse(json);
    } catch {
        return null;
    }
}

export function isJwtExpired(payload) {
    return Boolean(payload && payload.exp && payload.exp * 1000 < Date.now());
}

export function getHomePathForRole(role) {
    const r = String(role || "").toLowerCase();
    if (r === "executive") return "/dashboard-executive";
    if (r === "mediator") return "/panel-mediator";
    if (r === "brand") return "/dashboard-brand";
    if (r === "admin") return "/admin/dashboard";
    return "/role-selection";
}

function getCookieValue(name) {
    if (typeof document === "undefined") return "";
    try {
        const pairs = String(document.cookie || "").split("; ");
        for (const p of pairs) {
            const idx = p.indexOf("=");
            if (idx > 0 && p.slice(0, idx) === name) {
                return decodeURIComponent(p.slice(idx + 1));
            }
        }
    } catch {
        // Ignore malformed cookie strings
    }
    return "";
}

function writeCookie(name, value, maxAgeSec) {
    if (typeof document === "undefined") return;
    try {
        const secureFlag =
            typeof window !== "undefined" && window.location?.protocol === "https:" ? "; Secure" : "";
        document.cookie = `${name}=${encodeURIComponent(value)}; Max-Age=${maxAgeSec}; Path=/; SameSite=Lax${secureFlag}`;
    } catch {
        // Ignore storage errors in restricted contexts
    }
}

function encodeUtf8Base64(str) {
    try {
        return btoa(
            encodeURIComponent(str).replace(/%([0-9A-F]{2})/g, (_, p1) =>
                String.fromCharCode(parseInt(p1, 16))
            )
        );
    } catch {
        return "";
    }
}

function decodeUtf8Base64(b64) {
    try {
        const bin = atob(b64);
        return decodeURIComponent(
            bin
                .split("")
                .map((c) => "%" + ("00" + c.charCodeAt(0).toString(16)).slice(-2))
                .join("")
        );
    } catch {
        return "";
    }
}

export function persistSession({ token, user, adminBackupSession } = {}) {
    if (typeof window === "undefined") return;
    try {
        if (token) {
            localStorage.setItem("token", token);
            writeCookie(COOKIE_TOKEN_KEY, token, COOKIE_MAX_AGE_SEC);
        }
        if (user !== undefined) {
            const userJson = typeof user === "string" ? user : JSON.stringify(user || {});
            localStorage.setItem("user", userJson);
            const encodedUser = encodeUtf8Base64(userJson);
            if (encodedUser && encodedUser.length < 3600) {
                writeCookie(COOKIE_USER_KEY, encodedUser, COOKIE_MAX_AGE_SEC);
            }
        }
        if (adminBackupSession === null) {
            localStorage.removeItem("adminBackupSession");
        } else if (adminBackupSession !== undefined) {
            const backupJson =
                typeof adminBackupSession === "string"
                    ? adminBackupSession
                    : JSON.stringify(adminBackupSession);
            localStorage.setItem("adminBackupSession", backupJson);
        }

        if (window.UniversalNexusAndroid?.saveSession) {
            const snapshot = {
                token: token || localStorage.getItem("token") || "",
                user: localStorage.getItem("user") || "{}",
                adminBackupSession: localStorage.getItem("adminBackupSession") || null,
            };
            window.UniversalNexusAndroid.saveSession(JSON.stringify(snapshot));
        }
    } catch (err) {
        console.error("Failed to persist auth session:", err);
    }
}

export function restoreSessionIfNeeded() {
    if (typeof window === "undefined") return false;
    try {
        const currentToken = localStorage.getItem("token");
        if (currentToken) return false;

        // 1. Try native Android SharedPreferences first
        if (window.UniversalNexusAndroid?.getSession) {
            const rawNative = window.UniversalNexusAndroid.getSession();
            if (rawNative) {
                const parsed = JSON.parse(rawNative);
                if (parsed?.token) {
                    const payload = parseJwtPayload(parsed.token);
                    if (payload && !isJwtExpired(payload)) {
                        localStorage.setItem("token", parsed.token);
                        if (parsed.user) localStorage.setItem("user", parsed.user);
                        if (parsed.adminBackupSession) {
                            localStorage.setItem("adminBackupSession", parsed.adminBackupSession);
                        }
                        return true;
                    }
                }
            }
        }

        // 2. Fallback to persistent cookie mirror
        const cookieToken = getCookieValue(COOKIE_TOKEN_KEY);
        if (cookieToken) {
            const payload = parseJwtPayload(cookieToken);
            if (payload && !isJwtExpired(payload)) {
                localStorage.setItem("token", cookieToken);
                const cookieUserB64 = getCookieValue(COOKIE_USER_KEY);
                const userJson = cookieUserB64 ? decodeUtf8Base64(cookieUserB64) : "";
                if (userJson) {
                    localStorage.setItem("user", userJson);
                } else {
                    localStorage.setItem(
                        "user",
                        JSON.stringify({
                            id: payload.id,
                            name: payload.name,
                            username: payload.username,
                            role: payload.role,
                            teamCode: payload.teamCode,
                            mediatorCode: payload.mediatorCode,
                            brand: payload.brand,
                            isSuperAdmin: payload.isSuperAdmin,
                            isVerifierExecutive: payload.isVerifierExecutive,
                        })
                    );
                }
                return true;
            }
        }
    } catch {
        // Ignore corrupt backup payloads
    }
    return false;
}

export function clearSession({ clearAllLocalStorage = false } = {}) {
    if (typeof window === "undefined") return;
    try {
        if (clearAllLocalStorage) {
            localStorage.clear();
        } else {
            localStorage.removeItem("token");
            localStorage.removeItem("user");
            localStorage.removeItem("adminBackupSession");
        }
        writeCookie(COOKIE_TOKEN_KEY, "", 0);
        writeCookie(COOKIE_USER_KEY, "", 0);
        if (window.UniversalNexusAndroid?.clearSession) {
            window.UniversalNexusAndroid.clearSession();
        }
    } catch {
        // Ignore cleanup errors
    }
}

export function getValidActiveSession() {
    if (typeof window === "undefined") return null;
    restoreSessionIfNeeded();

    const token = localStorage.getItem("token");
    if (!token) return null;

    const payload = parseJwtPayload(token);
    if (!payload || isJwtExpired(payload)) {
        return null;
    }

    let storedUser;
    try {
        storedUser = JSON.parse(localStorage.getItem("user") || "{}");
    } catch {
        storedUser = {};
    }

    const role = payload.role || storedUser.role;
    if (!role) return null;

    return {
        token,
        user: storedUser,
        payload,
        role,
        homePath: getHomePathForRole(role),
    };
}
