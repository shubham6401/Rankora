const Order = require("../models/order");
const User = require("../models/user");
const {
    resolvePlatformFeePerUnit,
    buildPaymentBreakdown,
    isUnitReviewVerified,
    resolveInclusiveUnitPrice,
    resolveNumericSeason,
} = require("../utils/platformFees");

const findVerifierExecutive = async () => {
    let verifier = await User.findOne({ role: "executive", isVerifierExecutive: true }).lean();
    if (!verifier) {
        verifier = await User.findOne({ role: "executive", teamCode: "Am11" }).lean();
    }
    if (!verifier) {
        verifier = await User.findOne({ role: "executive", name: /^Anuj Kashyap$/i }).lean();
    }
    if (!verifier) {
        verifier = await User.findOne({ role: "executive" }).sort({ createdAt: 1 }).lean();
    }
    return verifier;
};

// ==========================================
// GET BRAND ORDERS & SUMMARY
// ==========================================
const getBrandOrders = async (req, res, next) => {
    try {
        const brandUserId = req.user.id;
        const brandName = req.user.brand;

        const query = {
            $or: [
                { brandUserId: brandUserId },
                ...(brandName ? [{ brand: brandName }] : []),
            ],
        };

        const orders = await Order.find(query)
            .populate("brandUserId", "name brand role")
            .populate("createdBy", "name")
            .populate("orderUnits.mediatorId", "name mediatorCode platformIds")
            .sort({ createdAt: -1 })
            .lean();

        orders.forEach((ord) => {
            const inclusive = resolveInclusiveUnitPrice(ord);
            if (inclusive > 0 && ord.paymentBreakdown && (ord.paymentBreakdown.platformFeePerUnit > 0 || ord.paymentBreakdown.additionalFee > 0)) {
                if (ord.basePrice === undefined || ord.basePrice === null) {
                    ord.basePrice = Number(ord.paymentBreakdown.unitPrice ?? ord.price) || 0;
                }
                ord.paymentBreakdown.inclusiveUnitPrice = inclusive;
                ord.price = String(inclusive);
            } else if (ord.paymentBreakdown && (!ord.paymentBreakdown.inclusiveUnitPrice || ord.paymentBreakdown.inclusiveUnitPrice <= 0)) {
                ord.paymentBreakdown.inclusiveUnitPrice = inclusive;
            }
            (ord.orderUnits || []).forEach((u) => {
                if (!u.liveReviewUrl && u.reviewerProfileUrl) {
                    u.liveReviewUrl = u.reviewerProfileUrl;
                }
                if (!u.liveReviewUrl && u.mediatorId?.platformIds?.length) {
                    const matched = u.mediatorId.platformIds.find(
                        (p) =>
                            (u.platformId && p._id?.toString() === u.platformId.toString()) ||
                            (u.reviewerName && p.profileName?.toLowerCase().trim() === u.reviewerName.toLowerCase().trim())
                    );
                    if (matched?.profileUrl) {
                        u.liveReviewUrl = matched.profileUrl;
                        u.reviewerProfileUrl = u.reviewerProfileUrl || matched.profileUrl;
                    }
                }
                if (isUnitReviewVerified(u)) {
                    u.reviewLived = true;
                    if (!u.reviewStatus || u.reviewStatus === "pending") {
                        u.reviewStatus = "active";
                    }
                }
            });
        });

        // Aggregate live dashboard financial & review metrics for Brand Dashboard
        let totalAmountPaid = 0;
        let totalAmountInProgress = 0;
        let pendingOrdersCount = 0;
        let pendingOrdersAmount = 0;
        let underVerificationCount = 0;
        let underVerificationAmount = 0;
        let completedUnitsCount = 0;
        let completedAmount = 0;
        let totalLiveReviews = 0;
        let totalNotLiveReviews = 0;
        let totalUnitsCount = 0;

        orders.forEach((ord) => {
            const pb = ord.paymentBreakdown || {};
            const unitInclusive = resolveInclusiveUnitPrice(ord) || parseFloat(ord.price) || 0;
            const units = ord.orderUnits || [];
            const qty = units.length || Number(ord.quantity) || 0;
            const batchTotal = Number(pb.totalPayable || Math.round(unitInclusive * qty)) || 0;
            const batchPaid = Number(pb.paidAmount) || 0;

            if (pb.paymentStatus === "verified" || ord.approvalStatus === "approved") {
                totalAmountPaid += batchPaid > 0 ? batchPaid : batchTotal;
            } else if (batchPaid > 0) {
                totalAmountPaid += batchPaid;
            }

            if (ord.approvalStatus && ord.approvalStatus !== "approved") {
                // Entire batch still in Brand <-> Anuj approval/payment pipeline
                if (ord.approvalStatus === "pending_verification") {
                    underVerificationCount += qty;
                    underVerificationAmount += batchTotal;
                } else {
                    pendingOrdersCount += qty;
                    pendingOrdersAmount += batchTotal;
                }
                return;
            }

            units.forEach((u) => {
                totalUnitsCount++;
                const uVal = unitInclusive || Number(u.purchasePrice ?? ord.price) || 0;

                if (u.status === "unassigned" || u.status === "pending_payment") {
                    pendingOrdersCount++;
                    pendingOrdersAmount += uVal;
                } else if (["assigned", "in_progress", "pending_refund"].includes(u.status)) {
                    totalAmountInProgress += uVal;
                } else if (["pending_verification", "pending_review_verification"].includes(u.status)) {
                    underVerificationCount++;
                    underVerificationAmount += uVal;
                } else if (u.status === "completed") {
                    completedUnitsCount++;
                    completedAmount += uVal;
                }

                if (isUnitReviewVerified(u)) {
                    totalLiveReviews++;
                } else {
                    totalNotLiveReviews++;
                }
            });
        });

        return res.status(200).json({
            success: true,
            message: "Brand orders fetched successfully",
            orders,
            dashboardMetrics: {
                totalUnitsCount,
                totalAmountPaid: Math.round(totalAmountPaid),
                totalAmountInProgress: Math.round(totalAmountInProgress),
                pendingOrdersCount,
                pendingOrdersAmount: Math.round(pendingOrdersAmount),
                underVerificationCount,
                underVerificationAmount: Math.round(underVerificationAmount),
                completedUnitsCount,
                completedAmount: Math.round(completedAmount),
                totalLiveReviews,
                totalNotLiveReviews,
            },
        });
    } catch (err) {
        next(err);
    }
};

