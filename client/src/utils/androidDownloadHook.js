// Bridges blob:/data: downloads (SheetJS XLSX, jsPDF PDF, CSV, images) to Android WebView storage
// when running inside the Universal Nexus Android APK.
(function setupAndroidDownloadHook() {
    if (typeof window === "undefined" || typeof HTMLAnchorElement === "undefined") return;
    if (window.__universalNexusDownloadHooked) return;
    window.__universalNexusDownloadHooked = true;

    const nativeClick = HTMLAnchorElement.prototype.click;

    function forwardBlobToNative(href, fileName) {
        try {
            fetch(href)
                .then((res) => res.blob())
                .then((blob) => {
                    const reader = new FileReader();
                    reader.onloadend = () => {
                        const result = typeof reader.result === "string" ? reader.result : "";
                        const commaIdx = result.indexOf(",");
                        const base64Data = commaIdx >= 0 ? result.slice(commaIdx + 1) : result;
                        const mimeType = blob.type || "application/octet-stream";
                        window.UniversalNexusAndroid.saveBase64File(
                            base64Data,
                            fileName || "universal-nexus-file",
                            mimeType
                        );
                    };
                    reader.readAsDataURL(blob);
                })
                .catch((err) => {
                    console.error("Android download bridge error:", err);
                });
        } catch (err) {
            console.error("Android download bridge exception:", err);
        }
    }

    HTMLAnchorElement.prototype.click = function patchedAnchorClick(...args) {
        try {
            const href = this.getAttribute("href") || this.href || "";
            const hasDownload = this.hasAttribute("download") || Boolean(this.download);
            const hasNative = Boolean(window.UniversalNexusAndroid?.saveBase64File);

            if (hasNative && (href.startsWith("blob:") || href.startsWith("data:"))) {
                const fileName = this.getAttribute("download") || this.download || "download";
                forwardBlobToNative(href, fileName);
                return;
            }

            if (hasNative && hasDownload && /^https?:/i.test(href) && window.UniversalNexusAndroid?.downloadUrl) {
                const fileName = this.getAttribute("download") || this.download || "download";
                window.UniversalNexusAndroid.downloadUrl(href, fileName);
                return;
            }
        } catch {
            // Fall back to default browser click
        }
        return nativeClick.apply(this, args);
    };
})();
