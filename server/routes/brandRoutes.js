const express = require("express");
const router = express.Router();
const verifyToken = require("../middleware/authMiddleware");
const { authorizeRoles } = require("../middleware/roleMiddleware");
const { upload } = require("../config/cloudinary");
const {
    getBrandOrders,
    createBrandOrder,
    submitBrandBatchPayment,
    submitCombinedBrandBatchPayment,
    uploadUnitReferenceImage,
    bulkUploadUnitReferenceImages,
    deleteUnitReferenceImage,
    getBrandPaymentHistory,
    resubmitBrandOrder,
    toggleBrandCampaignStatus,
    updateUnitType,
    bulkUpdateUnitTypes,
    reportUnitIssue,
    resolveUnitIssue,
    clearUnitIssue,
    moveOrderToAllCampaigns,
} = require("../controllers/brandController");

// All brand routes require token verification & brand/admin role
router.use(verifyToken, authorizeRoles("brand", "admin"));

router.get("/order", getBrandOrders);
router.get("/orders", getBrandOrders);
router.get("/payment-history", getBrandPaymentHistory);
router.post("/order", upload.single("paymentScreenshot"), createBrandOrder);
router.post("/orders", upload.single("paymentScreenshot"), createBrandOrder);
router.post("/order/:orderId/submit-payment", upload.single("paymentScreenshot"), submitBrandBatchPayment);
router.post("/orders/combined-payment", upload.single("paymentScreenshot"), submitCombinedBrandBatchPayment);
router.post("/order/:orderId/unit/:unitId/reference-image", upload.array("images", 5), uploadUnitReferenceImage);
router.post("/units/bulk-reference-image", upload.array("images", 5), bulkUploadUnitReferenceImages);
router.delete("/order/:orderId/unit/:unitId/reference-image", deleteUnitReferenceImage);
router.put("/order/:orderId/resubmit", upload.single("paymentScreenshot"), resubmitBrandOrder);
router.patch("/order/:orderId/status", toggleBrandCampaignStatus);
router.patch("/order/:orderId/campaign-status", toggleBrandCampaignStatus);
router.patch("/order/:orderId/unit/:unitId/type", updateUnitType);
router.patch("/units/bulk-type", bulkUpdateUnitTypes);
router.patch("/order/:orderId/unit/:unitId/report-issue", reportUnitIssue);
router.patch("/order/:orderId/unit/:unitId/resolve-issue", resolveUnitIssue);
router.patch("/order/:orderId/unit/:unitId/clear-issue", clearUnitIssue);
router.patch("/order/:orderId/move-to-campaigns", moveOrderToAllCampaigns);

module.exports = router;