// ==========================================
// UPDATE UNIT TYPE (Warehouse vs Empty)
// ==========================================
const updateUnitType = async (req, res, next) => {
    try {
        const { orderId, unitId } = req.params;
        const { unitType } = req.body; // "warehouse" | "empty" | null

        if (unitType && !["warehouse", "empty"].includes(unitType)) {
            return res.status(400).json({
                success: false,
                message: "Invalid unitType. Must be 'warehouse', 'empty', or null",
            });
        }

        const order = await Order.findOneAndUpdate(
            { _id: orderId, "orderUnits._id": unitId },
            { $set: { "orderUnits.$.unitType": unitType || null } },
            { new: true }
        );

        if (!order) {
            return res.status(404).json({
                success: false,
                message: "Order or unit not found",
            });
        }

        return res.status(200).json({
            success: true,
            message: `Unit marked as ${unitType || "unclassified"}`,
            unitId,
            unitType: unitType || null,
            order,
        });
    } catch (err) {
        next(err);
    }
};

// ==========================================
// BULK UPDATE UNIT TYPES
// ==========================================
const bulkUpdateUnitTypes = async (req, res, next) => {
    try {
        const { items, unitType } = req.body; // items: [{ orderId, unitId }], unitType: "warehouse" | "empty" | null

        if (!Array.isArray(items) || items.length === 0) {
            return res.status(400).json({
                success: false,
                message: "No units provided for bulk update",
            });
        }

        if (unitType && !["warehouse", "empty"].includes(unitType)) {
            return res.status(400).json({
                success: false,
                message: "Invalid unitType. Must be 'warehouse', 'empty', or null",
            });
        }

        const operations = items
            .filter((it) => it.orderId && it.unitId)
            .map((it) => ({
                updateOne: {
                    filter: { _id: it.orderId, "orderUnits._id": it.unitId },
                    update: { $set: { "orderUnits.$.unitType": unitType || null } },
                },
            }));

        if (operations.length === 0) {
            return res.status(400).json({
                success: false,
                message: "No valid unit identifiers provided",
            });
        }

        const bulkRes = await Order.bulkWrite(operations);

        return res.status(200).json({
            success: true,
            message: `Successfully classified ${bulkRes.modifiedCount || operations.length} unit(s) as ${unitType || "unclassified"}`,
            count: bulkRes.modifiedCount || operations.length,
        });
    } catch (err) {
        next(err);
    }
};

// ==========================================
// REPORT / FLAG ISSUE ON UNIT
// ==========================================
const reportUnitIssue = async (req, res, next) => {
    try {
        const { orderId, unitId } = req.params;
        const { reason, details } = req.body;

        if (!reason || !reason.trim()) {
            return res.status(400).json({
                success: false,
                message: "Issue reason is required",
            });
        }

        const issueData = {
            isReported: true,
            reason: reason.trim(),
            details: (details || "").trim(),
            reportedAt: new Date(),
            resolved: false,
            resolvedAt: null,
        };

        const result = await Order.updateOne(
            { _id: orderId, "orderUnits._id": unitId },
            { $set: { "orderUnits.$.brandIssue": issueData } }
        );

        if (result.matchedCount === 0) {
            return res.status(404).json({
                success: false,
                message: "Order or unit not found",
            });
        }

        return res.status(200).json({
            success: true,
            message: "Issue flagged successfully",
            brandIssue: issueData,
        });
    } catch (err) {
        next(err);
    }
};

