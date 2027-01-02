const { resolveInclusiveUnitPrice } = require("./platformFees");

const ACTIVE_OR_DONE_STATUSES = new Set([
    "assigned",
    "in_progress",
    "pending_refund",
    "pending_verification",
    "pending_review_verification",
    "completed",
]);

/**
 * Computes the complete, reconciled financial & pipeline ledger for a mediator
 * across all order assignments, return/refund histories, and direct balance transfers.
 */
const computeMediatorLedger = ({
    mediatorUser,
    orders = [],
    balanceTransactions = [],
    perspective = "mediator", // "mediator" | "executive"
}) => {
    const medIdStr = (mediatorUser?._id || mediatorUser?.id || mediatorUser)?.toString();
    const commissionPerOrder = Number(mediatorUser?.commissionPerOrder ?? 30);

    // Stage Buckets (funded units currently held + historically returned units)
    let totalUnitsAssigned = 0;
    let awaitingAdvanceCount = 0;
    let awaitingAdvanceValue = 0;

    let assignedPendingAcceptCount = 0;
    let assignedPendingAcceptAdvance = 0;
    let assignedPendingAcceptValue = 0;

    let inProgressCount = 0;
    let inProgressAdvance = 0;
    let inProgressValue = 0;

    let pendingRefundCount = 0;
    let pendingRefundAdvance = 0;
    let pendingRefundValue = 0;

    let pendingVerificationCount = 0;
    let pendingVerificationAdvance = 0;
    let pendingVerificationValue = 0;

    let pendingReviewVerificationCount = 0;
    let pendingReviewVerificationAdvance = 0;
    let pendingReviewVerificationValue = 0;

    let completedUnitsCount = 0;
    let completedAdvance = 0;
    let completedValue = 0;

    let cancelledCount = 0;
    let cancelledAdvanceValue = 0;
    let cancelledValue = 0;
    let refundReturnedVerifiedCount = 0;
    let refundReturnedVerifiedValue = 0;
    let refundReturnPendingCount = 0;
    let refundReturnPendingValue = 0;
    let refundProofPendingVerifyCount = 0;
    let refundProofPendingVerifyValue = 0;
    let refundAwaitingProofCount = 0;
    let refundAwaitingProofValue = 0;

    let settledUnitsCount = 0;
    let pendingConfirmationUnitsCount = 0;
    let unsettledUnitsCount = 0;
    let totalSettledAmount = 0;
    let totalPendingConfirmationAmount = 0;
    let estimatedUnsettledAmount = 0;

    let totalAdvanceSentForOrders = 0;
    let placedOrdersCount = 0;
    let placedOrdersValue = 0;
    let placedOrdersAdvance = 0;
    let totalOrderValue = 0;

    const payoutUnitsList = [];
    const paymentHistory = [];
    const stageUnits = {
        awaitingAdvance: [],
        assigned: [],
        inProgress: [],
        pendingRefund: [],
        pendingVerification: [],
        pendingReviewVerification: [],
        completed: [],
        cancelledReturned: [],
    };
    const placedPriceVarianceUnits = [];
    const placedPriceSavingsUnits = [];
    const placedPriceHikesUnits = [];
    let placedPriceSavingsTotal = 0;
    let placedPriceHikesTotal = 0;
    const cancelledVarianceUnits = [];
    const refundAwaitingProofUnits = [];
    const refundProofPendingVerifyUnits = [];
    let verifiedBalanceTxCount = 0;

    const recordPlacedVariance = (item, baseAmt, actualAmt) => {
        if (Math.round((baseAmt - actualAmt) * 100) === 0) return;
        placedPriceVarianceUnits.push(item);
        if (baseAmt > actualAmt) {
            placedPriceSavingsTotal += baseAmt - actualAmt;
            placedPriceSavingsUnits.push(item);
        } else {
            placedPriceHikesTotal += actualAmt - baseAmt;
            placedPriceHikesUnits.push(item);
        }
    };

    const dirAdvance = perspective === "executive" ? "to_mediator" : "in";
    const dirReturn = perspective === "executive" ? "from_mediator" : "out";
    const dirCommission = perspective === "executive" ? "commission" : "in";

    const buildBaseUnitItem = (order, unit, extra = {}) => ({
        unitId: String(unit._id),
        orderDocId: String(order._id),
        productName: order.productName,
        brand: order.brand,
        orderPlatform: order.orderPlatform,
        orderId: unit.orderId || null,
        reviewerName: unit.reviewerName || null,
        currentStatus: unit.status || "unassigned",
        assignedAt: unit.assignedAt || null,
        orderedAt: unit.orderedAt || null,
        completedAt: unit.completedAt || null,
        ...extra,
    });

    const recordCancelledEntry = ({
        order,
        unit,
        historyId = null,
        sourceType,
        advAmt,
        refVal,
        paymentStatus,
        paymentScreenshot,
        paymentMessage,
        returnReason,
        returnedAt,
        verifiedAt,
        advanceDate,
        isReassignedAway = false,
    }) => {
        cancelledCount++;
        cancelledAdvanceValue += advAmt;
        cancelledValue += refVal;

        const hasShot = Boolean(paymentScreenshot);
        const isVerified = paymentStatus === "verified" || (isReassignedAway && paymentStatus !== "rejected");
        const normalizedStatus = isVerified
            ? "verified"
            : hasShot && paymentStatus !== "rejected"
              ? "pending_verification"
              : "awaiting_proof";

        if (isVerified) {
            refundReturnedVerifiedCount++;
            refundReturnedVerifiedValue += refVal;
            paymentHistory.push({
                id: `${order._id}-${unit._id}-refv-${historyId || medIdStr}`,
                type: "refund_return",
                direction: dirReturn,
                label:
                    perspective === "executive"
                        ? `Verified Refund Return • ${order.productName}`
                        : `Refund Returned • ${order.productName}`,
                amount: refVal,
                status: "verified",
                date: verifiedAt || returnedAt || advanceDate || order.updatedAt,
                note: paymentMessage || returnReason || "",
                screenshot: paymentScreenshot || null,
                counterparty: perspective === "executive" ? mediatorUser?.name || "Mediator" : order.executiveName || "Executive",
            });
        } else {
            refundReturnPendingCount++;
            refundReturnPendingValue += refVal;
            if (normalizedStatus === "pending_verification") {
                refundProofPendingVerifyCount++;
                refundProofPendingVerifyValue += refVal;
                paymentHistory.push({
                    id: `${order._id}-${unit._id}-refp-${historyId || medIdStr}`,
                    type: "refund_return",
                    direction: dirReturn,
                    label: `Pending Refund Return • ${order.productName}`,
                    amount: refVal,
                    status: "pending",
                    date: returnedAt || order.updatedAt,
                    note: paymentMessage || returnReason || "",
                    screenshot: paymentScreenshot || null,
                    counterparty: perspective === "executive" ? mediatorUser?.name || "Mediator" : order.executiveName || "Executive",
                });
            } else {
                refundAwaitingProofCount++;
                refundAwaitingProofValue += refVal;
            }
        }

        const reassignedToName =
            isReassignedAway && unit.mediatorId && typeof unit.mediatorId === "object"
                ? unit.mediatorId.name || unit.mediatorId.mediatorCode || "Another Mediator"
                : isReassignedAway && unit.mediatorId
                  ? "Another Mediator"
                  : null;

        const cancelledUnitItem = buildBaseUnitItem(order, unit, {
            historyId: historyId ? String(historyId) : null,
            sourceType,
            advanceAmount: advAmt,
            actualPrice: refVal,
            refundAmount: refVal,
            paymentStatus: normalizedStatus,
            rawPaymentStatus: paymentStatus || null,
            paymentScreenshot: paymentScreenshot || null,
            paymentMessage: paymentMessage || "",
            returnReason: returnReason || "Cancelled / Returned",
            returnedAt: returnedAt || null,
            verifiedAt: verifiedAt || null,
            isReassignedAway,
            reassignedToName,
            heldDelta: Number((advAmt - refVal).toFixed(2)),
        });

        stageUnits.cancelledReturned.push(cancelledUnitItem);
        if (!isVerified) {
            if (normalizedStatus === "pending_verification") {
                refundProofPendingVerifyUnits.push(cancelledUnitItem);
            } else {
                refundAwaitingProofUnits.push(cancelledUnitItem);
            }
        }
        if (Math.round((advAmt - refVal) * 100) !== 0) {
            cancelledVarianceUnits.push(cancelledUnitItem);
        }
    };

    orders.forEach((order) => {
        const basePrice = resolveInclusiveUnitPrice(order) || parseFloat(order.price) || 0;
        (order.orderUnits || []).forEach((unit) => {
            const uMedId = (unit.mediatorId?._id || unit.mediatorId)?.toString();
            const uRefundMedId = (unit.refundedByMediatorId?._id || unit.refundedByMediatorId)?.toString();

            const isCurrentAssignee = Boolean(uMedId && uMedId === medIdStr);
            let handledRefundHistoryForMed = false;

            // 1. Evaluate immutable refundHistory entries for this mediator first
            if (Array.isArray(unit.refundHistory) && unit.refundHistory.length > 0) {
                unit.refundHistory.forEach((entry) => {
                    const hMedId = (entry.mediatorId?._id || entry.mediatorId)?.toString();
                    if (hMedId !== medIdStr) return;

                    handledRefundHistoryForMed = true;
                    const advAmt = Number(entry.advanceAmount ?? basePrice) || 0;
                    const refVal = Number(entry.refundAmount ?? advAmt) || 0;

                    totalUnitsAssigned++;
                    totalOrderValue += advAmt;
                    totalAdvanceSentForOrders += advAmt;
                    paymentHistory.push({
                        id: `${order._id}-${unit._id}-histadv-${entry._id}`,
                        type: "order_advance",
                        direction: dirAdvance,
                        label:
                            perspective === "executive"
                                ? `Order Advance Sent • ${order.productName}`
                                : `Advance Received • ${order.productName}`,
                        amount: advAmt,
                        status: "verified",
                        date: entry.submittedAt || order.createdAt,
                        note: `Returned Unit (${entry.returnReason || "Refund"})`,
                        screenshot: null,
                        counterparty: perspective === "executive" ? mediatorUser?.name || "Mediator" : order.executiveName || "Executive",
                    });

                    recordCancelledEntry({
                        order,
                        unit,
                        historyId: entry._id,
                        sourceType: "refund_history",
                        advAmt,
                        refVal,
                        paymentStatus: entry.paymentStatus || "pending",
                        paymentScreenshot: entry.paymentScreenshot || null,
                        paymentMessage: entry.paymentMessage || "",
                        returnReason: entry.returnReason || "Cancelled / Returned",
                        returnedAt: entry.submittedAt || entry.rejectedAt || order.updatedAt,
                        verifiedAt: entry.verifiedAt || null,
                        advanceDate: entry.submittedAt || order.createdAt,
                        isReassignedAway: Boolean(uMedId && uMedId !== medIdStr),
                    });
                });
            }

            // 2. Legacy reassigned past-refunder tracking (before refundHistory schema)
            const isLegacyPastRefunder = !isCurrentAssignee && uRefundMedId === medIdStr && !handledRefundHistoryForMed;
            if (isLegacyPastRefunder) {
                totalUnitsAssigned++;
                totalOrderValue += basePrice;
                totalAdvanceSentForOrders += basePrice;
                paymentHistory.push({
                    id: `${order._id}-${unit._id}-adv-${medIdStr}`,
                    type: "order_advance",
                    direction: dirAdvance,
                    label:
                        perspective === "executive"
                            ? `Order Advance Sent • ${order.productName}`
                            : `Advance Received • ${order.productName}`,
                    amount: basePrice,
                    status: "verified",
                    date: unit.paymentSentAt || unit.assignedAt || order.createdAt,
                    note: unit.paymentMessage || `Order ${unit.orderId || order.brand}`,
                    screenshot: unit.paymentScreenshot || null,
                    counterparty: perspective === "executive" ? mediatorUser?.name || "Mediator" : order.executiveName || "Executive",
                });

                const refVal = Number(unit.actualRefundAmount ?? basePrice) || 0;
                recordCancelledEntry({
                    order,
                    unit,
                    sourceType: "legacy_refunded",
                    advAmt: basePrice,
                    refVal,
                    paymentStatus: unit.mediatorPaymentStatus || null,
                    paymentScreenshot: unit.mediatorPaymentScreenshot || null,
                    paymentMessage: unit.mediatorMessage || "",
                    returnReason: unit.returnReason || "Cancelled / Returned",
                    returnedAt: unit.mediatorPaymentSentAt || unit.rejectedAt || order.updatedAt,
                    verifiedAt: unit.mediatorPaymentStatus === "verified" ? unit.mediatorPaymentSentAt || order.updatedAt : null,
                    advanceDate: unit.paymentSentAt || unit.assignedAt || order.createdAt,
                    isReassignedAway: Boolean(uMedId && uMedId !== medIdStr),
                });
                return;
            }

            if (!isCurrentAssignee) return;

            const actualPrice =
                parseFloat(
                    unit.purchasePrice !== undefined && unit.purchasePrice !== null
                        ? unit.purchasePrice
                        : unit.totalPurchasedAmount !== undefined && unit.totalPurchasedAmount !== null
                          ? unit.totalPurchasedAmount
                          : basePrice
                ) || basePrice;

            // Unfunded pending_payment slot (Executive assigned without sending advance screenshot yet)
            const isUnfundedPendingAdvance =
                unit.status === "pending_payment" &&
                !unit.paymentScreenshot &&
                !unit.paymentSentAt &&
                !unit.rejectedAt &&
                !unit.returnReason &&
                uRefundMedId !== medIdStr;

            if (isUnfundedPendingAdvance) {
                awaitingAdvanceCount++;
                awaitingAdvanceValue += basePrice;
                stageUnits.awaitingAdvance.push(
                    buildBaseUnitItem(order, unit, {
                        advanceAmount: basePrice,
                        actualPrice: basePrice,
                    })
                );
                return;
            }

            // Current assignee funded unit
            totalUnitsAssigned++;
            totalOrderValue += actualPrice;

            const hadAdvancePayment =
                Boolean(unit.paymentScreenshot) ||
                Boolean(unit.paymentSentAt) ||
                ACTIVE_OR_DONE_STATUSES.has(unit.status) ||
                unit.status === "pending_payment";

            if (hadAdvancePayment) {
                totalAdvanceSentForOrders += basePrice;
                paymentHistory.push({
                    id: `${order._id}-${unit._id}-adv`,
                    type: "order_advance",
                    direction: dirAdvance,
                    label:
                        perspective === "executive"
                            ? `Order Advance Sent • ${order.productName}`
                            : `Advance Received • ${order.productName}`,
                    amount: basePrice,
                    status: "verified",
                    date: unit.paymentSentAt || unit.assignedAt || order.createdAt,
                    note: unit.paymentMessage || `Order ${unit.orderId || order.brand}`,
                    screenshot: unit.paymentScreenshot || null,
                    counterparty: perspective === "executive" ? mediatorUser?.name || "Mediator" : order.executiveName || "Executive",
                });
            }

            // Active or Completed statuses ALWAYS classify into their true operational stage
            // (prevents leftover returnReason from a previous mediator from polluting the current assignee's stage)
            if (unit.status === "assigned") {
                assignedPendingAcceptCount++;
                assignedPendingAcceptAdvance += basePrice;
                assignedPendingAcceptValue += actualPrice;
                stageUnits.assigned.push(buildBaseUnitItem(order, unit, { advanceAmount: basePrice, actualPrice }));
                return;
            }

            if (unit.status === "in_progress") {
                inProgressCount++;
                inProgressAdvance += basePrice;
                inProgressValue += actualPrice;
                placedOrdersCount++;
                placedOrdersAdvance += basePrice;
                placedOrdersValue += actualPrice;
                const item = buildBaseUnitItem(order, unit, { advanceAmount: basePrice, actualPrice, heldDelta: Number((basePrice - actualPrice).toFixed(2)) });
                stageUnits.inProgress.push(item);
                if (hadAdvancePayment) recordPlacedVariance(item, basePrice, actualPrice);
                return;
            }

            if (unit.status === "pending_refund") {
                pendingRefundCount++;
                pendingRefundAdvance += basePrice;
                pendingRefundValue += actualPrice;
                placedOrdersCount++;
                placedOrdersAdvance += basePrice;
                placedOrdersValue += actualPrice;
                const item = buildBaseUnitItem(order, unit, { advanceAmount: basePrice, actualPrice, heldDelta: Number((basePrice - actualPrice).toFixed(2)) });
                stageUnits.pendingRefund.push(item);
                if (hadAdvancePayment) recordPlacedVariance(item, basePrice, actualPrice);
                return;
            }

            if (unit.status === "pending_verification") {
                pendingVerificationCount++;
                pendingVerificationAdvance += basePrice;
                pendingVerificationValue += actualPrice;
                placedOrdersCount++;
                placedOrdersAdvance += basePrice;
                placedOrdersValue += actualPrice;
                const item = buildBaseUnitItem(order, unit, { advanceAmount: basePrice, actualPrice, heldDelta: Number((basePrice - actualPrice).toFixed(2)) });
                stageUnits.pendingVerification.push(item);
                if (hadAdvancePayment) recordPlacedVariance(item, basePrice, actualPrice);
                return;
            }

            if (unit.status === "pending_review_verification") {
                pendingReviewVerificationCount++;
                pendingReviewVerificationAdvance += basePrice;
                pendingReviewVerificationValue += actualPrice;
                placedOrdersCount++;
                placedOrdersAdvance += basePrice;
                placedOrdersValue += actualPrice;
                const item = buildBaseUnitItem(order, unit, { advanceAmount: basePrice, actualPrice, heldDelta: Number((basePrice - actualPrice).toFixed(2)) });
                stageUnits.pendingReviewVerification.push(item);
                if (hadAdvancePayment) recordPlacedVariance(item, basePrice, actualPrice);
                return;
            }

            if (unit.status === "completed") {
                completedUnitsCount++;
                completedAdvance += basePrice;
                completedValue += actualPrice;
                placedOrdersCount++;
                placedOrdersAdvance += basePrice;
                placedOrdersValue += actualPrice;
                const item = buildBaseUnitItem(order, unit, { advanceAmount: basePrice, actualPrice, heldDelta: Number((basePrice - actualPrice).toFixed(2)) });
                stageUnits.completed.push(item);
                if (hadAdvancePayment) recordPlacedVariance(item, basePrice, actualPrice);

                const unitRate =
                    unit.settlementStatus === "settled" || unit.settlementStatus === "pending_confirmation"
                        ? parseFloat(unit.settlementAmount ?? commissionPerOrder)
                        : commissionPerOrder;

                const payoutItem = {
                    _id: unit._id,
                    orderDocId: order._id,
                    productName: order.productName,
                    brand: order.brand,
                    orderPlatform: order.orderPlatform,
                    productLink: order.productLink,
                    price: actualPrice,
                    baseAdvancePrice: basePrice,
                    orderId: unit.orderId || "N/A",
                    reviewerName: unit.reviewerName || "N/A",
                    settlementStatus: unit.settlementStatus || "unsettled",
                    settlementAmount: unitRate,
                    settlementScreenshot: unit.settlementScreenshot || null,
                    settlementMessage: unit.settlementMessage || null,
                    settlementBatchId: unit.settlementBatchId || null,
                    settledAt: unit.settledAt || null,
                    mediatorConfirmedAt: unit.mediatorConfirmedAt || null,
                    completedAt: unit.completedAt || order.updatedAt,
                };

                payoutUnitsList.push(payoutItem);

                if (unit.settlementStatus === "settled") {
                    settledUnitsCount++;
                    const sAmt = parseFloat(unit.settlementAmount || 0);
                    totalSettledAmount += sAmt;
                    paymentHistory.push({
                        id: `${order._id}-${unit._id}-settle`,
                        type: "commission_payout",
                        direction: dirCommission,
                        label:
                            perspective === "executive"
                                ? `Commission Paid • ${unit.orderId || order.productName}`
                                : `Commission Settled • ${unit.orderId || order.productName}`,
                        amount: sAmt,
                        status: "verified",
                        date: unit.settledAt || unit.completedAt || order.updatedAt,
                        note: unit.settlementMessage || unit.settlementBatchId || "",
                        screenshot: unit.settlementScreenshot || null,
                        counterparty: perspective === "executive" ? mediatorUser?.name || "Mediator" : order.executiveName || "Executive",
                    });
                } else if (unit.settlementStatus === "pending_confirmation") {
                    pendingConfirmationUnitsCount++;
                    const pAmt = parseFloat(unit.settlementAmount || 0);
                    totalPendingConfirmationAmount += pAmt;
                    paymentHistory.push({
                        id: `${order._id}-${unit._id}-settlep`,
                        type: "commission_payout",
                        direction: dirCommission,
                        label:
                            perspective === "executive"
                                ? `Commission Payout Sent (Awaiting Confirm) • ${unit.orderId || order.productName}`
                                : `Commission Payout Sent • ${unit.orderId || order.productName}`,
                        amount: pAmt,
                        status: "pending",
                        date: unit.settledAt || unit.completedAt || order.updatedAt,
                        note: unit.settlementMessage || unit.settlementBatchId || "",
                        screenshot: unit.settlementScreenshot || null,
                        counterparty: perspective === "executive" ? mediatorUser?.name || "Mediator" : order.executiveName || "Executive",
                    });
                } else {
                    unsettledUnitsCount++;
                    estimatedUnsettledAmount += commissionPerOrder;
                }
                return;
            }

            // Remaining funded returns / pending_payment / cancelled slots currently on this mediator
            const refVal = Number(unit.actualRefundAmount ?? basePrice) || 0;
            recordCancelledEntry({
                order,
                unit,
                sourceType: "current_pending_payment",
                advAmt: basePrice,
                refVal,
                paymentStatus: unit.mediatorPaymentStatus || null,
                paymentScreenshot: unit.mediatorPaymentScreenshot || null,
                paymentMessage: unit.mediatorMessage || "",
                returnReason: unit.returnReason || "Cancelled / Returned",
                returnedAt: unit.mediatorPaymentSentAt || unit.rejectedAt || order.updatedAt,
                verifiedAt: unit.mediatorPaymentStatus === "verified" ? unit.mediatorPaymentSentAt || order.updatedAt : null,
                advanceDate: unit.paymentSentAt || unit.assignedAt || order.createdAt,
                isReassignedAway: false,
            });
        });
    });

    // Balance Transactions (Mediator <-> Executive only; exclude brand-side balance txns)
    let totalBalanceReceived = 0; // Verified Executive -> Mediator
    let totalBalanceReturned = 0; // Verified Mediator -> Executive
    let pendingIncomingBalanceCount = 0;
    let pendingIncomingBalanceAmount = 0;
    let pendingOutgoingBalanceCount = 0;
    let pendingOutgoingBalanceAmount = 0;
    const recentBalanceTransactions = [];

    balanceTransactions.forEach((tx) => {
        if (["executive_to_brand", "brand_to_executive"].includes(tx.direction)) return;
        const senderId = (tx.sender?._id || tx.sender)?.toString();
        const receiverId = (tx.receiver?._id || tx.receiver)?.toString();
        if (senderId !== medIdStr && receiverId !== medIdStr) return;

        recentBalanceTransactions.push(tx);
        const isReceiver = receiverId === medIdStr;
        const txAmt = Number(tx.amount) || 0;

        paymentHistory.push({
            id: tx._id?.toString(),
            type: isReceiver ? "balance_sent" : "balance_returned",
            direction: isReceiver ? dirAdvance : dirReturn,
            label:
                tx.reason ||
                (isReceiver
                    ? perspective === "executive"
                        ? "Direct Balance Transfer"
                        : "Balance Received"
                    : "Balance Returned"),
            amount: txAmt,
            status: tx.status,
            date: tx.verifiedAt || tx.createdAt,
            note: tx.message || "",
            screenshot: tx.paymentScreenshot || null,
            counterparty: isReceiver ? tx.sender?.name || "Executive" : tx.receiver?.name || "Executive",
        });

        if (isReceiver && tx.status === "verified") {
            totalBalanceReceived += txAmt;
            verifiedBalanceTxCount++;
        }
        if (isReceiver && tx.status === "pending") {
            pendingIncomingBalanceCount++;
            pendingIncomingBalanceAmount += txAmt;
        }
        if (!isReceiver && tx.status === "verified") {
            totalBalanceReturned += txAmt;
            verifiedBalanceTxCount++;
        }
        if (!isReceiver && tx.status === "pending") {
            pendingOutgoingBalanceCount++;
            pendingOutgoingBalanceAmount += txAmt;
        }
    });

    paymentHistory.sort((a, b) => new Date(b.date || 0) - new Date(a.date || 0));

    const netRemainingBalance = Number((totalBalanceReceived - totalBalanceReturned).toFixed(2));
    const totalCommissionEarned = Number(
        (totalSettledAmount + totalPendingConfirmationAmount + estimatedUnsettledAmount).toFixed(2)
    );
    const pendingPayoutAmount = Number((totalPendingConfirmationAmount + estimatedUnsettledAmount).toFixed(2));

    const totalCashInFromExecutive = Number((totalAdvanceSentForOrders + totalBalanceReceived).toFixed(2));
    const totalCashReturnedToExecutive = Number((refundReturnedVerifiedValue + totalBalanceReturned).toFixed(2));
    const priceVarianceOnPlaced = Number((placedOrdersValue - placedOrdersAdvance).toFixed(2));
    const netCapitalRemaining = Number(
        (totalCashInFromExecutive - placedOrdersValue - totalCashReturnedToExecutive).toFixed(2)
    );

    const activeCapital = Number(
        (inProgressValue + pendingRefundValue + pendingVerificationValue + pendingReviewVerificationValue).toFixed(2)
    );
    const activeUnits = inProgressCount + pendingRefundCount + pendingVerificationCount + pendingReviewVerificationCount;

    // Exact additive decomposition of netCapitalRemaining:
    // totalHeld = assigned + refundAwaitingProof + refundProofPendingVerify + placedPriceVariance + cancelledRefundVariance + directBalanceNet
    const heldBreakdown = {
        assigned: {
            count: assignedPendingAcceptCount,
            amount: Number(assignedPendingAcceptAdvance.toFixed(2)),
            units: stageUnits.assigned,
        },
        refundAwaitingProof: {
            count: refundAwaitingProofCount,
            amount: Number(refundAwaitingProofValue.toFixed(2)),
            units: refundAwaitingProofUnits,
        },
        refundProofPendingVerify: {
            count: refundProofPendingVerifyCount,
            amount: Number(refundProofPendingVerifyValue.toFixed(2)),
            units: refundProofPendingVerifyUnits,
        },
        placedPriceVariance: {
            count: placedPriceVarianceUnits.length,
            amount: Number((-priceVarianceOnPlaced).toFixed(2)),
            units: placedPriceVarianceUnits,
        },
        placedPriceSavings: {
            count: placedPriceSavingsUnits.length,
            amount: Number(placedPriceSavingsTotal.toFixed(2)),
            units: placedPriceSavingsUnits,
        },
        placedPriceHikes: {
            count: placedPriceHikesUnits.length,
            amount: Number(placedPriceHikesTotal.toFixed(2)),
            units: placedPriceHikesUnits,
        },
        cancelledRefundVariance: {
            count: cancelledVarianceUnits.length,
            amount: Number((cancelledAdvanceValue - cancelledValue).toFixed(2)),
            units: cancelledVarianceUnits,
        },
        directBalanceNet: {
            count: verifiedBalanceTxCount,
            amount: netRemainingBalance,
            received: Number(totalBalanceReceived.toFixed(2)),
            returned: Number(totalBalanceReturned.toFixed(2)),
        },
        totalHeld: netCapitalRemaining,
    };

    return {
        commissionPerOrder,
        summary: {
            commissionPerOrder,
            totalUnitsAssigned,
            awaitingAdvanceCount,
            awaitingAdvanceValue: Number(awaitingAdvanceValue.toFixed(2)),
            completedUnitsCount,
            settledUnitsCount,
            pendingConfirmationUnitsCount,
            unsettledUnitsCount,
            totalCommissionEarned,
            settledPayoutAmount: Number(totalSettledAmount.toFixed(2)),
            pendingConfirmationPayoutAmount: Number(totalPendingConfirmationAmount.toFixed(2)),
            estimatedUnsettledPayoutAmount: Number(estimatedUnsettledAmount.toFixed(2)),
            pendingPayoutAmount,
            totalBalanceReceived: Number(totalBalanceReceived.toFixed(2)),
            totalBalanceReturned: Number(totalBalanceReturned.toFixed(2)),
            netRemainingBalance,
            pendingIncomingBalanceCount,
            pendingIncomingBalanceAmount: Number(pendingIncomingBalanceAmount.toFixed(2)),
            pendingOutgoingBalanceCount,
            pendingOutgoingBalanceAmount: Number(pendingOutgoingBalanceAmount.toFixed(2)),
            assignedPendingAcceptCount,
            assignedPendingAcceptAdvance: Number(assignedPendingAcceptAdvance.toFixed(2)),
            assignedPendingAcceptValue: Number(assignedPendingAcceptValue.toFixed(2)),
            inProgressCount,
            inProgressAdvance: Number(inProgressAdvance.toFixed(2)),
            inProgressValue: Number(inProgressValue.toFixed(2)),
            pendingRefundCount,
            pendingRefundAdvance: Number(pendingRefundAdvance.toFixed(2)),
            pendingRefundValue: Number(pendingRefundValue.toFixed(2)),
            pendingVerificationCount,
            pendingVerificationAdvance: Number(pendingVerificationAdvance.toFixed(2)),
            pendingVerificationValue: Number(pendingVerificationValue.toFixed(2)),
            pendingReviewVerificationCount,
            pendingReviewVerificationAdvance: Number(pendingReviewVerificationAdvance.toFixed(2)),
            pendingReviewVerificationValue: Number(pendingReviewVerificationValue.toFixed(2)),
            completedAdvance: Number(completedAdvance.toFixed(2)),
            completedValue: Number(completedValue.toFixed(2)),
            activeUnits,
            activeCapital,
            cancelledCount,
            cancelledAdvanceValue: Number(cancelledAdvanceValue.toFixed(2)),
            cancelledValue: Number(cancelledValue.toFixed(2)),
            refundReturnedVerifiedCount,
            refundReturnedVerifiedValue: Number(refundReturnedVerifiedValue.toFixed(2)),
            refundReturnPendingCount,
            refundReturnPendingValue: Number(refundReturnPendingValue.toFixed(2)),
            refundProofPendingVerifyCount,
            refundProofPendingVerifyValue: Number(refundProofPendingVerifyValue.toFixed(2)),
            refundAwaitingProofCount,
            refundAwaitingProofValue: Number(refundAwaitingProofValue.toFixed(2)),
            totalAdvanceSentForOrders: Number(totalAdvanceSentForOrders.toFixed(2)),
            placedOrdersCount,
            placedOrdersAdvance: Number(placedOrdersAdvance.toFixed(2)),
            placedOrdersValue: Number(placedOrdersValue.toFixed(2)),
            priceVarianceOnPlaced,
            totalOrderValue: Number(totalOrderValue.toFixed(2)),
            totalCashInFromExecutive,
            totalCashReturnedToExecutive,
            netCapitalRemaining,
        },
        stageUnits,
        heldBreakdown,
        payoutUnits: payoutUnitsList,
        recentBalanceTransactions: recentBalanceTransactions.slice(0, 20),
        paymentHistory,
    };
};

module.exports = { computeMediatorLedger };
