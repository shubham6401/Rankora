const ChatMessage = require("../models/chatMessage");
const Notification = require("../models/notification");
const { invalidateAllReadCache } = require("./queryCache");

const getIstDateKey = (inputDate = new Date()) => {
    try {
        const d = inputDate instanceof Date ? inputDate : new Date(inputDate);
        return new Intl.DateTimeFormat("en-CA", {
            timeZone: "Asia/Kolkata",
            year: "numeric",
            month: "2-digit",
            day: "2-digit",
        }).format(d);
    } catch {
        return new Date().toISOString().split("T")[0];
    }
};

const safeNotify = async ({
    userId,
    userRole = null,
    teamCode = "GENERAL",
    senderId = null,
    senderName = "",
    title,
    body,
    type = "general",
    linkPath = null,
    meta = {},
}) => {
    try {
        if (!userId || !title || !body) return null;
        const created = await Notification.create({
            teamCode: teamCode || "GENERAL",
            userId,
            userRole,
            senderId,
            senderName,
            title,
            body,
            type,
            linkPath,
            meta,
            isRead: false,
            seenInPopup: false,
        });
        invalidateAllReadCache();
        return created;
    } catch (err) {
        console.error("Non-blocking notification write failed:", err.message);
        return null;
    }
};

const safePostChatAndNotify = async ({
    teamCode = "GENERAL",
    senderId,
    senderName = "",
    senderRole,
    receiverId,
    receiverName = "",
    receiverRole,
    message,
    messageType = "text",
    metadata = {},
    notifyTitle = null,
    notifyBody = null,
    notifyType = null,
}) => {
    try {
        if (!senderId || !receiverId || String(senderId) === String(receiverId)) return null;
        if (!["executive", "mediator", "admin"].includes(senderRole)) return null;
        if (!["executive", "mediator", "admin"].includes(receiverRole)) return null;

        const msg = await ChatMessage.create({
            teamCode: teamCode || "GENERAL",
            senderId,
            senderName,
            senderRole,
            receiverId,
            receiverName,
            receiverRole,
            message: String(message || notifyBody || "").trim(),
            messageType,
            metadata,
        });

        await safeNotify({
            userId: receiverId,
            userRole: receiverRole,
            teamCode: teamCode || "GENERAL",
            senderId,
            senderName,
            title: notifyTitle || `New message from ${senderName || senderRole}`,
            body: notifyBody || String(message || "").trim(),
            type: notifyType || (messageType === "text" ? "chat_message" : messageType),
            linkPath: metadata?.linkPath || (receiverRole === "mediator" ? "/panel-mediator" : "/dashboard-executive"),
            meta: {
                amount: metadata?.amount ?? null,
                quantity: metadata?.quantity ?? null,
                orderId: metadata?.orderId ? String(metadata.orderId) : null,
                peerId: String(senderId),
            },
        });

        return msg;
    } catch (err) {
        console.error("Non-blocking chat event failed:", err.message);
        return null;
    }
};

module.exports = {
    getIstDateKey,
    safeNotify,
    safePostChatAndNotify,
};
