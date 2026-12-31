const DailyChecklist = require("../models/dailyChecklist");
const Order = require("../models/order");
const OrderPlan = require("../models/orderPlan");
const User = require("../models/user");
const mongoose = require("mongoose");
const { getIstDateKey, safePostChatAndNotify } = require("../utils/commHelper");

const buildTeamVariants = (teamCode) => {
    if (!teamCode) return null;
    const clean = String(teamCode).trim();
    const variants = Array.from(new Set([clean, clean.toLowerCase(), clean.toUpperCase()]));
    return variants.length === 1 ? clean : { $in: variants };
};

const recalculateChecklistMetrics = (doc) => {
    const tasks = doc.tasks || [];
    const totalCount = tasks.length;
    const completedCount = tasks.filter((t) => Boolean(t.completed)).length;
    doc.totalCount = totalCount;
    doc.completedCount = completedCount;
    doc.completionRate = totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;
};

/**
 * Aggregates live workload counts per mediator using server-side projection/grouping
 * so checking checklists never transfers Order documents or media URLs over Atlas.
 */
const aggregateWorkloadByMediator = async (mediatorIds = []) => {
    const cleanIds = (mediatorIds || [])
        .map((id) => {
            try {
                return typeof id === "string" ? mongoose.Types.ObjectId.createFromHexString(id) : id;
            } catch {
                return null;
            }
        })
        .filter(Boolean);

    const map = new Map();
    if (!cleanIds.length) return map;

    const rows = await Order.aggregate([
        { $match: { "orderUnits.mediatorId": { $in: cleanIds } } },
        { $project: { orderUnits: 1 } },
        { $unwind: "$orderUnits" },
        { $match: { "orderUnits.mediatorId": { $in: cleanIds } } },
        {
            $group: {
                _id: "$orderUnits.mediatorId",
                assignedCount: {
                    $sum: { $cond: [{ $eq: ["$orderUnits.status", "assigned"] }, 1, 0] },
                },
                inProgressCount: {
                    $sum: { $cond: [{ $eq: ["$orderUnits.status", "in_progress"] }, 1, 0] },
                },
                pendingRefundCount: {
                    $sum: { $cond: [{ $eq: ["$orderUnits.status", "pending_refund"] }, 1, 0] },
                },
                rejectedReviewsCount: {
                    $sum: {
                        $cond: [
                            {
                                $and: [
                                    { $eq: ["$orderUnits.status", "pending_review_verification"] },
                                    {
                                        $or: [
                                            { $eq: ["$orderUnits.reviewStatus", "rejected"] },
                                            { $gt: [{ $strLenCP: { $ifNull: ["$orderUnits.reviewRejectionReason", ""] } }, 0] },
                                        ],
                                    },
                                ],
                            },
                            1,
                            0,
                        ],
                    },
                },
                pendingConfirmSettlementCount: {
                    $sum: {
                        $cond: [
                            {
                                $and: [
                                    { $eq: ["$orderUnits.status", "completed"] },
                                    { $eq: ["$orderUnits.settlementStatus", "pending_confirmation"] },
                                ],
                            },
                            1,
                            0,
                        ],
                    },
                },
                pendingReturnPaymentCount: {
                    $sum: {
                        $cond: [
                            {
                                $and: [
                                    { $eq: ["$orderUnits.status", "pending_payment"] },
                                    {
                                        $or: [
                                            { $ne: ["$orderUnits.rejectedAt", null] },
                                            { $gt: [{ $strLenCP: { $ifNull: ["$orderUnits.returnReason", ""] } }, 0] },
                                        ],
                                    },
                                    { $eq: [{ $ifNull: ["$orderUnits.mediatorPaymentScreenshot", ""] }, ""] },
                                ],
                            },
                            1,
                            0,
                        ],
                    },
                },
            },
        },
    ]);

    rows.forEach((r) => {
        map.set(String(r._id), r);
    });
    return map;
};

/**
 * Generates or synchronizes today's automatic Daily Checklist for a mediator.
 * Past dates are never overwritten so historical completion rates remain intact.
 */
