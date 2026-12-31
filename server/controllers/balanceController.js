const BalanceTransaction = require("../models/balanceTransaction");
const User = require("../models/user");
const Order = require("../models/order");
const { safePostChatAndNotify, safeNotify } = require("../utils/commHelper");

const buildTeamVariants = (teamCode) => {
    if (!teamCode) return null;
    const clean = String(teamCode).trim();
    const variants = Array.from(new Set([clean, clean.toLowerCase(), clean.toUpperCase()]));
    return variants.length === 1 ? clean : { $in: variants };
};

// ==========================================
// SEND BALANCE PAYMENT (EXECUTIVE <-> MEDIATOR OR EXECUTIVE <-> BRAND)
// ==========================================
const sendBalance = async (req, res, next) => {
    try {
        const user = req.user;
        const amount = Number(req.body.amount);
        const reason = req.body.reason || "Balance Settlement Adjustment";
        const message = req.body.message || "";
        const partyType = String(req.body.partyType || "").toLowerCase(); // optional "brand" | "mediator"
        const screenshotPath = req.file?.path || req.body.paymentScreenshot;

        if (!amount || isNaN(amount) || amount <= 0) {
            return res.status(400).json({
                success: false,
                message: "A valid positive amount (₹) is required",
            });
        }

        if (!screenshotPath) {
            return res.status(400).json({
                success: false,
                message: "Payment proof screenshot is required",
            });
        }

        let receiverUser;
        let direction;
        let resolvedBrandName = null;

        if (user.role === "executive") {
            const targetId = req.body.receiverId || req.body.brandUserId || req.body.mediatorId;
            if (!targetId) {
                return res.status(400).json({
                    success: false,
                    message: partyType === "brand"
                        ? "Please select a brand partner to send balance to"
                        : "Please select a recipient (mediator or brand) to send balance to",
                });
            }

            receiverUser = await User.findById(targetId);
            if (!receiverUser || !["mediator", "brand"].includes(receiverUser.role)) {
                return res.status(404).json({
                    success: false,
                    message: "Selected recipient not found",
                });
            }

            if (receiverUser.role === "mediator") {
                if (user.teamCode && receiverUser.teamCode !== user.teamCode) {
                    return res.status(403).json({
                        success: false,
                        message: "You can only settle balance with mediators in your team",
                    });
                }
                direction = "executive_to_mediator";
            } else {
                direction = "executive_to_brand";
                resolvedBrandName = receiverUser.brand || receiverUser.name;
            }
        } else if (user.role === "mediator") {
            receiverUser = await User.findOne({
                teamCode: buildTeamVariants(user.teamCode) || user.teamCode,
                role: "executive",
            });

            if (!receiverUser) {
                return res.status(404).json({
                    success: false,
                    message: "Team executive not found to receive balance",
                });
            }

            direction = "mediator_to_executive";
        } else if (user.role === "brand") {
            const targetExecId = req.body.receiverId || req.body.executiveId;
            if (targetExecId) {
                receiverUser = await User.findOne({ _id: targetExecId, role: "executive" });
            }
            if (!receiverUser) {
                // Auto-resolve executive who manages this brand's recent orders
                const recentOrder = await Order.findOne({
                    $or: [{ brandUserId: user.id }, ...(user.brand ? [{ brand: user.brand }] : [])],
                })
                    .sort({ createdAt: -1 })
                    .select("createdBy routedToExecutiveId")
                    .lean();
                const execLookupId = recentOrder?.routedToExecutiveId || recentOrder?.createdBy;
                if (execLookupId) {
                    receiverUser = await User.findById(execLookupId);
                }
            }
            if (!receiverUser) {
                receiverUser = await User.findOne({ role: "executive" }).sort({ createdAt: 1 });
            }

            if (!receiverUser) {
                return res.status(404).json({
                    success: false,
                    message: "Executive account not found to receive brand balance payment",
                });
            }

            direction = "brand_to_executive";
            resolvedBrandName = user.brand || user.name;
        } else {
            return res.status(403).json({
                success: false,
                message: "Only executives, mediators, and brands can record balance payments",
            });
        }

        const currentUserId = user.id || user._id;
        const resolvedTeamCode = user.teamCode || receiverUser.teamCode || "GENERAL";

        const transaction = await BalanceTransaction.create({
            sender: currentUserId,
            senderRole: user.role,
            receiver: receiverUser._id,
            receiverRole: receiverUser.role,
            teamCode: resolvedTeamCode,
            brandName: resolvedBrandName,
            amount,
            direction,
            reason,
            message,
            paymentScreenshot: screenshotPath,
            status: "pending",
        });

        const populated = await BalanceTransaction.findById(transaction._id)
            .populate("sender", "name mediatorCode role teamCode brand")
            .populate("receiver", "name mediatorCode role teamCode brand");

        // Trigger pop-up notifications & chat events
        if (direction === "executive_to_mediator" || direction === "mediator_to_executive") {
            const linkPath = direction === "executive_to_mediator" ? "/mediator-balance" : "/executive-balance";
            await safePostChatAndNotify({
                teamCode: resolvedTeamCode,
                senderId: currentUserId,
                senderName: user.name,
                senderRole: user.role,
                receiverId: receiverUser._id,
                receiverName: receiverUser.name,
                receiverRole: receiverUser.role,
                message:
                    direction === "executive_to_mediator"
                        ? `Sent ₹${amount.toLocaleString("en-IN")} balance payment (${reason})${message ? ` — "${message}"` : ""}. Please verify in Balance Settlement.`
                        : `Returned ₹${amount.toLocaleString("en-IN")} balance (${reason})${message ? ` — "${message}"` : ""}. Awaiting executive verification.`,
                messageType: "money_sent",
                metadata: { amount, linkPath, badge: "Balance Payment" },
                notifyTitle:
                    direction === "executive_to_mediator"
                        ? `₹${amount.toLocaleString("en-IN")} Money Sent by ${user.name}`
                        : `₹${amount.toLocaleString("en-IN")} Balance Returned by ${user.name}`,
                notifyBody: `${reason}${message ? `: ${message}` : ""}`,
                notifyType: "money_sent",
            });
        } else {
            await safeNotify({
                userId: receiverUser._id,
                userRole: receiverUser.role,
                teamCode: resolvedTeamCode,
                senderId: currentUserId,
                senderName: resolvedBrandName || user.name,
                title:
                    direction === "executive_to_brand"
                        ? `₹${amount.toLocaleString("en-IN")} Brand Balance Payment from ${user.name}`
                        : `₹${amount.toLocaleString("en-IN")} Balance Payment from ${resolvedBrandName || user.name}`,
                body: `${reason}${message ? ` — ${message}` : ""}`,
                type: "balance_payment",
                linkPath: receiverUser.role === "brand" ? "/dashboard-brand" : "/executive-balance",
                meta: { amount },
            });
        }

        return res.status(201).json({
            success: true,
            message: `Balance payment of ₹${amount.toLocaleString("en-IN")} sent successfully to ${receiverUser.brand || receiverUser.name}. Awaiting verification.`,
            transaction: populated,
        });
    } catch (err) {
        next(err);
    }
};

