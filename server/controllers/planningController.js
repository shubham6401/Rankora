const OrderPlan = require("../models/orderPlan");
const Order = require("../models/order");
const User = require("../models/user");
const { safePostChatAndNotify, safeNotify } = require("../utils/commHelper");

const buildTeamVariants = (teamCode) => {
    if (!teamCode) return null;
    const clean = String(teamCode).trim();
    const variants = Array.from(new Set([clean, clean.toLowerCase(), clean.toUpperCase()]));
    return variants.length === 1 ? clean : { $in: variants };
};

// ==========================================
// GET PLANNING CONTEXT (BRANDS, ACTIVE ORDERS, TEAM MEDIATORS) FOR EXECUTIVE
// ==========================================
const getPlanningContext = async (req, res, next) => {
    try {
        const teamCode = req.user.teamCode;
        const orderQuery = teamCode ? { teamCode: buildTeamVariants(teamCode) } : {};
        const medQuery = { role: "mediator", ...(teamCode ? { teamCode: buildTeamVariants(teamCode) } : {}) };

        const [orders, mediators, brands] = await Promise.all([
            Order.find(orderQuery)
                .select("brand brandUserId productName orderPlatform quantity summary season createdAt approvalStatus")
                .sort({ createdAt: -1 })
                .limit(100)
                .lean(),
            User.find(medQuery).select("name mediatorCode teamCode").sort({ name: 1 }).lean(),
            User.find({ role: "brand" }).select("name brand").sort({ brand: 1 }).lean(),
        ]);

        const approvedOrders = orders.filter((o) => !o.approvalStatus || o.approvalStatus === "approved");

        return res.status(200).json({
            success: true,
            orders: approvedOrders,
            mediators,
            brands,
        });
    } catch (err) {
        next(err);
    }
};

// ==========================================
// GET PLANS (EXECUTIVE SEES TEAM PLANS, MEDIATOR SEES READ-ONLY PLANS ASSIGNED TO TEAM/SELF)
// ==========================================
const getOrderPlans = async (req, res, next) => {
    try {
        const user = req.user;
        const teamCode = user.teamCode;
        const { status = "all" } = req.query;

        const query = {};
        if (teamCode && user.role !== "admin") {
            query.teamCode = buildTeamVariants(teamCode);
        }
        if (status !== "all") {
            query.status = status;
        }
        if (user.role === "mediator") {
            query.$or = [
                { assignedMediatorIds: { $size: 0 } },
                { assignedMediatorIds: user.id },
            ];
            if (status === "all") {
                query.status = { $in: ["active", "completed"] };
            }
        }

        const plans = await OrderPlan.find(query)
            .populate("brandUserId", "name brand")
            .populate("linkedOrderIds", "productName brand orderPlatform quantity summary season")
            .populate("assignedMediatorIds", "name mediatorCode")
            .sort({ status: 1, priority: -1, deadlineDate: 1, createdAt: -1 })
            .lean();

        const enriched = plans.map((p) => {
            let linkedTotalUnits = 0;
            let linkedCompletedUnits = 0;
            let linkedInProgressUnits = 0;

            (p.linkedOrderIds || []).forEach((ord) => {
                linkedTotalUnits += Number(ord.quantity) || 0;
                linkedCompletedUnits += Number(ord.summary?.completed) || 0;
                linkedInProgressUnits +=
                    (Number(ord.summary?.inProgress) || 0) +
                    (Number(ord.summary?.pendingRefund) || 0) +
                    (Number(ord.summary?.pendingVerification) || 0) +
                    (Number(ord.summary?.pendingReviewVerification) || 0);
            });

            const effectiveTarget = Number(p.targetUnits) || linkedTotalUnits;
            const completionPercent =
                effectiveTarget > 0 ? Math.min(100, Math.round((linkedCompletedUnits / effectiveTarget) * 100)) : 0;

            const isAcknowledged = (p.acknowledgments || []).some(
                (a) => String(a.mediatorId) === String(user.id)
            );

            return {
                ...p,
                progress: {
                    linkedTotalUnits,
                    linkedCompletedUnits,
                    linkedInProgressUnits,
                    effectiveTarget,
                    completionPercent,
                },
                isAcknowledged,
                canEdit: user.role === "executive" || user.role === "admin",
            };
        });

        return res.status(200).json({
            success: true,
            canEdit: user.role === "executive" || user.role === "admin",
            plans: enriched,
        });
    } catch (err) {
        next(err);
    }
};

