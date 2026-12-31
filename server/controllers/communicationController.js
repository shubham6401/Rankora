const ChatMessage = require("../models/chatMessage");
const Notification = require("../models/notification");
const User = require("../models/user");
const Order = require("../models/order");
const { safePostChatAndNotify } = require("../utils/commHelper");

const buildTeamVariants = (teamCode) => {
    if (!teamCode) return null;
    const clean = String(teamCode).trim();
    const variants = Array.from(new Set([clean, clean.toLowerCase(), clean.toUpperCase()]));
    return variants.length === 1 ? clean : { $in: variants };
};

// ==========================================
// GET UNREAD SUMMARY + POPUP NOTIFICATIONS (POLLING)
// ==========================================
const getUnreadSummary = async (req, res, next) => {
    try {
        const userId = req.user.id;

        const [unreadNotificationsCount, recentNotifications, unreadMsgs] = await Promise.all([
            Notification.countDocuments({ userId, isRead: false }),
            Notification.find({ userId })
                .select("title body type linkPath senderId senderName isRead seenInPopup meta createdAt")
                .sort({ createdAt: -1 })
                .limit(20)
                .lean(),
            ChatMessage.find({ receiverId: userId, isRead: false })
                .select("senderId")
                .lean(),
        ]);

        const popupNotifications = recentNotifications
            .filter((n) => n.seenInPopup === false)
            .slice(0, 5);

        const unreadByPeer = {};
        unreadMsgs.forEach((m) => {
            if (m.senderId) {
                const sid = String(m.senderId);
                unreadByPeer[sid] = (unreadByPeer[sid] || 0) + 1;
            }
        });

        return res.status(200).json({
            success: true,
            unreadNotificationsCount,
            unreadChatCount: unreadMsgs.length,
            popupNotifications,
            recentNotifications,
            unreadByPeer,
        });
    } catch (err) {
        next(err);
    }
};

// ==========================================
// MARK POPUPS AS SEEN (PREVENTS RE-POPPING SAME TOAST)
// ==========================================
const markPopupsSeen = async (req, res, next) => {
    try {
        const userId = req.user.id;
        const { notificationIds } = req.body || {};

        const filter = { userId, seenInPopup: false };
        if (Array.isArray(notificationIds) && notificationIds.length > 0) {
            filter._id = { $in: notificationIds };
        }

        await Notification.updateMany(filter, { $set: { seenInPopup: true } });

        return res.status(200).json({ success: true });
    } catch (err) {
        next(err);
    }
};

// ==========================================
// MARK NOTIFICATIONS AS READ
// ==========================================
const markNotificationsRead = async (req, res, next) => {
    try {
        const userId = req.user.id;
        const { notificationIds } = req.body || {};

        const filter = { userId, isRead: false };
        if (Array.isArray(notificationIds) && notificationIds.length > 0) {
            filter._id = { $in: notificationIds };
        }

        await Notification.updateMany(filter, { $set: { isRead: true, seenInPopup: true } });

        return res.status(200).json({ success: true });
    } catch (err) {
        next(err);
    }
};

