import { useEffect } from "react";
import AppRoutes from "./routes/AppRoutes";

function getActiveBundleSrc(htmlText) {
    const match = String(htmlText || "").match(/\/assets\/index-[A-Za-z0-9_-]+\.js/);
    return match ? match[0] : null;
}

function App() {
    // Auto-sync live web updates inside installed Android APKs & open mobile tabs
    useEffect(() => {
        if (typeof window === "undefined" || typeof document === "undefined") return;
        const currentScript = document.querySelector('script[type="module"][src*="/assets/index-"]');
        const currentBundle = currentScript?.getAttribute("src") || null;
        if (!currentBundle) return;

        let lastCheckedAt = Date.now();
        let checking = false;

        const checkLiveVersion = async () => {
            if (checking) return;
            const now = Date.now();
            if (now - lastCheckedAt < 45000) return;
            lastCheckedAt = now;
            checking = true;
            try {
                const res = await fetch(`/index.html?ts=${now}`, { cache: "no-store" });
                if (!res.ok) return;
                const html = await res.text();
                const latestBundle = getActiveBundleSrc(html);
                if (latestBundle && latestBundle !== currentBundle) {
                    window.location.reload();
                }
            } catch {
                // Silent when offline or backgrounded
            } finally {
                checking = false;
            }
        };

        const onVisibilityChange = () => {
            if (document.visibilityState === "visible") {
                checkLiveVersion();
            }
        };

        document.addEventListener("visibilitychange", onVisibilityChange);
        window.addEventListener("focus", checkLiveVersion);
        return () => {
            document.removeEventListener("visibilitychange", onVisibilityChange);
            window.removeEventListener("focus", checkLiveVersion);
        };
    }, []);

    return <AppRoutes />;
}

export default App;