// ==========================================
// RESOLVE FLAGGED ISSUE
// ==========================================
const resolveUnitIssue = async (req, res, next) => {
    try {
        const { orderId, unitId } = req.params;

        const result = await Order.updateOne(
            { _id: orderId, "orderUnits._id": unitId },
            {
                $set: {
                    "orderUnits.$.brandIssue.resolved": true,
                    "orderUnits.$.brandIssue.resolvedAt": new Date(),
                },
            }
        );

        if (result.matchedCount === 0) {
            return res.status(404).json({
                success: false,
                message: "Order or unit not found",
            });
        }

        return res.status(200).json({
            success: true,
            message: "Issue marked as resolved",
        });
    } catch (err) {
        next(err);
    }
};

// ==========================================
// CLEAR / UNFLAG ISSUE
// ==========================================
const clearUnitIssue = async (req, res, next) => {
    try {
        const { orderId, unitId } = req.params;

        const result = await Order.updateOne(
            { _id: orderId, "orderUnits._id": unitId },
            {
                $set: {
                    "orderUnits.$.brandIssue": {
                        isReported: false,
                        reason: null,
                        details: null,
                        reportedAt: null,
                        resolved: false,
                        resolvedAt: null,
                    },
                },
            }
        );

        if (result.matchedCount === 0) {
            return res.status(404).json({
                success: false,
                message: "Order or unit not found",
            });
        }

        return res.status(200).json({
            success: true,
            message: "Issue unflagged successfully",
        });
    } catch (err) {
        next(err);
    }
};

// ==========================================
// MOVE ORDER TO ALL ORDERS
// ==========================================
const moveOrderToAllCampaigns = async (req, res, next) => {
    try {
        const { orderId } = req.params;
        const order = await Order.findByIdAndUpdate(
            orderId,
            { $set: { isMovedToAllCampaigns: true } },
            { new: true }
        );
        if (!order) {
            return res.status(404).json({
                success: false,
                message: "Order not found",
            });
        }

        return res.status(200).json({
            success: true,
            message: "Order moved to All Orders successfully",
            order,
        });
    } catch (err) {
        next(err);
    }
};

// ==========================================
// CREATE NEW BRAND ORDER BATCH (ROUTED TO ANUJ KASHYAP FOR VERIFICATION)
// ==========================================
const createBrandOrder = async (req, res, next) => {
    try {
        const brandUser = await User.findById(req.user.id).lean();
        if (!brandUser || (brandUser.role !== "brand" && !req.user?.isSuperAdmin)) {
            return res.status(403).json({
                success: false,
                message: "Only authenticated Brand accounts can submit brand order batches",
            });
        }

        const {
            productName,
            productLink,
            price,
            quantity,
            orderPlatform,
            season,
            initialRating,
            platformFeePerUnit,
            additionalFeePerUnit,
            additionalFee,
        } = req.body || {};

        if (!productName || !productLink || price === undefined || !quantity || !orderPlatform) {
            return res.status(400).json({
                success: false,
                message: "Please fill productName, productLink, price, quantity, and orderPlatform",
            });
        }

        const qtyNum = Number(quantity);
        const unitPriceNum = Number(price);
        if (isNaN(qtyNum) || qtyNum < 1) {
            return res.status(400).json({
                success: false,
                message: "Quantity must be at least 1",
            });
        }
        if (isNaN(unitPriceNum) || unitPriceNum < 0) {
            return res.status(400).json({
                success: false,
                message: "Unit price must be a valid non-negative number",
            });
        }

        let parsedRating = null;
        if (initialRating !== undefined && initialRating !== null && String(initialRating).trim() !== "") {
            const numRating = Number(initialRating);
            if (isNaN(numRating) || numRating < 0 || numRating > 5) {
                return res.status(400).json({
                    success: false,
                    message: "Initial rating must be between 0 and 5 (e.g., 2.3)",
                });
            }
            parsedRating = Math.round(numRating * 10) / 10;
        }

        const verifierExec = await findVerifierExecutive();
        if (!verifierExec) {
            return res.status(500).json({
                success: false,
                message: "Lead verifying executive (Anuj Kashyap) account not found",
            });
        }

        const seasonResult = resolveNumericSeason(season, { required: true });
        if (seasonResult.error) {
            return res.status(400).json({
                success: false,
                message: seasonResult.error,
            });
        }
        const finalSeason = seasonResult.value;
        // Gate 1: Every new Brand batch enters Admin/Anuj Spec & Fee Verification BEFORE payment
        const paymentBreakdown = buildPaymentBreakdown({
            orderPlatform,
            unitPrice: unitPriceNum,
            quantity: qtyNum,
            platformFeePerUnit,
            additionalFeePerUnit,
            additionalFee,
            paidAmount: 0,
            paymentMode: "Awaiting Spec Verification",
            paymentStatus: "pending",
            submittedAt: null,
        });

        const orderUnits = Array.from({ length: qtyNum }, () => ({
            status: "unassigned",
            assignedAt: null,
            completedAt: null,
            season: finalSeason,
        }));

        const brandDisplayName = brandUser.brand || brandUser.name || "Brand";
        const order = new Order({
            createdBy: brandUser._id,
            brandUserId: brandUser._id,
            executiveName: verifierExec.name || "Anuj Kashyap",
            teamCode: verifierExec.teamCode || "Am11",
            brand: brandDisplayName,
            productName: String(productName).trim(),
            productLink: String(productLink).trim(),
            basePrice: unitPriceNum,
            price: String(paymentBreakdown.inclusiveUnitPrice),
            quantity: qtyNum,
            orderPlatform: String(orderPlatform).trim(),
            season: finalSeason,
            initialRating: parsedRating,
            source: "brand",
            approvalStatus: "pending_spec_verification",
            routedToExecutiveId: verifierExec._id,
            brandCampaignStatus: "active",
            paymentBreakdown,
            summary: {
                unassigned: qtyNum,
                assigned: 0,
                inProgress: 0,
                pendingRefund: 0,
                pendingVerification: 0,
                pendingReviewVerification: 0,
                completed: 0,
                settled: 0,
            },
            orderUnits,
        });

        await order.save();

        return res.status(201).json({
            success: true,
            message: `Order batch created and sent to ${verifierExec.name} (${verifierExec.teamCode}) for pre-payment verification.`,
            order,
        });
    } catch (err) {
        next(err);
    }
};