// ==========================================
// GET CHAT THREADS (EXECUTIVE <-> MEDIATORS)
// ==========================================
const getChatThreads = async (req, res, next) => {
    try {
        const userId = String(req.user.id);
        const role = req.user.role;
        const teamCode = req.user.teamCode;

        let peers = [];

        if (role === "executive" || role === "admin") {
            const query = { role: "mediator" };
            if (teamCode && role === "executive") {
                query.teamCode = buildTeamVariants(teamCode);
            }
            peers = await User.find(query)
                .select("name mediatorCode teamCode role")
                .sort({ name: 1 })
                .lean();
        } else if (role === "mediator") {
            // Team executive(s) + any executives who assigned orders to this mediator
            const execIdsFromOrders = await Order.distinct("createdBy", {
                "orderUnits.mediatorId": req.user.id,
            });
            const query = {
                role: "executive",
                $or: [
                    ...(teamCode ? [{ teamCode: buildTeamVariants(teamCode) }] : []),
                    ...(execIdsFromOrders.length ? [{ _id: { $in: execIdsFromOrders } }] : []),
                ],
            };
            if (!query.$or.length) delete query.$or;
            peers = await User.find(query)
                .select("name teamCode role isVerifierExecutive")
                .sort({ name: 1 })
                .lean();
        }

        // Load recent messages involving user to build lastMessage + unread counts efficiently
        const myMsgs = await ChatMessage.find({
            $or: [{ senderId: userId }, { receiverId: userId }],
        })
            .sort({ createdAt: -1 })
            .limit(400)
            .lean();

        const peerStats = {};
        myMsgs.forEach((m) => {
            const sId = String(m.senderId);
            const rId = String(m.receiverId);
            const otherId = sId === userId ? rId : sId;
            if (!peerStats[otherId]) {
                peerStats[otherId] = {
                    lastMessage: m.message,
                    lastMessageType: m.messageType,
                    lastAt: m.createdAt,
                    unreadCount: 0,
                };
            }
            if (rId === userId && !m.isRead) {
                peerStats[otherId].unreadCount++;
            }
        });

        const threads = peers.map((p) => {
            const pid = String(p._id);
            const st = peerStats[pid] || {};
            return {
                _id: pid,
                name: p.name,
                role: p.role,
                code: p.mediatorCode || p.teamCode || "",
                teamCode: p.teamCode || "",
                lastMessage: st.lastMessage || "",
                lastMessageType: st.lastMessageType || "text",
                lastAt: st.lastAt || null,
                unreadCount: st.unreadCount || 0,
            };
        });

        threads.sort((a, b) => {
            if (b.unreadCount !== a.unreadCount) return b.unreadCount - a.unreadCount;
            return new Date(b.lastAt || 0) - new Date(a.lastAt || 0);
        });

        return res.status(200).json({
            success: true,
            threads,
        });
    } catch (err) {
        next(err);
    }
};

// ==========================================
// GET MESSAGES FOR CONVERSATION WITH PEER
// ==========================================
const getMessagesWithPeer = async (req, res, next) => {
    try {
        const userId = String(req.user.id);
        const { peerId } = req.params;

        const peer = await User.findById(peerId).select("name role teamCode mediatorCode").lean();
        if (!peer) {
            return res.status(404).json({ success: false, message: "Chat recipient not found" });
        }

        // Mark incoming unread messages from peer as read
        await ChatMessage.updateMany(
            { senderId: peerId, receiverId: userId, isRead: false },
            { $set: { isRead: true, readAt: new Date() } }
        );
        // Also clear chat_message notifications from this peer
        await Notification.updateMany(
            { userId, senderId: peerId, type: "chat_message", isRead: false },
            { $set: { isRead: true, seenInPopup: true } }
        );

        const messages = await ChatMessage.find({
            $or: [
                { senderId: userId, receiverId: peerId },
                { senderId: peerId, receiverId: userId },
            ],
        })
            .sort({ createdAt: 1 })
            .limit(150)
            .lean();

        return res.status(200).json({
            success: true,
            peer,
            messages,
        });
    } catch (err) {
        next(err);
    }
};

// ==========================================
// SEND DIRECT CHAT MESSAGE / NOTIFICATION ALERT
// ==========================================
const sendChatMessage = async (req, res, next) => {
    try {
        const sender = req.user;
        const { receiverId, message, messageType = "text", metadata = {} } = req.body;

        if (!receiverId || !message || !String(message).trim()) {
            return res.status(400).json({
                success: false,
                message: "receiverId and non-empty message are required",
            });
        }

        const receiver = await User.findById(receiverId).select("name role teamCode mediatorCode").lean();
        if (!receiver) {
            return res.status(404).json({ success: false, message: "Recipient user not found" });
        }

        const msg = await safePostChatAndNotify({
            teamCode: sender.teamCode || receiver.teamCode || "GENERAL",
            senderId: sender.id,
            senderName: sender.name,
            senderRole: sender.role,
            receiverId: receiver._id,
            receiverName: receiver.name,
            receiverRole: receiver.role,
            message: String(message).trim(),
            messageType,
            metadata,
            notifyTitle:
                messageType === "checklist_nudge"
                    ? `Checklist Reminder from ${sender.name}`
                    : `Message from ${sender.name} (${sender.role === "executive" ? "Executive" : "Mediator"})`,
            notifyBody: String(message).trim(),
            notifyType: messageType === "checklist_nudge" ? "checklist_nudge" : "chat_message",
        });

        return res.status(201).json({
            success: true,
            message: "Message sent",
            chatMessage: msg,
        });
    } catch (err) {
        next(err);
    }
};

module.exports = {
    getUnreadSummary,
    markPopupsSeen,
    markNotificationsRead,
    getChatThreads,
    getMessagesWithPeer,
    sendChatMessage,
};
