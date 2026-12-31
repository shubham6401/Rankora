const mongoose = require("mongoose");

const reviewHistoryItemSchema = new mongoose.Schema({
    productReviewScreenshot: {
        type: String,
        default: null,
    },
    liveReviewUrl: {
        type: String,
        default: null,
    },
    reviewerProfileUrl: {
        type: String,
        default: null,
    },
    submittedAt: {
        type: Date,
        default: null,
    },
    rejectedAt: {
        type: Date,
        default: null,
    },
    rejectionReason: {
        type: String,
        default: null,
    },
}, { _id: true });

const refundHistoryItemSchema = new mongoose.Schema({
    mediatorId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        default: null,
    },
    advanceAmount: {
        type: Number,
        default: 0,
    },
    refundAmount: {
        type: Number,
        default: 0,
    },
    returnReason: {
        type: String,
        default: null,
    },
    paymentScreenshot: {
        type: String,
        default: null,
    },
    paymentMessage: {
        type: String,
        default: "",
    },
    paymentStatus: {
        type: String,
        enum: ["pending", "verified", "rejected"],
        default: "pending",
    },
    submittedAt: {
        type: Date,
        default: null,
    },
    verifiedAt: {
        type: Date,
        default: null,
    },
    rejectedAt: {
        type: Date,
        default: null,
    },
}, { _id: true });

const postDeliveryDetailsSchema = new mongoose.Schema({
    success: {
        type: Boolean,
        default: false,
    },
    productReviewScreenshot: {
        type: String,
        default: null,
    },
    invoiceScreenshot: {
        type: String,
        default: null,
    },
    sellerFeedbackScreenShot: {
        type: String,
        default: null,
    },
}, { _id: false });

