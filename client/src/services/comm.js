import api from "./api";

export const fetchUnreadComm = () => {
    return api.get("/comm/unread");
};

export const markPopupsSeen = (notificationIds = []) => {
    return api.post("/comm/popups/seen", { notificationIds });
};

export const markNotificationsRead = (notificationIds = []) => {
    return api.post("/comm/notifications/read", { notificationIds });
};

export const fetchChatThreads = () => {
    return api.get("/comm/threads");
};

export const fetchChatMessages = (peerId) => {
    return api.get(`/comm/messages/${peerId}`);
};

export const sendChatMessage = (payload) => {
    return api.post("/comm/messages", payload);
};