const ensureChecklistForDate = async (mediatorUser, requestedDateKey = null, precomputed = null) => {
    const todayKey = getIstDateKey(new Date());
    const dateKey = requestedDateKey || todayKey;
    const medId = mediatorUser._id || mediatorUser.id;
    const medIdStr = String(medId);

    let doc = precomputed?.existingDoc !== undefined
        ? precomputed.existingDoc
        : await DailyChecklist.findOne({ mediatorId: medId, dateKey });

    // Historical record already exists and date is in the past -> return immutable snapshot
    if (doc && dateKey !== todayKey) {
        return doc;
    }

    let stats;
    let activePlansCount;
    let activeIdsCount;

    if (precomputed) {
        stats = precomputed.workload || {};
        activePlansCount = precomputed.activePlansCount ?? 0;
        activeIdsCount = precomputed.activeIdsCount ?? 0;
    } else {
        const [workloadMap, plansCnt, fullUser] = await Promise.all([
            aggregateWorkloadByMediator([medIdStr]),
            OrderPlan.countDocuments({
                status: "active",
                ...(mediatorUser.teamCode ? { teamCode: buildTeamVariants(mediatorUser.teamCode) } : {}),
                $or: [{ assignedMediatorIds: { $size: 0 } }, { assignedMediatorIds: medId }],
            }),
            User.findById(medId).select("platformIds teamCode").lean(),
        ]);
        stats = workloadMap.get(medIdStr) || {};
        activePlansCount = plansCnt;
        activeIdsCount = (fullUser?.platformIds || []).filter((p) => p.status === "active").length;
        if (!mediatorUser.teamCode && fullUser?.teamCode) mediatorUser.teamCode = fullUser.teamCode;
    }

    const assignedCount = stats.assignedCount || 0;
    const inProgressCount = stats.inProgressCount || 0;
    const pendingRefundCount = stats.pendingRefundCount || 0;
    const rejectedReviewsCount = stats.rejectedReviewsCount || 0;
    const pendingConfirmSettlementCount = stats.pendingConfirmSettlementCount || 0;
    const pendingReturnPaymentCount = stats.pendingReturnPaymentCount || 0;

    const templateTasks = [
        ...(rejectedReviewsCount > 0
            ? [
                  {
                      key: "resubmit_rejected_reviews",
                      title: `Fix & Resubmit Rejected Reviews (${rejectedReviewsCount} urgent)`,
                      description: "Executive sent reviews back for correction. Upload updated screenshot/profile URL.",
                      category: "reviews",
                      priority: "urgent",
                      autoTargetCount: rejectedReviewsCount,
                      autoCurrentRemaining: rejectedReviewsCount,
                      linkPath: "/mediator-pending-verification",
                      autoCompleteWhenZero: true,
                  },
              ]
            : []),
        {
            key: "accept_new_offers",
            title: assignedCount > 0 ? `Review & Accept New Order Offers (${assignedCount} pending)` : "Check New Order Offers Queue",
            description: "Accept incoming assignments and confirm advance screenshots promptly.",
            category: "orders",
            priority: assignedCount > 0 ? "high" : "normal",
            autoTargetCount: assignedCount,
            autoCurrentRemaining: assignedCount,
            linkPath: "/mediator-neworders",
            autoCompleteWhenZero: false,
        },
        {
            key: "place_in_progress",
            title: inProgressCount > 0 ? `Place In-Progress Orders (${inProgressCount} pending)` : "Clear Daily In-Progress Orders Queue",
            description: "Place assigned orders with active buyer IDs and submit Order ID + order screenshot.",
            category: "orders",
            priority: inProgressCount > 0 ? "high" : "normal",
            autoTargetCount: inProgressCount,
            autoCurrentRemaining: inProgressCount,
            linkPath: "/mediator-pending-orders",
            autoCompleteWhenZero: false,
        },
        {
            key: "upload_refund_proofs",
            title: pendingRefundCount > 0 ? `Submit Delivery & Review Proofs (${pendingRefundCount} awaiting)` : "Verify Pending Refund Submissions",
            description: "Upload product review screenshot, invoice PDF/screenshot, and live review link after delivery.",
            category: "proofs",
            priority: pendingRefundCount > 0 ? "high" : "normal",
            autoTargetCount: pendingRefundCount,
            autoCurrentRemaining: pendingRefundCount,
            linkPath: "/mediator-refund_pending-orders",
            autoCompleteWhenZero: false,
        },
        {
            key: "confirm_settlements_returns",
            title:
                pendingConfirmSettlementCount + pendingReturnPaymentCount > 0
                    ? `Action Payouts & Returns (${pendingConfirmSettlementCount} payouts, ${pendingReturnPaymentCount} returns)`
                    : "Reconcile Commission Payouts & Return Refunds",
            description: "Confirm received commission settlements and settle any returned/cancelled order refunds.",
            category: "finance",
            priority: pendingConfirmSettlementCount + pendingReturnPaymentCount > 0 ? "high" : "normal",
            autoTargetCount: pendingConfirmSettlementCount + pendingReturnPaymentCount,
            autoCurrentRemaining: pendingConfirmSettlementCount + pendingReturnPaymentCount,
            linkPath: "/mediator-earnings",
            autoCompleteWhenZero: false,
        },
        {
            key: "follow_executive_plan",
            title: activePlansCount > 0 ? `Follow Active Executive Order Plan (${activePlansCount} active)` : "Review Executive Planning Section",
            description: "Check daily brand pacing targets, ID rotation rules, and review instructions.",
            category: "planning",
            priority: "normal",
            autoTargetCount: activePlansCount,
            autoCurrentRemaining: activePlansCount,
            linkPath: "/mediator-planning",
            autoCompleteWhenZero: false,
        },
        {
            key: "buyer_id_rotation_check",
            title: `Verify Active Buyer Platform IDs (${activeIdsCount} active)`,
            description: "Ensure buyer profile IDs are active and avoid repeating ASINs within cooldown period.",
            category: "compliance",
            priority: "normal",
            autoTargetCount: activeIdsCount,
            autoCurrentRemaining: 0,
            linkPath: "/mediator-ids",
            autoCompleteWhenZero: false,
        },
    ];

    const existingMap = new Map();
    if (doc && Array.isArray(doc.tasks)) {
        doc.tasks.forEach((t) => existingMap.set(t.key, t));
    }

    const mergedTasks = templateTasks.map((tpl) => {
        const prev = existingMap.get(tpl.key);
        const completed = prev ? Boolean(prev.completed) : false;
        return {
            key: tpl.key,
            title: tpl.title,
            description: tpl.description,
            category: tpl.category,
            priority: tpl.priority,
            autoTargetCount: Math.max(prev?.autoTargetCount || 0, tpl.autoTargetCount || 0),
            autoCurrentRemaining: tpl.autoCurrentRemaining || 0,
            linkPath: tpl.linkPath,
            completed,
            completedAt: prev?.completedAt || null,
            autoCompleted: prev?.autoCompleted || false,
            mediatorNote: prev?.mediatorNote || "",
        };
    });

    const isNewDoc = !doc;
    if (!doc) {
        doc = new DailyChecklist({
            mediatorId: medId,
            teamCode: mediatorUser.teamCode || "",
            dateKey,
            tasks: mergedTasks,
        });
        recalculateChecklistMetrics(doc);
        await doc.save();
    } else {
        const prevSig = JSON.stringify((doc.tasks || []).map((t) => [t.key, t.title, t.autoTargetCount, t.autoCurrentRemaining]));
        const nextSig = JSON.stringify(mergedTasks.map((t) => [t.key, t.title, t.autoTargetCount, t.autoCurrentRemaining]));
        if (prevSig !== nextSig || (!doc.teamCode && mediatorUser.teamCode)) {
            doc.tasks = mergedTasks;
            if (!doc.teamCode) doc.teamCode = mediatorUser.teamCode || "";
            recalculateChecklistMetrics(doc);
            await doc.save();
        }
    }
    if (isNewDoc) return doc;
    return doc;
};