// ==========================================
// STEP 2: SUBMIT PAYMENT FOR PAYMENT-PENDING BRAND BATCH -> MOVES TO ANUJ VERIFICATION
// ==========================================
const submitBrandBatchPayment = async (req, res, next) => {
    try {
        const { orderId } = req.params;
        const order = await Order.findById(orderId);
        if (!order) {
            return res.status(404).json({ success: false, message: "Order batch not found" });
        }

        const isOwner =
            order.brandUserId?.toString() === req.user.id.toString() ||
            (req.user.brand && order.brand === req.user.brand);
        if (!isOwner && !req.user?.isSuperAdmin) {
            return res.status(403).json({ success: false, message: "Access denied" });
        }

        if (order.approvalStatus === "approved") {
            return res.status(400).json({
                success: false,
                message: "This batch is already verified & approved.",
            });
        }
        if (order.approvalStatus === "pending_spec_verification") {
            return res.status(400).json({
                success: false,
                message: "This batch is still awaiting Anuj Kashyap (Am11) / Admin spec & fee verification before payment.",
            });
        }

        const {
            platformFeePerUnit,
            additionalFeePerUnit,
            additionalFee,
            paidAmount,
            paymentMode,
            transactionId,
            paymentNotes,
        } = req.body || {};

        const paymentScreenshot =
            req.file?.path || req.body?.paymentScreenshot || order.paymentBreakdown?.paymentScreenshot || null;
        const paidAmt =
            paidAmount !== undefined && paidAmount !== null && paidAmount !== ""
                ? Math.max(0, Number(paidAmount) || 0)
                : order.paymentBreakdown?.totalPayable || 0;

        if (paidAmt <= 0 && !paymentScreenshot && !(transactionId && String(transactionId).trim())) {
            return res.status(400).json({
                success: false,
                message: "Please enter paid amount, UTR/transaction ID, or upload a payment proof screenshot.",
            });
        }

        const baseUnitPrice =
            order.basePrice !== undefined && order.basePrice !== null
                ? Number(order.basePrice)
                : order.paymentBreakdown?.unitPrice > 0
                ? Number(order.paymentBreakdown.unitPrice)
                : Number(order.price) || 0;

        const hasAddPerUnit = additionalFeePerUnit !== undefined && additionalFeePerUnit !== "";
        const hasAddLegacy = additionalFee !== undefined && additionalFee !== "";
        order.paymentBreakdown = buildPaymentBreakdown({
            orderPlatform: order.orderPlatform,
            unitPrice: baseUnitPrice,
            quantity: order.quantity || (order.orderUnits || []).length || 1,
            platformFeePerUnit: platformFeePerUnit ?? order.paymentBreakdown?.platformFeePerUnit,
            additionalFeePerUnit: hasAddPerUnit
                ? additionalFeePerUnit
                : hasAddLegacy
                ? additionalFee
                : order.paymentBreakdown?.additionalFeePerUnit > 0
                ? order.paymentBreakdown.additionalFeePerUnit
                : undefined,
            additionalFee:
                !hasAddPerUnit && !hasAddLegacy ? order.paymentBreakdown?.additionalFee : undefined,
            additionalFeeIsTotal:
                !hasAddPerUnit && !hasAddLegacy && !(order.paymentBreakdown?.additionalFeePerUnit > 0),
            paidAmount: paidAmt,
            paymentMode: paymentMode || order.paymentBreakdown?.paymentMode || "UPI",
            transactionId: transactionId !== undefined ? transactionId : order.paymentBreakdown?.transactionId,
            paymentScreenshot,
            paymentNotes: paymentNotes !== undefined ? paymentNotes : order.paymentBreakdown?.paymentNotes,
            paymentStatus: "submitted",
            submittedAt: new Date(),
            specVerifiedBy: order.paymentBreakdown?.specVerifiedBy || null,
            specVerifiedAt: order.paymentBreakdown?.specVerifiedAt || null,
        });

        order.basePrice = baseUnitPrice;
        order.price = String(order.paymentBreakdown.inclusiveUnitPrice);
        order.approvalStatus = "pending_verification";
        order.rejectionReason = null;
        await order.save();

        return res.status(200).json({
            success: true,
            message: "Payment submitted! Batch sent to Anuj Kashyap (Am11) for payment confirmation before Unassigned release.",
            order,
        });
    } catch (err) {
        next(err);
    }
};

