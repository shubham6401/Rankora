export const APK_DOWNLOAD_URL =
    "https://github.com/shubham6401/Rankora/releases/download/apk-latest/Universal-Nexus.apk";

export const APK_RELEASE_PAGE_URL =
    "https://github.com/shubham6401/Rankora/releases/tag/apk-latest";

export const LIVE_WEB_URL = "https://rankora-client-2o1q.vercel.app";

export function isRunningInsideAndroidApp() {
    if (typeof window === "undefined") return false;
    return Boolean(
        window.UniversalNexusAndroid ||
        window.Capacitor?.isNativePlatform?.() ||
        /UniversalNexusAndroid/i.test(navigator.userAgent || "")
    );
}
