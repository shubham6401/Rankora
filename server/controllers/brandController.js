const Order = require("../models/order");
const User = require("../models/user");
const { resolvePlatformFeePerUnit, buildPaymentBreakdown, resolveNumericSeason } = require("../utils/platformFees");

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
            });
        });

        return res.status(200).json({
            success: true,
            message: "Brand orders fetched successfully",
            orders,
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
            additionalFee,
            paidAmount,
            paymentMode,
            transactionId,
            paymentNotes,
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
        const paidAmt = paidAmount !== undefined && paidAmount !== null && paidAmount !== ""
            ? Math.max(0, Number(paidAmount) || 0)
            : 0;
        const paymentScreenshot = req.file?.path || req.body?.paymentScreenshot || null;
        const hasSubmittedPaymentNow = Boolean(
            paymentScreenshot ||
            (transactionId && String(transactionId).trim()) ||
            paidAmt > 0
        );

        const initialApprovalStatus = hasSubmittedPaymentNow ? "pending_verification" : "payment_pending";
        const paymentBreakdown = buildPaymentBreakdown({
            orderPlatform,
            unitPrice: unitPriceNum,
            quantity: qtyNum,
            platformFeePerUnit,
            additionalFee,
            paidAmount: paidAmt,
            paymentMode: paymentMode || (hasSubmittedPaymentNow ? "UPI" : "Payment Pending"),
            transactionId,
            paymentScreenshot,
            paymentNotes,
            paymentStatus: hasSubmittedPaymentNow ? "submitted" : "pending",
            submittedAt: hasSubmittedPaymentNow ? new Date() : null,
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
            price: String(unitPriceNum),
            quantity: qtyNum,
            orderPlatform: String(orderPlatform).trim(),
            season: finalSeason,
            initialRating: parsedRating,
            source: "brand",
            approvalStatus: initialApprovalStatus,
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
            message: hasSubmittedPaymentNow
                ? `Order batch submitted and sent to ${verifierExec.name} (${verifierExec.teamCode}) for verification.`
                : "Order batch created! Next step: complete payment in Payment Pending.",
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

        const {
            platformFeePerUnit,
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

        order.paymentBreakdown = buildPaymentBreakdown({
            orderPlatform: order.orderPlatform,
            unitPrice: Number(order.price) || order.paymentBreakdown?.unitPrice || 0,
            quantity: order.quantity || (order.orderUnits || []).length || 1,
            platformFeePerUnit: platformFeePerUnit ?? order.paymentBreakdown?.platformFeePerUnit,
            additionalFee: additionalFee ?? order.paymentBreakdown?.additionalFee ?? 0,
            paidAmount: paidAmt,
            paymentMode: paymentMode || order.paymentBreakdown?.paymentMode || "UPI",
            transactionId: transactionId !== undefined ? transactionId : order.paymentBreakdown?.transactionId,
            paymentScreenshot,
            paymentNotes: paymentNotes !== undefined ? paymentNotes : order.paymentBreakdown?.paymentNotes,
            paymentStatus: "submitted",
            submittedAt: new Date(),
        });

        order.approvalStatus = "pending_verification";
        order.rejectionReason = null;
        await order.save();

        return res.status(200).json({
            success: true,
            message: "Payment submitted! Batch sent to Anuj Kashyap (Am11) for verification before transfer.",
            order,
        });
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
        const unitPriceNum = price !== undefined ? Number(price) : Number(order.price);
        if (!isNaN(unitPriceNum) && unitPriceNum >= 0) {
            order.price = String(unitPriceNum);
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

        const feePerUnit = resolvePlatformFeePerUnit(
            order.orderPlatform,
            platformFeePerUnit ?? order.paymentBreakdown?.platformFeePerUnit
        );
        const addFee = additionalFee !== undefined ? Math.max(0, Number(additionalFee) || 0) : (order.paymentBreakdown?.additionalFee || 0);
        const finalPrice = Number(order.price) || 0;
        const finalQty = order.quantity || 1;
        const productSubtotal = Math.round(finalPrice * finalQty);
        const platformFeeTotal = Math.round(feePerUnit * finalQty);
        const totalPayable = productSubtotal + platformFeeTotal + addFee;

        order.paymentBreakdown = {
            ...(order.paymentBreakdown || {}),
            unitPrice: finalPrice,
            quantity: finalQty,
            productSubtotal,
            platformFeePerUnit: feePerUnit,
            platformFeeTotal,
            additionalFee: addFee,
            totalPayable,
            paidAmount: paidAmount !== undefined ? Math.max(0, Number(paidAmount) || 0) : (order.paymentBreakdown?.paidAmount || 0),
            paymentMode: paymentMode ? String(paymentMode).trim() : (order.paymentBreakdown?.paymentMode || "Pay Later"),
            transactionId: transactionId !== undefined ? String(transactionId).trim() : order.paymentBreakdown?.transactionId,
            paymentScreenshot: req.file?.path || req.body?.paymentScreenshot || order.paymentBreakdown?.paymentScreenshot || null,
            paymentNotes: paymentNotes !== undefined ? String(paymentNotes).trim() : order.paymentBreakdown?.paymentNotes,
            submittedAt: new Date(),
        };

        order.approvalStatus = "pending_verification";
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
    resubmitBrandOrder,
    toggleBrandCampaignStatus,
    updateUnitType,
    bulkUpdateUnitTypes,
    reportUnitIssue,
    resolveUnitIssue,
    clearUnitIssue,
    moveOrderToAllCampaigns,
};
