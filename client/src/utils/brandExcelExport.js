import * as XLSX from "xlsx";
import { isUnitReviewVerified as sharedIsUnitReviewVerified, resolveInclusiveUnitPrice } from "./campaignConfig";

export const isUnitReviewVerified = sharedIsUnitReviewVerified;

/**
 * Normalizes a candidate URL string for Excel/PDF exports.
 * Rejects placeholders (".", "None", "N/A", "—") and prepends https:// when needed.
 */
export const normalizeExcelUrl = (raw) => {
    if (!raw || typeof raw !== "string") return "";
    const trimmed = raw.trim();
    if (!trimmed) return "";
    const lower = trimmed.toLowerCase();
    if ([".", "-", "—", "none", "n/a", "na", "null", "undefined", "not uploaded", "not placed yet"].includes(lower)) {
        return "";
    }
    if (/^https?:\/\//i.test(trimmed)) return trimmed;
    if (/^[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}(\/|\?|$)/.test(trimmed)) return `https://${trimmed}`;
    return "";
};

/**
 * Resolves a unit's best Live Review / Buyer Profile URL with platformIds fallback.
 */
export const resolveUnitLiveReviewUrl = (u = {}) => {
    const direct = normalizeExcelUrl(u.liveReviewUrl || u.reviewerProfileUrl);
    if (direct) return direct;
    const platformIds = u.mediatorId?.platformIds;
    if (Array.isArray(platformIds) && platformIds.length > 0) {
        const matched = platformIds.find(
            (p) =>
                (u.platformId && p._id?.toString() === u.platformId.toString()) ||
                (u.reviewerName && p.profileName?.toLowerCase().trim() === u.reviewerName.toLowerCase().trim())
        );
        const fromProfile = normalizeExcelUrl(matched?.profileUrl);
        if (fromProfile) return fromProfile;
    }
    return "";
};

/**
 * Converts URL cells on a worksheet to active Excel hyperlinks without exceeding
 * Excel's 255-character formula literal limit (uses native <hyperlink> for longer URLs).
 */
export const applyExcelHyperlinks = (ws, rows = [], targetHeaders = null, headerRowIdx = 0) => {
    if (!ws || !rows || rows.length === 0) return ws;
    const headers = Object.keys(rows[0]);
    const headerSet = targetHeaders ? new Set(targetHeaders) : null;

    rows.forEach((rowObj, idx) => {
        const r = headerRowIdx + idx + 1;
        headers.forEach((h, c) => {
            if (headerSet && !headerSet.has(h)) return;
            const cleanUrl = normalizeExcelUrl(rowObj[h]);
            if (!cleanUrl) return;

            const ref = XLSX.utils.encode_cell({ c, r });
            const escaped = cleanUrl.replace(/"/g, '""');
            const cell = {
                t: "s",
                v: cleanUrl,
                l: { Target: cleanUrl, Tooltip: `Open ${h}` },
            };
            // Excel HYPERLINK() formula string literals cap at 255 characters; above that causes #VALUE!
            if (escaped.length <= 240) {
                cell.f = `HYPERLINK("${escaped}", "${escaped}")`;
            }
            ws[ref] = cell;
        });
    });

    return ws;
};

/**
 * Appends a dedicated "Live Reviews Summary" sheet inside the SAME workbook showing
 * Total Live Reviews count, Total Value with live reviews active, and all active Reviewer IDs/links.
 */
export const appendLiveReviewsSummarySheet = (wb, brandName = "Brand", ordersOrUnitItems = []) => {
    if (!wb) return;
    const liveRows = [];
    let totalLiveValue = 0;
    const uniqueReviewIds = new Set();

    const processUnit = (order, u) => {
        if (!isUnitReviewVerified(u)) return;
        const basePrice = resolveInclusiveUnitPrice(order) || Number(order?.price) || 0;
        const purchasePrice =
            u.purchasePrice !== undefined && u.purchasePrice !== null
                ? Number(u.purchasePrice)
                : basePrice;
        const deliveryFee = Number(u.deliveryFee) || 0;
        const totalAmount = Number(u.totalPurchasedAmount) || (purchasePrice + deliveryFee);
        const liveUrl = resolveUnitLiveReviewUrl(u);
        const reviewerAcc = (u.reviewerName || "").trim();

        totalLiveValue += totalAmount;
        if (liveUrl) uniqueReviewIds.add(liveUrl);
        else if (reviewerAcc) uniqueReviewIds.add(reviewerAcc);

        liveRows.push({
            "S.No.": liveRows.length + 1,
            "Marketplace Order ID": (u.orderId || "").trim() || "—",
            "Product Name": (order?.productName || "").trim() || "—",
            "Brand": (order?.brand || brandName || "").trim() || "—",
            "Platform": (order?.orderPlatform || "").trim() || "—",
            "Price with Live Review (₹)": totalAmount,
            "Reviewer Account / ID": reviewerAcc || "—",
            "Assigned Mediator": (u.mediatorId?.name || "").trim() || "—",
            "Live Review / Profile Link": liveUrl || "—",
            "Review Verified Date": u.reviewVerifiedAt || u.completedAt
                ? new Date(u.reviewVerifiedAt || u.completedAt).toLocaleDateString("en-IN")
                : "Verified",
        });
    };

    (ordersOrUnitItems || []).forEach((entry) => {
        if (entry?.unit) {
            processUnit(entry.order || entry.campaignOrder || entry, entry.unit);
        } else {
            (entry?.orderUnits || []).forEach((u) => processUnit(entry, u));
        }
    });

    const kpiRows = [
        { "Live Reviews KPI Metric": "Brand Name", "Summary Value": brandName || "All Brands" },
        { "Live Reviews KPI Metric": "Total Number of Live Reviews Active", "Summary Value": liveRows.length },
        { "Live Reviews KPI Metric": "Total Price / Value with Live Reviews Active (₹)", "Summary Value": `₹${Math.round(totalLiveValue).toLocaleString("en-IN")}` },
        { "Live Reviews KPI Metric": "Unique Active Reviewer IDs / Profile Links", "Summary Value": uniqueReviewIds.size },
        { "Live Reviews KPI Metric": "Generated At", "Summary Value": new Date().toLocaleString("en-IN") },
    ];

    const wsLive = XLSX.utils.json_to_sheet(kpiRows);
    const headerRowOffset = kpiRows.length + 2; // Row 0 header + 5 rows + 1 blank line -> Table header on Row 7 (index 7)

    if (liveRows.length > 0) {
        XLSX.utils.sheet_add_json(wsLive, liveRows, { origin: { r: headerRowOffset, c: 0 } });
        applyExcelHyperlinks(wsLive, liveRows, ["Live Review / Profile Link"], headerRowOffset);
    } else {
        XLSX.utils.sheet_add_json(
            wsLive,
            [{ "Notice": "No active verified live reviews found in this export scope." }],
            { origin: { r: headerRowOffset, c: 0 } }
        );
    }

    wsLive["!cols"] = [
        { wch: 46 }, // S.No / KPI label
        { wch: 28 }, // Order ID / KPI val
        { wch: 42 }, // Product Name
        { wch: 18 }, // Brand
        { wch: 14 }, // Platform
        { wch: 24 }, // Price with Live Review
        { wch: 24 }, // Reviewer Account / ID
        { wch: 22 }, // Assigned Mediator
        { wch: 52 }, // Live Review / Profile Link
        { wch: 20 }, // Review Verified Date
    ];

    XLSX.utils.book_append_sheet(wb, wsLive, "Live Reviews Summary");
};

/**
 * Generates Pre-Payment Batch Verification Excel for Anuj Kashyap / Admin to inspect
 * Total Quantity, Base Price, Platform Fees, Other/Additional Fees, and Total Payable.
 */
export const exportBrandSpecVerificationExcel = (ordersOrSingle = [], brandName = "Brand") => {
    const list = Array.isArray(ordersOrSingle) ? ordersOrSingle : [ordersOrSingle];
    const valid = list.filter(Boolean);
    if (valid.length === 0) return;

    const rows = valid.map((ord, idx) => {
        const pb = ord.paymentBreakdown || {};
        const qty = ord.quantity || pb.quantity || (ord.orderUnits || []).length || 1;
        const baseUnit = Number(ord.basePrice ?? pb.unitPrice ?? ord.price) || 0;
        const feePerUnit = Number(pb.platformFeePerUnit) || 0;
        const feeTotal = Number(pb.platformFeeTotal) || Math.round(feePerUnit * qty);
        const addPerUnit = Number(pb.additionalFeePerUnit) || (qty > 0 && pb.additionalFee ? Number((pb.additionalFee / qty).toFixed(2)) : 0);
        const addTotal = Number(pb.additionalFee) || Math.round(addPerUnit * qty);
        const inclusiveUnit = resolveInclusiveUnitPrice(ord) || Number((baseUnit + feePerUnit + addPerUnit).toFixed(2));
        const totalPayable = Number(pb.totalPayable) || Math.round(inclusiveUnit * qty);

        return {
            "S.No.": idx + 1,
            "Batch ID": ord._id?.toString() || "—",
            "Brand": ord.brand || brandName || "—",
            "Product Name": ord.productName || "—",
            "Product Link": normalizeExcelUrl(ord.productLink) || "—",
            "Platform": ord.orderPlatform || "—",
            "Total Quantity": qty,
            "Base Product Price / Unit (₹)": baseUnit,
            "Platform Fee / Unit (₹)": feePerUnit,
            "Total Platform Fees (₹)": feeTotal,
            "Additional / Other Fee / Unit (₹)": addPerUnit,
            "Total Other Fees (₹)": addTotal,
            "Inclusive Price / Product (₹)": inclusiveUnit,
            "Total Payable (₹)": totalPayable,
            "Paid Amount (₹)": Number(pb.paidAmount) || 0,
            "Season": ord.season || "—",
            "Initial Rating": ord.initialRating !== null && ord.initialRating !== undefined ? `${ord.initialRating}/5` : "—",
            "Approval Stage": (ord.approvalStatus || "").replace(/_/g, " ").toUpperCase(),
        };
    });

    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.json_to_sheet(rows);
    applyExcelHyperlinks(ws, rows, ["Product Link"]);
    ws["!cols"] = [
        { wch: 7 }, { wch: 24 }, { wch: 18 }, { wch: 36 }, { wch: 42 }, { wch: 13 },
        { wch: 15 }, { wch: 24 }, { wch: 22 }, { wch: 22 }, { wch: 26 }, { wch: 20 },
        { wch: 25 }, { wch: 18 }, { wch: 16 }, { wch: 10 }, { wch: 14 }, { wch: 26 },
    ];
    XLSX.utils.book_append_sheet(wb, ws, "Batch Verification Check");
    const today = new Date().toISOString().split("T")[0];
    const cleanName = (valid[0]?.brand || brandName || "Brand").replace(/[^a-zA-Z0-9_-]/g, "_");
    XLSX.writeFile(wb, `${cleanName}_Batch_Verification_${today}.xlsx`);
};

/**
 * Generates and downloads an exhaustive, professional Excel spreadsheet
 * containing every single data field available for a brand.
 */
export const exportCompleteBrandExcel = (brandName, orders = []) => {
    if (!orders || orders.length === 0) {
        alert(`No order data available to export for ${brandName || "this brand"}.`);
        return;
    }

    const cleanBrandName = (brandName || "Brand").replace(/[^a-zA-Z0-9_-]/g, "_");
    const today = new Date().toISOString().split("T")[0];

    // 1. Build Granular Units Sheet (Every single unit detail)
    const unitRows = [];
    let grandCompleted = 0;
    let grandInProgress = 0;
    let grandPendingRefund = 0;
    let grandPendingVerification = 0;
    let grandPendingPayment = 0;
    let grandUnassigned = 0;
    let grandVolume = 0;

    orders.forEach((order) => {
        const units = order.orderUnits || [];
        const basePrice = resolveInclusiveUnitPrice(order) || Number(order.price) || 0;

        units.forEach((u, uIdx) => {
            const purchasePrice =
                u.purchasePrice !== undefined && u.purchasePrice !== null
                    ? Number(u.purchasePrice)
                    : basePrice;
            const isHiked = purchasePrice > basePrice;
            const hikeAmount = isHiked ? purchasePrice - basePrice : 0;
            const hikePercent = isHiked && basePrice > 0 ? Math.round((hikeAmount / basePrice) * 100) : 0;
            const deliveryFee = Number(u.deliveryFee) || 0;
            const totalAmount = Number(u.totalPurchasedAmount) || (purchasePrice + deliveryFee);

            if (u.status === "completed") grandCompleted++;
            else if (u.status === "in_progress") grandInProgress++;
            else if (u.status === "pending_refund") grandPendingRefund++;
            else if (u.status === "pending_verification" || u.status === "pending_review_verification") grandPendingVerification++;
            else if (u.status === "pending_payment") grandPendingPayment++;
            else grandUnassigned++;

            grandVolume += totalAmount;

            unitRows.push({
                "Batch Order ID": order._id?.toString() || "—",
                "Marketplace Order ID": u.orderId || "Not Placed Yet",
                "Unit ID": u._id?.toString() || "—",
                "Unit #": `Unit ${uIdx + 1} of ${units.length}`,
                "Product Name": order.productName || "—",
                "Brand": order.brand || brandName || "—",
                "Platform": order.orderPlatform || "—",
                "Product Link": normalizeExcelUrl(order.productLink) || "—",
                "Live Review / Profile Link": resolveUnitLiveReviewUrl(u) || "—",
                "Review Lived": isUnitReviewVerified(u) ? "TRUE" : "FALSE",
                "Base Fixed Price (₹)": basePrice,
                "Actual Purchase Price (₹)": purchasePrice,
                "Price Hike (₹)": hikeAmount,
                "Price Hike Status": isHiked ? `▲ Hiked (+₹${hikeAmount}, ${hikePercent}%)` : "Normal",
                "Delivery Fee (₹)": deliveryFee,
                "Total Amount Paid (₹)": totalAmount,
                "Assigned Mediator": u.mediatorId?.name || "Unassigned",
                "Mediator Code": u.mediatorId?.mediatorCode || "—",
                "Mediator Team Code": u.mediatorId?.teamCode || order.teamCode || "—",
                "Reviewer Account": u.reviewerName || "—",
                "Delivery Address": u.deliveryAddress || u.address || "—",
                "Address Type": u.addressType || "—",
                "Unit Type":
                    u.unitType === "warehouse"
                        ? "Warehouse"
                        : u.unitType === "empty"
                        ? "Empty Package"
                        : "Unclassified",
                "Current Status": (u.status || "unassigned").replace("_", " ").toUpperCase(),
                "Campaign Created Date": order.createdAt
                    ? new Date(order.createdAt).toLocaleDateString("en-IN")
                    : "—",
                "Order Placed Date": u.orderedAt
                    ? new Date(u.orderedAt).toLocaleString("en-IN")
                    : "—",
                "Expected Arrival Date": u.expectedArrivalDate
                    ? new Date(u.expectedArrivalDate).toLocaleDateString("en-IN")
                    : "—",
                "Order Received Date": u.orderReceivedOn
                    ? new Date(u.orderReceivedOn).toLocaleDateString("en-IN")
                    : "—",
                "Order Proof Screenshot Link": normalizeExcelUrl(u.orderedScreenshot) || "None",
                "Product Review Proof Link":
                    normalizeExcelUrl(u.postDeliveryDetails?.productReviewScreenshot) || "None",
                "Seller Feedback Proof Link":
                    normalizeExcelUrl(
                        u.postDeliveryDetails?.sellerFeedbackScreenShot ||
                            u.postDeliveryDetails?.sellerFeedbackScreenshot
                    ) || "None",
                "Invoice Proof Link":
                    normalizeExcelUrl(u.postDeliveryDetails?.invoiceScreenshot) || "None",
                "Advance Payment Sent Date": u.paymentSentAt
                    ? new Date(u.paymentSentAt).toLocaleString("en-IN")
                    : "—",
                "Advance Payment Proof Link": normalizeExcelUrl(u.paymentScreenshot) || "None",
                "Advance Payment Note": u.paymentMessage || "—",
                "Settlement Status": (u.settlementStatus || "unsettled").toUpperCase(),
                "Settlement Payout (₹)": Number(u.settlementAmount) || 0,
                "Settlement Batch ID": u.settlementBatchId || "—",
                "Settlement Proof Link": normalizeExcelUrl(u.settlementScreenshot) || "None",
                "Settlement Reference Note": u.settlementMessage || "—",
                "Settlement Paid At": u.settledAt
                    ? new Date(u.settledAt).toLocaleString("en-IN")
                    : "—",
                "Settlement Confirmed By Mediator At": u.settlementConfirmedAt
                    ? new Date(u.settlementConfirmedAt).toLocaleString("en-IN")
                    : "—",
                "Brand Flagged Issue": u.brandIssue?.reason || "No Issues",
            });
        });
    });

    const wb = XLSX.utils.book_new();

    // Sheet 1: All Units
    const wsUnits = XLSX.utils.json_to_sheet(unitRows);
    // Make URL cells clickable hyperlinks
    applyExcelHyperlinks(wsUnits, unitRows);
    // Set column widths
    const colWidths = [
        { wch: 26 }, // Batch Order ID
        { wch: 22 }, // Marketplace Order ID
        { wch: 26 }, // Unit ID
        { wch: 14 }, // Unit #
        { wch: 30 }, // Product Name
        { wch: 18 }, // Brand
        { wch: 14 }, // Platform
        { wch: 34 }, // Product Link
        { wch: 36 }, // Live Review / Profile Link
        { wch: 14 }, // Review Lived
        { wch: 18 }, // Base Price
        { wch: 22 }, // Actual Purchase Price
        { wch: 16 }, // Hike
        { wch: 22 }, // Hike Status
        { wch: 14 }, // Delivery Fee
        { wch: 20 }, // Total Amount
        { wch: 22 }, // Assigned Mediator
        { wch: 16 }, // Mediator Code
        { wch: 16 }, // Team Code
        { wch: 20 }, // Reviewer
        { wch: 32 }, // Address
        { wch: 16 }, // Address Type
        { wch: 16 }, // Unit Type
        { wch: 20 }, // Status
        { wch: 18 }, // Created Date
        { wch: 22 }, // Placed Date
        { wch: 18 }, // Expected Arrival
        { wch: 18 }, // Order Received
        { wch: 35 }, // Order Proof
        { wch: 35 }, // Review Proof
        { wch: 35 }, // Seller Feedback
        { wch: 35 }, // Invoice Proof
        { wch: 22 }, // Advance Date
        { wch: 35 }, // Advance Proof
        { wch: 24 }, // Advance Note
        { wch: 18 }, // Settlement Status
        { wch: 18 }, // Settlement Payout
        { wch: 20 }, // Settlement Batch
        { wch: 35 }, // Settlement Proof
        { wch: 24 }, // Settlement Note
        { wch: 22 }, // Settlement Paid At
        { wch: 26 }, // Confirmed At
        { wch: 25 }, // Flagged Issue
    ];
    wsUnits["!cols"] = colWidths;
    XLSX.utils.book_append_sheet(wb, wsUnits, "All Order Units");

    // Sheet 2: Brand Performance Summary
    const totalUnits = unitRows.length;
    const completionRate = totalUnits > 0 ? Math.round((grandCompleted / totalUnits) * 100) : 0;
    const summaryRows = [
        { "Metric": "Brand Name", "Value": brandName },
        { "Metric": "Export Date", "Value": new Date().toLocaleString("en-IN") },
        { "Metric": "Total Orders (Campaigns)", "Value": orders.length },
        { "Metric": "Total Units Scheduled", "Value": totalUnits },
        { "Metric": "Completed & Verified Units", "Value": grandCompleted },
        { "Metric": "Completion Rate", "Value": `${completionRate}%` },
        { "Metric": "In Progress Units", "Value": grandInProgress },
        { "Metric": "Pending Refund Units", "Value": grandPendingRefund },
        { "Metric": "Pending Verification Units", "Value": grandPendingVerification },
        { "Metric": "Pending Payment Units", "Value": grandPendingPayment },
        { "Metric": "Unassigned Units", "Value": grandUnassigned },
        { "Metric": "Total Fulfillment Volume (₹)", "Value": `₹${grandVolume.toLocaleString()}` },
    ];
    const wsSummary = XLSX.utils.json_to_sheet(summaryRows);
    wsSummary["!cols"] = [{ wch: 30 }, { wch: 30 }];
    XLSX.utils.book_append_sheet(wb, wsSummary, "Brand Overview Summary");

    // Sheet 3: Dedicated Live Reviews Summary (inside same workbook)
    appendLiveReviewsSummarySheet(wb, brandName, orders);

    // Write file
    XLSX.writeFile(wb, `${cleanBrandName}_Complete_Master_Fulfillment_${today}.xlsx`);
};

/**
 * Generates and downloads an Excel spreadsheet for the currently filtered set of units
 * including all 41 fields, proof screenshot links, and active filter parameters.
 */
export const exportFilteredUnitsExcel = (brandName, unitsWithOrder = [], filterSummary = {}) => {
    if (!unitsWithOrder || unitsWithOrder.length === 0) {
        alert("No matching units available to export.");
        return;
    }

    const cleanBrandName = (brandName || "Brand").replace(/[^a-zA-Z0-9_-]/g, "_");
    const today = new Date().toISOString().split("T")[0];

    const unitRows = unitsWithOrder.map((item, idx) => {
        const u = item.unit || item;
        const order = item.order || item.campaignOrder || {};
        const basePrice = resolveInclusiveUnitPrice(order) || Number(order.price !== undefined ? order.price : item.basePrice) || 0;
        const purchasePrice =
            u.purchasePrice !== undefined && u.purchasePrice !== null
                ? Number(u.purchasePrice)
                : basePrice;
        const isHiked = purchasePrice > basePrice;
        const hikeAmount = isHiked ? purchasePrice - basePrice : 0;
        const hikePercent = isHiked && basePrice > 0 ? Math.round((hikeAmount / basePrice) * 100) : 0;
        const deliveryFee = Number(u.deliveryFee) || 0;
        const totalAmount = Number(u.totalPurchasedAmount) || (purchasePrice + deliveryFee);

        return {
            "SL #": idx + 1,
            "Marketplace Order ID": u.orderId || "Not Placed Yet",
            "Batch Order ID": (order._id || item.orderBatchId || "").toString() || "—",
            "Unit ID": (u._id || "").toString() || "—",
            "Product Name": order.productName || item.productName || "—",
            "Brand": order.brand || brandName || "—",
            "Platform": order.orderPlatform || item.orderPlatform || "—",
            "Product Link": normalizeExcelUrl(order.productLink || item.productLink) || "—",
            "Live Review / Profile Link": resolveUnitLiveReviewUrl(u) || "—",
            "Review Lived": isUnitReviewVerified(u) ? "TRUE" : "FALSE",
            "Base Fixed Price (₹)": basePrice,
            "Actual Purchase Price (₹)": purchasePrice,
            "Price Hike (₹)": hikeAmount,
            "Price Hike Status": isHiked ? `▲ Hiked (+₹${hikeAmount}, ${hikePercent}%)` : "Normal",
            "Delivery Fee (₹)": deliveryFee,
            "Total Amount Paid (₹)": totalAmount,
            "Assigned Mediator": u.mediatorId?.name || "Unassigned",
            "Mediator Code": u.mediatorId?.mediatorCode || "—",
            "Team Code": u.mediatorId?.teamCode || order.teamCode || item.teamCode || "—",
            "Reviewer Account": u.reviewerName || "—",
            "Delivery Address": u.deliveryAddress || u.address || "—",
            "Address Type": u.addressType || "—",
            "Unit Type":
                u.unitType === "warehouse"
                    ? "Warehouse"
                    : u.unitType === "empty"
                    ? "Empty Package"
                    : "Standard / Unclassified",
            "Current Status": (u.status || "unassigned").replace("_", " ").toUpperCase(),
            "Order Placed Date": u.orderedAt
                ? new Date(u.orderedAt).toLocaleString("en-IN")
                : "—",
            "Expected Arrival Date": u.expectedArrivalDate
                ? new Date(u.expectedArrivalDate).toLocaleDateString("en-IN")
                : "—",
            "Order Received Date": u.orderReceivedOn
                ? new Date(u.orderReceivedOn).toLocaleDateString("en-IN")
                : "—",
            "Order Proof Screenshot Link": normalizeExcelUrl(u.orderedScreenshot) || "None",
            "Product Review Proof Link":
                normalizeExcelUrl(u.postDeliveryDetails?.productReviewScreenshot) || "None",
            "Seller Feedback Proof Link":
                normalizeExcelUrl(
                    u.postDeliveryDetails?.sellerFeedbackScreenShot ||
                        u.postDeliveryDetails?.sellerFeedbackScreenshot
                ) || "None",
            "Invoice Proof Link":
                normalizeExcelUrl(u.postDeliveryDetails?.invoiceScreenshot) || "None",
            "Advance Payment Sent Date": u.paymentSentAt
                ? new Date(u.paymentSentAt).toLocaleString("en-IN")
                : "—",
            "Advance Payment Proof Link": normalizeExcelUrl(u.paymentScreenshot) || "None",
            "Advance Payment Note": u.paymentMessage || "—",
            "Settlement Status": (u.settlementStatus || "unsettled").toUpperCase(),
            "Settlement Payout (₹)": Number(u.settlementAmount) || 0,
            "Settlement Proof Link": normalizeExcelUrl(u.settlementScreenshot) || "None",
            "Settlement Reference Note": u.settlementMessage || "—",
            "Settlement Paid At": u.settledAt
                ? new Date(u.settledAt).toLocaleString("en-IN")
                : "—",
            "Brand Flagged Issue": u.brandIssue?.reason || "No Issues",
        };
    });

    const wb = XLSX.utils.book_new();

    const wsUnits = XLSX.utils.json_to_sheet(unitRows);
    applyExcelHyperlinks(wsUnits, unitRows);
    wsUnits["!cols"] = [
        { wch: 6 },  // SL #
        { wch: 24 }, // Marketplace Order ID
        { wch: 26 }, // Batch Order ID
        { wch: 26 }, // Unit ID
        { wch: 44 }, // Product Name
        { wch: 18 }, // Brand
        { wch: 14 }, // Platform
        { wch: 44 }, // Product Link
        { wch: 48 }, // Live Review / Profile Link
        { wch: 14 }, // Review Lived
        { wch: 18 }, // Base Price
        { wch: 22 }, // Actual Purchase Price
        { wch: 16 }, // Hike
        { wch: 22 }, // Hike Status
        { wch: 14 }, // Delivery Fee
        { wch: 20 }, // Total Amount
        { wch: 22 }, // Mediator
        { wch: 16 }, // Mediator Code
        { wch: 16 }, // Team Code
        { wch: 22 }, // Reviewer
        { wch: 36 }, // Address
        { wch: 16 }, // Address Type
        { wch: 18 }, // Unit Type
        { wch: 22 }, // Status
        { wch: 22 }, // Placed Date
        { wch: 18 }, // Expected Arrival
        { wch: 18 }, // Order Received
        { wch: 46 }, // Order Proof
        { wch: 46 }, // Review Proof
        { wch: 46 }, // Seller Feedback
        { wch: 46 }, // Invoice Proof
        { wch: 22 }, // Advance Date
        { wch: 46 }, // Advance Proof
        { wch: 24 }, // Advance Note
        { wch: 18 }, // Settlement Status
        { wch: 18 }, // Settlement Payout
        { wch: 46 }, // Settlement Proof
        { wch: 24 }, // Settlement Note
        { wch: 22 }, // Settlement Paid At
        { wch: 26 }, // Flagged Issue
    ];
    XLSX.utils.book_append_sheet(wb, wsUnits, "Filtered Units Ledger");

    // Filter Parameters Sheet
    const filterRows = [
        { "Filter Setting": "Brand Name", "Applied Value": brandName },
        { "Filter Setting": "Export Date", "Applied Value": new Date().toLocaleString("en-IN") },
        { "Filter Setting": "Total Units Exported", "Applied Value": unitRows.length },
        ...Object.entries(filterSummary).map(([k, v]) => ({
            "Filter Setting": k,
            "Applied Value": v || "All",
        })),
    ];
    const wsFilter = XLSX.utils.json_to_sheet(filterRows);
    wsFilter["!cols"] = [{ wch: 26 }, { wch: 34 }];
    XLSX.utils.book_append_sheet(wb, wsFilter, "Active Filters");

    // Dedicated Live Reviews Summary inside Filtered Excel
    appendLiveReviewsSummarySheet(wb, brandName, unitsWithOrder);

    XLSX.writeFile(wb, `${cleanBrandName}_Filtered_Units_Ledger_${today}.xlsx`);
};

/**
 * Export a single campaign batch order with all units and proofs
 */
export const exportSingleCampaignExcel = (order, brandName) => {
    if (!order) return;
    exportCompleteBrandExcel(brandName || order.brand, [order]);
};

/**
 * Generates and downloads the EXACT Seller Sheet for a Brand matching the 17-column
 * Google Sheet reference (no extra columns). Accepts either batch `orders` or
 * flat `{ unit, order }` items (for selected/filtered downloads).
 */
export const exportSellerBrandExcel = (brandName, ordersOrUnitItems = [], options = {}) => {
    if (!ordersOrUnitItems || ordersOrUnitItems.length === 0) {
        alert(`No order data available to export Seller Sheet for ${brandName || "this brand"}.`);
        return;
    }

    const cleanBrandName = (brandName || "Brand").replace(/[^a-zA-Z0-9_-]/g, "_");
    const today = new Date().toISOString().split("T")[0];

    const appendUnitRow = (rows, order, u) => {
        const basePrice = resolveInclusiveUnitPrice(order) || Number(order?.price) || 0;
        const purchasePrice =
            u.purchasePrice !== undefined && u.purchasePrice !== null
                ? Number(u.purchasePrice)
                : basePrice;
        const deliveryFee = Number(u.deliveryFee) || 0;
        const totalAmountPaid = Number(u.totalPurchasedAmount) || (purchasePrice + deliveryFee);

        rows.push({
            "S.No.": rows.length + 1,
            "Marketplace Order ID": (u.orderId || "").trim() || "—",
            "Total Amount Paid (₹)": totalAmountPaid,
            "Product Name": (order?.productName || "").trim() || "—",
            "Order Proof Screenshot Link": normalizeExcelUrl(u.orderedScreenshot) || "—",
            "Product Review Proof Link":
                normalizeExcelUrl(u.postDeliveryDetails?.productReviewScreenshot) || "—",
            "Seller Feedback Proof Link":
                normalizeExcelUrl(
                    u.postDeliveryDetails?.sellerFeedbackScreenShot ||
                        u.postDeliveryDetails?.sellerFeedbackScreenshot
                ) || "—",
            "Invoice Proof Link":
                normalizeExcelUrl(u.postDeliveryDetails?.invoiceScreenshot) || "—",
            "Product Link": normalizeExcelUrl(order?.productLink) || "—",
            "Live Review Link": resolveUnitLiveReviewUrl(u) || "—",
            "Review Lived": isUnitReviewVerified(u) ? "TRUE" : "FALSE",
            "Reviewer Account": (u.reviewerName || "").trim() || "—",
            "Assigned Mediator": (u.mediatorId?.name || "").trim() || "—",
            "Mediator Code": (u.mediatorId?.mediatorCode || "").trim() || "—",
            "Team Code": (u.mediatorId?.teamCode || order?.teamCode || "").trim() || "—",
            "Brand": (order?.brand || brandName || "").trim() || "—",
            "Platform": (order?.orderPlatform || "").trim() || "—",
        });
    };

    const rows = [];
    ordersOrUnitItems.forEach((entry) => {
        if (entry?.unit) {
            appendUnitRow(rows, entry.order || entry.campaignOrder || entry, entry.unit);
        } else {
            (entry?.orderUnits || []).forEach((u) => appendUnitRow(rows, entry, u));
        }
    });

    if (rows.length === 0) {
        alert(`No units available to export Seller Sheet for ${brandName || "this brand"}.`);
        return;
    }

    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.json_to_sheet(rows);

    // Make the 6 URL columns clickable hyperlinks (no spillover, handles >255 char URLs safely)
    applyExcelHyperlinks(ws, rows, [
        "Order Proof Screenshot Link",
        "Product Review Proof Link",
        "Seller Feedback Proof Link",
        "Invoice Proof Link",
        "Product Link",
        "Live Review Link",
    ]);

    ws["!cols"] = [
        { wch: 7 },  // S.No.
        { wch: 24 }, // Marketplace Order ID
        { wch: 22 }, // Total Amount Paid (₹)
        { wch: 48 }, // Product Name
        { wch: 46 }, // Order Proof Screenshot Link
        { wch: 46 }, // Product Review Proof Link
        { wch: 46 }, // Seller Feedback Proof Link
        { wch: 46 }, // Invoice Proof Link
        { wch: 42 }, // Product Link
        { wch: 50 }, // Live Review Link
        { wch: 14 }, // Review Lived
        { wch: 22 }, // Reviewer Account
        { wch: 22 }, // Assigned Mediator
        { wch: 15 }, // Mediator Code
        { wch: 13 }, // Team Code
        { wch: 18 }, // Brand
        { wch: 14 }, // Platform
    ];

    const fileSuffix = options?.fileSuffix ? `_${options.fileSuffix}` : "";
    XLSX.utils.book_append_sheet(wb, ws, "Seller Report");
    // Sheet 2 in same Excel file: Dedicated Live Reviews Summary
    appendLiveReviewsSummarySheet(wb, brandName, ordersOrUnitItems);
    XLSX.writeFile(wb, `${cleanBrandName}_Seller_Sheet${fileSuffix}_${today}.xlsx`);
};

