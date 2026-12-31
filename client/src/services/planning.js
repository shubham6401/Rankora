import api from "./api";

export const fetchOrderPlans = (status = "all") => {
    return api.get("/planning", { params: { status } });
};

export const fetchPlanningContext = () => {
    return api.get("/planning/context");
};

export const createOrderPlan = (data) => {
    return api.post("/planning", data);
};

export const updateOrderPlan = (id, data) => {
    return api.put(`/planning/${id}`, data);
};

export const deleteOrderPlan = (id) => {
    return api.delete(`/planning/${id}`);
};

export const acknowledgeOrderPlan = (id, note = "") => {
    return api.post(`/planning/${id}/acknowledge`, { note });
};