// ==========================================
// COMBINED PAYMENT: SELECT MULTIPLE PAYMENT-PENDING BATCHES & PAY TOGETHER -> ANUJ VERIFICATION
// ==========================================
const submitCombinedBrandBatchPayment = async (req, res, next) => {
    try {
        let rawIds = req.body?.orderIds;
        if (typeof rawIds === "string") {
            try {
                rawIds = JSON.parse(rawIds);
            } catch {
                rawIds = rawIds.split(",").map((s) => s.trim()).filter(Boolean);
            }
        }
        if (!Array.isArray(rawIds) || rawIds.length === 0) {
            return res.status(400).json({
                success: false,
                message: "Please select at least one order batch for combined payment.",
            });
        }

        const {
            paidAmount,
            paymentMode,
            transactionId,
            paymentNotes,
        } = req.body || {};
        const paymentScreenshot = req.file?.path || req.body?.paymentScreenshot || null;
        const totalPaidInput = Number(paidAmount) || 0;

        if (totalPaidInput <= 0 && !paymentScreenshot && !(transactionId && String(transactionId).trim())) {
            return res.status(400).json({
                success: false,
                message: "Please enter combined paid amount, UTR/transaction ID, or upload a payment proof screenshot.",
            });
        }

        const orders = await Order.find({ _id: { $in: rawIds } });
        if (orders.length === 0) {
            return res.status(404).json({ success: false, message: "No matching batches found." });
        }

        for (const ord of orders) {
            const isOwner =
                ord.brandUserId?.toString() === req.user.id.toString() ||
                (req.user.brand && ord.brand === req.user.brand);
            if (!isOwner && !req.user?.isSuperAdmin) {
                return res.status(403).json({ success: false, message: "Access denied for one or more selected batches." });
            }
            if (ord.approvalStatus === "pending_spec_verification") {
                return res.status(400).json({
                    success: false,
                    message: `"${ord.productName}" is still awaiting Anuj/Admin pre-payment verification.`,
                });
            }
            if (ord.approvalStatus === "approved") {
                return res.status(400).json({
                    success: false,
                    message: `"${ord.productName}" is already verified and approved.`,
                });
            }
        }

        const combinedGroupId = `CMB-${Date.now().toString(36).toUpperCase()}`;
        const combinedOrderIds = orders.map((o) => o._id);
        const totalPayableSum = orders.reduce((acc, o) => acc + (Number(o.paymentBreakdown?.totalPayable) || (Number(o.price || 0) * (o.quantity || 1))), 0);
        const effectivePaidTotal = totalPaidInput > 0 ? totalPaidInput : totalPayableSum;

        let remainingToAllocate = effectivePaidTotal;
        const updatedOrders = [];
        for (let i = 0; i < orders.length; i++) {
            const ord = orders[i];
            const pb = ord.paymentBreakdown || {};
            const batchPayable = Number(pb.totalPayable) || (Number(ord.price || 0) * (ord.quantity || 1));
            const sharePaid =
                i === orders.length - 1
                    ? Math.max(0, Math.round(remainingToAllocate))
                    : totalPayableSum > 0
                    ? Math.round((batchPayable / totalPayableSum) * effectivePaidTotal)
                    : Math.round(effectivePaidTotal / orders.length);
            remainingToAllocate -= sharePaid;

            ord.paymentBreakdown = {
                ...(pb || {}),
                paidAmount: sharePaid,
                paymentMode: paymentMode || pb.paymentMode || "UPI",
                transactionId: transactionId !== undefined ? String(transactionId).trim() : pb.transactionId,
                paymentScreenshot: paymentScreenshot || pb.paymentScreenshot || null,
                paymentNotes: paymentNotes !== undefined ? String(paymentNotes).trim() : `Combined payment (${orders.length} batches)`,
                paymentStatus: "submitted",
                submittedAt: new Date(),
                combinedPaymentGroupId: combinedGroupId,
                combinedOrderIds,
            };
            ord.approvalStatus = "pending_verification";
            ord.rejectionReason = null;
            await ord.save();
            updatedOrders.push(ord);
        }

        return res.status(200).json({
            success: true,
            message: `Combined payment submitted for ${updatedOrders.length} batches (${combinedGroupId})! Sent to Anuj Kashyap (Am11) for confirmation.`,
            combinedPaymentGroupId: combinedGroupId,
            orders: updatedOrders,
        });
    } catch (err) {
        next(err);
    }
};

