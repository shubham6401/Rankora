import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import { normalizeExcelUrl, resolveUnitLiveReviewUrl, isUnitReviewVerified } from "./brandExcelExport";
import { resolveInclusiveUnitPrice } from "./campaignConfig";

const compactPdfText = (val, maxLen = 36) => {
    const s = String(val || "N/A").replace(/\s+/g, " ").trim();
    if (s.length <= maxLen) return s;
    return `${s.slice(0, maxLen - 1)}…`;
};

/**
 * Generates and downloads a Brand Completed Orders PDF report where EVERY
 * Product Link, Profile/Live Review Link, and Proof Screenshot URL is an
 * active, clickable PDF URI annotation (without underlines) and includes a
 * dedicated "Live Reviews Summary" page inside the same PDF.
 */
export const exportBrandCompletedOrdersPdf = (brandName, orders = [], options = {}) => {
    const cleanName = (brandName || "Brand").replace(/[^a-zA-Z0-9_-]/g, "_");
    const today = new Date().toISOString().split("T")[0];
    const onlyCompleted = options.onlyCompleted !== undefined ? options.onlyCompleted : true;

    const rowsData = [];
    const liveReviewRows = [];
    let totalSpent = 0;
    let totalLiveReviewValue = 0;
    const uniqueLiveProfileUrls = new Set();

    orders.forEach((order) => {
        const units = order.orderUnits || [];
        const inclusivePrice = resolveInclusiveUnitPrice(order) || Number(order.price) || 0;

        units.forEach((u) => {
            const purchasePrice =
                u.purchasePrice !== undefined && u.purchasePrice !== null
                    ? Number(u.purchasePrice)
                    : inclusivePrice;
            const totalPaid = Number(u.totalPurchasedAmount) || (purchasePrice + (Number(u.deliveryFee) || 0));

            const productUrl = normalizeExcelUrl(order.productLink);
            const profileUrl = resolveUnitLiveReviewUrl(u);
            const orderProofUrl = normalizeExcelUrl(u.orderedScreenshot);
            const reviewProofUrl = normalizeExcelUrl(u.postDeliveryDetails?.productReviewScreenshot);
            const feedbackProofUrl = normalizeExcelUrl(
                u.postDeliveryDetails?.sellerFeedbackScreenShot ||
                    u.postDeliveryDetails?.sellerFeedbackScreenshot
            );
            const invoiceProofUrl = normalizeExcelUrl(u.postDeliveryDetails?.invoiceScreenshot);

            const reviewLiveVerified = isUnitReviewVerified(u);
            if (reviewLiveVerified) {
                totalLiveReviewValue += totalPaid;
                if (profileUrl) uniqueLiveProfileUrls.add(profileUrl);
                liveReviewRows.push({
                    sno: liveReviewRows.length + 1,
                    marketplaceOrderId: String(u.orderId || "N/A").replace(/\s+/g, ""),
                    productName: compactPdfText(order.productName, 36),
                    platform: `${order.orderPlatform || "Amazon"}`,
                    amountPaid: `Rs. ${totalPaid.toLocaleString("en-IN")}`,
                    reviewerName: compactPdfText(u.reviewerName || "N/A", 20),
                    profileIdText: profileUrl ? "Open Live Review ->" : "-",
                    verifiedDate: u.reviewVerifiedAt || u.completedAt
                        ? new Date(u.reviewVerifiedAt || u.completedAt).toLocaleDateString("en-IN")
                        : "-",
                    links: {
                        profileIdText: profileUrl,
                    },
                });
            }

            if (onlyCompleted && u.status !== "completed") return;
            totalSpent += totalPaid;

            rowsData.push({
                sno: rowsData.length + 1,
                marketplaceOrderId: String(u.orderId || "N/A").replace(/\s+/g, ""),
                productName: compactPdfText(order.productName, 36),
                platform: `${order.orderPlatform || "Amazon"}`,
                amountPaid: `Rs. ${totalPaid.toLocaleString("en-IN")}`,
                reviewerName: compactPdfText(u.reviewerName || "N/A", 18),
                productLinkLabel: productUrl ? "Product ->" : "-",
                profileLinkLabel: profileUrl ? "Profile ->" : "-",
                orderProofLabel: orderProofUrl ? "Order SS ->" : "-",
                reviewProofLabel: reviewProofUrl ? "Review SS ->" : "-",
                feedbackProofLabel: feedbackProofUrl ? "Feedback ->" : "-",
                invoiceProofLabel: invoiceProofUrl ? "Invoice ->" : "-",
                completedDate: u.completedAt
                    ? new Date(u.completedAt).toLocaleDateString("en-IN")
                    : u.orderedAt
                    ? new Date(u.orderedAt).toLocaleDateString("en-IN")
                    : "-",
                links: {
                    productLinkLabel: productUrl,
                    profileLinkLabel: profileUrl,
                    orderProofLabel: orderProofUrl,
                    reviewProofLabel: reviewProofUrl,
                    feedbackProofLabel: feedbackProofUrl,
                    invoiceProofLabel: invoiceProofUrl,
                },
            });
        });
    });

    if (rowsData.length === 0 && liveReviewRows.length === 0) {
        alert(`No completed orders found to export as PDF for ${brandName || "this brand"}.`);
        return;
    }

    const doc = new jsPDF({
        orientation: "landscape",
        unit: "mm",
        format: "a4",
    });

    // Header Banner Page 1
    doc.setFillColor(15, 23, 42);
    doc.rect(0, 0, 297, 24, "F");

    doc.setTextColor(255, 255, 255);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(15);
    doc.text(`${brandName || "Brand"} — Completed Orders & Active Proof Links`, 14, 11);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(9.5);
    doc.setTextColor(203, 213, 225);
    doc.text(
        `Generated: ${new Date().toLocaleString("en-IN")}  |  Completed Units: ${rowsData.length}  |  Total Value: Rs. ${totalSpent.toLocaleString("en-IN")}  |  Live Reviews: ${liveReviewRows.length}  |  Click any blue label to open link`,
        14,
        18.5
    );

    const columns = [
        { header: "S.No", dataKey: "sno" },
        { header: "Order ID", dataKey: "marketplaceOrderId" },
        { header: "Product Name", dataKey: "productName" },
        { header: "Platform", dataKey: "platform" },
        { header: "Paid (INR)", dataKey: "amountPaid" },
        { header: "Reviewer", dataKey: "reviewerName" },
        { header: "Product", dataKey: "productLinkLabel" },
        { header: "Profile", dataKey: "profileLinkLabel" },
        { header: "Order SS", dataKey: "orderProofLabel" },
        { header: "Review SS", dataKey: "reviewProofLabel" },
        { header: "Feedback", dataKey: "feedbackProofLabel" },
        { header: "Invoice", dataKey: "invoiceProofLabel" },
        { header: "Completed", dataKey: "completedDate" },
    ];

    const linkDataKeys = new Set([
        "productLinkLabel",
        "profileLinkLabel",
        "orderProofLabel",
        "reviewProofLabel",
        "feedbackProofLabel",
        "invoiceProofLabel",
    ]);

    autoTable(doc, {
        startY: 29,
        columns,
        body: rowsData,
        theme: "grid",
        styles: {
            fontSize: 7.4,
            cellPadding: 2,
            valign: "middle",
            overflow: "ellipsize",
            textColor: [30, 41, 59],
            lineColor: [226, 232, 240],
            lineWidth: 0.2,
        },
        headStyles: {
            fillColor: [15, 23, 42],
            textColor: [255, 255, 255],
            fontStyle: "bold",
            fontSize: 7.4,
        },
        alternateRowStyles: {
            fillColor: [248, 250, 252],
        },
        columnStyles: {
            sno: { cellWidth: 9, halign: "center" },
            marketplaceOrderId: { cellWidth: 36, fontSize: 6.9, overflow: "ellipsize" },
            productName: { cellWidth: 42, overflow: "ellipsize" },
            platform: { cellWidth: 15 },
            amountPaid: { cellWidth: 18, halign: "right" },
            reviewerName: { cellWidth: 22, overflow: "ellipsize" },
            productLinkLabel: { cellWidth: 20, halign: "center" },
            profileLinkLabel: { cellWidth: 20, halign: "center" },
            orderProofLabel: { cellWidth: 20, halign: "center" },
            reviewProofLabel: { cellWidth: 21, halign: "center" },
            feedbackProofLabel: { cellWidth: 19, halign: "center" },
            invoiceProofLabel: { cellWidth: 17, halign: "center" },
            completedDate: { cellWidth: 19, halign: "center" },
        },
        didParseCell: (data) => {
            if (data.section === "body" && linkDataKeys.has(data.column.dataKey)) {
                const url = rowsData[data.row.index]?.links?.[data.column.dataKey];
                if (url) {
                    data.cell.styles.textColor = [37, 99, 235];
                    data.cell.styles.fontStyle = "bold";
                } else {
                    data.cell.styles.textColor = [148, 163, 184];
                }
            }
        },
        didDrawCell: (data) => {
            if (data.section === "body" && linkDataKeys.has(data.column.dataKey)) {
                const url = rowsData[data.row.index]?.links?.[data.column.dataKey];
                if (url) {
                    // Add native clickable PDF URI annotation covering the cell area (clean: NO underline drawn)
                    doc.link(data.cell.x + 0.5, data.cell.y + 0.5, data.cell.width - 1, data.cell.height - 1, { url });
                }
            }
        },
        margin: { top: 28, left: 8, right: 8, bottom: 12 },
    });

    // Dedicated Page 2+: Live Reviews Active Summary (Separate section in same PDF)
    doc.addPage("a4", "landscape");

    doc.setFillColor(15, 23, 42);
    doc.rect(0, 0, 297, 24, "F");

    doc.setTextColor(255, 255, 255);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(14);
    doc.text(`${brandName || "Brand"} — Live Reviews Active Summary`, 14, 11);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(9.5);
    doc.setTextColor(203, 213, 225);
    doc.text(
        `Total Live Reviews: ${liveReviewRows.length}  |  Active Live Review Valuation: Rs. ${totalLiveReviewValue.toLocaleString("en-IN")}  |  Unique Reviewer IDs: ${uniqueLiveProfileUrls.size}`,
        14,
        18.5
    );

    // Summary KPI Cards Strip
    const kpis = [
        { label: "TOTAL LIVE REVIEWS ACTIVE", value: `${liveReviewRows.length} Reviews` },
        { label: "TOTAL VALUE WITH LIVE REVIEWS", value: `Rs. ${totalLiveReviewValue.toLocaleString("en-IN")}` },
        { label: "UNIQUE ACTIVE REVIEWER IDS", value: `${uniqueLiveProfileUrls.size} IDs / Profiles` },
    ];
    kpis.forEach((k, i) => {
        const x = 14 + i * 91;
        doc.setFillColor(248, 250, 252);
        doc.setDrawColor(203, 213, 225);
        doc.roundedRect(x, 28, 86, 16, 2, 2, "FD");
        doc.setFont("helvetica", "bold");
        doc.setFontSize(7.5);
        doc.setTextColor(100, 116, 139);
        doc.text(k.label, x + 4, 33.5);
        doc.setFontSize(11);
        doc.setTextColor(15, 23, 42);
        doc.text(k.value, x + 4, 40.5);
    });

    const summaryColumns = [
        { header: "S.No", dataKey: "sno" },
        { header: "Order ID", dataKey: "marketplaceOrderId" },
        { header: "Product Name", dataKey: "productName" },
        { header: "Platform", dataKey: "platform" },
        { header: "Amount (INR)", dataKey: "amountPaid" },
        { header: "Reviewer Name / ID", dataKey: "reviewerName" },
        { header: "Verified Date", dataKey: "verifiedDate" },
        { header: "Active Review / Profile Link", dataKey: "profileIdText" },
    ];

    autoTable(doc, {
        startY: 49,
        columns: summaryColumns,
        body: liveReviewRows.length > 0 ? liveReviewRows : [{ sno: "-", marketplaceOrderId: "No live reviews yet", productName: "-", platform: "-", amountPaid: "-", reviewerName: "-", verifiedDate: "-", profileIdText: "-", links: {} }],
        theme: "grid",
        styles: {
            fontSize: 7.8,
            cellPadding: 2.3,
            valign: "middle",
            overflow: "ellipsize",
            textColor: [30, 41, 59],
            lineColor: [226, 232, 240],
            lineWidth: 0.2,
        },
        headStyles: {
            fillColor: [5, 150, 105],
            textColor: [255, 255, 255],
            fontStyle: "bold",
            fontSize: 7.8,
        },
        alternateRowStyles: {
            fillColor: [248, 250, 252],
        },
        columnStyles: {
            sno: { cellWidth: 11, halign: "center" },
            marketplaceOrderId: { cellWidth: 38, fontSize: 7.2, overflow: "ellipsize" },
            productName: { cellWidth: 68, overflow: "ellipsize" },
            platform: { cellWidth: 20 },
            amountPaid: { cellWidth: 24, halign: "right" },
            reviewerName: { cellWidth: 36, overflow: "ellipsize" },
            verifiedDate: { cellWidth: 24, halign: "center" },
            profileIdText: { cellWidth: 48, halign: "center" },
        },
        didParseCell: (data) => {
            if (data.section === "body" && data.column.dataKey === "profileIdText") {
                const url = liveReviewRows[data.row.index]?.links?.profileIdText;
                if (url) {
                    data.cell.styles.textColor = [37, 99, 235];
                    data.cell.styles.fontStyle = "bold";
                } else {
                    data.cell.styles.textColor = [148, 163, 184];
                }
            }
        },
        didDrawCell: (data) => {
            if (data.section === "body" && data.column.dataKey === "profileIdText") {
                const url = liveReviewRows[data.row.index]?.links?.profileIdText;
                if (url) {
                    doc.link(data.cell.x + 0.5, data.cell.y + 0.5, data.cell.width - 1, data.cell.height - 1, { url });
                }
            }
        },
        margin: { top: 28, left: 14, right: 14, bottom: 12 },
    });

    // Footer page numbers
    const pageCount = doc.internal.getNumberOfPages();
    for (let i = 1; i <= pageCount; i++) {
        doc.setPage(i);
        doc.setFontSize(8);
        doc.setTextColor(100, 116, 139);
        doc.text(
            `${brandName || "Brand"} Completed Orders & Live Reviews Report • Page ${i} of ${pageCount}`,
            14,
            doc.internal.pageSize.getHeight() - 5
        );
    }

    doc.save(`${cleanName}_Completed_Orders_${today}.pdf`);
};
