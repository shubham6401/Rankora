const mongoose = require("mongoose");

const chatMessageSchema = new mongoose.Schema(
    {
        teamCode: {
            type: String,
            trim: true,
            default: "GENERAL",
        },
        senderId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true,
        },
        senderName: {
            type: String,
            trim: true,
            default: "",
        },
        senderRole: {
            type: String,
            enum: ["executive", "mediator", "admin"],
            required: true,
        },
        receiverId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true,
        },
        receiverName: {
            type: String,
            trim: true,
            default: "",
        },
        receiverRole: {
            type: String,
            enum: ["executive", "mediator", "admin"],
            required: true,
        },
        message: {
            type: String,
            required: true,
            trim: true,
            maxlength: 2000,
        },
        messageType: {
            type: String,
            enum: [
                "text",
                "money_sent",
                "new_order",
                "checklist_nudge",
                "review_alert",
                "plan_alert",
                "refund_alert",
            ],
            default: "text",
        },
        metadata: {
            amount: { type: Number, default: null },
            quantity: { type: Number, default: null },
            orderId: { type: mongoose.Schema.Types.ObjectId, ref: "Order", default: null },
            unitId: { type: String, default: null },
            linkPath: { type: String, default: null },
            badge: { type: String, default: null },
        },
        isRead: {
            type: Boolean,
            default: false,
        },
        readAt: {
            type: Date,
            default: null,
        },
    },
    { timestamps: true }
);

chatMessageSchema.index({ senderId: 1, receiverId: 1, createdAt: -1 });
chatMessageSchema.index({ receiverId: 1, isRead: 1, createdAt: -1 });
chatMessageSchema.index({ teamCode: 1, createdAt: -1 });

module.exports = mongoose.model("ChatMessage", chatMessageSchema);
