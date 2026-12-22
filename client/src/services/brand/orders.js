import api from "../api";

export const fetchBrandOrders = () => {
    return api.get("/brand/order");
};

export const updateBrandUnitType = (orderId, unitId, unitType) => {
    return api.patch(`/brand/order/${orderId}/unit/${unitId}/type`, { unitType });
};

export const moveBrandOrderToAllCampaigns = (orderId) => {
    return api.patch(`/brand/order/${orderId}/move-to-campaigns`);
};

export const bulkUpdateBrandUnitTypes = (items, unitType) => {
    return api.patch("/brand/units/bulk-type", { items, unitType });
};

export const reportBrandUnitIssue = (orderId, unitId, { reason, details }) => {
    return api.patch(`/brand/order/${orderId}/unit/${unitId}/report-issue`, { reason, details });
};

export const resolveBrandUnitIssue = (orderId, unitId) => {
    return api.patch(`/brand/order/${orderId}/unit/${unitId}/resolve-issue`);
};

export const clearBrandUnitIssue = (orderId, unitId) => {
    return api.patch(`/brand/order/${orderId}/unit/${unitId}/clear-issue`);
};

export const createBrandOrder = (formData) => {
    return api.post("/brand/orders", formData, {
        headers: {
            "Content-Type": "multipart/form-data",
        },
    });
};

export const submitBrandBatchPayment = (orderId, formData) => {
    return api.post(`/brand/order/${orderId}/submit-payment`, formData, {
        headers: {
            "Content-Type": "multipart/form-data",
        },
    });
};

export const submitCombinedBrandBatchPayment = (formData) => {
    return api.post("/brand/orders/combined-payment", formData, {
        headers: {
            "Content-Type": "multipart/form-data",
        },
    });
};

export const uploadBrandUnitReferenceImage = (orderId, unitId, formData) => {
    return api.post(`/brand/order/${orderId}/unit/${unitId}/reference-image`, formData, {
        headers: {
            "Content-Type": "multipart/form-data",
        },
    });
};

export const bulkUploadBrandUnitReferenceImages = (formData) => {
    return api.post("/brand/units/bulk-reference-image", formData, {
        headers: {
            "Content-Type": "multipart/form-data",
        },
    });
};

export const deleteBrandUnitReferenceImage = (orderId, unitId, imageUrl = null) => {
    return api.delete(`/brand/order/${orderId}/unit/${unitId}/reference-image`, {
        data: imageUrl ? { imageUrl } : {},
    });
};

export const fetchBrandPaymentHistory = () => {
    return api.get("/brand/payment-history");
};

export const resubmitBrandOrder = (orderId, formData) => {
    return api.put(`/brand/order/${orderId}/resubmit`, formData, {
        headers: {
            "Content-Type": "multipart/form-data",
        },
    });
};

export const toggleBrandCampaignStatus = (orderId, status) => {
    return api.patch(`/brand/order/${orderId}/campaign-status`, { status });
};
