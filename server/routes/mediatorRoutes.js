const express = require("express");
const router = express.Router();
const verifyToken = require("../middleware/authMiddleware");
const { authorizeRoles } = require("../middleware/roleMiddleware");
const { upload } = require("../config/cloudinary");
const {
    getNewOrders,
    acceptOrder,
    rejectOrder,
    batchAcceptOrders,
    batchRejectOrders,
    returnOrderUnit,
    getPendingPaymentOrders,
    submitMediatorPayment,
    getPendingOrders,
    submitOrderDetails,
    getRefundPendingOrders,
    submitRefundDetails,
    getPendingVerificationOrders,
    getPendingReviewVerificationOrders,
    resubmitUnitReview,
    getCompletedOrders,
    getSettledOrders,
    getMediatorSummary,
    confirmSettlementPayment,
    getMediatorEarnings,
    submitReturnRefundProofForUnit,
    getMediatorPlatformIds,
    addMediatorPlatformId,
    updateMediatorPlatformId,
    deleteMediatorPlatformId,
    getMediatorTrackedOrders,
} = require("../controllers/mediatorController");

// All mediator routes require token verification & mediator/admin role
router.use(verifyToken, authorizeRoles("mediator", "admin"));

// Feature 1: Mediator Platform IDs Management
router.get("/ids", getMediatorPlatformIds);
router.post("/ids", addMediatorPlatformId);
router.put("/ids/:id", updateMediatorPlatformId);
router.delete("/ids/:id", deleteMediatorPlatformId);

// Feature 3: Mediator Command Center / Tracker
router.get("/tracker", getMediatorTrackedOrders);

router.get("/summary", getMediatorSummary);
router.get("/orders/all", getMediatorSummary);
router.get("/new/orders", getNewOrders);
router.post("/order/accept/:orderId", acceptOrder);
router.post("/order/in_progress/:orderId", acceptOrder); // backward compatibility
router.post("/order/reject/:orderId", rejectOrder);
router.post("/order/batch-accept", batchAcceptOrders);
router.post("/order/batch-reject", batchRejectOrders);
router.post("/order/return/:unitId", returnOrderUnit);
router.get("/orders/pending_payment", getPendingPaymentOrders);
router.post(
    "/order/submit-payment/:orderId",
    upload.single("mediatorPaymentScreenshot"),
    submitMediatorPayment
);
router.get("/orders/pending", getPendingOrders);

// Upload single screenshot for order submission
router.post(
    "/order/submit/:id",
    upload.single("orderedScreenshot"),
    submitOrderDetails
);

router.get("/orders/refund_pending", getRefundPendingOrders);

// Upload review, invoice, and seller feedback screenshots for refund submission
router.post(
    "/refund/submit/:id",
    upload.fields([
        { name: "productReviewScreenshot", maxCount: 1 },
        { name: "invoiceScreenshot", maxCount: 1 },
        { name: "sellerFeedbackScreenShot", maxCount: 1 },
    ]),
    submitRefundDetails
);

router.get("/orders/pending_verification", getPendingVerificationOrders);
router.get("/orders/pending_review_verification", getPendingReviewVerificationOrders);
router.post(
    "/review/resubmit/:id",
    upload.single("productReviewScreenshot"),
    resubmitUnitReview
);
router.get("/orders/completed", getCompletedOrders);
router.get("/orders/settled", getSettledOrders);
router.post("/order/confirm-settlement", confirmSettlementPayment);
router.post("/orders/confirm-settlement", confirmSettlementPayment);
router.get("/earnings", getMediatorEarnings);
router.post("/return-refund-submit", upload.single("paymentScreenshot"), submitReturnRefundProofForUnit);

module.exports = router;