// ==========================================
// UPLOAD BRAND REFERENCE PRODUCT PHOTO(S) FOR PENDING_REFUND UNITS -> DOWNLOADABLE BY MEDIATORS
// ==========================================
const uploadUnitReferenceImage = async (req, res, next) => {
    try {
        const { orderId, unitId } = req.params;
        const { replace } = req.body || {};

        const imagePaths = [];
        if (req.file?.path) imagePaths.push(req.file.path);
        if (Array.isArray(req.files)) {
            req.files.forEach((f) => {
                if (f?.path) imagePaths.push(f.path);
            });
        }
        if (req.body?.imageUrl && String(req.body.imageUrl).trim()) {
            imagePaths.push(String(req.body.imageUrl).trim());
        }

        if (imagePaths.length === 0) {
            return res.status(400).json({
                success: false,
                message: "Please attach at least one product photo to upload.",
            });
        }

        const order = await Order.findById(orderId);
        if (!order) {
            return res.status(404).json({ success: false, message: "Order not found" });
        }

        const isOwner =
            order.brandUserId?.toString() === req.user.id.toString() ||
            (req.user.brand && order.brand === req.user.brand);
        if (!isOwner && !req.user?.isSuperAdmin && !["executive", "admin"].includes(req.user?.role)) {
            return res.status(403).json({ success: false, message: "Access denied" });
        }

        const unit = order.orderUnits.id(unitId) || order.orderUnits.find((u) => u._id.toString() === unitId);
        if (!unit) {
            return res.status(404).json({ success: false, message: "Order unit not found" });
        }

        const existing = replace === "true" || replace === true ? [] : (unit.reviewReferenceImages || []);
        const merged = Array.from(new Set([...existing, ...imagePaths]));
        unit.reviewReferenceImages = merged;
        unit.reviewReferenceImage = merged[0] || null;
        unit.reviewReferenceImageUploadedAt = new Date();

        await order.save();

        return res.status(200).json({
            success: true,
            message: "Reference product photo uploaded! Mediator can now view and download it for Amazon review.",
            unit,
            order,
        });
    } catch (err) {
        next(err);
    }
};

const bulkUploadUnitReferenceImages = async (req, res, next) => {
    try {
        let items = req.body?.items;
        if (typeof items === "string") {
            try {
                items = JSON.parse(items);
            } catch {
                items = [];
            }
        }
        if (!Array.isArray(items) || items.length === 0) {
            return res.status(400).json({ success: false, message: "No units selected for photo upload." });
        }

        const imagePaths = [];
        if (req.file?.path) imagePaths.push(req.file.path);
        if (Array.isArray(req.files)) {
            req.files.forEach((f) => {
                if (f?.path) imagePaths.push(f.path);
            });
        }
        if (imagePaths.length === 0) {
            return res.status(400).json({ success: false, message: "Please attach at least one image file." });
        }

        const groupedByOrder = {};
        items.forEach(({ orderId, unitId }) => {
            if (!orderId || !unitId) return;
            if (!groupedByOrder[orderId]) groupedByOrder[orderId] = new Set();
            groupedByOrder[orderId].add(String(unitId));
        });

        let updatedCount = 0;
        const now = new Date();
        for (const [oId, uIdSet] of Object.entries(groupedByOrder)) {
            const order = await Order.findById(oId);
            if (!order) continue;
            const isOwner =
                order.brandUserId?.toString() === req.user.id.toString() ||
                (req.user.brand && order.brand === req.user.brand);
            if (!isOwner && !req.user?.isSuperAdmin && !["executive", "admin"].includes(req.user?.role)) continue;

            let changed = false;
            (order.orderUnits || []).forEach((u) => {
                if (uIdSet.has(u._id.toString())) {
                    const merged = Array.from(new Set([...(u.reviewReferenceImages || []), ...imagePaths]));
                    u.reviewReferenceImages = merged;
                    u.reviewReferenceImage = merged[0] || null;
                    u.reviewReferenceImageUploadedAt = now;
                    changed = true;
                    updatedCount++;
                }
            });
            if (changed) await order.save();
        }

        return res.status(200).json({
            success: true,
            message: `Uploaded reference review photo(s) to ${updatedCount} unit(s).`,
            updatedCount,
        });
    } catch (err) {
        next(err);
    }
};