// ==========================================
// MEDIATOR: GET TODAY'S CHECKLIST & RECENT HISTORY
// ==========================================
const getMyDailyChecklist = async (req, res, next) => {
    try {
        const todayKey = getIstDateKey(new Date());
        const targetDate = req.query.date || todayKey;
        const checklist = await ensureChecklistForDate(req.user, targetDate);

        const history = await DailyChecklist.find({ mediatorId: req.user.id })
            .select("dateKey totalCount completedCount completionRate lastNudgedAt updatedAt tasks")
            .sort({ dateKey: -1 })
            .limit(30)
            .lean();

        return res.status(200).json({
            success: true,
            todayKey,
            checklist,
            history,
        });
    } catch (err) {
        next(err);
    }
};

// ==========================================
// MEDIATOR: TOGGLE CHECKLIST TASK COMPLETION / NOTE
// ==========================================
const toggleChecklistTask = async (req, res, next) => {
    try {
        const { taskKey } = req.params;
        const { completed, mediatorNote, dateKey } = req.body || {};
        const todayKey = getIstDateKey(new Date());
        const targetDate = dateKey || todayKey;

        const checklist = await ensureChecklistForDate(req.user, targetDate);
        const task = (checklist.tasks || []).find((t) => t.key === taskKey || String(t._id) === String(taskKey));
        if (!task) {
            return res.status(404).json({ success: false, message: "Checklist task not found" });
        }

        const nextDone = completed !== undefined ? Boolean(completed) : !task.completed;
        task.completed = nextDone;
        task.completedAt = nextDone ? new Date() : null;
        if (mediatorNote !== undefined) {
            task.mediatorNote = String(mediatorNote || "").trim();
        }

        recalculateChecklistMetrics(checklist);
        await checklist.save();

        return res.status(200).json({
            success: true,
            checklist,
        });
    } catch (err) {
        next(err);
    }
};

