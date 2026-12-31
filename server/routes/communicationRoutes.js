const express = require("express");
const router = express.Router();
const verifyToken = require("../middleware/authMiddleware");
const {
    getUnreadSummary,
    markPopupsSeen,
    markNotificationsRead,
    getChatThreads,
    getMessagesWithPeer,
    sendChatMessage,
} = require("../controllers/communicationController");

router.use(verifyToken);

router.get("/unread", getUnreadSummary);
router.post("/popups/seen", markPopupsSeen);
router.post("/notifications/read", markNotificationsRead);
router.get("/threads", getChatThreads);
router.get("/messages/:peerId", getMessagesWithPeer);
router.post("/messages", sendChatMessage);

module.exports = router;