const deleteUnitReferenceImage = async (req, res, next) => {
    try {
        const { orderId, unitId } = req.params;
        const { imageUrl } = req.body || {};

        const order = await Order.findById(orderId);
        if (!order) return res.status(404).json({ success: false, message: "Order not found" });

        const isOwner =
            order.brandUserId?.toString() === req.user.id.toString() ||
            (req.user.brand && order.brand === req.user.brand);
        if (!isOwner && !req.user?.isSuperAdmin && !["executive", "admin"].includes(req.user?.role)) {
            return res.status(403).json({ success: false, message: "Access denied" });
        }

        const unit = order.orderUnits.id(unitId) || order.orderUnits.find((u) => u._id.toString() === unitId);
        if (!unit) return res.status(404).json({ success: false, message: "Unit not found" });

        if (imageUrl) {
            unit.reviewReferenceImages = (unit.reviewReferenceImages || []).filter((img) => img !== imageUrl);
            unit.reviewReferenceImage = unit.reviewReferenceImages[0] || null;
        } else {
            unit.reviewReferenceImages = [];
            unit.reviewReferenceImage = null;
            unit.reviewReferenceImageUploadedAt = null;
        }

        await order.save();
        return res.status(200).json({ success: true, message: "Reference photo removed", unit, order });
    } catch (err) {
        next(err);
    }
};

// ==========================================
// BRAND PAYMENT HISTORY
// ==========================================
const getBrandPaymentHistory = async (req, res, next) => {
    try {
        const brandUserId = req.user.id;
        const brandName = req.user.brand;

        const orders = await Order.find({
            source: "brand",
            $or: [{ brandUserId }, ...(brandName ? [{ brand: brandName }] : [])],
        })
            .select("productName orderPlatform quantity basePrice price paymentBreakdown approvalStatus createdAt")
            .sort({ "paymentBreakdown.submittedAt": -1, createdAt: -1 })
            .lean();

        const history = orders
            .filter((o) => {
                const pb = o.paymentBreakdown || {};
                return pb.submittedAt || pb.paidAmount > 0 || pb.paymentScreenshot || pb.transactionId;
            })
            .map((o) => {
                const pb = o.paymentBreakdown || {};
                return {
                    id: o._id.toString(),
                    type: pb.combinedPaymentGroupId ? "brand_combined_payment" : "brand_batch_payment",
                    direction: "brand_out",
                    label: `${o.productName} (${o.quantity} units)`,
                    amount: Number(pb.paidAmount || pb.totalPayable || 0),
                    totalPayable: Number(pb.totalPayable || 0),
                    status: pb.paymentStatus || (o.approvalStatus === "approved" ? "verified" : "submitted"),
                    approvalStatus: o.approvalStatus,
                    date: pb.submittedAt || o.createdAt,
                    note: [pb.paymentMode, pb.transactionId ? `UTR: ${pb.transactionId}` : "", pb.paymentNotes].filter(Boolean).join(" • "),
                    screenshot: pb.paymentScreenshot || null,
                    combinedPaymentGroupId: pb.combinedPaymentGroupId || null,
                    counterparty: "Universal Nexus Operations / Anuj Kashyap",
                };
            });

        return res.status(200).json({ success: true, history });
    } catch (err) {
        next(err);
    }
};

