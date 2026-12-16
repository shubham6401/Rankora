const express = require("express");
const router = express.Router();
const verifyToken = require("../middleware/authMiddleware");
const { upload } = require("../config/cloudinary");
const {
    getBrandOrders,
    createBrandOrder,
    submitBrandBatchPayment,
    resubmitBrandOrder,
    toggleBrandCampaignStatus,
    updateUnitType,
    bulkUpdateUnitTypes,
    reportUnitIssue,
    resolveUnitIssue,
    clearUnitIssue,
    moveOrderToAllCampaigns,
} = require("../controllers/brandController");

// All brand routes require token verification
router.use(verifyToken);

router.get("/order", getBrandOrders);
router.get("/orders", getBrandOrders);
router.post("/order", upload.single("paymentScreenshot"), createBrandOrder);
router.post("/orders", upload.single("paymentScreenshot"), createBrandOrder);
router.post("/order/:orderId/submit-payment", upload.single("paymentScreenshot"), submitBrandBatchPayment);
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
