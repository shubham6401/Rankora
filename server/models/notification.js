const mongoose = require("mongoose");

const notificationSchema = new mongoose.Schema(
    {
        teamCode: {
            type: String,
            trim: true,
            default: "GENERAL",
        },
        userId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true,
        },
        userRole: {
            type: String,
            enum: ["executive", "mediator", "brand", "admin"],
            default: null,
        },
        senderId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            default: null,
        },
        senderName: {
            type: String,
            trim: true,
            default: "",
        },
        title: {
            type: String,
            required: true,
            trim: true,
        },
        body: {
            type: String,
            required: true,
            trim: true,
        },
        type: {
            type: String,
            enum: [
                "money_sent",
                "new_order",
                "checklist_nudge",
                "review_rejected",
                "review_resubmitted",
                "chat_message",
                "balance_payment",
                "plan_updated",
                "general",
            ],
            default: "general",
        },
        linkPath: {
            type: String,
            default: null,
        },
        meta: {
            amount: { type: Number, default: null },
            quantity: { type: Number, default: null },
            orderId: { type: String, default: null },
            peerId: { type: String, default: null },
        },
        isRead: {
            type: Boolean,
            default: false,
        },
        seenInPopup: {
            type: Boolean,
            default: false,
        },
    },
    { timestamps: true }
);

notificationSchema.index({ userId: 1, createdAt: -1 });
notificationSchema.index({ userId: 1, isRead: 1 });
notificationSchema.index({ userId: 1, seenInPopup: 1 });

module.exports = mongoose.model("Notification", notificationSchema);
