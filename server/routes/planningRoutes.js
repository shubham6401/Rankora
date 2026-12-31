const express = require("express");
const router = express.Router();
const verifyToken = require("../middleware/authMiddleware");
const { authorizeRoles } = require("../middleware/roleMiddleware");
const {
    getPlanningContext,
    getOrderPlans,
    createOrderPlan,
    updateOrderPlan,
    deleteOrderPlan,
    acknowledgeOrderPlan,
} = require("../controllers/planningController");

router.use(verifyToken);

// Both executive & mediator can view plans (mediator strictly read-only on frontend + blocked on write routes)
router.get("/", getOrderPlans);
router.get("/context", authorizeRoles("executive", "admin"), getPlanningContext);
router.post("/", authorizeRoles("executive", "admin"), createOrderPlan);
router.put("/:id", authorizeRoles("executive", "admin"), updateOrderPlan);
router.delete("/:id", authorizeRoles("executive", "admin"), deleteOrderPlan);
router.post("/:id/acknowledge", acknowledgeOrderPlan);

module.exports = router;