const orderUnitSchema = new mongoose.Schema({
    mediatorId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        default: null,
    },
    orderId: {
        type: String,
        default: null,
    },
    orderedAt: {
        type: Date,
        default: null,
    },
    unitType: {
        type: String,
        enum: ["warehouse", "empty", null],
        default: null,
    },
    orderedScreenshot: {
        type: String,
        default: null,
    },
    expectedArrivalDate: {
        type: Date,
        default: null,
    },
    address: {
        type: String,
        default: null,
    },
    deliveryAddress: {
        type: String,
        default: null,
    },
    addressId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Address",
        default: null,
    },
    addressType: {
        type: String,
        enum: ["custom", "executive_provided", "yourself", null],
        default: null,
    },
    purchasePrice: {
        type: Number,
        default: null,
    },
    deliveryFee: {
        type: Number,
        default: 0,
    },
    totalPurchasedAmount: {
        type: Number,
        default: null,
    },
    reviewerName: {
        type: String,
        default: null,
    },
    orderReceivedOn: {
        type: Date,
        default: null,
    },
    season: {
        type: String,
        default: null,
    },
    status: {
        type: String,
        enum: [
            "unassigned",
            "pending_payment",
            "assigned",
            "in_progress",
            "pending_refund",
            "pending_verification",
            "pending_review_verification",
            "completed"
        ],
        default: "unassigned",
    },
    paymentScreenshot: {
        type: String,
        default: null,
    },
    paymentMessage: {
        type: String,
        default: null,
    },
    paymentSentAt: {
        type: Date,
        default: null,
    },
    advanceBatchId: {
        type: String,
        default: null,
    },
    mediatorPaymentScreenshot: {
        type: String,
        default: null,
    },
    mediatorMessage: {
        type: String,
        default: null,
    },
    mediatorPaymentSentAt: {
        type: Date,
        default: null,
    },
    mediatorPaymentStatus: {
        type: String,
        enum: ["pending", "verified", null],
        default: null,
    },
    refundedByMediatorId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        default: null,
    },
    rejectedAt: {
        type: Date,
        default: null,
    },
    assignedAt: {
        type: Date,
        default: null,
    },
    completedAt: {
        type: Date,
        default: null,
    },
    settlementStatus: {
        type: String,
        enum: ["unsettled", "pending_confirmation", "settled", null],
        default: "unsettled",
    },
    settlementAmount: {
        type: Number,
        default: 0,
    },
    settlementScreenshot: {
        type: String,
        default: null,
    },
    settlementMessage: {
        type: String,
        default: null,
    },
    settlementBatchId: {
        type: String,
        default: null,
    },
    settledAt: {
        type: Date,
        default: null,
    },
    settledBy: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        default: null,
    },
    mediatorConfirmedAt: {
        type: Date,
        default: null,
    },
    submittedForVerificationAt: {
        type: Date,
        default: null,
    },
    verificationRejectionReason: {
        type: String,
        default: null,
    },
    returnReason: {
        type: String,
        default: null,
    },
    returnStage: {
        type: String,
        enum: ["in_progress", "pending_refund", null],
        default: null,
    },
    returnInitiatedAt: {
        type: Date,
        default: null,
    },
    // Feature 1: Mediator Platform ID linking
    platformId: {
        type: mongoose.Schema.Types.ObjectId,
        default: null,
    },
    reviewerPlatform: {
        type: String,
        default: null,
    },
    reviewerProfileUrl: {
        type: String,
        default: null,
    },
    // Step 7: Review Verification (Profile / Live Review Link + Resubmission History)
    liveReviewUrl: {
        type: String,
        default: null,
    },
    reviewLived: {
        type: Boolean,
        default: false,
    },
    reviewStatus: {
        type: String,
        enum: ["pending", "active", "rejected", null],
        default: "pending",
    },
    reviewSubmittedAt: {
        type: Date,
        default: null,
    },
    reviewResubmittedAt: {
        type: Date,
        default: null,
    },
    reviewVerifiedAt: {
        type: Date,
        default: null,
    },
    reviewRejectionReason: {
        type: String,
        default: null,
    },
    reviewHistory: [reviewHistoryItemSchema],
    refundHistory: [refundHistoryItemSchema],
    // Feature 2: Executive-to-Executive Transfer
    assignedExecutiveId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        default: null,
    },
    assignedExecutiveTeamCode: {
        type: String,
        default: null,
    },
    transferredByExecutiveId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        default: null,
    },
    executiveTransferStatus: {
        type: String,
        enum: ["none", "transferred", "accepted", "in_progress", "completed", null],
        default: "none",
    },
    executiveTransferPaymentScreenshot: {
        type: String,
        default: null,
    },
    executiveTransferPaymentMessage: {
        type: String,
        default: null,
    },
    executiveTransferSentAt: {
        type: Date,
        default: null,
    },
    postDeliveryDetails: {
        type: postDeliveryDetailsSchema,
        default: () => ({}),
    },
    brandIssue: {
        isReported: { type: Boolean, default: false },
        reason: { type: String, default: null },
        details: { type: String, default: null },
        reportedAt: { type: Date, default: null },
        resolved: { type: Boolean, default: false },
        resolvedAt: { type: Date, default: null },
    },
    // Brand-uploaded product photo(s) for units in pending_refund so mediators can download & use in Amazon review
    reviewReferenceImage: {
        type: String,
        default: null,
    },
    reviewReferenceImages: {
        type: [String],
        default: [],
    },
    reviewReferenceImageUploadedAt: {
        type: Date,
        default: null,
    },
    actualRefundAmount: {
        type: Number,
        default: null,
    },
}, { timestamps: true });

const orderSummarySchema = new mongoose.Schema({
    unassigned: {
        type: Number,
        default: 0,
    },
    pendingPayment: {
        type: Number,
        default: 0,
    },
    assigned: {
        type: Number,
        default: 0,
    },
    inProgress: {
        type: Number,
        default: 0,
    },
    pendingRefund: {
        type: Number,
        default: 0,
    },
    pendingVerification: {
        type: Number,
        default: 0,
    },
    pendingReviewVerification: {
        type: Number,
        default: 0,
    },
    completed: {
        type: Number,
        default: 0,
    },
    settled: {
        type: Number,
        default: 0,
    },
}, { _id: false });

