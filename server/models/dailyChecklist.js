const mongoose = require("mongoose");

const checklistTaskSchema = new mongoose.Schema(
    {
        key: {
            type: String,
            required: true,
            trim: true,
        },
        title: {
            type: String,
            required: true,
            trim: true,
        },
        description: {
            type: String,
            trim: true,
            default: "",
        },
        category: {
            type: String,
            enum: ["orders", "proofs", "reviews", "finance", "planning", "compliance"],
            default: "orders",
        },
        priority: {
            type: String,
            enum: ["urgent", "high", "normal"],
            default: "normal",
        },
        autoTargetCount: {
            type: Number,
            default: 0,
        },
        autoCurrentRemaining: {
            type: Number,
            default: 0,
        },
        linkPath: {
            type: String,
            default: null,
        },
        completed: {
            type: Boolean,
            default: false,
        },
        completedAt: {
            type: Date,
            default: null,
        },
        autoCompleted: {
            type: Boolean,
            default: false,
        },
        mediatorNote: {
            type: String,
            trim: true,
            default: "",
        },
    },
    { _id: true }
);

const dailyChecklistSchema = new mongoose.Schema(
    {
        mediatorId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true,
        },
        teamCode: {
            type: String,
            trim: true,
            default: "",
        },
        dateKey: {
            type: String, // YYYY-MM-DD (IST)
            required: true,
        },
        tasks: [checklistTaskSchema],
        totalCount: {
            type: Number,
            default: 0,
        },
        completedCount: {
            type: Number,
            default: 0,
        },
        completionRate: {
            type: Number,
            default: 0,
        },
        lastNudgedAt: {
            type: Date,
            default: null,
        },
        lastNudgeBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            default: null,
        },
        dailySummaryNote: {
            type: String,
            trim: true,
            default: "",
        },
    },
    { timestamps: true }
);

dailyChecklistSchema.index({ mediatorId: 1, dateKey: -1 }, { unique: true });
dailyChecklistSchema.index({ teamCode: 1, dateKey: -1 });

module.exports = mongoose.model("DailyChecklist", dailyChecklistSchema);
