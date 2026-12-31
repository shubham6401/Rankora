import api from "./api";

export const fetchMyDailyChecklist = (date = null) => {
    return api.get("/checklists/my-today", { params: date ? { date } : {} });
};

export const toggleMyChecklistTask = (taskKey, payload = {}) => {
    return api.patch(`/checklists/my-today/task/${encodeURIComponent(taskKey)}`, payload);
};

export const fetchMyChecklistHistory = (params = {}) => {
    return api.get("/checklists/my-history", { params });
};

export const fetchTeamDailyChecklists = (date = null) => {
    return api.get("/checklists/team", { params: date ? { date } : {} });
};

export const fetchMediatorChecklistHistory = (mediatorId) => {
    return api.get(`/checklists/mediator/${mediatorId}/history`);
};

export const nudgeMediatorFromChecklist = (mediatorId, payload = {}) => {
    return api.post(`/checklists/nudge/${mediatorId}`, payload);
};
