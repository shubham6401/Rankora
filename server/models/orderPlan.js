const mongoose = require("mongoose");

const acknowledgmentSchema = new mongoose.Schema(
    {
        mediatorId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true,
        },
        mediatorName: { type: String, trim: true, default: "" },
        acknowledgedAt: { type: Date, default: Date.now },
        note: { type: String, trim: true, default: "" },
    },
    { _id: false }
);

const orderPlanSchema = new mongoose.Schema(
    {
        teamCode: {
            type: String,
            required: true,
            trim: true,
        },
        createdBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true,
        },
        createdByName: {
            type: String,
            trim: true,
            default: "Executive",
        },
        title: {
            type: String,
            required: true,
            trim: true,
        },
        brandUserId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            default: null,
        },
        brandName: {
            type: String,
            trim: true,
            default: "",
        },
        linkedOrderIds: [
            {
                type: mongoose.Schema.Types.ObjectId,
                ref: "Order",
            },
        ],
        platform: {
            type: String,
            trim: true,
            default: "All Platforms",
        },
        targetUnits: {
            type: Number,
            default: 0,
            min: 0,
        },
        dailyTargetUnits: {
            type: Number,
            default: 0,
            min: 0,
        },
        startDate: {
            type: Date,
            default: Date.now,
        },
        deadlineDate: {
            type: Date,
            default: null,
        },
        priority: {
            type: String,
            enum: ["urgent", "high", "normal"],
            default: "normal",
        },
        dispatchStrategy: {
            type: String,
            trim: true,
            default: "Balanced ID rotation · Mix Warehouse & Empty specs per batch instructions",
        },
        reviewGuidelines: {
            type: String,
            trim: true,
            default: "Submit genuine review 2–4 days post-delivery with clear product photo & live buyer profile URL.",
        },
        idSafetyRule: {
            type: String,
            trim: true,
            default: "Do not repeat the same Buyer ID for identical ASIN/brand within 14 days.",
        },
        notes: {
            type: String,
            trim: true,
            default: "",
        },
        assignedMediatorIds: [
            {
                type: mongoose.Schema.Types.ObjectId,
                ref: "User",
            },
        ],
        status: {
            type: String,
            enum: ["active", "completed", "archived"],
            default: "active",
        },
        acknowledgments: [acknowledgmentSchema],
    },
    { timestamps: true }
);

orderPlanSchema.index({ teamCode: 1, status: 1, createdAt: -1 });
orderPlanSchema.index({ assignedMediatorIds: 1, status: 1 });

module.exports = mongoose.model("OrderPlan", orderPlanSchema);