// ==========================================
// GET USER'S BALANCE TRANSACTIONS & SEPARATED SUMMARIES
// ==========================================
const getMyTransactions = async (req, res, next) => {
    try {
        const userId = (req.user.id || req.user._id).toString();
        const { party } = req.query; // optional filter: "mediator" | "brand"

        const query = {
            $or: [{ sender: userId }, { receiver: userId }],
        };
        if (party === "brand") {
            query.direction = { $in: ["executive_to_brand", "brand_to_executive"] };
        } else if (party === "mediator") {
            query.direction = { $in: ["executive_to_mediator", "mediator_to_executive"] };
        }

        const transactions = await BalanceTransaction.find(query)
            .populate("sender", "name mediatorCode role teamCode brand")
            .populate("receiver", "name mediatorCode role teamCode brand")
            .sort({ createdAt: -1 });

        let totalSentVerified = 0;
        let totalReceivedVerified = 0;
        let pendingIncomingCount = 0;
        let pendingOutgoingCount = 0;

        let brandSentVerified = 0;
        let brandReceivedVerified = 0;
        let brandPendingIncoming = 0;
        let brandPendingOutgoing = 0;

        let mediatorSentVerified = 0;
        let mediatorReceivedVerified = 0;

        transactions.forEach((tx) => {
            const isSender = tx.sender?._id?.toString() === userId.toString();
            const isReceiver = tx.receiver?._id?.toString() === userId.toString();
            const isBrandTx = ["executive_to_brand", "brand_to_executive"].includes(tx.direction);

            if (isSender) {
                if (tx.status === "verified") {
                    totalSentVerified += tx.amount;
                    if (isBrandTx) brandSentVerified += tx.amount;
                    else mediatorSentVerified += tx.amount;
                }
                if (tx.status === "pending") {
                    pendingOutgoingCount++;
                    if (isBrandTx) brandPendingOutgoing++;
                }
            }
            if (isReceiver) {
                if (tx.status === "verified") {
                    totalReceivedVerified += tx.amount;
                    if (isBrandTx) brandReceivedVerified += tx.amount;
                    else mediatorReceivedVerified += tx.amount;
                }
                if (tx.status === "pending") {
                    pendingIncomingCount++;
                    if (isBrandTx) brandPendingIncoming++;
                }
            }
        });

        return res.status(200).json({
            success: true,
            transactions,
            summary: {
                totalSentVerified,
                totalReceivedVerified,
                netBalance: totalReceivedVerified - totalSentVerified,
                pendingIncomingCount,
                pendingOutgoingCount,
                totalTransactions: transactions.length,
                mediatorSentVerified,
                mediatorReceivedVerified,
                brandSentVerified,
                brandReceivedVerified,
                brandNetBalance: brandReceivedVerified - brandSentVerified,
                brandPendingIncoming,
                brandPendingOutgoing,
            },
        });
    } catch (err) {
        next(err);
    }
};

