import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import { normalizeExcelUrl, resolveUnitLiveReviewUrl } from "./brandExcelExport";

/**
 * Generates and downloads a Brand Completed Orders PDF report where EVERY
 * Product Link, Profile/Live Review Link, and Proof Screenshot URL is an
 * active, clickable PDF URI annotation (works in Chrome, Preview, Acrobat, Mobile).
 */
export const exportBrandCompletedOrdersPdf = (brandName, orders = [], options = {}) => {
    const cleanName = (brandName || "Brand").replace(/[^a-zA-Z0-9_-]/g, "_");
    const today = new Date().toISOString().split("T")[0];
    const onlyCompleted = options.onlyCompleted !== undefined ? options.onlyCompleted : true;

    // Flatten units
    const rowsData = [];
    let totalSpent = 0;

    orders.forEach((order) => {
        const units = order.orderUnits || [];
        const basePrice = Number(order.price) || 0;

        units.forEach((u) => {
            if (onlyCompleted && u.status !== "completed") return;

            const purchasePrice =
                u.purchasePrice !== undefined && u.purchasePrice !== null
                    ? Number(u.purchasePrice)
                    : basePrice;
            const totalPaid = Number(u.totalPurchasedAmount) || (purchasePrice + (Number(u.deliveryFee) || 0));
            totalSpent += totalPaid;

            const productUrl = normalizeExcelUrl(order.productLink);
            const profileUrl = resolveUnitLiveReviewUrl(u);
            const orderProofUrl = normalizeExcelUrl(u.orderedScreenshot);
            const reviewProofUrl = normalizeExcelUrl(u.postDeliveryDetails?.productReviewScreenshot);
            const feedbackProofUrl = normalizeExcelUrl(
                u.postDeliveryDetails?.sellerFeedbackScreenShot ||
                    u.postDeliveryDetails?.sellerFeedbackScreenshot
            );
            const invoiceProofUrl = normalizeExcelUrl(u.postDeliveryDetails?.invoiceScreenshot);

            rowsData.push({
                sno: rowsData.length + 1,
                marketplaceOrderId: u.orderId || "N/A",
                productName: order.productName || "N/A",
                platform: `${order.orderPlatform || "Amazon"}`,
                amountPaid: `Rs. ${totalPaid.toLocaleString("en-IN")}`,
                reviewerName: u.reviewerName || "N/A",
                productLinkLabel: productUrl ? "Open Product ->" : "-",
                profileLinkLabel: profileUrl ? "Open Profile ->" : "-",
                orderProofLabel: orderProofUrl ? "Order Proof ->" : "-",
                reviewProofLabel: reviewProofUrl ? "Review Proof ->" : "-",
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

    if (rowsData.length === 0) {
        alert(`No completed orders found to export as PDF for ${brandName || "this brand"}.`);
        return;
    }

    const doc = new jsPDF({
        orientation: "landscape",
        unit: "mm",
        format: "a4",
    });

    // Header Banner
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
        `Generated: ${new Date().toLocaleString("en-IN")}  |  Total Completed Units: ${rowsData.length}  |  Total Value: Rs. ${totalSpent.toLocaleString("en-IN")}  |  Tip: Click any blue link to open proof or product directly`,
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
        { header: "Product Link", dataKey: "productLinkLabel" },
        { header: "Profile / Review", dataKey: "profileLinkLabel" },
        { header: "Order SS", dataKey: "orderProofLabel" },
        { header: "Review SS", dataKey: "reviewProofLabel" },
        { header: "Feedback SS", dataKey: "feedbackProofLabel" },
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
            fontSize: 7.5,
            cellPadding: 2.2,
            valign: "middle",
            overflow: "linebreak",
            textColor: [30, 41, 59],
            lineColor: [226, 232, 240],
            lineWidth: 0.2,
        },
        headStyles: {
            fillColor: [37, 99, 235],
            textColor: [255, 255, 255],
            fontStyle: "bold",
            fontSize: 7.5,
        },
        alternateRowStyles: {
            fillColor: [248, 250, 252],
        },
        columnStyles: {
            sno: { cellWidth: 10, halign: "center" },
            marketplaceOrderId: { cellWidth: 28 },
            productName: { cellWidth: 46 },
            platform: { cellWidth: 16 },
            amountPaid: { cellWidth: 18, halign: "right" },
            reviewerName: { cellWidth: 22 },
            productLinkLabel: { cellWidth: 22, halign: "center" },
            profileLinkLabel: { cellWidth: 23, halign: "center" },
            orderProofLabel: { cellWidth: 21, halign: "center" },
            reviewProofLabel: { cellWidth: 21, halign: "center" },
            feedbackProofLabel: { cellWidth: 19, halign: "center" },
            invoiceProofLabel: { cellWidth: 16, halign: "center" },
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
                    // Add native clickable PDF URI annotation covering the cell area
                    doc.link(data.cell.x + 0.5, data.cell.y + 0.5, data.cell.width - 1, data.cell.height - 1, { url });

                    // Subtle underline indicator for active links
                    doc.setDrawColor(37, 99, 235);
                    doc.setLineWidth(0.18);
                    const textY = data.cell.y + data.cell.height / 2 + 1.8;
                    doc.line(data.cell.x + 2, textY, data.cell.x + data.cell.width - 2, textY);
                }
            }
        },
        margin: { top: 28, left: 8, right: 8, bottom: 12 },
    });

    // Footer page numbers
    const pageCount = doc.internal.getNumberOfPages();
    for (let i = 1; i <= pageCount; i++) {
        doc.setPage(i);
        doc.setFontSize(8);
        doc.setTextColor(100, 116, 139);
        doc.text(
            `${brandName || "Brand"} Completed Orders Report • Page ${i} of ${pageCount}`,
            14,
            doc.internal.pageSize.getHeight() - 5
        );
    }

    doc.save(`${cleanName}_Completed_Orders_${today}.pdf`);
};