// ==========================================
// MEDIATOR: GET FULL CHECKLIST HISTORY WITH DATE FILTER
// ==========================================
const getMyChecklistHistory = async (req, res, next) => {
    try {
        const { from, to } = req.query;
        const query = { mediatorId: req.user.id };
        if (from || to) {
            query.dateKey = {};
            if (from) query.dateKey.$gte = from;
            if (to) query.dateKey.$lte = to;
        }
        const history = await DailyChecklist.find(query)
            .sort({ dateKey: -1 })
            .limit(90)
            .lean();

        return res.status(200).json({
            success: true,
            history,
        });
    } catch (err) {
        next(err);
    }
};

// ==========================================
// EXECUTIVE: VIEW ALL MEDIATORS' DAILY CHECKLISTS + HISTORY OVERVIEW
// ==========================================
const getTeamChecklists = async (req, res, next) => {
    try {
        const teamCode = req.user.role === "admin" || req.user.isSuperAdmin ? null : req.user.teamCode;
        const todayKey = getIstDateKey(new Date());
        const targetDate = req.query.date || todayKey;

        const medQuery = { role: "mediator" };
        if (teamCode) medQuery.teamCode = buildTeamVariants(teamCode);

        const mediators = await User.find(medQuery)
            .select("name mediatorCode teamCode platformIds")
            .sort({ name: 1 })
            .lean();

        const mediatorIds = mediators.map((m) => m._id);

        const [workloadMap, activePlans, allRecentDocs] = await Promise.all([
            targetDate === todayKey ? aggregateWorkloadByMediator(mediatorIds) : Promise.resolve(new Map()),
            targetDate === todayKey
                ? OrderPlan.find({
                      status: "active",
                      ...(teamCode ? { teamCode: buildTeamVariants(teamCode) } : {}),
                  })
                      .select("assignedMediatorIds")
                      .lean()
                : Promise.resolve([]),
            DailyChecklist.find({ mediatorId: { $in: mediatorIds } })
                .select("mediatorId dateKey completedCount totalCount completionRate lastNudgedAt updatedAt tasks")
                .sort({ dateKey: -1 })
                .limit(Math.max(100, mediators.length * 14))
                .lean(),
        ]);

        const docsByMed = new Map();
        allRecentDocs.forEach((d) => {
            const mId = String(d.mediatorId);
            if (!docsByMed.has(mId)) docsByMed.set(mId, []);
            docsByMed.get(mId).push(d);
        });

        const existingTargetDocs = await DailyChecklist.find({
            mediatorId: { $in: mediatorIds },
            dateKey: targetDate,
        });
        const targetDocByMed = new Map();
        existingTargetDocs.forEach((d) => targetDocByMed.set(String(d.mediatorId), d));

        const entries = await Promise.all(
            mediators.map(async (med) => {
                const mId = String(med._id);
                let dayChecklist = null;

                if (targetDate === todayKey) {
                    const medPlansCount = activePlans.filter(
                        (p) => !p.assignedMediatorIds?.length || p.assignedMediatorIds.some((id) => String(id) === mId)
                    ).length;
                    const activeIdsCount = (med.platformIds || []).filter((p) => p.status === "active").length;
                    const synced = await ensureChecklistForDate(med, todayKey, {
                        existingDoc: targetDocByMed.get(mId) || null,
                        workload: workloadMap.get(mId) || {},
                        activePlansCount: medPlansCount,
                        activeIdsCount,
                    });
                    dayChecklist = typeof synced.toObject === "function" ? synced.toObject() : synced;
                } else {
                    const found = targetDocByMed.get(mId);
                    dayChecklist = found ? (typeof found.toObject === "function" ? found.toObject() : found) : null;
                }

                const recentDays = (docsByMed.get(mId) || [])
                    .slice(0, 14)
                    .map(({ dateKey: dk, completedCount, totalCount, completionRate }) => ({
                        dateKey: dk,
                        completedCount,
                        totalCount,
                        completionRate,
                    }));

                const avgCompliance =
                    recentDays.length > 0
                        ? Math.round(recentDays.reduce((s, d) => s + (d.completionRate || 0), 0) / recentDays.length)
                        : 0;

                return {
                    mediator: { _id: med._id, name: med.name, mediatorCode: med.mediatorCode, teamCode: med.teamCode },
                    dateKey: targetDate,
                    checklist: dayChecklist || {
                        mediatorId: med._id,
                        dateKey: targetDate,
                        tasks: [],
                        totalCount: 0,
                        completedCount: 0,
                        completionRate: 0,
                    },
                    recentDays,
                    avgCompliance,
                };
            })
        );

        const totalTasks = entries.reduce((s, e) => s + (e.checklist?.totalCount || 0), 0);
        const totalCompleted = entries.reduce((s, e) => s + (e.checklist?.completedCount || 0), 0);

        return res.status(200).json({
            success: true,
            todayKey,
            dateKey: targetDate,
            teamSummary: {
                mediatorsCount: mediators.length,
                totalTasks,
                totalCompleted,
                pendingTasks: Math.max(0, totalTasks - totalCompleted),
                teamCompletionRate: totalTasks > 0 ? Math.round((totalCompleted / totalTasks) * 100) : 0,
            },
            entries,
        });
    } catch (err) {
        next(err);
    }
};

