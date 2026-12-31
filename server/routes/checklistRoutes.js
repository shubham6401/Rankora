const express = require("express");
const router = express.Router();
const verifyToken = require("../middleware/authMiddleware");
const { authorizeRoles } = require("../middleware/roleMiddleware");
const {
    getMyDailyChecklist,
    toggleChecklistTask,
    getMyChecklistHistory,
    getTeamChecklists,
    getMediatorChecklistHistory,
    nudgeMediatorChecklist,
} = require("../controllers/checklistController");

router.use(verifyToken);

// Mediator daily checklist routes
router.get("/my-today", getMyDailyChecklist);
router.patch("/my-today/task/:taskKey", toggleChecklistTask);
router.get("/my-history", getMyChecklistHistory);

// Executive oversight & nudge routes
router.get("/team", authorizeRoles("executive", "admin"), getTeamChecklists);
router.get("/mediator/:mediatorId/history", authorizeRoles("executive", "admin"), getMediatorChecklistHistory);
router.post("/nudge/:mediatorId", authorizeRoles("executive", "admin"), nudgeMediatorChecklist);

module.exports = router;