// ==========================================
// CREATE ORDER PLAN (EXECUTIVE ONLY)
// ==========================================
const createOrderPlan = async (req, res, next) => {
    try {
        const user = req.user;
        const {
            title,
            brandUserId,
            brandName,
            linkedOrderIds = [],
            platform = "All Platforms",
            targetUnits = 0,
            dailyTargetUnits = 0,
            startDate,
            deadlineDate,
            priority = "normal",
            dispatchStrategy,
            reviewGuidelines,
            idSafetyRule,
            notes,
            assignedMediatorIds = [],
            notifyMediators = true,
        } = req.body;

        if (!title || !String(title).trim()) {
            return res.status(400).json({ success: false, message: "Plan title is required" });
        }

        let resolvedBrandName = brandName ? String(brandName).trim() : "";
        if (brandUserId && !resolvedBrandName) {
            const b = await User.findById(brandUserId).select("brand name").lean();
            if (b) resolvedBrandName = b.brand || b.name;
        }

        const plan = await OrderPlan.create({
            teamCode: user.teamCode || "GENERAL",
            createdBy: user.id,
            createdByName: user.name || "Executive",
            title: String(title).trim(),
            brandUserId: brandUserId || null,
            brandName: resolvedBrandName,
            linkedOrderIds: Array.isArray(linkedOrderIds) ? linkedOrderIds : [],
            platform: platform || "All Platforms",
            targetUnits: Math.max(0, Number(targetUnits) || 0),
            dailyTargetUnits: Math.max(0, Number(dailyTargetUnits) || 0),
            startDate: startDate ? new Date(startDate) : new Date(),
            deadlineDate: deadlineDate ? new Date(deadlineDate) : null,
            priority: ["urgent", "high", "normal"].includes(priority) ? priority : "normal",
            dispatchStrategy: dispatchStrategy || undefined,
            reviewGuidelines: reviewGuidelines || undefined,
            idSafetyRule: idSafetyRule || undefined,
            notes: notes || "",
            assignedMediatorIds: Array.isArray(assignedMediatorIds) ? assignedMediatorIds : [],
        });

        // Notify assigned or team mediators cleanly
        if (notifyMediators) {
            const medQuery = {
                role: "mediator",
                ...(user.teamCode ? { teamCode: buildTeamVariants(user.teamCode) } : {}),
                ...(Array.isArray(assignedMediatorIds) && assignedMediatorIds.length > 0
                    ? { _id: { $in: assignedMediatorIds } }
                    : {}),
            };
            const targetMeds = await User.find(medQuery).select("_id name role teamCode").lean();
            await Promise.all(
                targetMeds.map((med) =>
                    safePostChatAndNotify({
                        teamCode: user.teamCode || med.teamCode || "GENERAL",
                        senderId: user.id,
                        senderName: user.name,
                        senderRole: "executive",
                        receiverId: med._id,
                        receiverName: med.name,
                        receiverRole: "mediator",
                        message: `New Order Plan Published: "${plan.title}"${resolvedBrandName ? ` for ${resolvedBrandName}` : ""}${plan.targetUnits ? ` (Target: ${plan.targetUnits} units)` : ""}. Please review guidelines in Planning Section.`,
                        messageType: "plan_alert",
                        metadata: { linkPath: "/mediator-planning" },
                        notifyTitle: `Order Plan: ${plan.title}`,
                        notifyBody: `${user.name} published an execution plan${resolvedBrandName ? ` (${resolvedBrandName})` : ""}. Check Planning Section.`,
                        notifyType: "plan_updated",
                    })
                )
            );
        }

        const populated = await OrderPlan.findById(plan._id)
            .populate("brandUserId", "name brand")
            .populate("linkedOrderIds", "productName brand orderPlatform quantity summary season")
            .populate("assignedMediatorIds", "name mediatorCode")
            .lean();

        return res.status(201).json({
            success: true,
            message: "Order execution plan published successfully",
            plan: populated,
        });
    } catch (err) {
        next(err);
    }
};

