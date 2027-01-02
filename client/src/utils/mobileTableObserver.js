// Annotates HTML data tables with per-column data-label attributes and action flags
// so mobile breakpoints (<= 768px) render desktop tables cleanly as structured Android cards.
(function setupResponsiveTables() {
    if (typeof window === "undefined" || typeof document === "undefined") return;
    if (window.__universalNexusTableObserver) return;

    function annotateTables() {
        const tables = document.querySelectorAll("table");
        for (const table of tables) {
            if (table.classList.contains("no-mobile-cards")) continue;
            const headCells = Array.from(table.querySelectorAll(":scope > thead > tr > th"));
            if (headCells.length === 0) continue;

            const labels = headCells.map((th, idx) => {
                const text = (th.textContent || "").replace(/\s+/g, " ").trim();
                if (text) return text;
                if (th.querySelector('input[type="checkbox"]')) return "Select";
                return `Col ${idx + 1}`;
            });

            const rows = table.querySelectorAll(":scope > tbody > tr");
            for (const row of rows) {
                const cells = row.querySelectorAll(":scope > td");
                let colCursor = 0;
                for (const td of cells) {
                    const span = Math.max(1, parseInt(td.getAttribute("colspan") || "1", 10) || 1);
                    if (span > 1) {
                        td.classList.add("unx-td-span");
                        td.removeAttribute("data-label");
                    } else {
                        const label = labels[colCursor] || "";
                        if (td.getAttribute("data-label") !== label) {
                            td.setAttribute("data-label", label);
                        }
                        const interactiveCount = td.querySelectorAll("button, select, input, a").length;
                        if (interactiveCount >= 2 || (td.querySelector("button, select") && label.toLowerCase().includes("action"))) {
                            td.classList.add("unx-td-actions");
                        } else {
                            td.classList.remove("unx-td-actions");
                        }
                    }
                    colCursor += span;
                }
            }
        }
    }

    let scheduled = false;
    const scheduleAnnotate = () => {
        if (scheduled) return;
        scheduled = true;
        requestAnimationFrame(() => {
            scheduled = false;
            annotateTables();
        });
    };

    const startObserver = () => {
        annotateTables();
        const rootEl = document.getElementById("root") || document.body;
        if (!rootEl || typeof MutationObserver === "undefined") return;
        const observer = new MutationObserver(scheduleAnnotate);
        observer.observe(rootEl, { childList: true, subtree: true });
        window.__universalNexusTableObserver = observer;
    };

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", startObserver);
    } else {
        setTimeout(startObserver, 0);
    }
})();
