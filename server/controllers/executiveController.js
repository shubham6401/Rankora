const mongoose = require("mongoose");
const Order = require("../models/order");
const User = require("../models/user");
const Address = require("../models/address");
const BalanceTransaction = require("../models/balanceTransaction");
const {
    buildPaymentBreakdown,
    isUnitReviewVerified,
    resolveInclusiveUnitPrice,
} = require("../utils/platformFees");

// High-performance index-compatible teamCode query filter
const getTeamCodeFilter = (code) => {
    if (!code) return "";
    const clean = String(code).trim();
    const variants = Array.from(new Set([clean, clean.toLowerCase(), clean.toUpperCase()]));
    return variants.length === 1 ? clean : { $in: variants };
};

const isAnujVerifierUser = (user) =>
    Boolean(
        user?.isSuperAdmin ||
        user?.role === "admin" ||
        user?.isVerifierExecutive ||
        user?.teamCode === "Am11" ||
        /^Anuj Kashyap$/i.test(user?.name || "")
    );

const computeSummaryFromUnits = (units = []) => {
    const summary = {
        unassigned: 0,
        pendingPayment: 0,
        assigned: 0,
        inProgress: 0,
        pendingRefund: 0,
        pendingVerification: 0,
        pendingReviewVerification: 0,
        completed: 0,
        settled: 0,
    };
    for (const u of units) {
        if (u.status === "unassigned") summary.unassigned++;
        else if (u.status === "pending_payment") summary.pendingPayment++;
        else if (u.status === "assigned") summary.assigned++;
        else if (u.status === "in_progress") summary.inProgress++;
        else if (u.status === "pending_refund") summary.pendingRefund++;
        else if (u.status === "pending_verification") summary.pendingVerification++;
        else if (u.status === "pending_review_verification") summary.pendingReviewVerification++;
        else if (u.status === "completed") {
            summary.completed++;
            if (u.settlementStatus === "settled") summary.settled++;
        }
    }
    return summary;
};

/**
 * Enforces Brand-approval gating and strict unit-level scoping:
 * - Unapproved/rejected brand batches stay hidden from normal executive queues.
 * - Receiving executives see ONLY the units transferred to them (`assignedExecutiveId === req.user.id`)
 *   with recomputed `quantity` and `summary`.
 * - For the unassigned pool, batch owners see only unassigned units not transferred out to peer executives.
 */
const scopeOrdersForExecutive = (orders = [], user = {}, options = {}) => {
    const { forUnassignedPool = false, includeUnapproved = false } = options;
    const isSuper = Boolean(user?.isSuperAdmin || user?.role === "admin");
    const userIdStr = user?.id ? String(user.id) : "";
    const userTeam = (user?.teamCode || "").trim().toLowerCase();

    const scoped = [];
    for (const rawOrder of orders) {
        if (!includeUnapproved && rawOrder.approvalStatus && rawOrder.approvalStatus !== "approved") {
            continue;
        }

        const ord = { ...rawOrder };
        const allUnits = Array.isArray(ord.orderUnits) ? ord.orderUnits : [];

        const creatorId = ord.createdBy?._id?.toString() || ord.createdBy?.toString() || "";
        const routedId = ord.routedToExecutiveId?._id?.toString() || ord.routedToExecutiveId?.toString() || "";
        const orderTeam = (ord.teamCode || "").trim().toLowerCase();

        const isBatchOwner =
            isSuper ||
            (userIdStr && (creatorId === userIdStr || routedId === userIdStr)) ||
            (!routedId && ord.source !== "brand" && userTeam && orderTeam === userTeam);

        if (!isBatchOwner) {
            const myUnits = allUnits.filter(
                (u) => (u.assignedExecutiveId?._id?.toString() || u.assignedExecutiveId?.toString() || "") === userIdStr
            );
            if (myUnits.length === 0) continue;

            ord.orderUnits = myUnits;
            ord.quantity = myUnits.length;
            ord.summary = computeSummaryFromUnits(myUnits);
            ord.isTransferredScoped = true;
            ord.transferredQty = myUnits.length;
            scoped.push(ord);
            continue;
        }

        const transferredOutCount = allUnits.filter((u) => {
            const aeId = u.assignedExecutiveId?._id?.toString() || u.assignedExecutiveId?.toString() || "";
            return aeId && aeId !== userIdStr;
        }).length;

        if (forUnassignedPool) {
            const visiblePoolUnits = allUnits.filter((u) => {
                if (u.status !== "unassigned") return true;
                const aeId = u.assignedExecutiveId?._id?.toString() || u.assignedExecutiveId?.toString() || "";
                return !aeId || aeId === userIdStr;
            });
            const recomputed = computeSummaryFromUnits(visiblePoolUnits);
            if (recomputed.unassigned <= 0) continue;
            ord.orderUnits = visiblePoolUnits;
            ord.summary = recomputed;
            ord.transferredOutCount = transferredOutCount;
        } else {
            ord.transferredOutCount = transferredOutCount;
        }

        scoped.push(ord);
    }

    return scoped;
};

// Standardized Indian State & Region Normalization (handles spacing & spelling typos like uttarpradesh / uttarpreadesh)
const INDIAN_STATES_DATA = [
    { state: "Andhra Pradesh", region: "South", aliases: ["ap"] },
    { state: "Arunachal Pradesh", region: "North-East", aliases: ["ar"] },
    { state: "Assam", region: "North-East", aliases: ["as"] },
    { state: "Bihar", region: "East", aliases: ["br"] },
    { state: "Chandigarh", region: "North", aliases: ["ch"] },
    { state: "Chhattisgarh", region: "Central", aliases: ["cg", "chattisgarh"] },
    { state: "Dadra & Nagar Haveli and Daman & Diu", region: "West", aliases: ["daman", "diu", "dadra", "dnhdd"] },
    { state: "Delhi", region: "North", aliases: ["dl", "newdelhi", "delhincr", "ncr"] },
    { state: "Goa", region: "West", aliases: ["ga"] },
    { state: "Gujarat", region: "West", aliases: ["gj", "gujrat"] },
    { state: "Haryana", region: "North", aliases: ["hr", "hariyana"] },
    { state: "Himachal Pradesh", region: "North", aliases: ["hp", "himachal"] },
    { state: "Jammu & Kashmir", region: "North", aliases: ["jk", "jammu", "kashmir", "jammuandkashmir"] },
    { state: "Jharkhand", region: "East", aliases: ["jh", "jarkhand"] },
    { state: "Karnataka", region: "South", aliases: ["ka", "karnatka", "bangalore", "bengaluru"] },
    { state: "Kerala", region: "South", aliases: ["kl", "kerela"] },
    { state: "Ladakh", region: "North", aliases: ["la"] },
    { state: "Lakshadweep", region: "South", aliases: ["ld"] },
    { state: "Madhya Pradesh", region: "Central", aliases: ["mp"] },
    { state: "Maharashtra", region: "West", aliases: ["mh", "maharastra", "mumbai", "pune"] },
    { state: "Manipur", region: "North-East", aliases: ["mn"] },
    { state: "Meghalaya", region: "North-East", aliases: ["ml"] },
    { state: "Mizoram", region: "North-East", aliases: ["mz"] },
    { state: "Nagaland", region: "North-East", aliases: ["nl"] },
    { state: "Odisha", region: "East", aliases: ["or", "od", "orissa"] },
    { state: "Puducherry", region: "South", aliases: ["py", "pondicherry"] },
    { state: "Punjab", region: "North", aliases: ["pb"] },
    { state: "Rajasthan", region: "North", aliases: ["rj", "rajsthan"] },
    { state: "Sikkim", region: "East", aliases: ["sk"] },
    { state: "Tamil Nadu", region: "South", aliases: ["tn", "tamilnadu", "chennai"] },
    { state: "Telangana", region: "South", aliases: ["ts", "tg", "hyderabad"] },
    { state: "Tripura", region: "North-East", aliases: ["tr"] },
    { state: "Uttar Pradesh", region: "North", aliases: ["up", "uttarpradesh", "uttarpreadesh", "uttarpredesh"] },
    { state: "Uttarakhand", region: "North", aliases: ["uk", "ua", "uttranchal", "uttaranchal"] },
    { state: "West Bengal", region: "East", aliases: ["wb", "bengal", "westbengal", "kolkata"] },
    { state: "Andaman & Nicobar Islands", region: "South", aliases: ["an", "andaman"] },
];

const stateEditDistance = (a, b) => {
    const m = a.length;
    const n = b.length;
    const dp = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
    for (let i = 0; i <= m; i++) dp[i][0] = i;
    for (let j = 0; j <= n; j++) dp[0][j] = j;
    for (let i = 1; i <= m; i++) {
        for (let j = 1; j <= n; j++) {
            dp[i][j] = Math.min(
                dp[i - 1][j] + 1,
                dp[i][j - 1] + 1,
                dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)
            );
        }
    }
    return dp[m][n];
};

const normalizeIndianState = (raw = "") => {
    const trimmed = String(raw || "").trim();
    if (!trimmed) return "";
    const stripped = trimmed.toLowerCase().replace(/[^a-z]/g, "");
    if (!stripped) return trimmed;

    for (const item of INDIAN_STATES_DATA) {
        const canonicalStripped = item.state.toLowerCase().replace(/[^a-z]/g, "");
        if (stripped === canonicalStripped) return item.state;
        if (item.aliases.some((al) => stripped === al.toLowerCase().replace(/[^a-z]/g, ""))) {
            return item.state;
        }
    }
    if (stripped.length >= 5) {
        for (const item of INDIAN_STATES_DATA) {
            const canonicalStripped = item.state.toLowerCase().replace(/[^a-z]/g, "");
            if (stripped.includes(canonicalStripped) || canonicalStripped.includes(stripped)) {
                return item.state;
            }
        }
        let bestMatch = null;
        let bestDist = Infinity;
        for (const item of INDIAN_STATES_DATA) {
            const canonicalStripped = item.state.toLowerCase().replace(/[^a-z]/g, "");
            const dist = stateEditDistance(stripped, canonicalStripped);
            const maxAllowed = canonicalStripped.length >= 10 ? 3 : 2;
            if (dist <= maxAllowed && dist < bestDist) {
                bestDist = dist;
                bestMatch = item.state;
            }
        }
        if (bestMatch) return bestMatch;
    }
    return trimmed;
};

const deriveRegionFromState = (stateStr = "") => {
    const canonical = normalizeIndianState(stateStr);
    const matched = INDIAN_STATES_DATA.find(
        (item) => item.state.toLowerCase() === canonical.toLowerCase()
    );
    return matched ? matched.region : "Other";
};