// ==========================================
// RESUBMIT REJECTED BRAND ORDER BATCH
// ==========================================
const resubmitBrandOrder = async (req, res, next) => {
    try {
        const { orderId } = req.params;
        const order = await Order.findById(orderId);
        if (!order) {
            return res.status(404).json({ success: false, message: "Order not found" });
        }

        const isOwner =
            order.brandUserId?.toString() === req.user.id.toString() ||
            (req.user.brand && order.brand === req.user.brand);
        if (!isOwner && !req.user?.isSuperAdmin) {
            return res.status(403).json({ success: false, message: "Access denied" });
        }

        const {
            productName,
            productLink,
            price,
            quantity,
            orderPlatform,
            season,
            initialRating,
            platformFeePerUnit,
            additionalFeePerUnit,
            additionalFee,
            paidAmount,
            paymentMode,
            transactionId,
            paymentNotes,
        } = req.body || {};

        if (productName) order.productName = String(productName).trim();
        if (productLink) order.productLink = String(productLink).trim();
        if (orderPlatform) order.orderPlatform = String(orderPlatform).trim();

        const qtyNum = quantity !== undefined ? Number(quantity) : order.quantity;
        const unitPriceNum = price !== undefined ? Number(price) : (order.basePrice ?? order.paymentBreakdown?.unitPrice ?? Number(order.price));
        if (!isNaN(unitPriceNum) && unitPriceNum >= 0) {
            order.basePrice = unitPriceNum;
        }

        const seasonResult = resolveNumericSeason(season, { defaultVal: order.season || "1", required: false });
        if (seasonResult.error) {
            return res.status(400).json({
                success: false,
                message: seasonResult.error,
            });
        }
        const finalSeason = seasonResult.value;
        order.season = finalSeason;

        if (initialRating !== undefined && initialRating !== null && String(initialRating).trim() !== "") {
            const numRating = Number(initialRating);
            if (!isNaN(numRating) && numRating >= 0 && numRating <= 5) {
                order.initialRating = Math.round(numRating * 10) / 10;
            }
        }

        if (!isNaN(qtyNum) && qtyNum >= 1 && order.approvalStatus !== "approved") {
            order.quantity = qtyNum;
            order.orderUnits = Array.from({ length: qtyNum }, () => ({
                status: "unassigned",
                assignedAt: null,
                completedAt: null,
                season: finalSeason,
            }));
            order.recalculateSummary();
        } else {
            (order.orderUnits || []).forEach((u) => {
                u.season = finalSeason;
            });
        }

        const finalPrice = !isNaN(unitPriceNum) && unitPriceNum >= 0 ? unitPriceNum : (order.basePrice ?? 0);
        const finalQty = order.quantity || 1;
        const hasAddPerUnit = additionalFeePerUnit !== undefined && additionalFeePerUnit !== "";
        const hasAddLegacy = additionalFee !== undefined && additionalFee !== "";
        order.paymentBreakdown = buildPaymentBreakdown({
            orderPlatform: order.orderPlatform,
            unitPrice: finalPrice,
            quantity: finalQty,
            platformFeePerUnit: platformFeePerUnit ?? order.paymentBreakdown?.platformFeePerUnit,
            additionalFeePerUnit: hasAddPerUnit
                ? additionalFeePerUnit
                : hasAddLegacy
                ? additionalFee
                : order.paymentBreakdown?.additionalFeePerUnit > 0
                ? order.paymentBreakdown.additionalFeePerUnit
                : undefined,
            additionalFee:
                !hasAddPerUnit && !hasAddLegacy ? order.paymentBreakdown?.additionalFee : undefined,
            additionalFeeIsTotal:
                !hasAddPerUnit && !hasAddLegacy && !(order.paymentBreakdown?.additionalFeePerUnit > 0),
            paidAmount: paidAmount !== undefined ? Math.max(0, Number(paidAmount) || 0) : (order.paymentBreakdown?.paidAmount || 0),
            paymentMode: paymentMode ? String(paymentMode).trim() : (order.paymentBreakdown?.paymentMode || "Awaiting Spec Verification"),
            transactionId: transactionId !== undefined ? String(transactionId).trim() : order.paymentBreakdown?.transactionId,
            paymentScreenshot: req.file?.path || req.body?.paymentScreenshot || order.paymentBreakdown?.paymentScreenshot || null,
            paymentNotes: paymentNotes !== undefined ? String(paymentNotes).trim() : order.paymentBreakdown?.paymentNotes,
            paymentStatus: "pending",
            submittedAt: order.paymentBreakdown?.submittedAt || null,
        });

        order.basePrice = finalPrice;
        order.price = String(order.paymentBreakdown.inclusiveUnitPrice);
        order.approvalStatus = "pending_spec_verification";
        order.rejectionReason = null;
        await order.save();

        return res.status(200).json({
            success: true,
            message: "Order batch resubmitted for executive verification",
            order,
        });
    } catch (err) {
        next(err);
    }
};

// ==========================================
// TOGGLE BRAND CAMPAIGN ACTIVE / INACTIVE STATUS
// ==========================================
const toggleBrandCampaignStatus = async (req, res, next) => {
    try {
        const { orderId } = req.params;
        const { status } = req.body || {};

        const order = await Order.findById(orderId);
        if (!order) {
            return res.status(404).json({ success: false, message: "Order not found" });
        }

        const isOwner =
            order.brandUserId?.toString() === req.user.id.toString() ||
            (req.user.brand && order.brand === req.user.brand);
        if (!isOwner && !req.user?.isSuperAdmin && req.user?.role !== "executive" && req.user?.role !== "admin") {
            return res.status(403).json({ success: false, message: "Not authorized to update this campaign status" });
        }

        const nextStatus = ["active", "inactive"].includes(status)
            ? status
            : order.brandCampaignStatus === "inactive"
            ? "active"
            : "inactive";

        order.brandCampaignStatus = nextStatus;
        order.brandStatusUpdatedAt = new Date();
        await order.save();

        return res.status(200).json({
            success: true,
            message: `Campaign marked as ${nextStatus.toUpperCase()}`,
            order,
        });
    } catch (err) {
        next(err);
    }
};

module.exports = {
    getBrandOrders,
    createBrandOrder,
    submitBrandBatchPayment,
    submitCombinedBrandBatchPayment,
    uploadUnitReferenceImage,
    bulkUploadUnitReferenceImages,
    deleteUnitReferenceImage,
    getBrandPaymentHistory,
    resubmitBrandOrder,
    toggleBrandCampaignStatus,
    updateUnitType,
    bulkUpdateUnitTypes,
    reportUnitIssue,
    resolveUnitIssue,
    clearUnitIssue,
    moveOrderToAllCampaigns,
};