// ==========================================
// EXECUTIVE: VIEW SINGLE MEDIATOR'S FULL CHECKLIST HISTORY
// ==========================================
const getMediatorChecklistHistory = async (req, res, next) => {
    try {
        const { mediatorId } = req.params;
        const mediator = await User.findById(mediatorId).select("name mediatorCode teamCode").lean();
        if (!mediator) {
            return res.status(404).json({ success: false, message: "Mediator not found" });
        }

        const history = await DailyChecklist.find({ mediatorId })
            .sort({ dateKey: -1 })
            .limit(60)
            .lean();

        return res.status(200).json({
            success: true,
            mediator,
            history,
        });
    } catch (err) {
        next(err);
    }
};

// ==========================================
// EXECUTIVE: NUDGE MEDIATOR VIA CHAT + POPUP NOTIFICATION FROM CHECKLIST
// ==========================================
const nudgeMediatorChecklist = async (req, res, next) => {
    try {
        const { mediatorId } = req.params;
        const { message, dateKey } = req.body || {};
        const todayKey = dateKey || getIstDateKey(new Date());

        const mediator = await User.findById(mediatorId).select("name mediatorCode teamCode role").lean();
        if (!mediator || mediator.role !== "mediator") {
            return res.status(404).json({ success: false, message: "Mediator not found" });
        }

        const checklist = await ensureChecklistForDate(mediator, todayKey);
        const pendingCount = Math.max(0, (checklist.totalCount || 0) - (checklist.completedCount || 0));

        checklist.lastNudgedAt = new Date();
        checklist.lastNudgeBy = req.user.id;
        await checklist.save();

        const finalMsg =
            message && String(message).trim()
                ? String(message).trim()
                : `Daily Checklist Reminder (${todayKey}): You have ${pendingCount} pending task(s) out of ${checklist.totalCount}. Please review and complete today's checklist.`;

        await safePostChatAndNotify({
            teamCode: req.user.teamCode || mediator.teamCode || "GENERAL",
            senderId: req.user.id,
            senderName: req.user.name,
            senderRole: "executive",
            receiverId: mediator._id,
            receiverName: mediator.name,
            receiverRole: "mediator",
            message: finalMsg,
            messageType: "checklist_nudge",
            metadata: { linkPath: "/mediator-checklist", badge: "Checklist Reminder" },
            notifyTitle: `Checklist Nudge from ${req.user.name}`,
            notifyBody: finalMsg,
            notifyType: "checklist_nudge",
        });

        return res.status(200).json({
            success: true,
            message: `Reminder sent to ${mediator.name} via chat & notification.`,
        });
    } catch (err) {
        next(err);
    }
};

module.exports = {
    ensureChecklistForDate,
    getMyDailyChecklist,
    toggleChecklistTask,
    getMyChecklistHistory,
    getTeamChecklists,
    getMediatorChecklistHistory,
    nudgeMediatorChecklist,
};
