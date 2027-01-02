const Order = require("../models/order");

// ==========================================
// GET SINGLE ORDER DETAILS
// ==========================================
const getOrderById = async (req, res, next) => {
    try {
        const { id } = req.params;

        let order = await Order.findById(id)
            .populate("brandUserId", "name brand role")
            .populate("createdBy", "name")
            .populate("orderUnits.mediatorId", "name mediatorCode teamCode");

        // If not found by master order ID, search by orderUnits ID
        let matchingUnit = null;
        if (!order) {
            order = await Order.findOne({ "orderUnits._id": id })
                .populate("brandUserId", "name brand role")
                .populate("createdBy", "name")
                .populate("orderUnits.mediatorId", "name mediatorCode teamCode");

            if (order) {
                matchingUnit = order.orderUnits.find((u) => u._id.toString() === id);
            }
        }

        if (!order) {
            return res.status(404).json({
                success: false,
                message: "Order not found",
            });
        }

        const orderObj = typeof order.toObject === "function" ? order.toObject() : { ...order };

        // Scope order units for receiving executives so only their transferred quantity is visible
        if (req.user?.role === "executive" && !req.user?.isSuperAdmin) {
            const userIdStr = req.user.id?.toString();
            const isVerifier = Boolean(
                req.user.isVerifierExecutive ||
                req.user.teamCode === "Am11" ||
                /^Anuj Kashyap$/i.test(req.user.name || "")
            );
            if (orderObj.approvalStatus && orderObj.approvalStatus !== "approved" && !isVerifier) {
                return res.status(403).json({
                    success: false,
                    message: "This brand order batch is awaiting verification by Anuj Kashyap.",
                });
            }
            const creatorId = orderObj.createdBy?._id?.toString() || orderObj.createdBy?.toString() || "";
            const routedId = orderObj.routedToExecutiveId?._id?.toString() || orderObj.routedToExecutiveId?.toString() || "";
            const isBatchOwner =
                creatorId === userIdStr ||
                routedId === userIdStr ||
                (!routedId && orderObj.source !== "brand" && orderObj.teamCode === req.user.teamCode);

            if (!isBatchOwner && Array.isArray(orderObj.orderUnits)) {
                const scopedUnits = orderObj.orderUnits.filter(
                    (u) => (u.assignedExecutiveId?._id?.toString() || u.assignedExecutiveId?.toString() || "") === userIdStr
                );
                if (scopedUnits.length === 0) {
                    return res.status(403).json({
                        success: false,
                        message: "Access denied: this order batch belongs to another team.",
                    });
                }
                orderObj.orderUnits = scopedUnits;
                orderObj.quantity = scopedUnits.length;
                orderObj.isTransferredScoped = true;
            }
        } else if (req.user?.role === "mediator") {
            const medIdStr = req.user.id?.toString();
            const medUnits = Array.isArray(orderObj.orderUnits)
                ? orderObj.orderUnits.filter(
                      (u) => (u.mediatorId?._id?.toString() || u.mediatorId?.toString() || "") === medIdStr
                  )
                : [];
            if (medUnits.length === 0) {
                return res.status(403).json({
                    success: false,
                    message: "Access denied: no units from this order are assigned to you.",
                });
            }
            orderObj.orderUnits = medUnits;
            orderObj.quantity = medUnits.length;
        } else if (req.user?.role === "brand") {
            const brandIdStr = req.user.id?.toString();
            const orderBrandUserId = orderObj.brandUserId?._id?.toString() || orderObj.brandUserId?.toString() || "";
            const matchesBrandUser = orderBrandUserId && orderBrandUserId === brandIdStr;
            const matchesBrandName =
                req.user.brand &&
                orderObj.brand &&
                orderObj.brand.trim().toLowerCase() === req.user.brand.trim().toLowerCase();
            if (!matchesBrandUser && !matchesBrandName) {
                return res.status(403).json({
                    success: false,
                    message: "Access denied: this order belongs to a different brand.",
                });
            }
        } else if (req.user?.role !== "admin" && !req.user?.isSuperAdmin) {
            return res.status(403).json({
                success: false,
                message: "Access denied.",
            });
        }

        // Provide backward compatibility fields for DisplayOrder.jsx
        const primaryUnit = matchingUnit || orderObj.orderUnits?.[0] || {};
        orderObj.orderId = orderObj.orderId || primaryUnit.orderId || null;
        orderObj.orderedScreenshot = orderObj.orderedScreenshot || primaryUnit.orderedScreenshot || null;
        orderObj.expectedArrivalDate = orderObj.expectedArrivalDate || primaryUnit.expectedArrivalDate || null;
        orderObj.address = orderObj.address || primaryUnit.address || null;
        orderObj.reviewerName = orderObj.reviewerName || primaryUnit.reviewerName || null;
        orderObj.orderReceivedOn = orderObj.orderReceivedOn || primaryUnit.orderReceivedOn || null;
        orderObj.season = orderObj.season || primaryUnit.season || null;
        orderObj.status = orderObj.status || primaryUnit.status || "unassigned";
        orderObj.assignedTo = primaryUnit.mediatorId || null;
        orderObj.postDeliveryDetails = primaryUnit.postDeliveryDetails || { success: false };

        // Redact internal unitType specifications (warehouse/empty) for mediator users
        if (req.user?.role === "mediator") {
            delete orderObj.unitType;
            if (Array.isArray(orderObj.orderUnits)) {
                orderObj.orderUnits = orderObj.orderUnits.map((u) => {
                    delete u.unitType;
                    return u;
                });
            }
        }

        return res.status(200).json({
            success: true,
            message: "Order fetched successfully",
            order: orderObj,
        });
    } catch (err) {
        next(err);
    }
};

// ==========================================
// GET USER ORDER HISTORY
// ==========================================
const getOrderHistory = async (req, res, next) => {
    try {
        const user = req.user;
        let query = {};

        if (user.role === "executive") {
            query = user.teamCode ? { teamCode: user.teamCode } : { createdBy: user.id };
        } else if (user.role === "mediator") {
            query = { "orderUnits.mediatorId": user.id };
        } else if (user.role === "brand") {
            query = {
                $or: [
                    { brandUserId: user.id },
                    ...(user.brand ? [{ brand: user.brand }] : []),
                ],
            };
        } else {
            query = { createdBy: user.id };
        }

        const orders = await Order.find(query)
            .populate("brandUserId", "name brand role")
            .populate("createdBy", "name")
            .populate("orderUnits.mediatorId", "name mediatorCode teamCode")
            .sort({ createdAt: -1 });

        // Redact internal unitType specifications (warehouse/empty) for mediator users
        let sanitizedOrders = orders;
        if (user.role === "mediator") {
            sanitizedOrders = orders.map((o) => {
                const obj = typeof o.toObject === "function" ? o.toObject() : { ...o };
                delete obj.unitType;
                if (Array.isArray(obj.orderUnits)) {
                    obj.orderUnits = obj.orderUnits.map((u) => {
                        delete u.unitType;
                        return u;
                    });
                }
                return obj;
            });
        }

        return res.status(200).json({
            success: true,
            message: "Order fetched successfully",
            orders: sanitizedOrders,
        });
    } catch (err) {
        next(err);
    }
};

module.exports = {
    getOrderById,
    getOrderHistory,
};