// ==========================================
// ADD NEW MASTER ORDER
// ==========================================
const addOrder = async (req, res, next) => {
    try {
        const {
            brandUserId,
            quantity,
            productName,
            productLink,
            price,
            orderPlatform,
            executiveName,
            teamCode,
            season,
            initialRating,
            platformFeePerUnit,
            additionalFeePerUnit,
            additionalFee,
        } = req.body;

        if (!brandUserId || !quantity || !productName || !productLink || !price || !orderPlatform) {
            return res.status(400).json({
                success: false,
                message: "Please provide all required order fields (brandUserId, quantity, productName, productLink, price, orderPlatform)",
            });
        }

        const brandUser = await User.findById(brandUserId);
        if (!brandUser) {
            return res.status(404).json({
                success: false,
                message: "Brand user not found",
            });
        }

        const qtyNum = Number(quantity);
        if (isNaN(qtyNum) || qtyNum < 1) {
            return res.status(400).json({
                success: false,
                message: "Quantity must be a valid number greater than or equal to 1",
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

        const finalSeason = season && String(season).trim() ? String(season).trim() : "1";

        const orderUnits = Array.from({ length: qtyNum }, () => ({
            status: "unassigned",
            assignedAt: null,
            completedAt: null,
            season: finalSeason,
        }));

        const finalExecutiveName = executiveName || req.user?.name || "Executive";
        const finalTeamCode = teamCode || req.user?.teamCode;
        const brandName = brandUser.brand || brandUser.name;
        const basePriceNum = Math.max(0, Number(price) || 0);
        const paymentBreakdown = buildPaymentBreakdown({
            orderPlatform,
            unitPrice: basePriceNum,
            quantity: qtyNum,
            platformFeePerUnit,
            additionalFeePerUnit,
            additionalFee,
            paymentStatus: "verified",
            submittedAt: new Date(),
        });

        const order = new Order({
            createdBy: req.user.id,
            brandUserId: brandUser._id,
            executiveName: finalExecutiveName,
            teamCode: finalTeamCode,
            brand: brandName,
            productName,
            productLink,
            basePrice: basePriceNum,
            price: String(paymentBreakdown.inclusiveUnitPrice),
            quantity: qtyNum,
            orderPlatform,
            season: finalSeason,
            initialRating: parsedRating,
            source: "executive",
            approvalStatus: "approved",
            brandCampaignStatus: "active",
            paymentBreakdown,
            summary: {
                unassigned: qtyNum,
                assigned: 0,
                inProgress: 0,
                pendingRefund: 0,
                completed: 0,
            },
            orderUnits,
        });

        await order.save();

        return res.status(201).json({
            success: true,
            message: "Order added successfully",
            order,
        });
    } catch (err) {
        next(err);
    }
};

// ==========================================
// ASSIGN UNASSIGNED UNITS TO MEDIATOR
// ==========================================
const assignOrder = async (req, res, next) => {
    try {
        const { orderId } = req.params;
        const { mediatorId, quantity, unitAddresses } = req.body;

        if (!mediatorId) {
            return res.status(400).json({
                success: false,
                message: "Mediator ID is required",
            });
        }

        const mediator = await User.findById(mediatorId);
        if (!mediator || mediator.role !== "mediator") {
            return res.status(404).json({
                success: false,
                message: "Valid mediator not found",
            });
        }

        const order = await Order.findById(orderId);
        if (!order) {
            return res.status(404).json({
                success: false,
                message: "Order not found",
            });
        }

        if (order.approvalStatus && order.approvalStatus !== "approved") {
            return res.status(400).json({
                success: false,
                message: "This brand order batch must be verified & approved by Anuj Kashyap before assigning to mediators.",
            });
        }

        const userIdStr = req.user.id.toString();
        const isBatchOwner =
            Boolean(req.user?.isSuperAdmin || req.user?.role === "admin") ||
            order.createdBy?.toString() === userIdStr ||
            order.routedToExecutiveId?.toString() === userIdStr ||
            (!order.routedToExecutiveId && order.source !== "brand" && order.teamCode === req.user.teamCode);

        // Prioritize units specifically transferred to this executive; only batch owners can pull un-routed units
        let availableUnits = order.orderUnits.filter(
            (unit) => unit.status === "unassigned" && unit.assignedExecutiveId?.toString() === userIdStr
        );
        if (isBatchOwner && availableUnits.length < (quantity !== undefined ? Number(quantity) : 1)) {
            const generalUnits = order.orderUnits.filter(
                (unit) => unit.status === "unassigned" && !unit.assignedExecutiveId
            );
            availableUnits = [...availableUnits, ...generalUnits];
        }

        const assignQty = quantity !== undefined ? Number(quantity) : 1;

        if (isNaN(assignQty) || assignQty < 1) {
            return res.status(400).json({
                success: false,
                message: "Assignment quantity must be a positive integer",
            });
        }

        if (availableUnits.length < assignQty) {
            return res.status(400).json({
                success: false,
                message: `Not enough unassigned units. Available: ${availableUnits.length}, Requested: ${assignQty}`,
            });
        }

        // Slice unassigned units and assign them
        const unitsToAssign = availableUnits.slice(0, assignQty);
        const now = new Date();

        const paymentScreenshot = req.file?.path || req.body.paymentScreenshot || null;
        const paymentMessage = req.body.paymentMessage || req.body.message || null;

        unitsToAssign.forEach((unit, idx) => {
            unit.status = paymentScreenshot ? "assigned" : "pending_payment";
            unit.mediatorId = mediator._id;
            unit.assignedAt = now;
            unit.rejectedAt = null;
            if (paymentScreenshot) {
                unit.paymentScreenshot = paymentScreenshot;
                unit.paymentSentAt = now;
            }
            if (paymentMessage) unit.paymentMessage = paymentMessage;

            if (Array.isArray(unitAddresses) && unitAddresses[idx]) {
                const addrInfo = unitAddresses[idx];
                if (typeof addrInfo === "object" && addrInfo !== null) {
                    unit.addressType = addrInfo.addressType || "executive_provided";
                    unit.deliveryAddress = addrInfo.deliveryAddress || "";
                    unit.address = addrInfo.deliveryAddress || "";
                    if (addrInfo.addressId && mongoose.Types.ObjectId.isValid(addrInfo.addressId)) {
                        unit.addressId = addrInfo.addressId;
                    }
                } else if (typeof addrInfo === "string") {
                    unit.addressType = addrInfo.toLowerCase().includes("yourself") ? "yourself" : "executive_provided";
                    unit.deliveryAddress = addrInfo;
                    unit.address = addrInfo;
                }
            }
        });

        order.recalculateSummary();
        await order.save();

        const populatedOrder = await Order.findById(order._id)
            .populate("brandUserId", "name brand role")
            .populate("createdBy", "name")
            .populate("orderUnits.mediatorId", "name mediatorCode teamCode");

        return res.status(200).json({
            success: true,
            message: paymentScreenshot
                ? "Order assigned and forwarded to mediator successfully"
                : "Order assigned to mediator successfully and moved to Advance Payment",
            order: populatedOrder,
        });
    } catch (err) {
        next(err);
    }
};

// ==========================================
// GET ALL ORDERS (EXECUTIVE TEAM)
// ==========================================
const getOrders = async (req, res, next) => {
    try {
        const teamCode = req.user.teamCode;
        const query = teamCode
            ? {
                  $or: [
                      { teamCode: getTeamCodeFilter(teamCode) },
                      { createdBy: req.user.id },
                      { routedToExecutiveId: req.user.id },
                      { "orderUnits.assignedExecutiveId": req.user.id },
                  ],
              }
            : {};

        const orders = await Order.find(query)
            .populate("brandUserId", "name brand role")
            .populate("createdBy", "name")
            .populate("orderUnits.mediatorId", "name mediatorCode teamCode platformIds")
            .sort({ createdAt: -1 })
            .lean();

        enrichUnitsReviewUrls(orders);
        const scopedOrders = scopeOrdersForExecutive(orders, req.user);

        return res.status(200).json({
            success: true,
            message: "Order fetched successfully",
            orders: scopedOrders,
        });
    } catch (err) {
        next(err);
    }
};

// ==========================================
// GET PENDING (UNASSIGNED) ORDERS
// ==========================================
const getPendingOrders = async (req, res, next) => {
    try {
        const teamCode = req.user.teamCode;
        const query = {
            "summary.unassigned": { $gt: 0 },
        };
        if (teamCode) {
            query.$or = [
                { teamCode: getTeamCodeFilter(teamCode) },
                { createdBy: req.user.id },
                { routedToExecutiveId: req.user.id },
                { "orderUnits.assignedExecutiveId": req.user.id },
            ];
        }

        const orders = await Order.find(query)
            .populate("brandUserId", "name brand role")
            .populate("createdBy", "name")
            .populate("orderUnits.mediatorId", "name mediatorCode teamCode platformIds")
            .sort({ createdAt: -1 })
            .lean();

        enrichUnitsReviewUrls(orders);
        const scopedOrders = scopeOrdersForExecutive(orders, req.user, { forUnassignedPool: true });

        return res.status(200).json({
            success: true,
            message: "Order fetched successfully",
            orders: scopedOrders,
        });
    } catch (err) {
        next(err);
    }
};

// ==========================================
// GET PENDING PAYMENT ORDERS
// ==========================================
const getPendingPaymentOrders = async (req, res, next) => {
    try {
        const teamCode = req.user.teamCode;
        const query = {
            "orderUnits.status": "pending_payment",
        };
        if (teamCode) {
            query.$or = [
                { teamCode: getTeamCodeFilter(teamCode) },
                { createdBy: req.user.id },
                { routedToExecutiveId: req.user.id },
                { "orderUnits.assignedExecutiveId": req.user.id },
            ];
        }

        const orders = await Order.find(query)
            .populate("brandUserId", "name brand role")
            .populate("createdBy", "name")
            .populate("orderUnits.mediatorId", "name mediatorCode teamCode")
            .sort({ createdAt: -1 })
            .lean();

        const scopedOrders = scopeOrdersForExecutive(orders, req.user);
        const filteredOrders = scopedOrders
            .map((order) => {
                const orderObj = typeof order.toObject === "function" ? order.toObject() : { ...order };
                orderObj.orderUnits = (orderObj.orderUnits || []).filter(
                    (u) => u.status === "pending_payment" && !u.rejectedAt
                );
                return orderObj;
            })
            .filter((o) => o.orderUnits.length > 0);

        return res.status(200).json({
            success: true,
            message: "Pending payment orders fetched successfully",
            orders: filteredOrders,
        });
    } catch (err) {
        next(err);
    }
};

// ==========================================
// GET ALL ADVANCE PAYMENT HISTORY
// ==========================================
const getAdvancePaymentHistory = async (req, res, next) => {
    try {
        const teamCode = req.user.teamCode;
        // Use $elemMatch to match ANY unit that has paymentScreenshot or paymentSentAt
        const query = {
            orderUnits: {
                $elemMatch: {
                    $or: [
                        { paymentScreenshot: { $type: "string", $ne: "" } },
                        { paymentSentAt: { $type: "date" } },
                    ],
                },
            },
        };

        if (teamCode) {
            query.$or = [
                { teamCode: getTeamCodeFilter(teamCode) },
                { createdBy: req.user.id },
                { routedToExecutiveId: req.user.id },
                { "orderUnits.assignedExecutiveId": req.user.id },
            ];
        }

        const orders = await Order.find(query)
            .populate("brandUserId", "name brand role")
            .populate("createdBy", "name")
            .populate("orderUnits.mediatorId", "name mediatorCode teamCode")
            .sort({ updatedAt: -1, createdAt: -1 })
            .lean();

        const scopedOrders = scopeOrdersForExecutive(orders, req.user);
        const filteredOrders = scopedOrders
            .map((order) => {
                const orderObj = order;
                orderObj.orderUnits = (orderObj.orderUnits || []).filter(
                    (u) => Boolean(u.paymentScreenshot) || Boolean(u.paymentSentAt)
                );
                return orderObj;
            })
            .filter((o) => o.orderUnits.length > 0);

        return res.status(200).json({
            success: true,
            message: "Advance payment history fetched successfully",
            orders: filteredOrders,
        });
    } catch (err) {
        next(err);
    }
};

// ==========================================
// GET ASSIGNED ORDERS
// ==========================================
const getAssignedOrders = async (req, res, next) => {
    try {
        const teamCode = req.user.teamCode;
        const query = {
            "summary.assigned": { $gt: 0 },
        };
        if (teamCode) {
            query.$or = [
                { teamCode: getTeamCodeFilter(teamCode) },
                { createdBy: req.user.id },
                { routedToExecutiveId: req.user.id },
                { "orderUnits.assignedExecutiveId": req.user.id },
            ];
        }

        const orders = await Order.find(query)
            .populate("brandUserId", "name brand role")
            .populate("createdBy", "name")
            .populate("orderUnits.mediatorId", "name mediatorCode teamCode platformIds")
            .sort({ createdAt: -1 })
            .lean();

        enrichUnitsReviewUrls(orders);
        const scopedOrders = scopeOrdersForExecutive(orders, req.user).filter(
            (o) => (o.summary?.assigned || 0) > 0
        );

        return res.status(200).json({
            success: true,
            message: "Order fetched successfully",
            orders: scopedOrders,
        });
    } catch (err) {
        next(err);
    }
};

// ==========================================
// GET IN_PROGRESS ORDERS
// ==========================================
const getInProgressOrders = async (req, res, next) => {
    try {
        const teamCode = req.user.teamCode;
        const query = {
            "summary.inProgress": { $gt: 0 },
        };
        if (teamCode) {
            query.$or = [
                { teamCode: getTeamCodeFilter(teamCode) },
                { createdBy: req.user.id },
                { routedToExecutiveId: req.user.id },
                { "orderUnits.assignedExecutiveId": req.user.id },
            ];
        }

        const orders = await Order.find(query)
            .populate("brandUserId", "name brand role")
            .populate("createdBy", "name")
            .populate("orderUnits.mediatorId", "name mediatorCode teamCode platformIds")
            .sort({ createdAt: -1 })
            .lean();

        enrichUnitsReviewUrls(orders);
        const scopedOrders = scopeOrdersForExecutive(orders, req.user).filter(
            (o) => (o.summary?.inProgress || 0) > 0
        );

        return res.status(200).json({
            success: true,
            message: "Order fetched successfully",
            orders: scopedOrders,
        });
    } catch (err) {
        next(err);
    }
};

// ==========================================
// GET PENDING_REFUND ORDERS
// ==========================================
const getPendingRefundOrders = async (req, res, next) => {
    try {
        const teamCode = req.user.teamCode;
        const query = {
            "summary.pendingRefund": { $gt: 0 },
        };
        if (teamCode) {
            query.$or = [
                { teamCode: getTeamCodeFilter(teamCode) },
                { createdBy: req.user.id },
                { routedToExecutiveId: req.user.id },
                { "orderUnits.assignedExecutiveId": req.user.id },
            ];
        }

        const orders = await Order.find(query)
            .populate("brandUserId", "name brand role")
            .populate("createdBy", "name")
            .populate("orderUnits.mediatorId", "name mediatorCode teamCode platformIds")
            .sort({ createdAt: -1 })
            .lean();

        enrichUnitsReviewUrls(orders);
        const scopedOrders = scopeOrdersForExecutive(orders, req.user).filter(
            (o) => (o.summary?.pendingRefund || 0) > 0
        );

        return res.status(200).json({
            success: true,
            message: "Order fetched successfully",
            orders: scopedOrders,
        });
    } catch (err) {
        next(err);
    }
};

/**
 * Enrich order units missing `liveReviewUrl` from `reviewerProfileUrl` or mediator `platformIds`,
 * and normalize verified review flags & inclusive price for consistent exports/UI.
 */
const enrichUnitsReviewUrls = (orders = []) => {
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
    return orders;
};

// ==========================================
// GET COMPLETED ORDERS
// ==========================================
const getCompletedOrders = async (req, res, next) => {
    try {
        const teamCode = (req.user?.role === "admin" || req.user?.isSuperAdmin) ? null : req.user.teamCode;
        // Default: Only return orders that have completed units awaiting settlement
        // (Settled units move to Stage 8: getSettledOrders)
        const query = req.query.includeSettled === "true"
            ? { "summary.completed": { $gt: 0 } }
            : {
                orderUnits: {
                    $elemMatch: {
                        status: "completed",
                        settlementStatus: { $ne: "settled" },
                    },
                },
            };
        if (teamCode) {
            query.$or = [
                { teamCode: getTeamCodeFilter(teamCode) },
                { createdBy: req.user.id },
                { routedToExecutiveId: req.user.id },
                { "orderUnits.assignedExecutiveId": req.user.id },
            ];
        }

        const orders = await Order.find(query)
            .populate("brandUserId", "name brand role")
            .populate("createdBy", "name")
            .populate("orderUnits.mediatorId", "name mediatorCode teamCode platformIds")
            .sort({ createdAt: -1 })
            .lean();

        enrichUnitsReviewUrls(orders);
        const scopedOrders = scopeOrdersForExecutive(orders, req.user).filter((o) =>
            req.query.includeSettled === "true"
                ? (o.summary?.completed || 0) > 0
                : (o.orderUnits || []).some((u) => u.status === "completed" && u.settlementStatus !== "settled")
        );

        return res.status(200).json({
            success: true,
            message: "Order fetched successfully",
            orders: scopedOrders,
        });
    } catch (err) {
        next(err);
    }
};

// ==========================================
// GET SETTLED ORDERS (FOR EXECUTIVE)
// ==========================================
const getSettledOrders = async (req, res, next) => {
    try {
        const teamCode = (req.user?.role === "admin" || req.user?.isSuperAdmin) ? null : req.user.teamCode;
        const query = {
            "orderUnits.settlementStatus": "settled",
        };
        if (teamCode) {
            query.$or = [
                { teamCode: getTeamCodeFilter(teamCode) },
                { createdBy: req.user.id },
                { routedToExecutiveId: req.user.id },
                { "orderUnits.assignedExecutiveId": req.user.id },
            ];
        }

        const orders = await Order.find(query)
            .populate("brandUserId", "name brand role")
            .populate("createdBy", "name")
            .populate("orderUnits.mediatorId", "name mediatorCode teamCode")
            .populate("orderUnits.settledBy", "name")
            .sort({ "orderUnits.settledAt": -1, createdAt: -1 })
            .lean();

        const scopedOrders = scopeOrdersForExecutive(orders, req.user).filter(
            (o) => (o.summary?.settled || 0) > 0
        );

        return res.status(200).json({
            success: true,
            message: "Settled orders fetched successfully",
            orders: scopedOrders,
        });
    } catch (err) {
        next(err);
    }
};

// ==========================================
// SETTLE EXECUTIVE PAYOUT (SINGLE OR BATCH)
// ==========================================
const settleExecutivePayout = async (req, res, next) => {
    try {
        const screenshotPath = req.file?.path || req.body.settlementScreenshot;
        if (!screenshotPath) {
            return res.status(400).json({
                success: false,
                message: "Settlement payment proof (image or PDF) is required",
            });
        }

        let unitIds = [];
        if (req.body.unitIds) {
            try {
                unitIds = typeof req.body.unitIds === "string" ? JSON.parse(req.body.unitIds) : req.body.unitIds;
            } catch (e) {
                unitIds = [req.body.unitIds];
            }
        } else if (req.body.orderUnitIds) {
            try {
                unitIds = typeof req.body.orderUnitIds === "string" ? JSON.parse(req.body.orderUnitIds) : req.body.orderUnitIds;
            } catch (e) {
                unitIds = [req.body.orderUnitIds];
            }
        } else if (req.body.unitId) {
            unitIds = [req.body.unitId];
        }

        if (!Array.isArray(unitIds) || unitIds.length === 0) {
            return res.status(400).json({
                success: false,
                message: "Please specify at least one completed unit ID to settle",
            });
        }

        const objectIds = unitIds
            .filter((id) => mongoose.Types.ObjectId.isValid(id))
            .map((id) => new mongoose.Types.ObjectId(id));
        const stringUnitIds = unitIds.map((id) => id.toString());

        // Find orders containing any of these unit IDs (query with both ObjectIds and strings)
        let orders = await Order.find({
            "orderUnits._id": { $in: objectIds },
        });

        if (!orders || orders.length === 0) {
            orders = await Order.find({
                "orderUnits._id": { $in: stringUnitIds },
            });
        }

        if (!orders || orders.length === 0) {
            return res.status(404).json({
                success: false,
                message: "No matching orders found for the specified unit IDs",
            });
        }

        const now = new Date();
        const settlementBatchId = `batch_${now.getTime()}_${Math.random().toString(36).substring(2, 7)}`;
        const utrNote = req.body.utr || req.body.message || req.body.settlementMessage || null;
        const amountPerOrder = parseFloat(req.body.amountPerOrder ?? req.body.amountPerUnit ?? 0);
        let unitAmounts = {};
        if (req.body.unitAmounts) {
            try {
                unitAmounts = typeof req.body.unitAmounts === "string" ? JSON.parse(req.body.unitAmounts) : req.body.unitAmounts;
            } catch (e) {
                unitAmounts = {};
            }
        }

        let totalSettled = 0;
        let totalSettlementPayout = 0;

        for (const order of orders) {
            let modified = false;
            for (const unit of order.orderUnits) {
                const uIdStr = unit._id ? unit._id.toString() : "";
                if (stringUnitIds.includes(uIdStr)) {
                    if (unit.status !== "completed" || unit.settlementStatus === "settled" || unit.settlementStatus === "pending_confirmation") {
                        continue;
                    }
                    const unitSpecificAmount = unitAmounts[uIdStr] !== undefined
                        ? parseFloat(unitAmounts[uIdStr])
                        : amountPerOrder;
                    const finalUnitAmount = !isNaN(unitSpecificAmount) && unitSpecificAmount >= 0 ? unitSpecificAmount : 0;

                    unit.settlementStatus = "pending_confirmation";
                    unit.settlementAmount = finalUnitAmount;
                    unit.settlementScreenshot = screenshotPath;
                    unit.settlementMessage = utrNote;
                    unit.settlementBatchId = settlementBatchId;
                    unit.settledAt = now;
                    unit.settledBy = req.user._id;

                    totalSettled++;
                    totalSettlementPayout += finalUnitAmount;
                    modified = true;
                }
            }
            if (modified) {
                order.recalculateSummary();
                await order.save();
            }
        }

        if (totalSettled === 0) {
            return res.status(400).json({
                success: false,
                message: "No eligible completed units found to settle (selected units may already be settled or awaiting confirmation).",
            });
        }

        return res.status(200).json({
            success: true,
            message: `Payout of ₹${totalSettlementPayout} submitted for ${totalSettled} unit(s). Awaiting confirmation by the mediator.`,
            totalSettled,
            totalSettlementPayout,
            settlementScreenshot: screenshotPath,
            settledAt: now,
        });
    } catch (err) {
        next(err);
    }
};

// ==========================================
// GET PENDING VERIFICATION ORDERS (FOR EXECUTIVE)
// ==========================================
const getPendingVerificationOrders = async (req, res, next) => {
    try {
        const teamCode = req.user.teamCode;
        const query = {
            "orderUnits.status": "pending_verification",
        };
        if (teamCode) {
            query.$or = [
                { teamCode: getTeamCodeFilter(teamCode) },
                { createdBy: req.user.id },
                { routedToExecutiveId: req.user.id },
                { "orderUnits.assignedExecutiveId": req.user.id },
            ];
        }

        const orders = await Order.find(query)
            .populate("brandUserId", "name brand role")
            .populate("createdBy", "name")
            .populate("orderUnits.mediatorId", "name mediatorCode teamCode email phone")
            .sort({ updatedAt: -1 })
            .lean();

        const scopedOrders = scopeOrdersForExecutive(orders, req.user).filter(
            (o) => (o.summary?.pendingVerification || 0) > 0
        );

        return res.status(200).json({
            success: true,
            message: "Orders pending verification fetched successfully",
            orders: scopedOrders,
        });
    } catch (err) {
        next(err);
    }
};

// ==========================================
// VERIFY ORDER UNIT (EXECUTIVE APPROVES MEDIATOR PROOFS)
// ==========================================
const verifyOrderUnit = async (req, res, next) => {
    try {
        const { orderId, unitId } = req.body;

        if (!orderId || !unitId) {
            return res.status(400).json({
                success: false,
                message: "orderId and unitId are required",
            });
        }

        const order = await Order.findById(orderId);
        if (!order) {
            return res.status(404).json({
                success: false,
                message: "Order not found",
            });
        }

        const unit = order.orderUnits.id(unitId) || order.orderUnits.find((u) => u._id.toString() === unitId);
        if (!unit) {
            return res.status(404).json({
                success: false,
                message: "Order unit not found",
            });
        }

        if (unit.status === "completed") {
            return res.status(200).json({
                success: true,
                message: "Unit is already verified and completed",
                order,
                unit,
            });
        }

        if (unit.status === "pending_review_verification") {
            return res.status(200).json({
                success: true,
                message: "Delivery proofs already verified; awaiting Review Verification",
                order,
                unit,
            });
        }

        if (unit.status !== "pending_verification") {
            return res.status(400).json({
                success: false,
                message: `Cannot verify unit with status '${unit.status}'. Only 'pending_verification' units can be verified.`,
            });
        }

        // Transition Step 6 (Verify Deliveries) -> Step 7 (Verify Reviews)
        unit.status = "pending_review_verification";
        unit.verificationRejectionReason = null;
        unit.reviewStatus = unit.reviewStatus || "pending";
        unit.reviewLived = false;
        if (!unit.liveReviewUrl && unit.reviewerProfileUrl) {
            unit.liveReviewUrl = unit.reviewerProfileUrl;
        }
        if (!unit.reviewSubmittedAt) {
            unit.reviewSubmittedAt = unit.submittedForVerificationAt || new Date();
        }
        if (!unit.settlementStatus) {
            unit.settlementStatus = "unsettled";
        }

        order.recalculateSummary();
        await order.save();

        const populatedOrder = await Order.findById(order._id)
            .populate("brandUserId", "name brand role")
            .populate("createdBy", "name")
            .populate("orderUnits.mediatorId", "name mediatorCode teamCode");

        return res.status(200).json({
            success: true,
            message: "Delivery verified! Unit moved to Verify Reviews stage for live review check.",
            order: populatedOrder,
            unit,
        });
    } catch (err) {
        next(err);
    }
};

// ==========================================
// GET PENDING REVIEW VERIFICATION ORDERS (STEP 7 - VERIFY REVIEWS)
// ==========================================
const getPendingReviewVerificationOrders = async (req, res, next) => {
    try {
        const teamCode = req.user.teamCode;
        const query = {
            "orderUnits.status": "pending_review_verification",
        };
        if (teamCode) {
            query.$or = [
                { teamCode: getTeamCodeFilter(teamCode) },
                { createdBy: req.user.id },
                { routedToExecutiveId: req.user.id },
                { "orderUnits.assignedExecutiveId": req.user.id },
            ];
        }

        const orders = await Order.find(query)
            .populate("brandUserId", "name brand role")
            .populate("createdBy", "name")
            .populate("orderUnits.mediatorId", "name mediatorCode teamCode email phone platformIds")
            .sort({ updatedAt: -1 })
            .lean();

        enrichUnitsReviewUrls(orders);
        const scopedOrders = scopeOrdersForExecutive(orders, req.user).filter(
            (o) => (o.summary?.pendingReviewVerification || 0) > 0
        );

        return res.status(200).json({
            success: true,
            message: "Orders pending review verification fetched successfully",
            orders: scopedOrders,
        });
    } catch (err) {
        next(err);
    }
};

// ==========================================
// VERIFY UNIT REVIEW AS ACTIVE / LIVE -> MOVES TO COMPLETED
// ==========================================
const verifyUnitReview = async (req, res, next) => {
    try {
        const { orderId, unitId, liveReviewUrl } = req.body;

        if (!orderId || !unitId) {
            return res.status(400).json({
                success: false,
                message: "orderId and unitId are required",
            });
        }

        const order = await Order.findById(orderId);
        if (!order) {
            return res.status(404).json({ success: false, message: "Order not found" });
        }

        const unit = order.orderUnits.id(unitId) || order.orderUnits.find((u) => u._id.toString() === unitId);
        if (!unit) {
            return res.status(404).json({ success: false, message: "Order unit not found" });
        }

        if (unit.status === "completed") {
            let synced = false;
            if (!unit.reviewLived) {
                unit.reviewLived = true;
                synced = true;
            }
            if (unit.reviewStatus !== "active") {
                unit.reviewStatus = "active";
                synced = true;
            }
            if (!unit.reviewVerifiedAt) {
                unit.reviewVerifiedAt = unit.completedAt || new Date();
                synced = true;
            }
            if (synced) {
                order.recalculateSummary();
                await order.save();
            }
            return res.status(200).json({
                success: true,
                message: "Review already verified and unit marked completed",
                order,
                unit,
            });
        }

        if (unit.status !== "pending_review_verification") {
            return res.status(400).json({
                success: false,
                message: `Cannot verify review for unit with status '${unit.status}'. Only 'pending_review_verification' units can be review-verified.`,
            });
        }

        const now = new Date();
        if (liveReviewUrl !== undefined && liveReviewUrl.trim()) {
            unit.liveReviewUrl = liveReviewUrl.trim();
            if (!unit.reviewerProfileUrl) unit.reviewerProfileUrl = liveReviewUrl.trim();
        } else if (!unit.liveReviewUrl && unit.reviewerProfileUrl) {
            unit.liveReviewUrl = unit.reviewerProfileUrl;
        }

        unit.reviewLived = true;
        unit.reviewStatus = "active";
        unit.reviewVerifiedAt = now;
        unit.reviewRejectionReason = null;
        unit.status = "completed";
        unit.completedAt = now;
        if (!unit.settlementStatus) {
            unit.settlementStatus = "unsettled";
        }

        order.recalculateSummary();
        await order.save();

        const populatedOrder = await Order.findById(order._id)
            .populate("brandUserId", "name brand role")
            .populate("createdBy", "name")
            .populate("orderUnits.mediatorId", "name mediatorCode teamCode");

        return res.status(200).json({
            success: true,
            message: "Review verified as active/live and unit moved to Completed Orders!",
            order: populatedOrder,
            unit,
        });
    } catch (err) {
        next(err);
    }
};

// ==========================================
// REJECT UNIT REVIEW & ASK MEDIATOR TO RESUBMIT (PRESERVES OLD REVIEW IN HISTORY)
// ==========================================
const rejectUnitReview = async (req, res, next) => {
    try {
        const { orderId, unitId, reason } = req.body;

        if (!orderId || !unitId) {
            return res.status(400).json({
                success: false,
                message: "orderId and unitId are required",
            });
        }

        const order = await Order.findById(orderId);
        if (!order) {
            return res.status(404).json({ success: false, message: "Order not found" });
        }

        const unit = order.orderUnits.id(unitId) || order.orderUnits.find((u) => u._id.toString() === unitId);
        if (!unit) {
            return res.status(404).json({ success: false, message: "Order unit not found" });
        }

        if (unit.status !== "pending_review_verification") {
            return res.status(400).json({
                success: false,
                message: `Cannot reject review for unit with status '${unit.status}'.`,
            });
        }

        const now = new Date();
        const rejectionNote = (reason || "Review is not live/active — please resubmit updated review").trim();

        if (!Array.isArray(unit.reviewHistory)) {
            unit.reviewHistory = [];
        }

        // Snapshot current review before rejection so BOTH old review & new resubmitted review remain visible
        unit.reviewHistory.push({
            productReviewScreenshot: unit.postDeliveryDetails?.productReviewScreenshot || null,
            liveReviewUrl: unit.liveReviewUrl || unit.reviewerProfileUrl || null,
            reviewerProfileUrl: unit.reviewerProfileUrl || null,
            submittedAt: unit.reviewSubmittedAt || unit.submittedForVerificationAt || unit.updatedAt || now,
            rejectedAt: now,
            rejectionReason: rejectionNote,
        });

        unit.reviewLived = false;
        unit.reviewStatus = "rejected";
        unit.reviewRejectionReason = rejectionNote;
        unit.rejectedAt = now;

        order.recalculateSummary();
        await order.save();

        const populatedOrder = await Order.findById(order._id)
            .populate("brandUserId", "name brand role")
            .populate("createdBy", "name")
            .populate("orderUnits.mediatorId", "name mediatorCode teamCode");

        return res.status(200).json({
            success: true,
            message: "Review marked invalid. Mediator has been prompted to resubmit the review (old review preserved in history).",
            order: populatedOrder,
            unit,
        });
    } catch (err) {
        next(err);
    }
};

// ==========================================
// REJECT / REQUEST REVISION FOR ORDER UNIT (EXECUTIVE ASKS REVISION)
// ==========================================
const rejectOrderUnitVerification = async (req, res, next) => {
    try {
        const { orderId, unitId, reason, targetStatus } = req.body;

        if (!orderId || !unitId) {
            return res.status(400).json({
                success: false,
                message: "orderId and unitId are required",
            });
        }

        const order = await Order.findById(orderId);
        if (!order) {
            return res.status(404).json({
                success: false,
                message: "Order not found",
            });
        }

        const unit = order.orderUnits.id(unitId) || order.orderUnits.find((u) => u._id.toString() === unitId);
        if (!unit) {
            return res.status(404).json({
                success: false,
                message: "Order unit not found",
            });
        }

        if (unit.status !== "pending_verification") {
            return res.status(400).json({
                success: false,
                message: `Cannot request revision for unit with status '${unit.status}'. Only 'pending_verification' units can be revised.`,
            });
        }

        // Destination state chosen by executive: 'in_progress' or 'pending_refund' (default)
        const finalStatus = targetStatus === "in_progress" ? "in_progress" : "pending_refund";
        unit.status = finalStatus;
        unit.verificationRejectionReason = reason || "Executive requested revision of proof details";
        unit.rejectedAt = new Date();

        order.recalculateSummary();
        await order.save();

        const populatedOrder = await Order.findById(order._id)
            .populate("brandUserId", "name brand role")
            .populate("createdBy", "name")
            .populate("orderUnits.mediatorId", "name mediatorCode teamCode");

        const statusLabel = finalStatus === "in_progress" ? "In Progress" : "Pending Refund";
        return res.status(200).json({
            success: true,
            message: `Revision requested. Unit returned to ${statusLabel} for mediator correction.`,
            order: populatedOrder,
            unit,
            targetStatus: finalStatus,
        });
    } catch (err) {
        next(err);
    }
};

// ==========================================
// UNASSIGN / REVERT WRONGLY ASSIGNED UNIT OR ORDER (BACK TO UNASSIGNED)
// ==========================================
const unassignOrderUnit = async (req, res, next) => {
    try {
        const { orderId, unitId, mediatorId, quantity } = req.body;

        if (!orderId) {
            return res.status(400).json({
                success: false,
                message: "Order ID is required",
            });
        }

        const order = await Order.findById(orderId);
        if (!order) {
            return res.status(404).json({
                success: false,
                message: "Order not found",
            });
        }

        let revertedCount = 0;

        if (unitId) {
            const unit = order.orderUnits.id(unitId) || order.orderUnits.find(u => u._id.toString() === unitId);
            if (!unit) {
                return res.status(404).json({
                    success: false,
                    message: "Order unit not found",
                });
            }
            unit.status = "unassigned";
            unit.mediatorId = null;
            unit.assignedAt = null;
            unit.paymentScreenshot = null;
            unit.paymentSentAt = null;
            revertedCount = 1;
        } else if (mediatorId) {
            const unitsToRevert = order.orderUnits.filter(
                (u) =>
                    u.mediatorId?.toString() === mediatorId.toString() &&
                    (u.status === "pending_payment" || u.status === "assigned")
            );

            const qty = quantity ? Number(quantity) : unitsToRevert.length;
            const selectedUnits = unitsToRevert.slice(0, qty);

            selectedUnits.forEach((unit) => {
                unit.status = "unassigned";
                unit.mediatorId = null;
                unit.assignedAt = null;
                unit.paymentScreenshot = null;
                unit.paymentSentAt = null;
                revertedCount++;
            });
        } else {
            // Revert all pending_payment units of this order
            const pendingUnits = order.orderUnits.filter(u => u.status === "pending_payment");
            pendingUnits.forEach((unit) => {
                unit.status = "unassigned";
                unit.mediatorId = null;
                unit.assignedAt = null;
                unit.paymentScreenshot = null;
                unit.paymentSentAt = null;
                revertedCount++;
            });
        }

        order.recalculateSummary();
        await order.save();

        const populatedOrder = await Order.findById(order._id)
            .populate("brandUserId", "name brand role")
            .populate("createdBy", "name")
            .populate("orderUnits.mediatorId", "name mediatorCode teamCode");

        return res.status(200).json({
            success: true,
            message: `Successfully reverted ${revertedCount} unit(s) back to pending orders`,
            order: populatedOrder,
        });
    } catch (err) {
        next(err);
    }
};

// ==========================================
// SUBMIT PAYMENT PROOF & FORWARD TO ASSIGNED
// ==========================================
const submitExecutivePayment = async (req, res, next) => {
    try {
        const { mediatorId } = req.params;
        const screenshotPath = req.file?.path || req.body.paymentScreenshot;

        if (!mediatorId) {
            return res.status(400).json({
                success: false,
                message: "Mediator ID is required",
            });
        }

        if (!screenshotPath) {
            return res.status(400).json({
                success: false,
                message: "Payment screenshot is required",
            });
        }

        const teamCode = req.user.teamCode;
        const query = {
            "orderUnits.mediatorId": mediatorId,
            "orderUnits.status": { $in: ["pending_payment", "assigned"] },
            "orderUnits.rejectedAt": null,
        };
        if (teamCode) {
            query.$or = [
                { teamCode: getTeamCodeFilter(teamCode) },
                { createdBy: req.user.id },
                { "orderUnits.assignedExecutiveId": req.user.id },
            ];
        }

        const orders = await Order.find(query);

        if (!orders || orders.length === 0) {
            return res.status(404).json({
                success: false,
                message: "No orders found to attach payment proof for this mediator",
            });
        }

        const now = new Date();
        const paymentMessage = req.body.message || req.body.paymentMessage || null;
        const advanceBatchId = `ADV_${Date.now()}_${Math.random().toString(36).substring(2, 7).toUpperCase()}`;
        let totalUnitsForwarded = 0;

        for (const order of orders) {
            let orderModified = false;
            for (const unit of order.orderUnits) {
                if (
                    unit.mediatorId?.toString() === mediatorId.toString() &&
                    (unit.status === "pending_payment" || unit.status === "assigned") &&
                    !unit.rejectedAt
                ) {
                    unit.status = "assigned";
                    unit.paymentScreenshot = screenshotPath;
                    unit.paymentMessage = paymentMessage;
                    unit.paymentSentAt = now;
                    unit.advanceBatchId = advanceBatchId;
                    orderModified = true;
                    totalUnitsForwarded++;
                }
            }
            if (orderModified) {
                order.recalculateSummary();
                await order.save();
            }
        }

        return res.status(200).json({
            success: true,
            message: `Successfully uploaded payment proof. ${totalUnitsForwarded} unit(s) forwarded to mediator for verification.`,
            screenshotUrl: screenshotPath,
            advanceBatchId,
        });
    } catch (err) {
        next(err);
    }
};

// ==========================================
// GET ORDERS SENT BY MEDIATOR (REFUND / PAYMENT SUBMISSIONS)
// ==========================================
const getMediatorSentOrders = async (req, res, next) => {
    try {
        const teamCode = req.user.teamCode;
        const query = {
            "orderUnits.status": "pending_payment",
        };
        if (teamCode) {
            query.$or = [
                { teamCode: getTeamCodeFilter(teamCode) },
                { createdBy: req.user.id },
                { "orderUnits.assignedExecutiveId": req.user.id },
            ];
        }

        const orders = await Order.find(query)
            .populate("brandUserId", "name brand role")
            .populate("createdBy", "name")
            .populate("orderUnits.mediatorId", "name mediatorCode teamCode")
            .sort({ createdAt: -1 })
            .lean();

        const filteredOrders = orders
            .map((order) => {
                const orderObj = typeof order.toObject === "function" ? order.toObject() : { ...order };
                orderObj.orderUnits = (orderObj.orderUnits || []).filter(
                    (u) =>
                        u.status === "pending_payment" &&
                        (u.rejectedAt != null || u.mediatorPaymentScreenshot != null)
                );
                return orderObj;
            })
            .filter((o) => o.orderUnits.length > 0);

        return res.status(200).json({
            success: true,
            message: "Orders sent by mediator fetched successfully",
            orders: filteredOrders,
        });
    } catch (err) {
        next(err);
    }
};

// ==========================================
// ACCEPT MEDIATOR PAYMENT / REFUND & RETURN TO EXECUTIVE PENDING ORDERS
// ==========================================
const acceptMediatorPayment = async (req, res, next) => {
    try {
        const { orderId } = req.params;
        const { mediatorId, unitIds, quantity } = req.body;

        const order = await Order.findById(orderId);
        if (!order) {
            return res.status(404).json({
                success: false,
                message: "Order not found",
            });
        }

        let revertedCount = 0;

        order.orderUnits.forEach((unit) => {
            const matchMediator = !mediatorId || unit.mediatorId?.toString() === mediatorId.toString();
            const matchUnit = !unitIds || unitIds.includes(unit._id.toString());
            const isPendingPayment = unit.status === "pending_payment";

            if (matchMediator && matchUnit && isPendingPayment) {
                if (quantity === undefined || revertedCount < Number(quantity)) {
                    unit.status = "unassigned";
                    unit.refundedByMediatorId = unit.mediatorId;
                    unit.mediatorPaymentStatus = "verified";
                    unit.mediatorId = null;
                    unit.assignedAt = null;
                    revertedCount++;
                }
            }
        });

        if (revertedCount === 0) {
            return res.status(400).json({
                success: false,
                message: "No matching pending payment units found to accept and return to pending",
            });
        }

        order.recalculateSummary();
        await order.save();

        const populatedOrder = await Order.findById(order._id)
            .populate("brandUserId", "name brand role")
            .populate("createdBy", "name")
            .populate("orderUnits.mediatorId", "name mediatorCode teamCode");

        return res.status(200).json({
            success: true,
            message: `Verified payment! Successfully returned ${revertedCount} unit(s) back to Executive Pending Orders.`,
            order: populatedOrder,
        });
    } catch (err) {
        next(err);
    }
};

// ==========================================
// GET ALL MEDIATORS FOR EXECUTIVE TEAM
// ==========================================
const getMediators = async (req, res, next) => {
    try {
        const teamCode = req.user.teamCode;
        const query = { role: "mediator" };
        if (teamCode) {
            query.teamCode = getTeamCodeFilter(teamCode);
        }

        const mediators = await User.find(query).select("-password").sort({ createdAt: -1 });

        return res.status(200).json({
            success: true,
            message: "All mediators are fetched Successfully",
            mediators,
        });
    } catch (err) {
        next(err);
    }
};

// ==========================================
// GET ALL BRANDS FOR SELECTION DROPDOWN
// ==========================================
const getBrands = async (req, res, next) => {
    try {
        const users = await User.find({ role: "brand" }).select("-password").sort({ name: 1 });

        return res.status(200).json({
            success: true,
            message: "brands were fetched successfully",
            users,
        });
    } catch (err) {
        next(err);
    }
};

// ==========================================
// EXECUTIVE ADDRESS MANAGEMENT (WITH STATE, REGION, REASON & SHIPPED TRACKING)
// ==========================================
const createAddress = async (req, res, next) => {
    try {
        const { label, recipientName, phoneNumber, addressLine1, addressLine2, city, state, region, reason, pincode } = req.body;
        if (!label || !recipientName || !phoneNumber || !addressLine1 || !city || !state || !pincode) {
            return res.status(400).json({
                success: false,
                message: "All address fields (label, recipientName, phoneNumber, addressLine1, city, state, pincode) are required",
            });
        }
        const canonicalState = normalizeIndianState(state);
        const autoRegion = deriveRegionFromState(canonicalState);
        const resolvedRegion =
            region && region.trim() && !(region.trim().toLowerCase() === "other" && autoRegion !== "Other")
                ? region.trim()
                : autoRegion;
        const resolvedReason = reason && reason.trim() ? reason.trim() : "Warehouse";

        const address = await Address.create({
            executiveId: req.user.id,
            executiveName: req.user.name || "Executive",
            teamCode: req.user.teamCode || "",
            label: label.trim(),
            recipientName: recipientName.trim(),
            phoneNumber: phoneNumber.trim(),
            addressLine1: addressLine1.trim(),
            addressLine2: addressLine2 ? addressLine2.trim() : "",
            city: city.trim(),
            state: canonicalState,
            region: resolvedRegion,
            reason: resolvedReason,
            pincode: pincode.trim(),
        });
        return res.status(201).json({
            success: true,
            message: "Address saved successfully",
            address,
        });
    } catch (err) {
        next(err);
    }
};

const updateAddress = async (req, res, next) => {
    try {
        const { id } = req.params;
        const { label, recipientName, phoneNumber, addressLine1, addressLine2, city, state, region, reason, pincode } = req.body;
        const addr = await Address.findById(id);
        if (!addr) {
            return res.status(404).json({ success: false, message: "Address not found" });
        }
        if (label !== undefined) addr.label = label.trim();
        if (recipientName !== undefined) addr.recipientName = recipientName.trim();
        if (phoneNumber !== undefined) addr.phoneNumber = phoneNumber.trim();
        if (addressLine1 !== undefined) addr.addressLine1 = addressLine1.trim();
        if (addressLine2 !== undefined) addr.addressLine2 = addressLine2 ? addressLine2.trim() : "";
        if (city !== undefined) addr.city = city.trim();
        if (state !== undefined) {
            addr.state = normalizeIndianState(state);
            if (region === undefined) {
                addr.region = deriveRegionFromState(addr.state);
            }
        }
        if (region !== undefined) {
            const autoReg = deriveRegionFromState(addr.state);
            addr.region = region.trim() && !(region.trim().toLowerCase() === "other" && autoReg !== "Other")
                ? region.trim()
                : autoReg;
        }
        if (reason !== undefined) addr.reason = reason.trim() || "Warehouse";
        if (pincode !== undefined) addr.pincode = pincode.trim();

        await addr.save();
        return res.status(200).json({
            success: true,
            message: "Address updated successfully",
            address: addr,
        });
    } catch (err) {
        next(err);
    }
};

// Helper to match whether a unit was shipped/assigned to a saved address
const doesUnitMatchAddress = (unit, addr) => {
    if (unit.addressId && unit.addressId.toString() === addr._id.toString()) {
        return true;
    }
    const text = `${unit.deliveryAddress || ""} ${unit.address || ""}`.toLowerCase();
    if (!text.trim()) return false;
    const pin = (addr.pincode || "").trim().toLowerCase();
    const phone = (addr.phoneNumber || "").trim().toLowerCase();
    const rec = (addr.recipientName || "").trim().toLowerCase();
    if (pin && text.includes(pin) && ((phone && text.includes(phone)) || (rec && text.includes(rec)))) {
        return true;
    }
    return false;
};

const getAddresses = async (req, res, next) => {
    try {
        const { state, region, reason, search } = req.query;
        const query = {
            $or: [
                { executiveId: req.user.id },
            ],
        };
        if (req.user.teamCode) {
            query.$or.push({ teamCode: getTeamCodeFilter(req.user.teamCode) });
        }
        const rawAddresses = await Address.find(query).sort({ createdAt: -1 }).lean();

        // Fetch orders to compute shipped/order counts per address location
        const teamCode = req.user.teamCode;
        const orderQuery = teamCode
            ? { $or: [{ teamCode: getTeamCodeFilter(teamCode) }, { createdBy: req.user.id }] }
            : {};
        const orders = await Order.find(orderQuery)
            .select("productName brand orderPlatform orderUnits.addressId orderUnits.deliveryAddress orderUnits.address orderUnits.status orderUnits.orderId")
            .lean();

        const enrichedAll = rawAddresses.map((addr) => {
            const effectiveState = normalizeIndianState(addr.state);
            const autoRegion = deriveRegionFromState(effectiveState);
            const rawRegion = addr.region ? addr.region.trim() : "";
            const effectiveRegion =
                rawRegion && !(rawRegion.toLowerCase() === "other" && autoRegion !== "Other")
                    ? rawRegion
                    : autoRegion;
            const effectiveReason = addr.reason && addr.reason.trim() ? addr.reason.trim() : "Warehouse";

            let totalAssigned = 0;
            let shippedCount = 0;
            let inProgressCount = 0;
            let completedCount = 0;

            orders.forEach((ord) => {
                (ord.orderUnits || []).forEach((u) => {
                    if (doesUnitMatchAddress(u, addr)) {
                        totalAssigned++;
                        if (["pending_refund", "pending_verification", "pending_review_verification", "completed"].includes(u.status) || Boolean(u.orderId)) {
                            shippedCount++;
                        }
                        if (["assigned", "in_progress", "pending_payment"].includes(u.status)) {
                            inProgressCount++;
                        }
                        if (u.status === "completed") {
                            completedCount++;
                        }
                    }
                });
            });

            return {
                ...addr,
                state: effectiveState,
                region: effectiveRegion,
                reason: effectiveReason,
                shippingStats: {
                    totalAssigned,
                    shippedCount,
                    inProgressCount,
                    completedCount,
                },
            };
        });

        const dedupeCaseInsensitive = (arr) => {
            const map = new Map();
            arr.forEach((v) => {
                const clean = String(v || "").trim();
                if (!clean) return;
                const key = clean.toLowerCase();
                if (!map.has(key)) map.set(key, clean);
            });
            return Array.from(map.values()).sort();
        };

        const availableStates = dedupeCaseInsensitive(enrichedAll.map((a) => a.state));
        const availableRegions = dedupeCaseInsensitive(enrichedAll.map((a) => a.region));
        const availableReasons = dedupeCaseInsensitive(enrichedAll.map((a) => a.reason));

        let filtered = enrichedAll;
        if (state && state !== "all") {
            const targetState = normalizeIndianState(state).toLowerCase().trim();
            filtered = filtered.filter((a) => (a.state || "").toLowerCase().trim() === targetState);
        }
        if (region && region !== "all") {
            const targetRegion = region.toLowerCase().trim();
            filtered = filtered.filter((a) => (a.region || "").toLowerCase().trim() === targetRegion);
        }
        if (reason && reason !== "all") {
            const targetReason = reason.toLowerCase().trim();
            filtered = filtered.filter((a) => (a.reason || "").toLowerCase().trim() === targetReason);
        }
        if (search && search.trim()) {
            const q = search.toLowerCase().trim();
            filtered = filtered.filter((a) =>
                (a.label || "").toLowerCase().includes(q) ||
                (a.recipientName || "").toLowerCase().includes(q) ||
                (a.city || "").toLowerCase().includes(q) ||
                (a.state || "").toLowerCase().includes(q) ||
                (a.region || "").toLowerCase().includes(q) ||
                (a.reason || "").toLowerCase().includes(q) ||
                (a.pincode || "").toLowerCase().includes(q) ||
                (a.phoneNumber || "").toLowerCase().includes(q)
            );
        }

        return res.status(200).json({
            success: true,
            addresses: filtered,
            availableStates,
            availableRegions,
            availableReasons,
        });
    } catch (err) {
        next(err);
    }
};

const getAddressOrders = async (req, res, next) => {
    try {
        const { id } = req.params;
        const addr = await Address.findById(id).lean();
        if (!addr) {
            return res.status(404).json({ success: false, message: "Address not found" });
        }

        const teamCode = req.user.teamCode;
        const orderQuery = teamCode
            ? { $or: [{ teamCode: getTeamCodeFilter(teamCode) }, { createdBy: req.user.id }] }
            : {};
        const orders = await Order.find(orderQuery)
            .populate("brandUserId", "name brand")
            .populate("orderUnits.mediatorId", "name mediatorCode")
            .sort({ createdAt: -1 })
            .lean();

        const shippedUnits = [];
        orders.forEach((ord) => {
            (ord.orderUnits || []).forEach((u, idx) => {
                if (doesUnitMatchAddress(u, addr)) {
                    shippedUnits.push({
                        unitId: u._id,
                        orderDocId: ord._id,
                        unitNumber: idx + 1,
                        productName: ord.productName,
                        brand: ord.brand || ord.brandUserId?.brand || "—",
                        platform: ord.orderPlatform,
                        marketplaceOrderId: u.orderId || "Not Placed",
                        status: u.status,
                        price: u.purchasePrice || ord.price || 0,
                        mediatorName: u.mediatorId?.name || "—",
                        mediatorCode: u.mediatorId?.mediatorCode || "—",
                        reviewerName: u.reviewerName || "—",
                        orderedAt: u.orderedAt || u.assignedAt || ord.createdAt,
                        completedAt: u.completedAt || null,
                    });
                }
            });
        });

        return res.status(200).json({
            success: true,
            address: {
                ...addr,
                region: addr.region || deriveRegionFromState(addr.state),
                reason: addr.reason || "Warehouse",
            },
            shippedUnits,
        });
    } catch (err) {
        next(err);
    }
};

const deleteAddress = async (req, res, next) => {
    try {
        const { id } = req.params;
        const deleted = await Address.findOneAndDelete({ _id: id, executiveId: req.user.id });
        if (!deleted) {
            return res.status(404).json({ success: false, message: "Address not found" });
        }
        return res.status(200).json({ success: true, message: "Address deleted successfully" });
    } catch (err) {
        next(err);
    }
};

// ==========================================
// EXECUTIVE BRAND OVERVIEW & DETAILS
// ==========================================
const getExecutiveBrandSummary = async (req, res, next) => {
    try {
        const teamCode = req.user.teamCode;
        const query = teamCode
            ? {
                  $or: [
                      { teamCode: getTeamCodeFilter(teamCode) },
                      { createdBy: req.user.id },
                      { routedToExecutiveId: req.user.id },
                      { "orderUnits.assignedExecutiveId": req.user.id },
                  ],
              }
            : {};
        const rawOrders = await Order.find(query)
            .populate("brandUserId", "name brand role email")
            .lean();

        const orders = scopeOrdersForExecutive(rawOrders, req.user);

        const brandMap = {};
        orders.forEach((ord) => {
            const brandKey = (ord.brandUserId?._id || ord.brand || "Unknown").toString();
            if (!brandMap[brandKey]) {
                brandMap[brandKey] = {
                    brandId: ord.brandUserId?._id || null,
                    brandName: ord.brand || ord.brandUserId?.brand || ord.brandUserId?.name || "Unknown Brand",
                    userName: ord.brandUserId?.name || "",
                    totalOrders: 0,
                    totalUnits: 0,
                    unassignedUnits: 0,
                    assignedUnits: 0,
                    inProgressUnits: 0,
                    pendingRefundUnits: 0,
                    pendingVerificationUnits: 0,
                    pendingReviewVerificationUnits: 0,
                    completedUnits: 0,
                    totalAmount: 0,
                };
            }
            const bm = brandMap[brandKey];
            bm.totalOrders++;
            const units = ord.orderUnits || [];
            bm.totalUnits += units.length;
            const unitPrice = Number(ord.price) || 0;
            bm.totalAmount += unitPrice * units.length;

            units.forEach((u) => {
                if (u.status === "unassigned") bm.unassignedUnits++;
                else if (u.status === "assigned" || u.status === "pending_payment") bm.assignedUnits++;
                else if (u.status === "in_progress") bm.inProgressUnits++;
                else if (u.status === "pending_refund") bm.pendingRefundUnits++;
                else if (u.status === "pending_verification") bm.pendingVerificationUnits++;
                else if (u.status === "pending_review_verification") bm.pendingReviewVerificationUnits++;
                else if (u.status === "completed") bm.completedUnits++;
            });
        });

        const brandSummaries = Object.values(brandMap).map((b) => ({
            ...b,
            completionRate: b.totalUnits > 0 ? Math.round((b.completedUnits / b.totalUnits) * 100) : 0,
        })).sort((a, b) => b.totalOrders - a.totalOrders);

        return res.status(200).json({
            success: true,
            brandSummaries,
        });
    } catch (err) {
        next(err);
    }
};

const getExecutiveBrandDetails = async (req, res, next) => {
    try {
        const { brandUserId } = req.params;
        const teamCode = req.user.teamCode;

        const brandUser = await User.findById(brandUserId).select("-password").lean();
        const query = {
            $and: [
                teamCode
                    ? {
                          $or: [
                              { teamCode: getTeamCodeFilter(teamCode) },
                              { createdBy: req.user.id },
                              { routedToExecutiveId: req.user.id },
                              { "orderUnits.assignedExecutiveId": req.user.id },
                          ],
                      }
                    : {},
                {
                    $or: [
                        { brandUserId },
                        ...(brandUser?.brand ? [{ brand: brandUser.brand }] : []),
                        ...(brandUser?.name ? [{ brand: brandUser.name }] : []),
                    ],
                },
            ],
        };

        const orders = await Order.find(query)
            .populate("brandUserId", "name brand role")
            .populate("createdBy", "name")
            .populate("orderUnits.mediatorId", "name mediatorCode teamCode platformIds")
            .sort({ createdAt: -1 })
            .lean();

        // Enrich missing liveReviewUrl from unit.reviewerProfileUrl or mediator platformIds
        enrichUnitsReviewUrls(orders);
        const scopedOrders = scopeOrdersForExecutive(orders, req.user);

        return res.status(200).json({
            success: true,
            brand: brandUser || { name: "Brand", _id: brandUserId },
            orders: scopedOrders,
        });
    } catch (err) {
        next(err);
    }
};

// ==========================================
// MASTER ANALYTICS & BREAKDOWNS
// ==========================================
const getExecutiveMasterAnalytics = async (req, res, next) => {
    try {
        const teamCode = req.user.teamCode;
        const { startDate, endDate, createdDate, date, brandUserId, mediatorId, status } = req.query;

        const filter = teamCode
            ? {
                  $or: [
                      { teamCode: getTeamCodeFilter(teamCode) },
                      { createdBy: req.user.id },
                      { routedToExecutiveId: req.user.id },
                      { "orderUnits.assignedExecutiveId": req.user.id },
                  ],
              }
            : {};

        const singleDate = createdDate || date;
        if (singleDate) {
            const startOfDay = new Date(singleDate);
            startOfDay.setHours(0, 0, 0, 0);
            const endOfDay = new Date(singleDate);
            endOfDay.setHours(23, 59, 59, 999);
            filter.createdAt = {
                $gte: startOfDay,
                $lte: endOfDay,
            };
        } else if (startDate || endDate) {
            filter.createdAt = {};
            if (startDate) {
                const start = new Date(startDate);
                start.setHours(0, 0, 0, 0);
                filter.createdAt.$gte = start;
            }
            if (endDate) {
                const end = new Date(endDate);
                end.setHours(23, 59, 59, 999);
                filter.createdAt.$lte = end;
            }
        }

        if (brandUserId && brandUserId !== "all") {
            filter.brandUserId = brandUserId;
        }

        const orders = await Order.find(filter)
            .populate("brandUserId", "name brand role")
            .populate("createdBy", "name")
            .populate("orderUnits.mediatorId", "name mediatorCode teamCode platformIds")
            .sort({ createdAt: -1 })
            .lean();

        enrichUnitsReviewUrls(orders);

        let filteredOrders = scopeOrdersForExecutive(orders, req.user);
        if (mediatorId && mediatorId !== "all") {
            filteredOrders = filteredOrders.filter((ord) =>
                ord.orderUnits?.some((u) => u.mediatorId?._id?.toString() === mediatorId || u.mediatorId?.toString() === mediatorId)
            );
        }

        if (status && status !== "all") {
            filteredOrders = filteredOrders.filter((ord) => {
                const s = ord.summary || {};
                if (status === "completed") return s.completed > 0;
                if (status === "in_progress") return s.inProgress > 0;
                if (status === "pending_refund") return s.pendingRefund > 0;
                if (status === "pending_verification") return s.pendingVerification > 0;
                if (status === "pending_review_verification") return s.pendingReviewVerification > 0;
                if (status === "pending_payment") return s.pendingPayment > 0;
                if (status === "unassigned") return s.unassigned > 0;
                if (status === "assigned") return s.assigned > 0;
                return true;
            });
        }

        const txTeamQuery = teamCode
            ? {
                  $or: [
                      { teamCode: getTeamCodeFilter(teamCode) },
                      { sender: req.user.id },
                      { receiver: req.user.id },
                  ],
              }
            : {};
        const balanceTxs = await BalanceTransaction.find(txTeamQuery)
            .populate("sender", "name mediatorCode teamCode role")
            .populate("receiver", "name mediatorCode teamCode role")
            .sort({ createdAt: -1 })
            .lean();

        const mediatorTxMap = {};
        const ensureMedTxEntry = (mId) => {
            if (!mediatorTxMap[mId]) {
                mediatorTxMap[mId] = {
                    balanceSent: 0,
                    balanceReturned: 0,
                    events: [],
                };
            }
            return mediatorTxMap[mId];
        };

        balanceTxs.forEach((tx) => {
            const sId = (tx.sender?._id || tx.sender)?.toString();
            const rId = (tx.receiver?._id || tx.receiver)?.toString();
            if (tx.direction === "executive_to_mediator" && rId) {
                const entry = ensureMedTxEntry(rId);
                if (tx.status === "verified") entry.balanceSent += Number(tx.amount) || 0;
                entry.events.push({
                    id: tx._id?.toString(),
                    type: "balance_sent",
                    direction: "to_mediator",
                    label: tx.reason || "Direct Balance Sent",
                    amount: Number(tx.amount) || 0,
                    status: tx.status,
                    date: tx.verifiedAt || tx.createdAt,
                    note: tx.message || "",
                    screenshot: tx.paymentScreenshot || null,
                    counterparty: tx.sender?.name || "Executive",
                });
            }
            if (tx.direction === "mediator_to_executive" && sId) {
                const entry = ensureMedTxEntry(sId);
                if (tx.status === "verified") entry.balanceReturned += Number(tx.amount) || 0;
                entry.events.push({
                    id: tx._id?.toString(),
                    type: "balance_returned",
                    direction: "from_mediator",
                    label: tx.reason || "Balance Returned by Mediator",
                    amount: Number(tx.amount) || 0,
                    status: tx.status,
                    date: tx.verifiedAt || tx.createdAt,
                    note: tx.message || "",
                    screenshot: tx.paymentScreenshot || null,
                    counterparty: tx.receiver?.name || "Executive",
                });
            }
        });

        const brandStats = {};
        const mediatorStats = {};
        const dateStats = {};
        let totalUnits = 0;
        let totalCompleted = 0;
        let totalAssigned = 0;
        let totalInProgress = 0;
        let totalPendingRefund = 0;
        let totalPendingPayment = 0;
        let totalPendingVerification = 0;
        let totalPendingReviewVerification = 0;
        let totalUnassigned = 0;

        const initMediatorStat = (medId, medName, medCode) => ({
            id: medId,
            name: medName,
            mediatorCode: medCode,
            totalUnits: 0,
            completed: 0,
            inProgress: 0,
            pendingRefund: 0,
            pendingPayment: 0,
            pendingVerification: 0,
            pendingReviewVerification: 0,
            assigned: 0,
            unassigned: 0,
            amountTotal: 0,
            amountCompleted: 0,
            amountLeft: 0,
            totalAdvancePaid: 0,
            balanceSentToMediator: mediatorTxMap[medId]?.balanceSent || 0,
            totalPaidToMediator: mediatorTxMap[medId]?.balanceSent || 0,
            totalPaidForProduct: 0,
            refundReturnedVerified: 0,
            refundReturnPending: 0,
            balanceReturnedByMediator: mediatorTxMap[medId]?.balanceReturned || 0,
            totalRefundDeducted: mediatorTxMap[medId]?.balanceReturned || 0,
            actualCashLeft: 0,
            settledCommission: 0,
            paymentHistory: [...(mediatorTxMap[medId]?.events || [])],
            amountLeftByStep: {
                unassigned: 0,
                pendingPayment: 0,
                assigned: 0,
                inProgress: 0,
                pendingRefund: 0,
                pendingVerification: 0,
                pendingReviewVerification: 0,
            },
        });

        // Financial breakdown across every single pipeline step ("Amount Left" divided by step)
        const amountLeftByStep = {
            unassigned: 0,
            pendingPayment: 0,
            assigned: 0,
            inProgress: 0,
            pendingRefund: 0,
            pendingVerification: 0,
            pendingReviewVerification: 0,
        };
        let totalAmountValue = 0;
        let totalCompletedValue = 0;

        filteredOrders.forEach((ord) => {
            const bKey = (ord.brandUserId?._id || ord.brand || "Unknown").toString();
            if (!brandStats[bKey]) {
                brandStats[bKey] = {
                    id: ord.brandUserId?._id || null,
                    name: ord.brand || ord.brandUserId?.brand || ord.brandUserId?.name || "Unknown Brand",
                    totalOrders: 0,
                    totalUnits: 0,
                    completed: 0,
                    assigned: 0,
                    inProgress: 0,
                    pendingRefund: 0,
                    pendingPayment: 0,
                    pendingVerification: 0,
                    pendingReviewVerification: 0,
                    unassigned: 0,
                    amountTotal: 0,
                    amountCompleted: 0,
                    amountLeft: 0,
                    amountLeftByStep: {
                        unassigned: 0,
                        pendingPayment: 0,
                        assigned: 0,
                        inProgress: 0,
                        pendingRefund: 0,
                        pendingVerification: 0,
                        pendingReviewVerification: 0,
                    },
                };
            }
            brandStats[bKey].totalOrders++;

            const d = new Date(ord.createdAt);
            const dateKey = !isNaN(d.getTime()) ? d.toISOString().split("T")[0] : "Unknown";
            const formattedDate = !isNaN(d.getTime())
                ? d.toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" })
                : "Unknown Date";

            if (!dateStats[dateKey]) {
                dateStats[dateKey] = {
                    date: dateKey,
                    formattedDate,
                    totalOrders: 0,
                    totalUnits: 0,
                    completed: 0,
                    assigned: 0,
                    inProgress: 0,
                    pendingRefund: 0,
                    pendingPayment: 0,
                    pendingVerification: 0,
                    pendingReviewVerification: 0,
                    pending: 0,
                    unassigned: 0,
                };
            }
            dateStats[dateKey].totalOrders++;

            const units = ord.orderUnits || [];
            const ordMediatorSet = new Set();
            let ordPaidForProduct = 0;
            let ordAmountLeft = 0;
            const inclusiveOrdPrice = resolveInclusiveUnitPrice(ord);

            units.forEach((u) => {
                totalUnits++;
                brandStats[bKey].totalUnits++;
                dateStats[dateKey].totalUnits++;

                const medId = u.mediatorId?._id ? u.mediatorId._id.toString() : (u.mediatorId ? u.mediatorId.toString() : "Unassigned");
                const refundMedId = u.refundedByMediatorId?._id ? u.refundedByMediatorId._id.toString() : (u.refundedByMediatorId ? u.refundedByMediatorId.toString() : null);
                const medName = u.mediatorId?.name || (medId === "Unassigned" ? "Unassigned" : "Mediator");
                const medCode = u.mediatorId?.mediatorCode || "";
                if (medId !== "Unassigned") ordMediatorSet.add(medCode ? `${medName} (${medCode})` : medName);

                const effectiveOrdPrice = inclusiveOrdPrice || parseFloat(ord.price) || 0;
                const unitPrice = parseFloat(u.purchasePrice !== undefined && u.purchasePrice !== null ? u.purchasePrice : (u.totalPurchasedAmount !== undefined && u.totalPurchasedAmount !== null ? u.totalPurchasedAmount : effectiveOrdPrice)) || 0;
                const advanceVal = effectiveOrdPrice || unitPrice;

                totalAmountValue += unitPrice;
                brandStats[bKey].amountTotal += unitPrice;

                if (!mediatorStats[medId]) {
                    mediatorStats[medId] = initMediatorStat(medId, medName, medCode);
                }
                mediatorStats[medId].totalUnits++;
                mediatorStats[medId].amountTotal += unitPrice;

                // Track cash advanced to mediator for this unit
                const hadAdvance =
                    medId !== "Unassigned" &&
                    (Boolean(u.paymentScreenshot) || ["assigned", "in_progress", "pending_refund", "pending_verification", "pending_review_verification", "completed", "pending_payment"].includes(u.status));
                if (hadAdvance) {
                    mediatorStats[medId].totalAdvancePaid += advanceVal;
                    mediatorStats[medId].totalPaidToMediator += advanceVal;
                    mediatorStats[medId].paymentHistory.push({
                        id: `${ord._id}-${u._id}-adv`,
                        type: "order_advance",
                        direction: "to_mediator",
                        label: `Advance Sent • ${ord.productName}`,
                        amount: advanceVal,
                        status: "verified",
                        date: u.paymentSentAt || u.assignedAt || ord.createdAt,
                        note: u.paymentMessage || `Order ${u.orderId || ord.brand}`,
                        screenshot: u.paymentScreenshot || null,
                        counterparty: medName,
                    });
                }

                // Track actual money paid for purchased products (placed units)
                if (["in_progress", "pending_refund", "pending_verification", "pending_review_verification", "completed"].includes(u.status)) {
                    ordPaidForProduct += unitPrice;
                    if (medId !== "Unassigned") {
                        mediatorStats[medId].totalPaidForProduct += unitPrice;
                    }
                }

                // Attribute verified return-refunds to refunding mediator cleanly
                if (refundMedId && u.mediatorPaymentStatus === "verified") {
                    if (!mediatorStats[refundMedId]) {
                        mediatorStats[refundMedId] = initMediatorStat(refundMedId, "Mediator", "");
                    }
                    const refVal = Number(u.actualRefundAmount ?? advanceVal) || 0;
                    mediatorStats[refundMedId].refundReturnedVerified += refVal;
                    mediatorStats[refundMedId].totalRefundDeducted += refVal;
                    mediatorStats[refundMedId].totalAdvancePaid += advanceVal;
                    mediatorStats[refundMedId].totalPaidToMediator += advanceVal;
                    mediatorStats[refundMedId].paymentHistory.push({
                        id: `${ord._id}-${u._id}-refv`,
                        type: "refund_return",
                        direction: "from_mediator",
                        label: `Verified Refund Return • ${ord.productName}`,
                        amount: refVal,
                        status: "verified",
                        date: u.mediatorPaymentSentAt || u.rejectedAt || ord.updatedAt,
                        note: u.mediatorMessage || u.returnReason || "",
                        screenshot: u.mediatorPaymentScreenshot || null,
                        counterparty: ord.executiveName || "Executive",
                    });
                } else if (u.status === "pending_payment" && medId !== "Unassigned") {
                    const pendingRefVal = Number(u.actualRefundAmount ?? advanceVal) || 0;
                    mediatorStats[medId].refundReturnPending += pendingRefVal;
                    mediatorStats[medId].totalRefundDeducted += pendingRefVal;
                    if (u.mediatorPaymentScreenshot || u.mediatorPaymentSentAt) {
                        mediatorStats[medId].paymentHistory.push({
                            id: `${ord._id}-${u._id}-refp`,
                            type: "refund_return",
                            direction: "from_mediator",
                            label: `Pending Refund Return • ${ord.productName}`,
                            amount: pendingRefVal,
                            status: "pending",
                            date: u.mediatorPaymentSentAt || u.rejectedAt || ord.updatedAt,
                            note: u.mediatorMessage || u.returnReason || "",
                            screenshot: u.mediatorPaymentScreenshot || null,
                            counterparty: ord.executiveName || "Executive",
                        });
                    }
                }

                if (u.status !== "completed") {
                    ordAmountLeft += unitPrice;
                }

                if (u.status === "completed") {
                    totalCompleted++;
                    totalCompletedValue += unitPrice;
                    brandStats[bKey].completed++;
                    brandStats[bKey].amountCompleted += unitPrice;
                    mediatorStats[medId].completed++;
                    mediatorStats[medId].amountCompleted += unitPrice;
                    if (u.settlementStatus === "settled") {
                        const payoutAmt = Number(u.settlementAmount) || 0;
                        mediatorStats[medId].settledCommission += payoutAmt;
                        mediatorStats[medId].paymentHistory.push({
                            id: `${ord._id}-${u._id}-settle`,
                            type: "commission_payout",
                            direction: "commission",
                            label: `Commission Payout • ${u.orderId || ord.productName}`,
                            amount: payoutAmt,
                            status: "verified",
                            date: u.settledAt || u.completedAt || ord.updatedAt,
                            note: u.settlementMessage || u.settlementBatchId || "",
                            screenshot: u.settlementScreenshot || null,
                            counterparty: medName,
                        });
                    }
                    dateStats[dateKey].completed++;
                } else if (u.status === "in_progress") {
                    totalInProgress++;
                    brandStats[bKey].inProgress++;
                    brandStats[bKey].amountLeft += unitPrice;
                    brandStats[bKey].amountLeftByStep.inProgress += unitPrice;
                    mediatorStats[medId].inProgress++;
                    mediatorStats[medId].amountLeft += unitPrice;
                    mediatorStats[medId].amountLeftByStep.inProgress += unitPrice;
                    amountLeftByStep.inProgress += unitPrice;
                    dateStats[dateKey].inProgress++;
                } else if (u.status === "pending_refund") {
                    totalPendingRefund++;
                    brandStats[bKey].pendingRefund++;
                    brandStats[bKey].amountLeft += unitPrice;
                    brandStats[bKey].amountLeftByStep.pendingRefund += unitPrice;
                    mediatorStats[medId].pendingRefund++;
                    mediatorStats[medId].amountLeft += unitPrice;
                    mediatorStats[medId].amountLeftByStep.pendingRefund += unitPrice;
                    amountLeftByStep.pendingRefund += unitPrice;
                    dateStats[dateKey].pendingRefund++;
                } else if (u.status === "pending_payment") {
                    totalPendingPayment++;
                    brandStats[bKey].pendingPayment++;
                    brandStats[bKey].amountLeft += unitPrice;
                    brandStats[bKey].amountLeftByStep.pendingPayment += unitPrice;
                    mediatorStats[medId].pendingPayment++;
                    mediatorStats[medId].amountLeft += unitPrice;
                    mediatorStats[medId].amountLeftByStep.pendingPayment += unitPrice;
                    amountLeftByStep.pendingPayment += unitPrice;
                    dateStats[dateKey].pendingPayment++;
                } else if (u.status === "pending_verification") {
                    totalPendingVerification++;
                    brandStats[bKey].pendingVerification = (brandStats[bKey].pendingVerification || 0) + 1;
                    brandStats[bKey].amountLeft += unitPrice;
                    brandStats[bKey].amountLeftByStep.pendingVerification += unitPrice;
                    mediatorStats[medId].pendingVerification = (mediatorStats[medId].pendingVerification || 0) + 1;
                    mediatorStats[medId].amountLeft += unitPrice;
                    mediatorStats[medId].amountLeftByStep.pendingVerification += unitPrice;
                    amountLeftByStep.pendingVerification += unitPrice;
                    dateStats[dateKey].pendingVerification = (dateStats[dateKey].pendingVerification || 0) + 1;
                } else if (u.status === "pending_review_verification") {
                    totalPendingReviewVerification++;
                    brandStats[bKey].pendingReviewVerification = (brandStats[bKey].pendingReviewVerification || 0) + 1;
                    brandStats[bKey].amountLeft += unitPrice;
                    brandStats[bKey].amountLeftByStep.pendingReviewVerification += unitPrice;
                    mediatorStats[medId].pendingReviewVerification = (mediatorStats[medId].pendingReviewVerification || 0) + 1;
                    mediatorStats[medId].amountLeft += unitPrice;
                    mediatorStats[medId].amountLeftByStep.pendingReviewVerification += unitPrice;
                    amountLeftByStep.pendingReviewVerification += unitPrice;
                    dateStats[dateKey].pendingReviewVerification = (dateStats[dateKey].pendingReviewVerification || 0) + 1;
                } else if (u.status === "assigned") {
                    totalAssigned++;
                    brandStats[bKey].assigned++;
                    brandStats[bKey].amountLeft += unitPrice;
                    brandStats[bKey].amountLeftByStep.assigned += unitPrice;
                    mediatorStats[medId].assigned = (mediatorStats[medId].assigned || 0) + 1;
                    mediatorStats[medId].amountLeft += unitPrice;
                    mediatorStats[medId].amountLeftByStep.assigned += unitPrice;
                    amountLeftByStep.assigned += unitPrice;
                    dateStats[dateKey].assigned++;
                } else if (u.status === "unassigned") {
                    totalUnassigned++;
                    brandStats[bKey].unassigned++;
                    brandStats[bKey].amountLeft += unitPrice;
                    brandStats[bKey].amountLeftByStep.unassigned += unitPrice;
                    mediatorStats[medId].unassigned++;
                    mediatorStats[medId].amountLeft += unitPrice;
                    mediatorStats[medId].amountLeftByStep.unassigned += unitPrice;
                    amountLeftByStep.unassigned += unitPrice;
                    dateStats[dateKey].unassigned++;
                }
            });

            ord.mediatorsSummary = Array.from(ordMediatorSet);
            ord.amountPaidForProduct = Math.round(ordPaidForProduct);
            ord.amountLeft = Math.round(ordAmountLeft);
            ord.inclusiveUnitPrice = inclusiveOrdPrice;
        });

        const totalAmountLeft = Math.round(
            amountLeftByStep.unassigned +
            amountLeftByStep.pendingPayment +
            amountLeftByStep.assigned +
            amountLeftByStep.inProgress +
            amountLeftByStep.pendingRefund +
            amountLeftByStep.pendingVerification +
            amountLeftByStep.pendingReviewVerification
        );

        Object.keys(amountLeftByStep).forEach((k) => {
            amountLeftByStep[k] = Math.round(amountLeftByStep[k] || 0);
        });

        const brandBreakdown = Object.values(brandStats);
        brandBreakdown.forEach((b) => {
            b.notDone = Math.max(0, (b.totalUnits || 0) - (b.completed || 0));
            b.completionRate = b.totalUnits > 0 ? Math.round((b.completed / b.totalUnits) * 100) : 0;
            b.amountLeft = Math.round(b.amountLeft || 0);
            b.amountTotal = Math.round(b.amountTotal || 0);
            b.amountCompleted = Math.round(b.amountCompleted || 0);
            Object.keys(b.amountLeftByStep).forEach((k) => {
                b.amountLeftByStep[k] = Math.round(b.amountLeftByStep[k] || 0);
            });
        });

        const mediatorBreakdown = Object.values(mediatorStats);
        let grandTotalPaidToMediators = 0;
        let grandTotalPaidForProduct = 0;
        let grandTotalRefundDeducted = 0;
        let grandActualCashLeft = 0;

        mediatorBreakdown.forEach((m) => {
            m.notDone = Math.max(0, (m.totalUnits || 0) - (m.completed || 0));
            m.completionRate = m.totalUnits > 0 ? Math.round((m.completed / m.totalUnits) * 100) : 0;
            m.amountLeft = Math.round(m.amountLeft || 0);
            m.amountTotal = Math.round(m.amountTotal || 0);
            m.amountCompleted = Math.round(m.amountCompleted || 0);
            m.totalAdvancePaid = Math.round(m.totalAdvancePaid || 0);
            m.balanceSentToMediator = Math.round(m.balanceSentToMediator || 0);
            m.totalPaidToMediator = Math.round(m.totalPaidToMediator || 0);
            m.totalPaidForProduct = Math.round(m.totalPaidForProduct || 0);
            m.refundReturnedVerified = Math.round(m.refundReturnedVerified || 0);
            m.refundReturnPending = Math.round(m.refundReturnPending || 0);
            m.balanceReturnedByMediator = Math.round(m.balanceReturnedByMediator || 0);
            m.totalRefundDeducted = Math.round(m.totalRefundDeducted || 0);
            m.settledCommission = Math.round(m.settledCommission || 0);
            // Reconciled actual cash remaining with mediator = Cash Paid to Mediator - Product Purchased - Refund/Returns
            m.actualCashLeft = Math.round(m.totalPaidToMediator - m.totalPaidForProduct - m.totalRefundDeducted);
            m.paymentHistory = (m.paymentHistory || []).sort((a, b) => new Date(b.date || 0) - new Date(a.date || 0));

            if (m.id !== "Unassigned") {
                grandTotalPaidToMediators += m.totalPaidToMediator;
                grandTotalPaidForProduct += m.totalPaidForProduct;
                grandTotalRefundDeducted += m.totalRefundDeducted;
                grandActualCashLeft += m.actualCashLeft;
            }
            Object.keys(m.amountLeftByStep).forEach((k) => {
                m.amountLeftByStep[k] = Math.round(m.amountLeftByStep[k] || 0);
            });
        });

        const dateBreakdown = Object.values(dateStats).sort((a, b) => b.date.localeCompare(a.date));
        dateBreakdown.forEach((item) => {
            item.notDone = Math.max(0, (item.totalUnits || 0) - (item.completed || 0));
            item.pending = (item.pendingRefund || 0) + (item.pendingPayment || 0) + (item.pendingVerification || 0) + (item.pendingReviewVerification || 0);
            item.completionRate = item.totalUnits > 0 ? Math.round((item.completed / item.totalUnits) * 100) : 0;
        });

        return res.status(200).json({
            success: true,
            totals: {
                totalOrders: filteredOrders.length,
                totalUnits,
                totalCompleted,
                totalNotDone: Math.max(0, totalUnits - totalCompleted),
                totalAssigned,
                totalInProgress,
                totalPendingRefund,
                totalPendingPayment,
                totalPendingVerification,
                totalPendingReviewVerification,
                totalUnassigned,
                completionRate: totalUnits > 0 ? Math.round((totalCompleted / totalUnits) * 100) : 0,
                totalAmountValue: Math.round(totalAmountValue),
                totalCompletedValue: Math.round(totalCompletedValue),
                totalAmountLeft,
                grandTotalPaidToMediators: Math.round(grandTotalPaidToMediators),
                grandTotalPaidForProduct: Math.round(grandTotalPaidForProduct),
                grandTotalRefundDeducted: Math.round(grandTotalRefundDeducted),
                grandActualCashLeft: Math.round(grandActualCashLeft),
                amountLeftByStep,
            },
            brandBreakdown,
            mediatorBreakdown,
            dateBreakdown,
            orders: filteredOrders,
        });
    } catch (err) {
        next(err);
    }
};

// ==========================================
// GET ALL MEDIATORS' EARNINGS & CASHFLOW LEDGER (FOR EXECUTIVE)
// ==========================================
const getExecutiveMediatorEarnings = async (req, res, next) => {
    try {
        const teamCode = (req.user?.role === "admin" || req.user?.isSuperAdmin) ? null : req.user.teamCode;

        // Find all mediators for this team
        const medQuery = { role: "mediator" };
        if (teamCode) medQuery.teamCode = getTeamCodeFilter(teamCode);

        const mediators = await User.find(medQuery)
            .select("name mediatorCode teamCode email phone role commissionPerOrder createdAt")
            .sort({ name: 1 })
            .lean();

        // Find all orders for this team
        const orderQuery = teamCode ? { teamCode: getTeamCodeFilter(teamCode) } : {};
        const orders = await Order.find(orderQuery)
            .populate("brandUserId", "name brand role")
            .populate("orderUnits.mediatorId", "name mediatorCode teamCode commissionPerOrder")
            .populate("orderUnits.settledBy", "name")
            .sort({ createdAt: -1 })
            .lean();

        // Find all balance transactions for this team
        const txQuery = teamCode ? { teamCode: getTeamCodeFilter(teamCode) } : {};
        const transactions = await BalanceTransaction.find(txQuery)
            .populate("sender", "name mediatorCode role")
            .populate("receiver", "name mediatorCode role")
            .sort({ createdAt: -1 })
            .lean();

        // Aggregate per mediator
        const mediatorDataMap = {};
        mediators.forEach((m) => {
            const mId = m._id.toString();
            const rate = m.commissionPerOrder !== undefined && m.commissionPerOrder !== null ? Number(m.commissionPerOrder) : 30;
            mediatorDataMap[mId] = {
                mediator: { ...m, commissionPerOrder: rate },
                commissionPerOrder: rate,
                totalUnitsAssigned: 0,
                assignedPendingAcceptUnits: 0,
                assignedPendingAcceptValue: 0,
                inProgressUnits: 0,
                inProgressValue: 0,
                pendingRefundUnits: 0,
                pendingRefundValue: 0,
                pendingVerificationUnits: 0,
                pendingVerificationValue: 0,
                pendingReviewVerificationUnits: 0,
                pendingReviewVerificationValue: 0,
                completedUnits: 0,
                completedValue: 0,
                cancelledReturnedUnits: 0,
                cancelledReturnedValue: 0,
                refundReturnedVerifiedUnits: 0,
                refundReturnedVerifiedValue: 0,
                refundReturnPendingUnits: 0,
                refundReturnPendingValue: 0,
                settledUnits: 0,
                pendingConfirmationUnits: 0,
                unsettledUnits: 0,
                activeUnits: 0,
                activeCapital: 0,
                placedOrdersCount: 0,
                placedOrdersValue: 0,
                totalAdvanceSentForOrders: 0,
                totalOrderValue: 0,
                totalSettledPayout: 0,
                totalPendingConfirmationPayout: 0,
                estimatedUnsettledPayout: 0,
                totalCommissionEarned: 0,
                totalBalanceSentToMediator: 0,
                totalBalanceReceivedFromMediator: 0,
                netRemainingBalance: 0,
                pendingBalanceCount: 0,
                completedUnitsList: [],
                recentTransactions: [],
                paymentHistory: [],
            };
        });

        // Loop orders and units
        orders.forEach((order) => {
            const basePrice = parseFloat(order.price) || 0;
            (order.orderUnits || []).forEach((unit) => {
                const uMedId = (unit.mediatorId?._id || unit.mediatorId)?.toString();
                const uRefundMedId = (unit.refundedByMediatorId?._id || unit.refundedByMediatorId)?.toString();
                const targetMedId = (uMedId && mediatorDataMap[uMedId]) ? uMedId : ((uRefundMedId && mediatorDataMap[uRefundMedId]) ? uRefundMedId : null);

                if (targetMedId && mediatorDataMap[targetMedId]) {
                    const data = mediatorDataMap[targetMedId];
                    const defaultRate = data.commissionPerOrder;
                    const actualPrice = parseFloat(
                        unit.purchasePrice !== undefined && unit.purchasePrice !== null
                            ? unit.purchasePrice
                            : (unit.totalPurchasedAmount !== undefined && unit.totalPurchasedAmount !== null ? unit.totalPurchasedAmount : basePrice)
                    ) || basePrice;

                    data.totalUnitsAssigned++;
                    data.totalOrderValue += actualPrice;

                    const hadAdvancePayment =
                        Boolean(unit.paymentScreenshot) ||
                        ["assigned", "in_progress", "pending_refund", "pending_verification", "pending_review_verification", "completed", "pending_payment"].includes(unit.status);

                    if (hadAdvancePayment) {
                        data.totalAdvanceSentForOrders += basePrice;
                        data.paymentHistory.push({
                            id: `${order._id}-${unit._id}-adv`,
                            type: "order_advance",
                            direction: "to_mediator",
                            label: `Order Advance Sent • ${order.productName}`,
                            amount: basePrice,
                            status: "verified",
                            date: unit.paymentSentAt || unit.assignedAt || order.createdAt,
                            note: unit.paymentMessage || `Order ${unit.orderId || order.brand}`,
                            screenshot: unit.paymentScreenshot || null,
                            counterparty: data.mediator.name,
                        });
                    }

                    const isCancelledOrReturned =
                        unit.status === "pending_payment" ||
                        uRefundMedId === targetMedId ||
                        Boolean(unit.returnReason) ||
                        (Boolean(unit.rejectedAt) && unit.status !== "completed" && unit.status !== "pending_review_verification" && unit.status !== "pending_verification" && unit.status !== "pending_refund" && unit.status !== "in_progress");

                    if (isCancelledOrReturned && unit.status !== "completed") {
                        const refVal = Number(unit.actualRefundAmount ?? basePrice) || 0;
                        data.cancelledReturnedUnits++;
                        data.cancelledReturnedValue += refVal;
                        if (unit.mediatorPaymentStatus === "verified") {
                            data.refundReturnedVerifiedUnits++;
                            data.refundReturnedVerifiedValue += refVal;
                            data.paymentHistory.push({
                                id: `${order._id}-${unit._id}-refv`,
                                type: "refund_return",
                                direction: "from_mediator",
                                label: `Verified Refund Return • ${order.productName}`,
                                amount: refVal,
                                status: "verified",
                                date: unit.mediatorPaymentSentAt || unit.rejectedAt || order.updatedAt,
                                note: unit.mediatorMessage || unit.returnReason || "",
                                screenshot: unit.mediatorPaymentScreenshot || null,
                                counterparty: order.executiveName || "Executive",
                            });
                        } else if (unit.status === "pending_payment") {
                            data.refundReturnPendingUnits++;
                            data.refundReturnPendingValue += refVal;
                            if (unit.mediatorPaymentScreenshot || unit.mediatorPaymentSentAt) {
                                data.paymentHistory.push({
                                    id: `${order._id}-${unit._id}-refp`,
                                    type: "refund_return",
                                    direction: "from_mediator",
                                    label: `Pending Refund Return • ${order.productName}`,
                                    amount: refVal,
                                    status: "pending",
                                    date: unit.mediatorPaymentSentAt || unit.rejectedAt || order.updatedAt,
                                    note: unit.mediatorMessage || unit.returnReason || "",
                                    screenshot: unit.mediatorPaymentScreenshot || null,
                                    counterparty: order.executiveName || "Executive",
                                });
                            }
                        }
                    } else if (unit.status === "assigned") {
                        data.assignedPendingAcceptUnits++;
                        data.assignedPendingAcceptValue += actualPrice;
                    } else if (unit.status === "in_progress") {
                        data.activeUnits++;
                        data.activeCapital += actualPrice;
                        data.inProgressUnits++;
                        data.inProgressValue += actualPrice;
                        data.placedOrdersCount++;
                        data.placedOrdersValue += actualPrice;
                    } else if (unit.status === "pending_refund") {
                        data.activeUnits++;
                        data.activeCapital += actualPrice;
                        data.pendingRefundUnits++;
                        data.pendingRefundValue += actualPrice;
                        data.placedOrdersCount++;
                        data.placedOrdersValue += actualPrice;
                    } else if (unit.status === "pending_verification") {
                        data.activeUnits++;
                        data.activeCapital += actualPrice;
                        data.pendingVerificationUnits++;
                        data.pendingVerificationValue += actualPrice;
                        data.placedOrdersCount++;
                        data.placedOrdersValue += actualPrice;
                    } else if (unit.status === "pending_review_verification") {
                        data.activeUnits++;
                        data.activeCapital += actualPrice;
                        data.pendingReviewVerificationUnits++;
                        data.pendingReviewVerificationValue += actualPrice;
                        data.placedOrdersCount++;
                        data.placedOrdersValue += actualPrice;
                    } else if (unit.status === "completed") {
                        data.completedUnits++;
                        data.completedValue += actualPrice;
                        data.placedOrdersCount++;
                        data.placedOrdersValue += actualPrice;

                        const unitRate = unit.settlementStatus === "settled" || unit.settlementStatus === "pending_confirmation"
                            ? parseFloat(unit.settlementAmount || defaultRate)
                            : defaultRate;

                        const item = {
                            _id: unit._id,
                            orderDocId: order._id,
                            productName: order.productName,
                            brand: order.brand,
                            orderPlatform: order.orderPlatform,
                            price: actualPrice,
                            orderId: unit.orderId || "N/A",
                            reviewerName: unit.reviewerName || "N/A",
                            settlementStatus: unit.settlementStatus || "unsettled",
                            settlementAmount: unitRate,
                            settlementScreenshot: unit.settlementScreenshot || null,
                            settlementMessage: unit.settlementMessage || null,
                            settlementBatchId: unit.settlementBatchId || null,
                            settledAt: unit.settledAt || null,
                            completedAt: unit.completedAt || order.updatedAt,
                        };
                        data.completedUnitsList.push(item);

                        if (unit.settlementStatus === "settled") {
                            data.settledUnits++;
                            const settledAmt = parseFloat(unit.settlementAmount || 0);
                            data.totalSettledPayout += settledAmt;
                            data.paymentHistory.push({
                                id: `${order._id}-${unit._id}-settle`,
                                type: "commission_payout",
                                direction: "commission",
                                label: `Commission Paid • ${unit.orderId || order.productName}`,
                                amount: settledAmt,
                                status: "verified",
                                date: unit.settledAt || unit.completedAt || order.updatedAt,
                                note: unit.settlementMessage || unit.settlementBatchId || "",
                                screenshot: unit.settlementScreenshot || null,
                                counterparty: data.mediator.name,
                            });
                        } else if (unit.settlementStatus === "pending_confirmation") {
                            data.pendingConfirmationUnits++;
                            const pendAmt = parseFloat(unit.settlementAmount || 0);
                            data.totalPendingConfirmationPayout += pendAmt;
                            data.paymentHistory.push({
                                id: `${order._id}-${unit._id}-settlep`,
                                type: "commission_payout",
                                direction: "commission",
                                label: `Commission Payout Sent (Awaiting Confirm) • ${unit.orderId || order.productName}`,
                                amount: pendAmt,
                                status: "pending",
                                date: unit.settledAt || unit.completedAt || order.updatedAt,
                                note: unit.settlementMessage || unit.settlementBatchId || "",
                                screenshot: unit.settlementScreenshot || null,
                                counterparty: data.mediator.name,
                            });
                        } else {
                            data.unsettledUnits++;
                            data.estimatedUnsettledPayout += defaultRate;
                        }
                    }
                }
            });
        });

        // Loop balance transactions
        transactions.forEach((tx) => {
            const senderId = (tx.sender?._id || tx.sender)?.toString();
            const receiverId = (tx.receiver?._id || tx.receiver)?.toString();

            // Executive sent to mediator
            if (mediatorDataMap[receiverId]) {
                mediatorDataMap[receiverId].recentTransactions.push(tx);
                mediatorDataMap[receiverId].paymentHistory.push({
                    id: tx._id?.toString(),
                    type: "balance_sent",
                    direction: "to_mediator",
                    label: tx.reason || "Direct Balance Transfer",
                    amount: Number(tx.amount) || 0,
                    status: tx.status,
                    date: tx.verifiedAt || tx.createdAt,
                    note: tx.message || "",
                    screenshot: tx.paymentScreenshot || null,
                    counterparty: tx.sender?.name || "Executive",
                });
                if (tx.status === "verified") {
                    mediatorDataMap[receiverId].totalBalanceSentToMediator += tx.amount;
                } else if (tx.status === "pending") {
                    mediatorDataMap[receiverId].pendingBalanceCount++;
                }
            }
            // Mediator sent to executive
            if (mediatorDataMap[senderId]) {
                mediatorDataMap[senderId].recentTransactions.push(tx);
                mediatorDataMap[senderId].paymentHistory.push({
                    id: tx._id?.toString(),
                    type: "balance_returned",
                    direction: "from_mediator",
                    label: tx.reason || "Balance Returned by Mediator",
                    amount: Number(tx.amount) || 0,
                    status: tx.status,
                    date: tx.verifiedAt || tx.createdAt,
                    note: tx.message || "",
                    screenshot: tx.paymentScreenshot || null,
                    counterparty: tx.receiver?.name || "Executive",
                });
                if (tx.status === "verified") {
                    mediatorDataMap[senderId].totalBalanceReceivedFromMediator += tx.amount;
                } else if (tx.status === "pending") {
                    mediatorDataMap[senderId].pendingBalanceCount++;
                }
            }
        });

        // Finalize calculations per mediator & team totals
        let teamTotalCompletedUnits = 0;
        let teamTotalSettledPayouts = 0;
        let teamTotalPendingPayouts = 0;
        let teamTotalNetRemainingBalance = 0;
        let teamTotalActiveCapital = 0;
        let teamTotalCapitalSent = 0;
        let teamTotalCapitalPlaced = 0;
        let teamTotalCapitalReturned = 0;
        let teamTotalCapitalHeldByMediators = 0;

        const mediatorList = Object.values(mediatorDataMap).map((item) => {
            item.netRemainingBalance = Number(
                (item.totalBalanceSentToMediator - item.totalBalanceReceivedFromMediator).toFixed(2)
            );
            item.totalPendingPayout = Number(
                (item.totalPendingConfirmationPayout + item.estimatedUnsettledPayout).toFixed(2)
            );
            item.totalCommissionEarned = Number(
                (item.totalSettledPayout + item.totalPendingPayout).toFixed(2)
            );
            item.totalSettledPayout = Number(item.totalSettledPayout.toFixed(2));
            item.activeCapital = Number(item.activeCapital.toFixed(2));

            // Full Principal Cashflow Accounting:
            // Money given by Exec = (Order advances paid + Verified Extra Balance Sent)
            // Money accounted for = (Placed/Executed Orders + Verified Order Refunds + Verified Balance Returned)
            // Positive netCapitalWithMediator => Mediator owes/holds remaining capital to return or place
            const totalCashInFromExecutive = item.totalAdvanceSentForOrders + item.totalBalanceSentToMediator;
            const totalCashReturnedToExecutive = item.refundReturnedVerifiedValue + item.totalBalanceReceivedFromMediator;
            const netCapitalRemaining = Number(
                (totalCashInFromExecutive - item.placedOrdersValue - totalCashReturnedToExecutive).toFixed(2)
            );

            item.cashflow = {
                totalCashInFromExecutive: Number(totalCashInFromExecutive.toFixed(2)),
                totalAdvanceSentForOrders: Number(item.totalAdvanceSentForOrders.toFixed(2)),
                extraBalanceSentByExec: Number(item.totalBalanceSentToMediator.toFixed(2)),
                placedOrdersValue: Number(item.placedOrdersValue.toFixed(2)),
                assignedPendingAcceptValue: Number(item.assignedPendingAcceptValue.toFixed(2)),
                cancelledReturnedValue: Number(item.cancelledReturnedValue.toFixed(2)),
                refundReturnedVerifiedValue: Number(item.refundReturnedVerifiedValue.toFixed(2)),
                refundReturnPendingValue: Number(item.refundReturnPendingValue.toFixed(2)),
                extraBalanceReturnedByMed: Number(item.totalBalanceReceivedFromMediator.toFixed(2)),
                totalCashReturnedToExecutive: Number(totalCashReturnedToExecutive.toFixed(2)),
                netCapitalRemaining,
            };

            item.recentTransactions = item.recentTransactions.slice(0, 15);
            item.paymentHistory = item.paymentHistory.sort((a, b) => new Date(b.date || 0) - new Date(a.date || 0));

            teamTotalCompletedUnits += item.completedUnits;
            teamTotalSettledPayouts += item.totalSettledPayout;
            teamTotalPendingPayouts += item.totalPendingPayout;
            teamTotalNetRemainingBalance += item.netRemainingBalance;
            teamTotalActiveCapital += item.activeCapital;
            teamTotalCapitalSent += totalCashInFromExecutive;
            teamTotalCapitalPlaced += item.placedOrdersValue;
            teamTotalCapitalReturned += totalCashReturnedToExecutive;
            teamTotalCapitalHeldByMediators += netCapitalRemaining;

            return item;
        });

        return res.status(200).json({
            success: true,
            teamSummary: {
                totalMediators: mediators.length,
                totalCompletedUnits: teamTotalCompletedUnits,
                totalSettledPayouts: Number(teamTotalSettledPayouts.toFixed(2)),
                totalPendingPayouts: Number(teamTotalPendingPayouts.toFixed(2)),
                totalNetRemainingBalance: Number(teamTotalNetRemainingBalance.toFixed(2)),
                totalActiveCapital: Number(teamTotalActiveCapital.toFixed(2)),
                totalCapitalSent: Number(teamTotalCapitalSent.toFixed(2)),
                totalCapitalPlaced: Number(teamTotalCapitalPlaced.toFixed(2)),
                totalCapitalReturned: Number(teamTotalCapitalReturned.toFixed(2)),
                totalCapitalHeldByMediators: Number(teamTotalCapitalHeldByMediators.toFixed(2)),
            },
            mediators: mediatorList,
        });
    } catch (err) {
        next(err);
    }
};

// ==========================================
// UPDATE MEDIATOR COMMISSION RATE PER ORDER (EXECUTIVE / ADMIN ONLY, DEFAULT ₹30)
// ==========================================
const updateMediatorCommissionRate = async (req, res, next) => {
    try {
        const { mediatorId } = req.params;
        const { commissionPerOrder } = req.body;

        const parsedRate = Number(commissionPerOrder);
        if (isNaN(parsedRate) || parsedRate < 0) {
            return res.status(400).json({
                success: false,
                message: "Commission per order must be a valid non-negative number",
            });
        }

        const mediator = await User.findOne({ _id: mediatorId, role: "mediator" });
        if (!mediator) {
            return res.status(404).json({
                success: false,
                message: "Mediator account not found",
            });
        }

        mediator.commissionPerOrder = parsedRate;
        await mediator.save();

        return res.status(200).json({
            success: true,
            message: `Updated ${mediator.name}'s commission rate to ₹${parsedRate} per order`,
            mediator: {
                _id: mediator._id,
                name: mediator.name,
                mediatorCode: mediator.mediatorCode,
                commissionPerOrder: mediator.commissionPerOrder,
            },
        });
    } catch (err) {
        next(err);
    }
};

// ==========================================
// DELETE ORDER BATCH (EXECUTIVE / ADMIN)
// ==========================================
const deleteOrderBatch = async (req, res, next) => {
    try {
        const orderId = req.params.orderId || req.params.id;

        if (!orderId) {
            return res.status(400).json({
                success: false,
                message: "Order ID is required",
            });
        }

        const order = await Order.findById(orderId);
        if (!order) {
            return res.status(404).json({
                success: false,
                message: "Order batch not found",
            });
        }

        // Authorization check: Executive must belong to the same team or be the creator or admin
        const user = req.user;
        const isAdmin = user?.role === "admin" || user?.isSuperAdmin;
        const isOwner = order.createdBy?.toString() === user?.id?.toString();
        const sameTeam = user?.teamCode && order.teamCode === user?.teamCode;

        if (!isAdmin && !isOwner && !sameTeam) {
            return res.status(403).json({
                success: false,
                message: "You are not authorized to delete this order batch",
            });
        }

        const productName = order.productName;
        const brand = order.brand;
        const unitsCount = order.quantity || order.orderUnits?.length || 0;

        await Order.findByIdAndDelete(orderId);

        return res.status(200).json({
            success: true,
            message: `Order batch "${productName}" (${brand}, ${unitsCount} units) deleted successfully`,
            deletedOrderId: orderId,
        });
    } catch (err) {
        next(err);
    }
};

// ==========================================
// FEATURE 1 (EXECUTIVE): MEDIATOR IDS AUDIT & ACTIVE/INACTIVE TOGGLE
// ==========================================
const getExecutiveMediatorIds = async (req, res, next) => {
    try {
        const { mediatorId } = req.params;
        const mediator = await User.findById(mediatorId).select("name mediatorCode teamCode platformIds role").lean();
        if (!mediator || mediator.role !== "mediator") {
            return res.status(404).json({ success: false, message: "Mediator not found" });
        }

        return res.status(200).json({
            success: true,
            mediator: {
                id: mediator._id,
                name: mediator.name,
                mediatorCode: mediator.mediatorCode,
                teamCode: mediator.teamCode,
            },
            platformIds: mediator.platformIds || [],
        });
    } catch (err) {
        next(err);
    }
};

const toggleMediatorIdStatus = async (req, res, next) => {
    try {
        const { mediatorId, id } = req.params;
        const { status, reason } = req.body;

        if (!status || !["active", "inactive"].includes(status)) {
            return res.status(400).json({ success: false, message: "Valid status ('active' or 'inactive') is required" });
        }

        const mediator = await User.findById(mediatorId);
        if (!mediator || mediator.role !== "mediator") {
            return res.status(404).json({ success: false, message: "Mediator not found" });
        }

        if (!mediator.platformIds) mediator.platformIds = [];
        const targetId = mediator.platformIds.id(id);
        if (!targetId) {
            return res.status(404).json({ success: false, message: "Platform ID not found on this mediator" });
        }

        targetId.status = status;
        if (status === "inactive") {
            targetId.deactivatedBy = req.user.id;
            targetId.deactivationReason = reason ? String(reason).trim() : "Deactivated by Executive";
        } else {
            targetId.deactivatedBy = null;
            targetId.deactivationReason = null;
        }

        await mediator.save();

        return res.status(200).json({
            success: true,
            message: `Platform ID "${targetId.profileName}" status set to ${status.toUpperCase()}`,
            platformId: targetId,
            platformIds: mediator.platformIds,
        });
    } catch (err) {
        next(err);
    }
};

// ==========================================
// FEATURE 2: EXECUTIVE-TO-EXECUTIVE ORDER ASSIGNMENT
// ==========================================
const getPeerExecutives = async (req, res, next) => {
    try {
        const currentExecId = req.user.id;
        const peers = await User.find({
            role: "executive",
            _id: { $ne: currentExecId },
        }).select("name teamCode").lean();

        return res.status(200).json({
            success: true,
            executives: peers,
        });
    } catch (err) {
        next(err);
    }
};

const transferOrderToExecutive = async (req, res, next) => {
    try {
        const { orderId, targetExecutiveId, quantity, paymentMessage } = req.body;

        if (!orderId || !targetExecutiveId) {
            return res.status(400).json({
                success: false,
                message: "Please provide orderId and targetExecutiveId",
            });
        }

        const targetExec = await User.findById(targetExecutiveId);
        if (!targetExec || targetExec.role !== "executive") {
            return res.status(404).json({
                success: false,
                message: "Target executive not found",
            });
        }

        const order = await Order.findById(orderId);
        if (!order) {
            return res.status(404).json({ success: false, message: "Order not found" });
        }

        if (order.approvalStatus && order.approvalStatus !== "approved") {
            return res.status(400).json({
                success: false,
                message: "Brand order batch must be verified & approved before transferring units.",
            });
        }

        if (targetExec._id.toString() === req.user.id.toString()) {
            return res.status(400).json({
                success: false,
                message: "Cannot transfer units to yourself.",
            });
        }

        const assignQty = quantity ? Number(quantity) : 1;
        if (isNaN(assignQty) || assignQty < 1) {
            return res.status(400).json({
                success: false,
                message: "Quantity must be a positive number",
            });
        }

        const userIdStr = req.user.id.toString();
        const isBatchOwner =
            Boolean(req.user?.isSuperAdmin || req.user?.role === "admin") ||
            order.createdBy?.toString() === userIdStr ||
            order.routedToExecutiveId?.toString() === userIdStr ||
            (!order.routedToExecutiveId && order.source !== "brand" && order.teamCode === req.user.teamCode);

        const availableUnits = order.orderUnits.filter((u) => {
            if (u.status !== "unassigned") return false;
            const aeId = u.assignedExecutiveId?.toString() || "";
            if (isBatchOwner) {
                return !aeId || aeId === userIdStr;
            }
            return aeId === userIdStr;
        });

        if (availableUnits.length < assignQty) {
            return res.status(400).json({
                success: false,
                message: `Not enough unassigned units. Available: ${availableUnits.length}, Requested: ${assignQty}`,
            });
        }

        const unitsToTransfer = availableUnits.slice(0, assignQty);
        const paymentScreenshot = req.file?.path || null;
        const now = new Date();

        unitsToTransfer.forEach((u) => {
            u.assignedExecutiveId = targetExec._id;
            u.assignedExecutiveTeamCode = targetExec.teamCode;
            u.transferredByExecutiveId = req.user.id;
            u.executiveTransferStatus = "transferred";
            if (paymentScreenshot) {
                u.executiveTransferPaymentScreenshot = paymentScreenshot;
                u.executiveTransferSentAt = now;
            }
            if (paymentMessage) {
                u.executiveTransferPaymentMessage = paymentMessage;
            }
        });

        order.recalculateSummary();
        await order.save();

        return res.status(200).json({
            success: true,
            message: `Successfully transferred ${assignQty} unit(s) to Executive "${targetExec.name}" (${targetExec.teamCode})`,
            transferredUnitsCount: assignQty,
        });
    } catch (err) {
        next(err);
    }
};

const getTransferredInOrders = async (req, res, next) => {
    try {
        const executiveId = req.user.id;
        const orders = await Order.find({ "orderUnits.assignedExecutiveId": executiveId })
            .populate("brandUserId", "name brand")
            .populate("createdBy", "name teamCode")
            .populate("orderUnits.mediatorId", "name mediatorCode")
            .sort({ createdAt: -1 })
            .lean();

        // Filter units specifically transferred to this executive
        const formattedOrders = orders.map((ord) => {
            const myUnits = (ord.orderUnits || []).filter(
                (u) => u.assignedExecutiveId && u.assignedExecutiveId.toString() === executiveId.toString()
            );
            return {
                ...ord,
                orderUnits: myUnits,
                quantity: myUnits.length,
                summary: computeSummaryFromUnits(myUnits),
                isTransferredScoped: true,
            };
        }).filter((ord) => ord.orderUnits.length > 0);

        return res.status(200).json({
            success: true,
            orders: formattedOrders,
        });
    } catch (err) {
        next(err);
    }
};

const getTransferredOutOrders = async (req, res, next) => {
    try {
        const executiveId = req.user.id;
        const orders = await Order.find({ "orderUnits.transferredByExecutiveId": executiveId })
            .populate("brandUserId", "name brand")
            .populate("orderUnits.assignedExecutiveId", "name teamCode")
            .populate("orderUnits.mediatorId", "name mediatorCode")
            .sort({ createdAt: -1 })
            .lean();

        return res.status(200).json({
            success: true,
            orders,
        });
    } catch (err) {
        next(err);
    }
};

// ==========================================
// FEATURE 4: EXECUTIVE SINGLE & BULK UNIT DELETION & FIELD EDITING
// ==========================================
const deleteSingleOrderUnit = async (req, res, next) => {
    try {
        const { orderId, unitId } = req.params;
        const order = await Order.findById(orderId);
        if (!order) {
            return res.status(404).json({ success: false, message: "Order not found" });
        }

        const initialLength = order.orderUnits.length;
        order.orderUnits.pull({ _id: unitId });

        if (order.orderUnits.length === initialLength) {
            return res.status(404).json({ success: false, message: "Unit not found in this order" });
        }

        order.quantity = Math.max(0, (order.quantity || initialLength) - 1);
        order.recalculateSummary();
        await order.save();

        return res.status(200).json({
            success: true,
            message: "Order unit deleted successfully",
            remainingUnits: order.orderUnits.length,
            order,
        });
    } catch (err) {
        next(err);
    }
};

const bulkDeleteOrderUnits = async (req, res, next) => {
    try {
        const { orderId } = req.params;
        const { unitIds } = req.body;

        if (!Array.isArray(unitIds) || unitIds.length === 0) {
            return res.status(400).json({ success: false, message: "Please provide an array of unit IDs to delete" });
        }

        const order = await Order.findById(orderId);
        if (!order) {
            return res.status(404).json({ success: false, message: "Order not found" });
        }

        const initialLength = order.orderUnits.length;
        unitIds.forEach((uid) => {
            order.orderUnits.pull({ _id: uid });
        });

        const deletedCount = initialLength - order.orderUnits.length;
        order.quantity = Math.max(0, (order.quantity || initialLength) - deletedCount);
        order.recalculateSummary();
        await order.save();

        return res.status(200).json({
            success: true,
            message: `${deletedCount} unit(s) deleted successfully`,
            deletedCount,
            remainingUnits: order.orderUnits.length,
            order,
        });
    } catch (err) {
        next(err);
    }
};

const editExecutiveOrderUnit = async (req, res, next) => {
    try {
        const { orderId, unitId } = req.params;
        const {
            orderId: marketplaceOrderId,
            purchasePrice,
            totalPurchasedAmount,
            deliveryFee,
            reviewerName,
            expectedArrivalDate,
            orderReceivedOn,
            address,
            deliveryAddress,
            addressType,
            unitType,
            season,
            paymentMessage,
        } = req.body;

        const order = await Order.findById(orderId);
        if (!order) {
            return res.status(404).json({ success: false, message: "Order not found" });
        }

        const unit = order.orderUnits.id(unitId);
        if (!unit) {
            return res.status(404).json({ success: false, message: "Unit not found in this order" });
        }

        if (marketplaceOrderId !== undefined) unit.orderId = marketplaceOrderId ? String(marketplaceOrderId).trim() : null;
        if (purchasePrice !== undefined) unit.purchasePrice = purchasePrice === "" ? null : Number(purchasePrice);
        if (totalPurchasedAmount !== undefined) unit.totalPurchasedAmount = totalPurchasedAmount === "" ? null : Number(totalPurchasedAmount);
        if (deliveryFee !== undefined) unit.deliveryFee = deliveryFee === "" ? 0 : Number(deliveryFee);
        if (reviewerName !== undefined) unit.reviewerName = reviewerName ? String(reviewerName).trim() : null;
        if (expectedArrivalDate !== undefined) unit.expectedArrivalDate = expectedArrivalDate ? new Date(expectedArrivalDate) : null;
        if (orderReceivedOn !== undefined) unit.orderReceivedOn = orderReceivedOn ? new Date(orderReceivedOn) : null;
        if (deliveryAddress !== undefined) unit.deliveryAddress = deliveryAddress ? String(deliveryAddress).trim() : null;
        if (address !== undefined) unit.address = address ? String(address).trim() : null;
        if (addressType !== undefined) {
            unit.addressType = ["custom", "executive_provided", "yourself"].includes(addressType) ? addressType : null;
        }
        if (unitType !== undefined) {
            unit.unitType = ["warehouse", "empty"].includes(unitType) ? unitType : null;
        }
        if (season !== undefined) unit.season = season ? String(season).trim() : null;
        if (paymentMessage !== undefined) unit.paymentMessage = paymentMessage ? String(paymentMessage).trim() : null;
        if (req.body.liveReviewUrl !== undefined) unit.liveReviewUrl = req.body.liveReviewUrl ? String(req.body.liveReviewUrl).trim() : null;
        if (req.body.reviewerProfileUrl !== undefined) unit.reviewerProfileUrl = req.body.reviewerProfileUrl ? String(req.body.reviewerProfileUrl).trim() : null;
        if (req.body.reviewLived !== undefined) unit.reviewLived = Boolean(req.body.reviewLived);

        order.recalculateSummary();
        await order.save();

        return res.status(200).json({
            success: true,
            message: "Unit details updated successfully by Executive",
            unit,
            order,
        });
    } catch (err) {
        next(err);
    }
};

// ==========================================
// ANUJ EXECUTIVE: BRAND ORDER BATCH VERIFICATION & APPROVAL
// ==========================================
const getBrandApprovalOrders = async (req, res, next) => {
    try {
        if (!isAnujVerifierUser(req.user)) {
            return res.status(403).json({
                success: false,
                message: "Only Anuj Kashyap (Lead Verifier Executive) or Super Admin can access Brand Order Approvals",
            });
        }

        const orders = await Order.find({ source: "brand" })
            .populate("brandUserId", "name brand role")
            .populate("createdBy", "name brand")
            .populate("routedToExecutiveId", "name teamCode")
            .populate("verifiedByExecutiveId", "name teamCode")
            .sort({ createdAt: -1 })
            .lean();

        return res.status(200).json({
            success: true,
            orders,
        });
    } catch (err) {
        next(err);
    }
};

const verifyBrandOrderBatch = async (req, res, next) => {
    try {
        if (!isAnujVerifierUser(req.user)) {
            return res.status(403).json({
                success: false,
                message: "Only Anuj Kashyap (Lead Verifier Executive) or Super Admin can verify Brand Order Batches",
            });
        }

        const { orderId } = req.params;
        const {
            platformFeePerUnit,
            additionalFeePerUnit,
            additionalFee,
            paidAmount,
            paymentNotes,
            stage,
            verifyGroup = true,
        } = req.body || {};

        const order = await Order.findById(orderId);
        if (!order) {
            return res.status(404).json({ success: false, message: "Order batch not found" });
        }

        const applyFeeRecalculation = (targetOrder, overrides = {}) => {
            const pb = targetOrder.paymentBreakdown || {};
            const baseUnit =
                targetOrder.basePrice !== undefined && targetOrder.basePrice !== null
                    ? Number(targetOrder.basePrice)
                    : pb.unitPrice > 0
                    ? Number(pb.unitPrice)
                    : Number(targetOrder.price) || 0;
            const qtyNum = targetOrder.quantity || pb.quantity || (targetOrder.orderUnits || []).length || 1;
            const hasAddPerUnitOverride =
                overrides.additionalFeePerUnit !== undefined && overrides.additionalFeePerUnit !== "";
            const hasAddOverride = overrides.additionalFee !== undefined && overrides.additionalFee !== "";

            const recalculated = buildPaymentBreakdown({
                orderPlatform: targetOrder.orderPlatform,
                unitPrice: baseUnit,
                quantity: qtyNum,
                platformFeePerUnit:
                    overrides.platformFeePerUnit !== undefined && overrides.platformFeePerUnit !== ""
                        ? overrides.platformFeePerUnit
                        : pb.platformFeePerUnit,
                additionalFeePerUnit: hasAddPerUnitOverride
                    ? overrides.additionalFeePerUnit
                    : hasAddOverride
                    ? overrides.additionalFee
                    : pb.additionalFeePerUnit > 0
                    ? pb.additionalFeePerUnit
                    : undefined,
                additionalFee:
                    !hasAddPerUnitOverride && !hasAddOverride ? pb.additionalFee : undefined,
                additionalFeeIsTotal: !hasAddPerUnitOverride && !hasAddOverride && !(pb.additionalFeePerUnit > 0),
                paidAmount:
                    overrides.paidAmount !== undefined && overrides.paidAmount !== ""
                        ? overrides.paidAmount
                        : pb.paidAmount || 0,
                paymentMode: pb.paymentMode,
                transactionId: pb.transactionId,
                paymentScreenshot: pb.paymentScreenshot,
                paymentNotes:
                    overrides.paymentNotes !== undefined ? overrides.paymentNotes : pb.paymentNotes,
                paymentStatus: pb.paymentStatus || "pending",
                submittedAt: pb.submittedAt,
                combinedPaymentGroupId: pb.combinedPaymentGroupId || null,
                combinedOrderIds: pb.combinedOrderIds || [],
                specVerifiedBy: pb.specVerifiedBy || null,
                specVerifiedAt: pb.specVerifiedAt || null,
            });

            targetOrder.basePrice = baseUnit;
            targetOrder.price = String(recalculated.inclusiveUnitPrice);
            targetOrder.paymentBreakdown = recalculated;
        };

        // Gate 1: Brand submitted new batch specs -> Anuj verifies Quantity/Price/Fees BEFORE Brand pays
        const isSpecStage =
            stage === "verify_specs" || order.approvalStatus === "pending_spec_verification";

        if (isSpecStage) {
            applyFeeRecalculation(order, {
                platformFeePerUnit,
                additionalFeePerUnit,
                additionalFee,
                paymentNotes,
            });
            order.paymentBreakdown.specVerifiedBy = req.user.id;
            order.paymentBreakdown.specVerifiedAt = new Date();
            order.paymentBreakdown.paymentStatus = "pending";
            order.approvalStatus = "payment_pending";
            order.verifiedByExecutiveId = req.user.id;
            order.verifiedAt = new Date();
            order.rejectionReason = null;
            if (!order.routedToExecutiveId) {
                order.routedToExecutiveId = req.user.id;
            }
            await order.save();

            const populatedSpec = await Order.findById(order._id)
                .populate("brandUserId", "name brand role")
                .populate("createdBy", "name brand")
                .populate("routedToExecutiveId", "name teamCode")
                .populate("verifiedByExecutiveId", "name teamCode")
                .lean();

            return res.status(200).json({
                success: true,
                message: "Batch quantities & fees verified! Unlocked in Brand's Payment Pending tab.",
                order: populatedSpec,
            });
        }

        // Gate 2: Brand completed Single or Combined Payment -> Anuj confirms payment -> Unassigned
        applyFeeRecalculation(order, {
            platformFeePerUnit,
            additionalFeePerUnit,
            additionalFee,
            paidAmount,
            paymentNotes,
        });
        order.paymentBreakdown.paymentStatus = "verified";
        order.approvalStatus = "approved";
        order.verifiedByExecutiveId = req.user.id;
        order.verifiedAt = new Date();
        order.rejectionReason = null;
        if (!order.routedToExecutiveId) {
            order.routedToExecutiveId = req.user.id;
        }
        await order.save();

        // If part of a "Select & Pay Together" combined group, verify all sibling batches together
        const groupId = order.paymentBreakdown?.combinedPaymentGroupId;
        let siblingCount = 0;
        if (verifyGroup && groupId) {
            const siblings = await Order.find({
                _id: { $ne: order._id },
                "paymentBreakdown.combinedPaymentGroupId": groupId,
                approvalStatus: { $ne: "approved" },
            });
            for (const sib of siblings) {
                applyFeeRecalculation(sib);
                sib.paymentBreakdown.paymentStatus = "verified";
                sib.approvalStatus = "approved";
                sib.verifiedByExecutiveId = req.user.id;
                sib.verifiedAt = new Date();
                sib.rejectionReason = null;
                if (!sib.routedToExecutiveId) sib.routedToExecutiveId = req.user.id;
                await sib.save();
                siblingCount++;
            }
        }

        const populated = await Order.findById(order._id)
            .populate("brandUserId", "name brand role")
            .populate("createdBy", "name brand")
            .populate("routedToExecutiveId", "name teamCode")
            .populate("verifiedByExecutiveId", "name teamCode")
            .lean();

        return res.status(200).json({
            success: true,
            message:
                siblingCount > 0
                    ? `Combined payment verified (${siblingCount + 1} batches)! Units are now unlocked in Unassigned.`
                    : "Brand order batch verified and approved! Units are now unlocked in Unassigned.",
            order: populated,
            verifiedGroupCount: siblingCount + 1,
        });
    } catch (err) {
        next(err);
    }
};

const rejectBrandOrderBatch = async (req, res, next) => {
    try {
        if (!isAnujVerifierUser(req.user)) {
            return res.status(403).json({
                success: false,
                message: "Only Anuj Kashyap (Lead Verifier Executive) or Super Admin can reject Brand Order Batches",
            });
        }

        const { orderId } = req.params;
        const { reason } = req.body || {};

        const order = await Order.findById(orderId);
        if (!order) {
            return res.status(404).json({ success: false, message: "Order batch not found" });
        }

        if (order.approvalStatus === "approved") {
            return res.status(400).json({
                success: false,
                message: "Cannot reject an already approved brand batch",
            });
        }

        order.approvalStatus = "rejected";
        order.rejectionReason = (reason || "Payment details or order batch information incomplete. Please update and resubmit.").trim();
        order.verifiedByExecutiveId = req.user.id;
        order.verifiedAt = new Date();
        await order.save();

        return res.status(200).json({
            success: true,
            message: "Brand order batch rejected with reason. Brand can edit and resubmit.",
            order,
        });
    } catch (err) {
        next(err);
    }
};

module.exports = {
    addOrder,
    assignOrder,
    getOrders,
    getPendingOrders,
    getPendingPaymentOrders,
    getAdvancePaymentHistory,
    getAssignedOrders,
    getInProgressOrders,
    getPendingRefundOrders,
    getPendingVerificationOrders,
    getPendingReviewVerificationOrders,
    getCompletedOrders,
    verifyOrderUnit,
    rejectOrderUnitVerification,
    verifyUnitReview,
    rejectUnitReview,
    unassignOrderUnit,
    submitExecutivePayment,
    getMediatorSentOrders,
    acceptMediatorPayment,
    getMediators,
    getBrands,
    createAddress,
    updateAddress,
    getAddresses,
    getAddressOrders,
    deleteAddress,
    getExecutiveBrandSummary,
    getExecutiveBrandDetails,
    getExecutiveMasterAnalytics,
    getSettledOrders,
    settleExecutivePayout,
    getExecutiveMediatorEarnings,
    updateMediatorCommissionRate,
    deleteOrderBatch,
    getExecutiveMediatorIds,
    toggleMediatorIdStatus,
    getPeerExecutives,
    transferOrderToExecutive,
    getTransferredInOrders,
    getTransferredOutOrders,
    deleteSingleOrderUnit,
    bulkDeleteOrderUnits,
    editExecutiveOrderUnit,
    getBrandApprovalOrders,
    verifyBrandOrderBatch,
    rejectBrandOrderBatch,
};