const orderSchema = new mongoose.Schema({
    createdBy: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        required: true,
    },
    brandUserId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        required: true,
    },
    executiveName: {
        type: String,
        required: true,
        trim: true,
    },
    teamCode: {
        type: String,
        required: true,
        trim: true,
    },
    brand: {
        type: String,
        required: true,
        trim: true,
    },
    productName: {
        type: String,
        required: true,
        trim: true,
    },
    productLink: {
        type: String,
        required: true,
        trim: true,
    },
    price: {
        type: String,
        required: true,
        trim: true,
    },
    basePrice: {
        type: Number,
        default: null,
    },
    quantity: {
        type: Number,
        required: true,
        min: 0,
    },
    orderPlatform: {
        type: String,
        required: true,
        trim: true,
    },
    season: {
        type: String,
        trim: true,
        default: null,
    },
    initialRating: {
        type: Number,
        min: 0,
        max: 5,
        default: null,
    },
    source: {
        type: String,
        enum: ["executive", "brand"],
        default: "executive",
    },
    approvalStatus: {
        type: String,
        enum: ["approved", "pending_spec_verification", "payment_pending", "pending_verification", "rejected"],
        default: "approved",
    },
    routedToExecutiveId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        default: null,
    },
    verifiedByExecutiveId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        default: null,
    },
    verifiedAt: {
        type: Date,
        default: null,
    },
    rejectionReason: {
        type: String,
        trim: true,
        default: null,
    },
    brandCampaignStatus: {
        type: String,
        enum: ["active", "inactive"],
        default: "active",
    },
    brandStatusUpdatedAt: {
        type: Date,
        default: null,
    },
    paymentBreakdown: {
        unitPrice: { type: Number, default: 0 },
        quantity: { type: Number, default: 0 },
        productSubtotal: { type: Number, default: 0 },
        platformFeePerUnit: { type: Number, default: 0 },
        platformFeeTotal: { type: Number, default: 0 },
        additionalFeePerUnit: { type: Number, default: 0 },
        additionalFee: { type: Number, default: 0 },
        inclusiveUnitPrice: { type: Number, default: 0 },
        totalPayable: { type: Number, default: 0 },
        paidAmount: { type: Number, default: 0 },
        paymentMode: { type: String, trim: true, default: null },
        transactionId: { type: String, trim: true, default: null },
        paymentScreenshot: { type: String, default: null },
        paymentNotes: { type: String, trim: true, default: null },
        paymentStatus: {
            type: String,
            enum: ["pending", "submitted", "verified"],
            default: "pending",
        },
        submittedAt: { type: Date, default: null },
        combinedPaymentGroupId: { type: String, default: null },
        combinedOrderIds: { type: [mongoose.Schema.Types.ObjectId], default: [] },
        specVerifiedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
        specVerifiedAt: { type: Date, default: null },
    },
    summary: {
        type: orderSummarySchema,
        default: () => ({}),
    },
    orderUnits: [orderUnitSchema],
    isMovedToAllCampaigns: {
        type: Boolean,
        default: false,
    },
}, {
    timestamps: true,
});

// Helper method to recalculate summary from units
orderSchema.methods.recalculateSummary = function () {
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

    for (const unit of this.orderUnits) {
        if (unit.status === "unassigned") summary.unassigned++;
        else if (unit.status === "pending_payment") summary.pendingPayment++;
        else if (unit.status === "assigned") summary.assigned++;
        else if (unit.status === "in_progress") summary.inProgress++;
        else if (unit.status === "pending_refund") summary.pendingRefund++;
        else if (unit.status === "pending_verification") summary.pendingVerification++;
        else if (unit.status === "pending_review_verification") summary.pendingReviewVerification++;
        else if (unit.status === "completed") {
            summary.completed++;
            if (unit.settlementStatus === "settled") summary.settled++;
        }
    }

    this.summary = summary;
    return summary;
};

// High-Performance Query & Sorting Indexes
orderSchema.index({ teamCode: 1, createdAt: -1 });
orderSchema.index({ createdBy: 1, createdAt: -1 });
orderSchema.index({ brandUserId: 1, createdAt: -1 });
orderSchema.index({ "orderUnits.mediatorId": 1, "orderUnits.status": 1 });
orderSchema.index({ "orderUnits.refundedByMediatorId": 1 });
orderSchema.index({ "orderUnits.refundHistory.mediatorId": 1 });
orderSchema.index({ "orderUnits.assignedExecutiveId": 1, createdAt: -1 });
orderSchema.index({ "orderUnits.transferredByExecutiveId": 1, createdAt: -1 });
orderSchema.index({ "summary.unassigned": 1, teamCode: 1 });
orderSchema.index({ "summary.assigned": 1, teamCode: 1 });
orderSchema.index({ "summary.inProgress": 1, teamCode: 1 });
orderSchema.index({ "summary.pendingRefund": 1, teamCode: 1 });
orderSchema.index({ "summary.completed": 1, teamCode: 1 });
orderSchema.index({ "orderUnits.orderId": 1 });
orderSchema.index({ createdAt: -1 });

const Order = mongoose.model("Order", orderSchema);
module.exports = Order;