// ==========================================
// UPDATE ORDER PLAN (EXECUTIVE ONLY)
// ==========================================
const updateOrderPlan = async (req, res, next) => {
    try {
        const { id } = req.params;
        const plan = await OrderPlan.findById(id);
        if (!plan) {
            return res.status(404).json({ success: false, message: "Order plan not found" });
        }

        const updatable = [
            "title",
            "brandUserId",
            "brandName",
            "linkedOrderIds",
            "platform",
            "targetUnits",
            "dailyTargetUnits",
            "startDate",
            "deadlineDate",
            "priority",
            "dispatchStrategy",
            "reviewGuidelines",
            "idSafetyRule",
            "notes",
            "assignedMediatorIds",
            "status",
        ];

        updatable.forEach((field) => {
            if (req.body[field] !== undefined) {
                plan[field] = req.body[field];
            }
        });

        await plan.save();

        const populated = await OrderPlan.findById(plan._id)
            .populate("brandUserId", "name brand")
            .populate("linkedOrderIds", "productName brand orderPlatform quantity summary season")
            .populate("assignedMediatorIds", "name mediatorCode")
            .lean();

        return res.status(200).json({
            success: true,
            message: "Plan updated",
            plan: populated,
        });
    } catch (err) {
        next(err);
    }
};

// ==========================================
// DELETE ORDER PLAN (EXECUTIVE ONLY)
// ==========================================
const deleteOrderPlan = async (req, res, next) => {
    try {
        const { id } = req.params;
        const deleted = await OrderPlan.findByIdAndDelete(id);
        if (!deleted) {
            return res.status(404).json({ success: false, message: "Order plan not found" });
        }
        return res.status(200).json({ success: true, message: "Plan removed" });
    } catch (err) {
        next(err);
    }
};

// ==========================================
// ACKNOWLEDGE PLAN (MEDIATOR READ-ONLY CONFIRMATION)
// ==========================================
const acknowledgeOrderPlan = async (req, res, next) => {
    try {
        const { id } = req.params;
        const { note = "" } = req.body || {};
        const user = req.user;

        const plan = await OrderPlan.findById(id);
        if (!plan) {
            return res.status(404).json({ success: false, message: "Order plan not found" });
        }

        const idx = (plan.acknowledgments || []).findIndex(
            (a) => String(a.mediatorId) === String(user.id)
        );
        const entry = {
            mediatorId: user.id,
            mediatorName: user.name || "Mediator",
            acknowledgedAt: new Date(),
            note: String(note || "").trim(),
        };

        if (idx >= 0) {
            plan.acknowledgments[idx] = entry;
        } else {
            plan.acknowledgments.push(entry);
        }

        await plan.save();

        await safeNotify({
            userId: plan.createdBy,
            userRole: "executive",
            teamCode: plan.teamCode,
            senderId: user.id,
            senderName: user.name,
            title: `Plan Acknowledged: ${plan.title}`,
            body: `${user.name} reviewed and acknowledged your order plan.`,
            type: "plan_updated",
            linkPath: "/executive-planning",
        });

        return res.status(200).json({
            success: true,
            message: "Plan acknowledged",
            acknowledgments: plan.acknowledgments,
        });
    } catch (err) {
        next(err);
    }
};

module.exports = {
    getPlanningContext,
    getOrderPlans,
    createOrderPlan,
    updateOrderPlan,
    deleteOrderPlan,
    acknowledgeOrderPlan,
};