// ==========================================
// VERIFY INCOMING BALANCE PAYMENT
// ==========================================
const verifyBalance = async (req, res, next) => {
    try {
        const { id } = req.params;
        const userId = (req.user.id || req.user._id).toString();

        const transaction = await BalanceTransaction.findById(id)
            .populate("sender", "name mediatorCode role brand teamCode")
            .populate("receiver", "name mediatorCode role brand teamCode");

        if (!transaction) {
            return res.status(404).json({
                success: false,
                message: "Balance transaction not found",
            });
        }

        const receiverId = (transaction.receiver?._id || transaction.receiver)?.toString();
        if (receiverId !== userId) {
            return res.status(403).json({
                success: false,
                message: "You can only verify balance payments sent to you",
            });
        }

        if (transaction.status === "verified") {
            return res.status(400).json({
                success: false,
                message: "This payment has already been verified",
            });
        }

        transaction.status = "verified";
        transaction.verifiedAt = new Date();
        transaction.rejectedAt = null;
        transaction.rejectionReason = null;
        await transaction.save();

        await safeNotify({
            userId: transaction.sender?._id || transaction.sender,
            userRole: transaction.senderRole,
            teamCode: transaction.teamCode,
            senderId: userId,
            senderName: req.user.name,
            title: `Balance Payment Verified (₹${transaction.amount.toLocaleString("en-IN")})`,
            body: `${req.user.brand || req.user.name} verified your balance transfer.`,
            type: "balance_payment",
        });

        return res.status(200).json({
            success: true,
            message: `Successfully verified balance payment of ₹${transaction.amount.toLocaleString("en-IN")} from ${transaction.sender?.brand || transaction.sender?.name}!`,
            transaction,
        });
    } catch (err) {
        next(err);
    }
};

// ==========================================
// REJECT INCOMING BALANCE PAYMENT
// ==========================================
const rejectBalance = async (req, res, next) => {
    try {
        const { id } = req.params;
        const userId = (req.user.id || req.user._id).toString();
        const { reason } = req.body;

        const transaction = await BalanceTransaction.findById(id)
            .populate("sender", "name mediatorCode role brand teamCode")
            .populate("receiver", "name mediatorCode role brand teamCode");

        if (!transaction) {
            return res.status(404).json({
                success: false,
                message: "Balance transaction not found",
            });
        }

        const receiverId = (transaction.receiver?._id || transaction.receiver)?.toString();
        if (receiverId !== userId) {
            return res.status(403).json({
                success: false,
                message: "You can only reject balance payments sent to you",
            });
        }

        transaction.status = "rejected";
        transaction.rejectedAt = new Date();
        transaction.rejectionReason = reason || "Payment proof could not be verified";
        await transaction.save();

        await safeNotify({
            userId: transaction.sender?._id || transaction.sender,
            userRole: transaction.senderRole,
            teamCode: transaction.teamCode,
            senderId: userId,
            senderName: req.user.name,
            title: `Balance Payment Rejected (₹${transaction.amount.toLocaleString("en-IN")})`,
            body: transaction.rejectionReason,
            type: "balance_payment",
        });

        return res.status(200).json({
            success: true,
            message: `Balance payment of ₹${transaction.amount.toLocaleString("en-IN")} was rejected.`,
            transaction,
        });
    } catch (err) {
        next(err);
    }
};

// ==========================================
// GET TEAM MEDIATORS (FOR EXECUTIVE DROPDOWN)
// ==========================================
const getTeamMediators = async (req, res, next) => {
    try {
        const teamCode = req.user.teamCode;
        const mediators = await User.find({
            teamCode: buildTeamVariants(teamCode) || teamCode,
            role: "mediator",
        })
            .select("name mediatorCode teamCode")
            .sort({ name: 1 });

        return res.status(200).json({
            success: true,
            mediators,
        });
    } catch (err) {
        next(err);
    }
};

// ==========================================
// GET BRAND PARTNERS (FOR EXECUTIVE BRAND BALANCE PAYMENT)
// ==========================================
const getBalanceBrands = async (req, res, next) => {
    try {
        const brands = await User.find({ role: "brand" })
            .select("name brand teamCode")
            .sort({ brand: 1, name: 1 })
            .lean();

        return res.status(200).json({
            success: true,
            brands,
        });
    } catch (err) {
        next(err);
    }
};

// ==========================================
// GET EXECUTIVES (FOR BRAND BALANCE PAYMENT)
// ==========================================
const getBalanceExecutives = async (req, res, next) => {
    try {
        const executives = await User.find({ role: "executive" })
            .select("name teamCode isVerifierExecutive")
            .sort({ name: 1 })
            .lean();

        return res.status(200).json({
            success: true,
            executives,
        });
    } catch (err) {
        next(err);
    }
};

module.exports = {
    sendBalance,
    getMyTransactions,
    verifyBalance,
    rejectBalance,
    getTeamMediators,
    getBalanceBrands,
    getBalanceExecutives,
};
