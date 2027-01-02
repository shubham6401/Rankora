const http = require("http");
const mongoose = require("mongoose");
const path = require("path");
require("dotenv").config({ path: path.join(__dirname, ".env") });

// Ensure test environment
process.env.NODE_ENV = "test";
const app = require("./app");
const connectDB = require("./config/db");
const User = require("./models/user");
const Order = require("./models/order");
const Address = require("./models/address");
const BalanceTransaction = require("./models/balanceTransaction");

const PORT = 8001;
let server;
let baseUrl = `http://localhost:${PORT}/api`;

async function request(endpoint, options = {}) {
    const url = `${baseUrl}${endpoint}`;
    const headers = {
        "Content-Type": "application/json",
        ...(options.headers || {}),
    };

    const fetchOptions = {
        method: options.method || "GET",
        headers,
    };

    if (options.body) {
        if (typeof options.body === "string") {
            fetchOptions.body = options.body;
        } else {
            fetchOptions.body = JSON.stringify(options.body);
        }
    }

    const res = await fetch(url, fetchOptions);
    let data;
    try {
        data = await res.json();
    } catch {
        data = null;
    }
    return { status: res.status, data };
}

function assert(condition, message, extra = null) {
    if (!condition) {
        console.error(`❌ ASSERTION FAILED: ${message}`, extra ? JSON.stringify(extra, null, 2) : "");
        throw new Error(message);
    }
    console.log(`  ✅ ${message}`);
}

async function runTests() {
    console.log("🚀 Starting Backend End-to-End Test Suite...\n");

    await connectDB();
    server = app.listen(PORT);
    console.log(`Test server running on port ${PORT}\n`);

    const timestamp = Date.now();
    const testTeamCode = `TEAM_${timestamp}`;
    const testMediatorCode = `MED_${timestamp}`;
    const testBrandName = `BRAND_${timestamp}`;

    try {
        // 1. Health Check
        console.log("👉 Test 1: Health Check Endpoint");
        const health = await request("/health");
        assert(health.status === 200, "Health check returns 200");
        assert(health.data.success === true, "Health check reports success");

        // 2. Executive Signup & Login
        console.log("\n👉 Test 2: Executive Signup & Login");
        const execSignup = await request("/auth/signup/executive", {
            method: "POST",
            body: {
                name: "John Executive",
                password: "execPassword123",
                teamCode: testTeamCode,
            },
        });
        assert(execSignup.status === 201, "Executive signup returns 201");

        const execLogin = await request("/auth/login/executive", {
            method: "POST",
            body: {
                teamCode: testTeamCode,
                password: "execPassword123",
            },
        });
        assert(execLogin.status === 200, "Executive login returns 200");
        assert(!!execLogin.data.token, "Executive login returns JWT token");
        const execToken = execLogin.data.token;
        const execHeaders = { Authorization: `Bearer ${execToken}` };

        // Test wrong password rejection
        const wrongExecLogin = await request("/auth/login/executive", {
            method: "POST",
            body: {
                teamCode: testTeamCode,
                password: "WRONG_PASSWORD",
            },
        });
        assert(wrongExecLogin.status === 401, "Executive login rejects wrong password with 401");

        // 3. Brand Signup & Login
        console.log("\n👉 Test 3: Brand Signup & Login");
        const brandSignup = await request("/auth/signup/brand", {
            method: "POST",
            body: {
                name: "Nike Official",
                password: "brandPassword123",
                brand: testBrandName,
            },
        });
        assert(brandSignup.status === 201, "Brand signup returns 201");
        const brandUserId = brandSignup.data.user.id;

        const brandLogin = await request("/auth/login/brand", {
            method: "POST",
            body: {
                brand: testBrandName,
                password: "brandPassword123",
            },
        });
        assert(brandLogin.status === 200, "Brand login returns 200");
        const brandToken = brandLogin.data.token;
        const brandHeaders = { Authorization: `Bearer ${brandToken}` };

        // 4. Mediator Signup & Login
        console.log("\n👉 Test 4: Mediator Signup by Executive & Login");
        const medSignup = await request("/auth/signup/mediator", {
            method: "POST",
            headers: execHeaders,
            body: {
                name: "Alice Mediator",
                password: "medPassword123",
                mediatorCode: testMediatorCode,
                teamCode: testTeamCode,
            },
        });
        assert(medSignup.status === 201, "Mediator signup returns 201");
        const mediatorUserId = medSignup.data.user.id;

        const medLogin = await request("/auth/login/mediator", {
            method: "POST",
            body: {
                mediatorCode: testMediatorCode,
                password: "medPassword123",
            },
        });
        assert(medLogin.status === 200, "Mediator login returns 200");
        assert(!!medLogin.data.token, "Mediator login returns JWT token");
        const medToken = medLogin.data.token;
        const medHeaders = { Authorization: `Bearer ${medToken}` };

        // Test mediator wrong password
        const wrongMedLogin = await request("/auth/login/mediator", {
            method: "POST",
            body: {
                mediatorCode: testMediatorCode,
                password: "WRONG_PASS",
            },
        });
        assert(wrongMedLogin.status === 401, "Mediator login rejects wrong password with 401");

        // 5. Auth Middleware Protection & Non-Hanging Check
        console.log("\n👉 Test 5: Auth Middleware Protection (No Request Freezing)");
        const invalidAuth = await request("/executive/orders", {
            headers: { Authorization: "Bearer INVALID_TOKEN_HERE" },
        });
        assert(invalidAuth.status === 401, "Invalid token immediately rejected with 401");

        const noAuth = await request("/executive/orders");
        assert(noAuth.status === 401, "Missing token immediately rejected with 401");

        // 6. Executive Creating Master Order with Units
        console.log("\n👉 Test 6: Executive Creating Master Order");
        const createOrder = await request("/executive/order/add", {
            method: "POST",
            headers: execHeaders,
            body: {
                brandUserId: brandUserId,
                productName: "Air Max Running Shoes",
                productLink: "https://example.com/shoes",
                price: "4999",
                quantity: 4,
                orderPlatform: "Amazon",
            },
        });
        assert(createOrder.status === 201, "Order creation returns 201");
        assert(createOrder.data.order.orderUnits.length === 4, "Order has 4 initial orderUnits");
        assert(createOrder.data.order.summary.unassigned === 4, "Summary unassigned count is 4");
        const orderId = createOrder.data.order._id;

        // 7. Executive Fetching Pending (Unassigned) Orders
        console.log("\n👉 Test 7: Executive Fetching Pending Orders");
        const execPending = await request("/executive/orders/pending", {
            headers: execHeaders,
        });
        assert(execPending.status === 200, "Executive pending orders returns 200");
        assert(execPending.data.orders.some((o) => o._id === orderId), "Created order appears in pending orders");

        // 8. Executive Assigning 3 Units to Mediator -> Moves to pending_payment
        console.log("\n👉 Test 8: Executive Assigning Units to Mediator (Pending Payment)");
        const assignRes = await request(`/executive/order/assign/${orderId}`, {
            method: "POST",
            headers: execHeaders,
            body: {
                mediatorId: mediatorUserId,
                quantity: 3,
            },
        });
        assert(assignRes.status === 200, "Order assignment returns 200");
        assert(assignRes.data.order.summary.unassigned === 1, "Unassigned count updated to 1");
        assert(assignRes.data.order.summary.pendingPayment === 3, "Pending payment count updated to 3");

        // 9. Executive Fetching Advance Payment Orders
        console.log("\n👉 Test 9: Executive Fetching Advance Payment Orders");
        const execPendingPaymentCheck = await request("/executive/orders/pending_payment", {
            headers: execHeaders,
        });
        assert(execPendingPaymentCheck.status === 200, "Pending payment orders returns 200");
        assert(execPendingPaymentCheck.data.orders.some((o) => o._id === orderId), "Order appears in advance payment list");

        // 10. Executive Altering / Unassigning 1 Wrongly Assigned Unit Back to Pending
        console.log("\n👉 Test 10: Executive Reverting Wrongly Assigned Unit Back to Pending");
        const unassignRes = await request("/executive/order/unassign", {
            method: "POST",
            headers: execHeaders,
            body: {
                orderId: orderId,
                mediatorId: mediatorUserId,
                quantity: 1,
            },
        });
        assert(unassignRes.status === 200, "Unassign returns 200");
        assert(unassignRes.data.order.summary.unassigned === 2, "Unassigned count increased back to 2");
        assert(unassignRes.data.order.summary.pendingPayment === 2, "Pending payment count decreased to 2");

        // Reassign that unit back to mediator (now 3 units in pending_payment)
        await request(`/executive/order/assign/${orderId}`, {
            method: "POST",
            headers: execHeaders,
            body: {
                mediatorId: mediatorUserId,
                quantity: 1,
            },
        });

        // 11. Executive Uploading Payment Screenshot Proof & Note
        console.log("\n👉 Test 11: Executive Uploading Payment Screenshot & Note");
        const paymentRes = await request(`/executive/order/submit-payment/${mediatorUserId}`, {
            method: "POST",
            headers: execHeaders,
            body: {
                paymentScreenshot: "https://res.cloudinary.com/demo/image/upload/payment_receipt_sample.jpg",
                paymentMessage: "Paid advance for 3 units via UPI",
            },
        });
        assert(paymentRes.status === 200, "Payment proof submission returns 200");

        // Check Executive Assigned Orders
        const execAssigned = await request("/executive/orders/assigned", {
            headers: execHeaders,
        });
        assert(execAssigned.status === 200, "Executive assigned orders returns 200");
        assert(execAssigned.data.orders.some((o) => o._id === orderId), "Order now present in Executive Assigned Orders");

        // 12. Mediator Fetching New Orders (Includes Payment Proof SS & Note)
        console.log("\n👉 Test 12: Mediator Fetching New Orders with Payment SS & Note");
        const medNewOrders = await request("/mediator/new/orders", {
            headers: medHeaders,
        });
        assert(medNewOrders.status === 200, "Mediator new orders returns 200");
        const mediatorOrder = medNewOrders.data.orders.find((o) => o._id === orderId);
        assert(!!mediatorOrder, "Order appears in mediator's new orders");
        assert(mediatorOrder.orderUnits[0].paymentScreenshot !== null, "Payment screenshot is attached to order units");
        assert(mediatorOrder.orderUnits[0].paymentMessage === "Paid advance for 3 units via UPI", "Payment message attached");

        // 13. Mediator Accepting 2 Units -> Moves directly to in_progress
        console.log("\n👉 Test 13: Mediator Accepting 2 Units -> In Progress");
        const acceptRes = await request(`/mediator/order/accept/${orderId}`, {
            method: "POST",
            headers: medHeaders,
            body: { quantity: 2 },
        });
        assert(acceptRes.status === 200, "Order acceptance returns 200");
        assert(acceptRes.data.order.summary.inProgress === 2, "Summary inProgress updated to 2");
        assert(acceptRes.data.order.summary.assigned === 1, "Summary assigned updated to 1");

        // 14. Mediator Rejecting 1 Unit -> Moves to pending_payment
        console.log("\n👉 Test 14: Mediator Rejecting 1 Unit -> Moves to Pending Payment");
        const rejectRes = await request(`/mediator/order/reject/${orderId}`, {
            method: "POST",
            headers: medHeaders,
            body: { quantity: 1 },
        });
        assert(rejectRes.status === 200, "Order rejection returns 200");
        assert(rejectRes.data.order.summary.assigned === 0, "Summary assigned updated to 0");
        assert(rejectRes.data.order.summary.pendingPayment === 1, "Summary pendingPayment updated to 1");

        // 15. Mediator Viewing Pending Payment (Refunds) & Submitting Refund Proof
        console.log("\n👉 Test 15: Mediator Submitting Refund Proof & Message on Rejected Unit");
        const medPendingPayment = await request("/mediator/orders/pending_payment", {
            headers: medHeaders,
        });
        assert(medPendingPayment.status === 200, "Mediator pending payment orders returns 200");
        assert(medPendingPayment.data.orders.some((o) => o._id === orderId), "Rejected order appears in mediator pending payment");

        const submitRefundProof = await request(`/mediator/order/submit-payment/${orderId}`, {
            method: "POST",
            headers: medHeaders,
            body: {
                paymentScreenshot: "https://res.cloudinary.com/demo/image/upload/mediator_refund_ss.jpg",
                message: "Refunded ₹4999 back to your bank account for the 1 unit rejected",
            },
        });
        assert(submitRefundProof.status === 200, "Mediator refund proof submission returns 200");

        // 16. Executive Viewing Mediator Sent Orders & Accepting Refund
        console.log("\n👉 Test 16: Executive Verifying Mediator Refund & Accepting Unit Back to Pending");
        const execMediatorSent = await request("/executive/orders/mediator_sent", {
            headers: execHeaders,
        });
        assert(execMediatorSent.status === 200, "Executive mediator_sent orders returns 200");
        const sentOrder = execMediatorSent.data.orders.find((o) => o._id === orderId);
        assert(!!sentOrder, "Sent order present in executive mediator_sent list");
        assert(
            sentOrder.orderUnits[0].mediatorPaymentScreenshot === "https://res.cloudinary.com/demo/image/upload/mediator_refund_ss.jpg",
            "Mediator refund screenshot is present"
        );
        assert(
            sentOrder.orderUnits[0].mediatorMessage === "Refunded ₹4999 back to your bank account for the 1 unit rejected",
            "Mediator refund message is present"
        );

        // Executive Accepts Verified Refund -> Unit Returns to unassigned (Pending Orders)
        const execAcceptPaymentRes = await request(`/executive/order/accept-payment/${orderId}`, {
            method: "POST",
            headers: execHeaders,
            body: {
                mediatorId: mediatorUserId,
                quantity: 1,
            },
        });
        assert(execAcceptPaymentRes.status === 200, "Executive accepts payment returns 200");
        // Originally 1 unassigned unit remained, now 1 rejected unit is returned to unassigned -> total 2 unassigned!
        assert(execAcceptPaymentRes.data.order.summary.unassigned === 2, "Unit returned to unassigned (total 2 unassigned)");
        assert(execAcceptPaymentRes.data.order.summary.pendingPayment === 0, "Summary pendingPayment cleared to 0");

        // 17. Mediator Fetching In-Progress Orders
        console.log("\n👉 Test 17: Mediator Fetching In-Progress Orders");
        const medPending = await request("/mediator/orders/pending", {
            headers: medHeaders,
        });
        assert(medPending.status === 200, "Mediator pending orders returns 200");
        assert(medPending.data.orders.length > 0, "Mediator has in-progress orders returned");

        // 18. Mediator Submitting Order Placement Details -> Pending Refund
        console.log("\n👉 Test 18: Mediator Submitting Order Placement Details");
        const submitOrderRes = await request(`/mediator/order/submit/${orderId}`, {
            method: "POST",
            headers: medHeaders,
            body: {
                orderId: "AMZ-998877",
                expectedArrivalDate: new Date().toISOString(),
                address: "221B Baker Street",
                reviewerName: "John Reviewer",
                orderReceivedOn: new Date().toISOString(),
                season: "Fall 2026",
                orderedScreenshot: "https://res.cloudinary.com/demo/image/upload/sample.jpg",
            },
        });
        assert(submitOrderRes.status === 200, "Order submission returns 200");
        assert(submitOrderRes.data.order.summary.inProgress === 1, "inProgress count decreased to 1");
        assert(submitOrderRes.data.order.summary.pendingRefund === 1, "pendingRefund count increased to 1");

        // 19. Mediator Fetching Refund Pending Orders
        console.log("\n👉 Test 19: Mediator Fetching Refund Pending Orders");
        const refundPending = await request("/mediator/orders/refund_pending", {
            headers: medHeaders,
        });
        assert(refundPending.status === 200, "Refund pending orders returns 200");
        assert(refundPending.data.orders.some((o) => o._id === orderId), "Order appears in refund pending list");

        // 20. Mediator Submitting Refund Screenshots -> Pending Verification
        console.log("\n👉 Test 20: Mediator Submitting Refund Proof -> Pending Verification");
        const refundSubmitRes = await request(`/mediator/refund/submit/${orderId}`, {
            method: "POST",
            headers: medHeaders,
            body: {
                productReviewScreenshot: "https://res.cloudinary.com/demo/image/upload/review.jpg",
                invoiceScreenshot: "https://res.cloudinary.com/demo/image/upload/invoice.jpg",
                sellerFeedbackScreenShot: "https://res.cloudinary.com/demo/image/upload/feedback.jpg",
            },
        });
        assert(refundSubmitRes.status === 200, "Refund submission returns 200");
        assert(refundSubmitRes.data.order.summary.pendingRefund === 0, "pendingRefund count decreased to 0");
        assert(refundSubmitRes.data.order.summary.pendingVerification === 1, "pendingVerification count is 1");
        assert(refundSubmitRes.data.order.summary.completed === 0, "completed count remains 0 before verification");

        const targetUnitId = refundSubmitRes.data.order.orderUnits.find(
            (u) => u.status === "pending_verification"
        )?._id;
        assert(!!targetUnitId, "Found unit in pending_verification");

        // 20a. Mediator Fetching Pending Verification Orders
        console.log("\n👉 Test 20a: Mediator Fetching Pending Verification Orders");
        const medPendingVerify = await request("/mediator/orders/pending_verification", {
            headers: medHeaders,
        });
        assert(medPendingVerify.status === 200, "Mediator pending verification returns 200");
        assert(medPendingVerify.data.orders.some((o) => o._id === orderId), "Order appears in mediator pending verification list");

        // 20b. Executive Fetching Pending Verification Orders
        console.log("\n👉 Test 20b: Executive Fetching Pending Verification Orders");
        const execPendingVerify = await request("/executive/orders/pending_verification", {
            headers: execHeaders,
        });
        assert(execPendingVerify.status === 200, "Executive pending verification returns 200");
        assert(execPendingVerify.data.orders.some((o) => o._id === orderId), "Order appears in executive pending verification list");

        // 20c. Executive Requesting Revision with Target Destination State Choice
        console.log("\n👉 Test 20c: Executive Requesting Revision (Reverting to In Progress & Pending Refund)");
        // Test branch 1: Rejection to In Progress
        const revisionToInProgress = await request("/executive/order/reject-unit-verification", {
            method: "POST",
            headers: execHeaders,
            body: {
                orderId,
                unitId: targetUnitId,
                reason: "Wrong order ID provided, please verify and re-place order",
                targetStatus: "in_progress",
            },
        });
        assert(revisionToInProgress.status === 200, "Reject to in_progress returns 200");
        assert(revisionToInProgress.data.targetStatus === "in_progress", "Target status is in_progress");
        assert(revisionToInProgress.data.order.summary.inProgress === 2, "inProgress count increased to 2");
        assert(revisionToInProgress.data.order.summary.pendingVerification === 0, "pendingVerification count decreased to 0");

        // Mediator resubmits from in_progress specifically for targetUnitId -> moves to pending_refund
        const mediatorFixOrder = await request(`/mediator/order/submit/${targetUnitId}`, {
            method: "POST",
            headers: medHeaders,
            body: {
                orderId: "AMZ-CORRECTED-999",
                reviewerName: "Verified Buyer",
            },
        });
        assert(mediatorFixOrder.status === 200, "Mediator resubmitting from in_progress returns 200");
        assert(mediatorFixOrder.data.order.summary.pendingRefund === 1, "Order moved to pending_refund");

        // Mediator submits proofs to pending_verification
        await request(`/mediator/refund/submit/${targetUnitId}`, {
            method: "POST",
            headers: medHeaders,
            body: {
                productReviewScreenshot: "https://res.cloudinary.com/demo/image/upload/review_1.jpg",
            },
        });

        // Test branch 2: Rejection to Pending Refund
        const revisionRes = await request("/executive/order/reject-unit-verification", {
            method: "POST",
            headers: execHeaders,
            body: {
                orderId,
                unitId: targetUnitId,
                reason: "Invoice screenshot is blurry, please re-upload clear proof",
                targetStatus: "pending_refund",
            },
        });
        assert(revisionRes.status === 200, "Reject verification to pending_refund returns 200");
        assert(revisionRes.data.order.summary.pendingRefund === 1, "Unit reverted to pending_refund");
        assert(revisionRes.data.order.summary.pendingVerification === 0, "pendingVerification count decreased to 0");

        // 20d. Mediator Resubmitting Corrected Proofs
        console.log("\n👉 Test 20d: Mediator Resubmitting Corrected Proofs");
        const resubmitRes = await request(`/mediator/refund/submit/${targetUnitId}`, {
            method: "POST",
            headers: medHeaders,
            body: {
                productReviewScreenshot: "https://res.cloudinary.com/demo/image/upload/review_clear.jpg",
                invoiceScreenshot: "https://res.cloudinary.com/demo/image/upload/invoice_clear.jpg",
                sellerFeedbackScreenShot: "https://res.cloudinary.com/demo/image/upload/feedback_clear.jpg",
            },
        });
        assert(resubmitRes.status === 200, "Resubmission returns 200");
        assert(resubmitRes.data.order.summary.pendingVerification === 1, "pendingVerification count is 1 again");

        // 20e. Executive Verifying Delivery Unit -> Moves to Verify Reviews (pending_review_verification)
        console.log("\n👉 Test 20e: Executive Verifying Delivery Unit -> Verify Reviews");
        const verifyRes = await request("/executive/order/verify-unit", {
            method: "POST",
            headers: execHeaders,
            body: {
                orderId,
                unitId: targetUnitId,
            },
        });
        assert(verifyRes.status === 200, "Delivery verification returns 200");
        assert(verifyRes.data.order.summary.pendingReviewVerification === 1, "pendingReviewVerification count increased to 1");
        assert(verifyRes.data.order.summary.pendingVerification === 0, "pendingVerification count decreased to 0");

        // 20f. Executive Verify Reviews: Reject Review -> Mediator Resubmits (Old & New visible) -> Approve Live Review -> Completed
        console.log("\n👉 Test 20f: Verify Reviews Rejection, Resubmission History (Old + New), and Approval");
        const pendingReviewQueueRes = await request("/executive/orders/pending_review_verification", {
            headers: execHeaders,
        });
        assert(pendingReviewQueueRes.status === 200, "Executive pending review verification queue returns 200");
        assert(pendingReviewQueueRes.data.orders.some((o) => o._id === orderId), "Order present in Verify Reviews queue");

        const rejectReviewRes = await request("/executive/order/reject-review", {
            method: "POST",
            headers: execHeaders,
            body: {
                orderId,
                unitId: targetUnitId,
                reason: "Review not visible on profile link yet",
            },
        });
        assert(rejectReviewRes.status === 200, "Executive reject review returns 200");
        const rejectedUnitObj = rejectReviewRes.data.order.orderUnits.find((u) => u._id === targetUnitId);
        assert(rejectedUnitObj.reviewStatus === "rejected", "Review marked as rejected");
        assert(Array.isArray(rejectedUnitObj.reviewHistory) && rejectedUnitObj.reviewHistory.length === 1, "Old review snapshotted into reviewHistory");

        const medResubmitReviewRes = await request(`/mediator/review/resubmit/${targetUnitId}`, {
            method: "POST",
            headers: medHeaders,
            body: {
                productReviewScreenshot: "https://res.cloudinary.com/demo/image/upload/new_live_review.jpg",
                liveReviewUrl: "https://www.amazon.in/gp/profile/amzn1.account.TESTNEWPROFILE",
            },
        });
        assert(medResubmitReviewRes.status === 200, "Mediator review resubmission returns 200");
        const resubmittedUnitObj = medResubmitReviewRes.data.unit;
        assert(resubmittedUnitObj.reviewHistory.length === 1, "Old review history remains visible alongside new review");
        assert(resubmittedUnitObj.liveReviewUrl === "https://www.amazon.in/gp/profile/amzn1.account.TESTNEWPROFILE", "Updated liveReviewUrl saved");

        const approveReviewRes = await request("/executive/order/verify-review", {
            method: "POST",
            headers: execHeaders,
            body: {
                orderId,
                unitId: targetUnitId,
                liveReviewUrl: "https://www.amazon.in/gp/profile/amzn1.account.TESTNEWPROFILE",
            },
        });
        assert(approveReviewRes.status === 200, "Verify review approval returns 200");
        assert(approveReviewRes.data.order.summary.completed === 1, "completed count increased to 1 after review check");
        assert(approveReviewRes.data.order.summary.pendingReviewVerification === 0, "pendingReviewVerification cleared to 0");
        const approvedUnitObj = approveReviewRes.data.order.orderUnits.find((u) => u._id === targetUnitId);
        assert(approvedUnitObj.reviewLived === true, "Unit marked reviewLived: true");

        // 21. Mediator Completed Orders & Executive Completed Orders
        console.log("\n👉 Test 21: Fetching Completed Orders");
        const medCompleted = await request("/mediator/orders/completed", {
            headers: medHeaders,
        });
        assert(medCompleted.status === 200, "Mediator completed orders returns 200");
        assert(medCompleted.data.orders.some((o) => o._id === orderId), "Order present in mediator completed list");

        const execCompleted = await request("/executive/orders/completed", {
            headers: execHeaders,
        });
        assert(execCompleted.status === 200, "Executive completed orders returns 200");
        assert(execCompleted.data.orders.some((o) => o._id === orderId), "Order present in executive completed list");

        // 22. Brand Dashboard Orders
        console.log("\n👉 Test 22: Brand Orders Endpoint");
        const brandOrders = await request("/brand/order", {
            headers: brandHeaders,
        });
        assert(brandOrders.status === 200, "Brand orders returns 200");
        assert(brandOrders.data.orders.some((o) => o._id === orderId), "Order present in brand dashboard");

        // 23. Single Order and History
        console.log("\n👉 Test 23: Single Order and History Endpoints");
        const singleOrder = await request(`/order/${orderId}`, {
            headers: execHeaders,
        });
        assert(singleOrder.status === 200, "Single order fetch returns 200");
        assert(singleOrder.data.order.productName === "Air Max Running Shoes", "Single order returns correct data");

        const history = await request("/orders/history", {
            headers: execHeaders,
        });
        assert(history.status === 200, "Order history returns 200");
        assert(history.data.orders.length > 0, "Order history contains records");

        // 24. Executive Sending Balance to Mediator (Price Increased)
        console.log("\n👉 Test 24: Executive Sending Balance to Mediator (Price Increased)");
        const execSendBalance = await request("/balance/send", {
            method: "POST",
            headers: execHeaders,
            body: {
                receiverId: mediatorUserId,
                amount: 500,
                reason: "Price Increased (Reimbursement to Mediator)",
                message: "Paid via UPI Ref #EXEC98765",
                paymentScreenshot: "https://res.cloudinary.com/demo/image/upload/exec_balance_proof.jpg",
            },
        });
        assert(execSendBalance.status === 201, "Executive balance send returns 201");
        assert(execSendBalance.data.transaction.amount === 500, "Transaction amount is 500");
        assert(execSendBalance.data.transaction.direction === "executive_to_mediator", "Direction is executive_to_mediator");
        assert(execSendBalance.data.transaction.status === "pending", "Transaction status is pending");
        const execTxId = execSendBalance.data.transaction._id;

        // 25. Mediator Viewing Incoming Balance & Verifying
        console.log("\n👉 Test 25: Mediator Viewing Incoming Balance & Verifying");
        const medTxList = await request("/balance/my-transactions", {
            headers: medHeaders,
        });
        assert(medTxList.status === 200, "Mediator balance transactions returns 200");
        assert(medTxList.data.summary.pendingIncomingCount >= 1, "Mediator has at least 1 pending incoming balance");
        assert(medTxList.data.transactions.some((t) => t._id === execTxId), "Transaction present in mediator list");

        const medVerify = await request(`/balance/verify/${execTxId}`, {
            method: "POST",
            headers: medHeaders,
        });
        assert(medVerify.status === 200, "Mediator verifies balance returns 200");
        assert(medVerify.data.transaction.status === "verified", "Transaction status updated to verified");

        // 26. Mediator Sending Refund Balance to Executive (Price Decreased)
        console.log("\n👉 Test 26: Mediator Sending Refund Balance to Executive (Price Decreased)");
        const medSendBalance = await request("/balance/send", {
            method: "POST",
            headers: medHeaders,
            body: {
                amount: 250,
                reason: "Price Decreased (Refunding Leftover Money to Executive)",
                message: "Refunded via PhonePe UPI Ref #MED12345",
                paymentScreenshot: "https://res.cloudinary.com/demo/image/upload/med_refund_proof.jpg",
            },
        });
        assert(medSendBalance.status === 201, "Mediator balance refund returns 201");
        assert(medSendBalance.data.transaction.amount === 250, "Refund amount is 250");
        assert(medSendBalance.data.transaction.direction === "mediator_to_executive", "Direction is mediator_to_executive");
        assert(medSendBalance.data.transaction.status === "pending", "Refund status is pending");
        const medTxId = medSendBalance.data.transaction._id;

        // 27. Executive Viewing Incoming Refund & Verifying
        console.log("\n👉 Test 27: Executive Viewing Incoming Refund & Verifying");
        const execTxList = await request("/balance/my-transactions", {
            headers: execHeaders,
        });
        assert(execTxList.status === 200, "Executive balance transactions returns 200");
        assert(execTxList.data.summary.pendingIncomingCount >= 1, "Executive has at least 1 pending incoming refund");
        assert(execTxList.data.transactions.some((t) => t._id === medTxId), "Refund transaction present in executive list");

        const execVerify = await request(`/balance/verify/${medTxId}`, {
            method: "POST",
            headers: execHeaders,
        });
        assert(execVerify.status === 200, "Executive verifies refund returns 200", execVerify);
        assert(execVerify.data.transaction.status === "verified", "Refund status updated to verified");

        // 28. Executive Fetching Team Mediators for Balance Settlement
        console.log("\n👉 Test 28: Executive Fetching Team Mediators for Balance Settlement");
        const teamMeds = await request("/balance/team-mediators", {
            headers: execHeaders,
        });
        assert(teamMeds.status === 200, "Team mediators returns 200");
        assert(teamMeds.data.mediators.some((m) => m._id === mediatorUserId), "Test mediator present in team mediators list");

        // 29. Mediator Order Summary & All Assigned Orders
        console.log("\n👉 Test 29: Mediator Fetching Order Summary & Quantity Breakdown");
        const medSummaryRes = await request("/mediator/summary", {
            headers: medHeaders,
        });
        assert(medSummaryRes.status === 200, "Mediator summary returns 200");
        assert(medSummaryRes.data.success === true, "Mediator summary success is true");
        assert(medSummaryRes.data.summary.totalUnits >= 1, "Mediator summary totalUnits is accurate");
        assert(medSummaryRes.data.summary.completedUnits >= 1, "Mediator summary completedUnits is accurate");

        // 29a. Redesigned Mediator Earnings (₹30 Default & Executive-Only Commission Rate Update)
        console.log("\n👉 Test 29a: Redesigned Cashflow Earnings & Executive-Controlled Commission Rate (₹30 Default)");
        const medEarningsInitRes = await request("/mediator/earnings", { headers: medHeaders });
        assert(medEarningsInitRes.status === 200, "Mediator redesigned earnings returns 200");
        assert(medEarningsInitRes.data.summary.commissionPerOrder === 30, "Default commission per order is ₹30");
        assert(typeof medEarningsInitRes.data.summary.totalCashInFromExecutive === "number", "Cashflow ledger includes totalCashInFromExecutive");

        const updateRateRes = await request(`/executive/mediators/${mediatorUserId}/commission-rate`, {
            method: "PUT",
            headers: execHeaders,
            body: { commissionPerOrder: 45 },
        });
        assert(updateRateRes.status === 200, "Executive updating mediator commission rate returns 200");
        assert(updateRateRes.data.mediator.commissionPerOrder === 45, "Commission rate updated to ₹45");

        const execEarningsRes = await request("/executive/mediators-earnings", { headers: execHeaders });
        assert(execEarningsRes.status === 200, "Executive mediator earnings ledger returns 200");
        const updatedMedEntry = execEarningsRes.data.mediators.find((m) => m.mediator._id === mediatorUserId);
        assert(updatedMedEntry && updatedMedEntry.commissionPerOrder === 45, "Executive earnings reflects updated ₹45 rate");
        assert(!!updatedMedEntry.cashflow, "Executive mediator entry includes cashflow breakdown");
        // 30. Admin Login & Auto-seeding with password @Admin!@#
        console.log("\n👉 Test 30: Admin Login & Auto-seeding");
        const adminLoginRes = await request("/admin/login", {
            method: "POST",
            body: {
                username: "admin",
                password: "@Admin!@#",
            },
        });
        assert(adminLoginRes.status === 200, "Admin login with @Admin!@# returns 200");
        assert(adminLoginRes.data.success === true, "Admin login reports success");
        assert(!!adminLoginRes.data.token, "Admin login provides JWT token");
        const adminToken = adminLoginRes.data.token;
        const adminHeaders = { Authorization: `Bearer ${adminToken}` };

        // 31. Admin Creating Executive Account
        console.log("\n👉 Test 31: Admin Creating Executive Account");
        const adminCreatedExecTeam = `EXEC_ADMIN_${timestamp}`;
        const createExecRes = await request("/admin/create-executive", {
            method: "POST",
            headers: adminHeaders,
            body: {
                name: "Admin Created Executive",
                teamCode: adminCreatedExecTeam,
                password: "execPassword123",
            },
        });
        assert(createExecRes.status === 201, "Admin create executive returns 201");
        assert(createExecRes.data.executive.teamCode === adminCreatedExecTeam, "Created executive has matching team code");

        // 32. Admin Overview Endpoint
        console.log("\n👉 Test 32: Admin Overview Metrics");
        const adminOverviewRes = await request("/admin/overview", {
            headers: adminHeaders,
        });
        assert(adminOverviewRes.status === 200, "Admin overview returns 200");
        assert(adminOverviewRes.data.globalStats.totalOrders >= 1, "Admin overview lists global orders");
        assert(Array.isArray(adminOverviewRes.data.executiveBreakdown), "Admin overview provides executiveBreakdown");
        assert(Array.isArray(adminOverviewRes.data.brandBreakdown), "Admin overview provides brandBreakdown");

        // 33. Executive Delivery Address Book Management
        console.log("\n👉 Test 33: Executive Address Book CRUD");
        const addAddressRes = await request("/executive/addresses", {
            method: "POST",
            headers: execHeaders,
            body: {
                label: "Delhi Tech Park Hub",
                recipientName: "Warehouse Manager",
                phoneNumber: "9876543210",
                addressLine1: "Plot 42, Okhla Phase 3",
                addressLine2: "Behind Metro Station",
                city: "New Delhi",
                state: "Delhi",
                region: "North",
                reason: "Warehouse",
                pincode: "110020",
            },
        });
        assert(addAddressRes.status === 201, "Executive add address returns 201");
        assert(addAddressRes.data.address.region === "North", "Address region stored as North");
        assert(addAddressRes.data.address.reason === "Warehouse", "Address reason stored as Warehouse");
        const savedAddressId = addAddressRes.data.address._id;

        const getAddressesRes = await request("/executive/addresses?state=Delhi&region=North&reason=Warehouse", {
            headers: execHeaders,
        });
        assert(getAddressesRes.status === 200, "Executive filtered addresses returns 200");
        assert(getAddressesRes.data.addresses.some((a) => a._id === savedAddressId), "Filtered address present in list");
        assert(!!getAddressesRes.data.addresses[0].shippingStats, "Address includes shippingStats");

        // 34. Executive Create Master Order with Season & Unit Address Allocation
        console.log("\n👉 Test 34: Executive Order Creation with Season & Per-Unit Address Assignment");
        const seasonOrderRes = await request("/executive/order/add", {
            method: "POST",
            headers: execHeaders,
            body: {
                brandUserId: brandUserId,
                productName: "Festive Headphones",
                productLink: "https://amazon.in/dp/B0FESTIVE",
                price: 1999,
                quantity: 2,
                orderPlatform: "Amazon",
                season: "Diwali Mega Sale 2026",
            },
        });
        assert(seasonOrderRes.status === 201, "Executive order with season returns 201");
        assert(seasonOrderRes.data.order.season === "Diwali Mega Sale 2026", "Order season is stored correctly");
        const seasonOrderId = seasonOrderRes.data.order._id;

        // Assign with unitAddresses
        const assignSeasonOrder = await request(`/executive/order/assign/${seasonOrderId}`, {
            method: "POST",
            headers: execHeaders,
            body: {
                mediatorId: mediatorUserId,
                quantity: 2,
                paymentScreenshot: "https://cloudinary.com/dummy-advance.jpg",
                unitAddresses: [
                    { addressId: savedAddressId, addressType: "executive_provided", deliveryAddress: "Plot 42, Okhla Phase 3, New Delhi - 110020" },
                    { addressType: "yourself", deliveryAddress: "Yourself" },
                ],
            },
        });
        assert(assignSeasonOrder.status === 200, "Executive assign order with unitAddresses returns 200", assignSeasonOrder);
        const assignedSeasonOrder = assignSeasonOrder.data.order;
        assert(assignedSeasonOrder.orderUnits[0].addressType === "executive_provided", "Unit 0 has executive_provided addressType");
        assert(assignedSeasonOrder.orderUnits[1].addressType === "yourself", "Unit 1 has yourself addressType");

        const addrOrdersRes = await request(`/executive/addresses/${savedAddressId}/orders`, { headers: execHeaders });
        assert(addrOrdersRes.status === 200, "Address shipped orders tracking returns 200");
        assert(addrOrdersRes.data.shippedUnits.length >= 1, "Address tracks assigned/shipped unit count accurately");

        // 35. Executive Brand Overview & Details
        console.log("\n👉 Test 35: Executive Brand Performance Summary & Details");
        const execBrandSummaryRes = await request("/executive/brands/summary", {
            headers: execHeaders,
        });
        assert(execBrandSummaryRes.status === 200, "Executive brand summary returns 200");
        assert(Array.isArray(execBrandSummaryRes.data.brandSummaries), "Brand summaries returned as array");

        const execBrandDetailsRes = await request(`/executive/brands/${brandUserId}/details`, {
            headers: execHeaders,
        });
        assert(execBrandDetailsRes.status === 200, "Executive brand details returns 200");
        assert(Array.isArray(execBrandDetailsRes.data.orders), "Executive brand details contains orders");

        // 36. Executive Master Analytics Endpoint
        console.log("\n👉 Test 36: Executive Master Analytics with Multi-Criteria Filters");
        const execAnalyticsRes = await request("/executive/analytics", {
            headers: execHeaders,
        });
        assert(execAnalyticsRes.status === 200, "Executive analytics returns 200");
        assert(!!execAnalyticsRes.data.totals, "Executive analytics has totals");
        assert(!!execAnalyticsRes.data.totals.amountLeftByStep, "Executive analytics has amountLeftByStep division");
        assert(typeof execAnalyticsRes.data.totals.amountLeftByStep.pendingReviewVerification === "number", "amountLeftByStep includes pendingReviewVerification");
        assert(Array.isArray(execAnalyticsRes.data.brandBreakdown), "Executive analytics has brandBreakdown");
        assert(Array.isArray(execAnalyticsRes.data.mediatorBreakdown), "Executive analytics has mediatorBreakdown");

        // 37. Mediator Batch Order Acceptance
        console.log("\n👉 Test 37: Mediator Batch Acceptance");
        const batchAcceptRes = await request("/mediator/order/batch-accept", {
            method: "POST",
            headers: medHeaders,
            body: {
                items: [{ orderId: seasonOrderId, quantity: 2 }],
            },
        });
        assert(batchAcceptRes.status === 200, "Mediator batch accept returns 200");
        assert(batchAcceptRes.data.totalAccepted >= 2, "At least 2 units accepted in batch");

        // 38. Mediator Order Return Flow (moves unit to pending_payment for refund upload)
        console.log("\n👉 Test 38: Mediator Order Return Workflow");
        const unitToReturn = assignedSeasonOrder.orderUnits[0];
        const returnUnitRes = await request(`/mediator/order/return/${unitToReturn._id}`, {
            method: "POST",
            headers: medHeaders,
            body: {
                reason: "Buyer cancelled before dispatch",
            },
        });
        assert(returnUnitRes.status === 200, "Mediator order unit return returns 200");
        assert(returnUnitRes.data.unit.status === "pending_payment", "Returned unit moved to pending_payment status");
        assert(returnUnitRes.data.unit.returnReason.includes("Buyer cancelled"), "Return reason properly captured");

        // Cleanup address test
        await request(`/executive/addresses/${savedAddressId}`, {
            method: "DELETE",
            headers: execHeaders,
        });

        // 39. Executive Creation with Exact Casing Preservation
        console.log("\n👉 Test 39: Executive Code Exact Casing Preservation");
        const mixedCaseCode = `ExactCase_Exec_${timestamp}`;
        const createExactCaseExecRes = await request("/admin/create-executive", {
            method: "POST",
            headers: adminHeaders,
            body: {
                name: "Exact Casing Executive",
                teamCode: mixedCaseCode,
                password: "exactPassword123",
            },
        });
        assert(createExactCaseExecRes.status === 201, "Admin create executive with mixed case returns 201");
        assert(
            createExactCaseExecRes.data.executive.teamCode === mixedCaseCode,
            `Executive teamCode preserves exact casing: "${createExactCaseExecRes.data.executive.teamCode}" === "${mixedCaseCode}"`
        );
        const createdExecId = createExactCaseExecRes.data.executive._id || createExactCaseExecRes.data.executive.id;

        // Verify login with exact casing
        const exactLoginRes = await request("/auth/login/executive", {
            method: "POST",
            body: {
                teamCode: mixedCaseCode,
                password: "exactPassword123",
            },
        });
        assert(exactLoginRes.status === 200, "Executive with exact casing code logs in successfully");
        const exactExecToken = exactLoginRes.data.token;
        const exactExecHeaders = { Authorization: `Bearer ${exactExecToken}` };

        // Create related data for this executive:
        // A) Mediator registered under this teamCode
        const exactMedCode = `MED_EXACT_${timestamp}`;
        const exactMedSignup = await request("/auth/signup/mediator", {
            method: "POST",
            headers: exactExecHeaders,
            body: {
                name: "Exact Team Mediator",
                password: "medPassword123",
                mediatorCode: exactMedCode,
                teamCode: mixedCaseCode,
            },
        });
        assert(exactMedSignup.status === 201, "Mediator created under exact casing executive");
        const exactMedId = exactMedSignup.data.user.id;

        // B) Order created by this executive
        const exactOrderRes = await request("/executive/order/add", {
            method: "POST",
            headers: exactExecHeaders,
            body: {
                brandUserId: brandUserId,
                productName: "Exact Team Headphones",
                productLink: "https://amazon.in/dp/EXACT",
                price: 999,
                quantity: 1,
                orderPlatform: "Amazon",
            },
        });
        assert(exactOrderRes.status === 201, "Order created under exact casing executive");
        const exactOrderId = exactOrderRes.data.order._id;

        // C) Address created by this executive
        const exactAddressRes = await request("/executive/addresses", {
            method: "POST",
            headers: exactExecHeaders,
            body: {
                label: "Warehouse Exact",
                recipientName: "Warehouse Manager",
                phoneNumber: "9876543210",
                addressLine1: "Sector 62",
                city: "Noida",
                state: "UP",
                pincode: "201309",
            },
        });
        assert(exactAddressRes.status === 201, "Address created under exact casing executive");

        // D) Balance Transaction involving this executive
        const exactTxnRes = await request("/balance/send", {
            method: "POST",
            headers: exactExecHeaders,
            body: {
                receiverId: exactMedId,
                amount: 500,
                type: "order_payment",
                paymentScreenshot: "https://cloudinary.com/exact-txn.jpg",
                note: "Advance payment balance test",
            },
        });
        assert(exactTxnRes.status === 201, "Balance transaction created under exact casing executive");

        // 40. Admin Cascading Executive Deletion
        console.log("\n👉 Test 40: Admin Cascading Executive Deletion");
        const deleteExecRes = await request(`/admin/executive/${createdExecId}`, {
            method: "DELETE",
            headers: adminHeaders,
        });
        assert(deleteExecRes.status === 200, "Admin delete executive returns 200");
        assert(deleteExecRes.data.success === true, "Admin delete executive reports success");

        // Verify all related records are completely wiped:
        const remainingExecUser = await User.findById(createdExecId);
        assert(remainingExecUser === null, "Executive User record completely deleted");

        const remainingOrders = await Order.find({
            $or: [{ createdBy: createdExecId }, { teamCode: mixedCaseCode }],
        });
        assert(remainingOrders.length === 0, "All orders for executive completely deleted");

        const remainingAddresses = await Address.find({ executiveId: createdExecId });
        assert(remainingAddresses.length === 0, "All executive shipping addresses completely deleted");

        const remainingTxns = await BalanceTransaction.find({
            $or: [{ sender: createdExecId }, { receiver: createdExecId }, { teamCode: mixedCaseCode }],
        });
        assert(remainingTxns.length === 0, "All balance transactions for executive completely deleted");

        const remainingMeds = await User.find({ role: "mediator", teamCode: mixedCaseCode });
        assert(remainingMeds.length === 0, "All mediators for executive teamCode completely deleted");

        // 41. Admin Cascading Brand Deletion
        console.log("\n👉 Test 41: Admin Cascading Brand Deletion");
        // Create a temporary brand account with an order to test deletion
        const tempBrandName = `TempBrand_${timestamp}`;
        const tempBrandSignup = await request("/auth/signup/brand", {
            method: "POST",
            body: {
                name: "Temp Brand Co",
                password: "brandPassword123",
                brand: tempBrandName,
            },
        });
        assert(tempBrandSignup.status === 201, "Temp brand signup returns 201");
        const tempBrandUserId = tempBrandSignup.data.user.id;

        // Create an order for this temp brand
        const tempOrderRes = await request("/executive/order/add", {
            method: "POST",
            headers: execHeaders,
            body: {
                brandUserId: tempBrandUserId,
                productName: "Temp Brand Watch",
                productLink: "https://flipkart.com/watch",
                price: 1500,
                quantity: 1,
                orderPlatform: "Flipkart",
            },
        });
        assert(tempOrderRes.status === 201, "Order created for temp brand");

        const ordersBeforeDelete = await Order.find({
            $or: [{ brandUserId: tempBrandUserId }, { brand: tempBrandName }],
        });
        assert(ordersBeforeDelete.length >= 1, "Order exists before brand deletion");

        // Delete the brand via Admin
        const deleteBrandRes = await request(`/admin/brand/${tempBrandUserId}`, {
            method: "DELETE",
            headers: adminHeaders,
        });
        assert(deleteBrandRes.status === 200, "Admin delete brand returns 200");
        assert(deleteBrandRes.data.success === true, "Admin delete brand reports success");

        // Verify all brand records and orders are completely wiped
        const remainingBrandUser = await User.findById(tempBrandUserId);
        assert(remainingBrandUser === null, "Brand User record completely deleted");

        const ordersAfterDelete = await Order.find({
            $or: [{ brandUserId: tempBrandUserId }, { brand: tempBrandName }],
        });
        assert(ordersAfterDelete.length === 0, "All brand orders completely deleted");

        // 42. Brand Order Batch Creation, Rating/Season/Platform Fee, Anuj Approval, Transfer Scoping & Active Toggle
        console.log("\n👉 Test 42: Brand Batch -> Anuj Verification -> Strict Executive Transfer Visibility & Active/Inactive Toggle");
        const { generateToken } = require("./controllers/authController");
        const anujDoc = await User.findOne({ role: "executive", teamCode: "Am11" }).lean();
        assert(!!anujDoc, "Anuj Kashyap (Am11) executive exists in DB");
        assert(anujDoc.isVerifierExecutive === true, "Anuj Kashyap is flagged isVerifierExecutive: true");

        const anujToken = generateToken({
            id: anujDoc._id,
            name: anujDoc.name,
            role: "executive",
            teamCode: anujDoc.teamCode,
            isVerifierExecutive: true,
        });
        const anujHeaders = { Authorization: `Bearer ${anujToken}` };

        const testExecUserId = execLogin.data.user.id;
        const brandHeaders2 = brandHeaders;

        // Reject non-numeric season cleanly
        const invalidSeasonRes = await request("/brand/orders", {
            method: "POST",
            headers: brandHeaders2,
            body: {
                productName: "Invalid Season Test",
                productLink: "https://www.amazon.in/dp/B0INVALID",
                orderPlatform: "Amazon",
                quantity: 1,
                price: 100,
                season: "Summer",
            },
        });
        assert(invalidSeasonRes.status === 400, "Non-numeric season rejected with 400");

        // Step 1: Brand adds Amazon batch (5 units) WITHOUT paying upfront -> enters payment_pending
        const createAmazonBatch = await request("/brand/orders", {
            method: "POST",
            headers: brandHeaders2,
            body: {
                productName: "Brand Test Rated Batch",
                productLink: "https://www.amazon.in/dp/B0TEST1234",
                orderPlatform: "Amazon",
                quantity: 5,
                price: 500,
                additionalFeePerUnit: 20,
                initialRating: 2.3,
                season: 3,
            },
        });
        assert(createAmazonBatch.status === 201, "Brand batch submission returns 201");
        const batchOrder = createAmazonBatch.data.order;
        assert(batchOrder.approvalStatus === "pending_spec_verification", "New brand batch enters pending_spec_verification BEFORE payment");
        assert(batchOrder.routedToExecutiveId?.toString() === anujDoc._id.toString(), "Brand batch routed to Anuj Kashyap");
        assert(batchOrder.initialRating === 2.3, "Initial rating saved as 2.3");
        assert(batchOrder.season === "3", "Numeric season saved on order");
        assert(batchOrder.orderUnits.every((u) => u.season === "3"), "Numeric season propagated to every orderUnit");
        assert(batchOrder.paymentBreakdown?.platformFeePerUnit === 30, "Amazon default platformFeePerUnit = 30");
        assert(batchOrder.paymentBreakdown?.additionalFeePerUnit === 20, "Additional fee per unit saved as 20");
        assert(batchOrder.paymentBreakdown?.additionalFee === 100, "Additional fee total = 5 * 20 = 100");
        assert(batchOrder.paymentBreakdown?.inclusiveUnitPrice === 550, "Inclusive unit price = 500 + 30 + 20 = 550");
        assert(Number(batchOrder.price) === 550, "Displayed order.price equals inclusive unit price (550)");
        assert(batchOrder.paymentBreakdown?.totalPayable === 2750, "Grand total payable = 5 * 550 = 2750");

        // Brand cannot pay BEFORE Anuj verifies specs
        const earlyPayBlocked = await request(`/brand/order/${batchOrder._id}/submit-payment`, {
            method: "POST",
            headers: brandHeaders2,
            body: { paidAmount: 2750, transactionId: "EARLY123" },
        });
        assert(earlyPayBlocked.status === 400, "Payment blocked until Anuj verifies specs/fees first (400)");

        // Brand submits second Flipkart batch (2 units) -> also starts at pending_spec_verification
        const createFlipkartBatch = await request("/brand/orders", {
            method: "POST",
            headers: brandHeaders2,
            body: {
                productName: "Flipkart Fee Test Batch",
                productLink: "https://www.flipkart.com/p/test",
                orderPlatform: "Flipkart",
                quantity: 2,
                price: 400,
                additionalFeePerUnit: 10,
                season: 2,
            },
        });
        assert(createFlipkartBatch.status === 201, "Flipkart batch created");
        const fkOrder = createFlipkartBatch.data.order;
        assert(fkOrder.paymentBreakdown?.platformFeePerUnit === 25, "Flipkart default platformFeePerUnit = 25");
        assert(fkOrder.paymentBreakdown?.inclusiveUnitPrice === 435, "Flipkart inclusive unit price = 400 + 25 + 10 = 435");

        // Non-verifier executive CANNOT see unapproved brand batch in approvals or unassigned queue
        const peerApprovalDenied = await request("/executive/brand-approvals", {
            method: "GET",
            headers: execHeaders,
        });
        assert(peerApprovalDenied.status === 403, "Non-verifier peer executive blocked from brand approvals (403)");

        const peerPendingBefore = await request("/executive/orders/pending", {
            method: "GET",
            headers: execHeaders,
        });
        assert(
            !(peerPendingBefore.data.orders || []).some((o) => o._id === batchOrder._id),
            "Unapproved brand batch hidden from peer executive unassigned queue"
        );

        // Peer executive also cannot assign unapproved batch directly
        const assignUnapproved = await request(`/executive/order/assign/${batchOrder._id}`, {
            method: "POST",
            headers: execHeaders,
            body: { mediatorId: mediatorUserId, quantity: 1 },
        });
        assert(assignUnapproved.status === 400, "Cannot assign unapproved brand batch (400)");

        // Gate 1: Anuj sees both batches in Brand Approvals & verifies specs BEFORE Brand pays -> unlocks payment_pending
        const anujApprovals = await request("/executive/brand-approvals", {
            method: "GET",
            headers: anujHeaders,
        });
        assert(anujApprovals.status === 200, "Anuj fetches brand approvals (200)");
        assert(
            (anujApprovals.data.orders || []).some((o) => o._id === batchOrder._id),
            "Pending brand batch visible in Anuj approval queue"
        );

        const verifySpecsAmz = await request(`/executive/brand-approvals/${batchOrder._id}/verify`, {
            method: "POST",
            headers: anujHeaders,
            body: { stage: "verify_specs" },
        });
        assert(verifySpecsAmz.status === 200, "Gate 1: Anuj verifies Amazon batch specs (200)");
        assert(verifySpecsAmz.data.order.approvalStatus === "payment_pending", "Amazon batch unlocked to payment_pending");

        const verifySpecsFk = await request(`/executive/brand-approvals/${fkOrder._id}/verify`, {
            method: "POST",
            headers: anujHeaders,
            body: { stage: "verify_specs" },
        });
        assert(verifySpecsFk.status === 200, "Gate 1: Anuj verifies Flipkart batch specs (200)");
        assert(verifySpecsFk.data.order.approvalStatus === "payment_pending", "Flipkart batch unlocked to payment_pending");

        // Brand uses "Select & Pay Together" for BOTH payment_pending batches (2750 + 870 = 3620)
        const combinedPayRes = await request("/brand/orders/combined-payment", {
            method: "POST",
            headers: brandHeaders2,
            body: {
                orderIds: [batchOrder._id, fkOrder._id],
                paidAmount: 3620,
                paymentMode: "UPI",
                transactionId: "CMB_UTR_9988",
                paymentNotes: "Combined multi-batch settlement",
            },
        });
        assert(combinedPayRes.status === 200, "Combined Select & Pay Together returns 200");
        assert(Boolean(combinedPayRes.data.combinedPaymentGroupId), "Combined group ID assigned");
        assert(
            combinedPayRes.data.orders.every((o) => o.approvalStatus === "pending_verification"),
            "Both combined batches moved together to pending_verification"
        );

        // Brand Payment History endpoint returns combined batch payment entries
        const brandPayHistRes = await request("/brand/payment-history", {
            method: "GET",
            headers: brandHeaders2,
        });
        assert(brandPayHistRes.status === 200 && (brandPayHistRes.data.history || []).length >= 2, "Brand Payment History logs combined transactions");

        // Gate 2: Anuj confirms combined payment on one batch -> automatically verifies sibling batch too & releases to Unassigned
        const verifyBatchRes = await request(`/executive/brand-approvals/${batchOrder._id}/verify`, {
            method: "POST",
            headers: anujHeaders,
            body: { stage: "verify_payment", verifyGroup: true },
        });
        assert(verifyBatchRes.status === 200, "Gate 2: Anuj confirms combined payment (200)");
        assert(verifyBatchRes.data.order.approvalStatus === "approved", "Primary batch marked approved / unassigned");
        assert(verifyBatchRes.data.verifiedGroupCount === 2, `Combined group confirmed both sibling batches (got ${verifyBatchRes.data.verifiedGroupCount})`);

        // Test Brand Reference Photo Upload on pending_refund unit & Mediator Order Tracker Cashflow
        const firstUnitId = verifyBatchRes.data.order.orderUnits[0]._id;
        await Order.updateOne(
            { _id: batchOrder._id, "orderUnits._id": firstUnitId },
            { $set: { "orderUnits.$.status": "pending_refund", "orderUnits.$.mediatorId": mediatorUserId, "orderUnits.$.orderId": "TEST-REF-PHOTO-1" } }
        );
        const refImgRes = await request(`/brand/order/${batchOrder._id}/unit/${firstUnitId}/reference-image`, {
            method: "POST",
            headers: brandHeaders2,
            body: { imageUrl: "https://res.cloudinary.com/demo/image/upload/sample.jpg" },
        });
        assert(refImgRes.status === 200, "Brand uploads review reference photo for pending_refund unit (200)");

        const medRefundList = await request("/mediator/orders/refund_pending", {
            method: "GET",
            headers: medHeaders,
        });
        const foundPendingOrd = (medRefundList.data.orders || []).find((o) => o._id === batchOrder._id);
        assert(
            foundPendingOrd?.orderUnits?.some((u) => u.reviewReferenceImage === "https://res.cloudinary.com/demo/image/upload/sample.jpg"),
            "Mediator receives brand-uploaded review reference photo on pending_refund order"
        );

        // Reset test unit status back to unassigned before Peer Transfer checks below
        await Order.updateOne(
            { _id: batchOrder._id, "orderUnits._id": firstUnitId },
            { $set: { "orderUnits.$.status": "unassigned", "orderUnits.$.mediatorId": null, "orderUnits.$.orderId": null } }
        );

        // Verify Analytics & Mediator Order Tracker return new financial fields cleanly
        const analyticsCheck = await request("/executive/analytics", { method: "GET", headers: anujHeaders });
        assert(analyticsCheck.status === 200 && analyticsCheck.data.totals?.grandTotalPaidToMediators !== undefined, "Executive Master Analytics exposes Paid to Mediator / Paid for Product / Refund totals");

        const trackerCheck = await request("/mediator/tracker", { method: "GET", headers: medHeaders });
        assert(trackerCheck.status === 200 && trackerCheck.data.summary?.leftAmount !== undefined && Array.isArray(trackerCheck.data.paymentHistory), "Mediator Order Tracker exposes Paid/Used/Left cashflow & paymentHistory");

        // Anuj transfers ONLY 2 units out of 5 to John Executive (execUserId)
        const transferToPeer = await request("/executive/order/transfer-to-executive", {
            method: "POST",
            headers: anujHeaders,
            body: {
                orderId: batchOrder._id,
                targetExecutiveId: testExecUserId,
                quantity: 2,
                paymentMessage: "2 units transferred from Anuj",
            },
        });
        assert(transferToPeer.status === 200, "Anuj transfers 2 units to peer executive (200)");

        // Peer executive sees ONLY the 2 transferred units (NOT all 5)
        const peerPendingAfter = await request("/executive/orders/pending", {
            method: "GET",
            headers: execHeaders,
        });
        const scopedPeerOrder = (peerPendingAfter.data.orders || []).find((o) => o._id === batchOrder._id);
        assert(!!scopedPeerOrder, "Transferred order visible in peer executive unassigned pool");
        assert(scopedPeerOrder.quantity === 2, `Peer executive sees exact transferred qty 2 (got ${scopedPeerOrder.quantity})`);
        assert(scopedPeerOrder.orderUnits.length === 2, "Peer executive orderUnits array strictly scoped to 2 units");
        assert(scopedPeerOrder.summary.unassigned === 2, "Peer executive unassigned count strictly scoped to 2");

        // Anuj's unassigned pool shows remaining 3 units (5 - 2 transferred out)
        const anujPendingAfter = await request("/executive/orders/pending", {
            method: "GET",
            headers: anujHeaders,
        });
        const anujOrderView = (anujPendingAfter.data.orders || []).find((o) => o._id === batchOrder._id);
        assert(!!anujOrderView, "Anuj sees remaining unassigned units");
        assert(anujOrderView.summary.unassigned === 3, `Anuj sees 3 remaining unassigned units (got ${anujOrderView.summary.unassigned})`);
        assert(anujOrderView.transferredOutCount === 2, "Anuj sees 2 transferredOutCount");

        // Peer executive cannot assign 3 units (exceeds their 2 transferred units)
        const overAssignRes = await request(`/executive/order/assign/${batchOrder._id}`, {
            method: "POST",
            headers: execHeaders,
            body: { mediatorId: mediatorUserId, quantity: 3 },
        });
        assert(overAssignRes.status === 400, "Peer executive blocked from assigning more units than transferred (400)");

        // Brand toggles Active -> Inactive -> Active
        const deactivateRes = await request(`/brand/order/${batchOrder._id}/campaign-status`, {
            method: "PATCH",
            headers: brandHeaders2,
            body: { status: "inactive" },
        });
        assert(deactivateRes.status === 200, "Brand toggle inactive returns 200");
        assert(deactivateRes.data.order.brandCampaignStatus === "inactive", "Campaign marked inactive");

        const reactivateRes = await request(`/brand/order/${batchOrder._id}/campaign-status`, {
            method: "PATCH",
            headers: brandHeaders2,
            body: { status: "active" },
        });
        assert(reactivateRes.status === 200, "Brand toggle active returns 200");
        assert(reactivateRes.data.order.brandCampaignStatus === "active", "Campaign marked active again");

        // Clean up temporary Brand test batches from DB so real production data stays clean
        await Order.deleteMany({ _id: { $in: [batchOrder._id, createFlipkartBatch.data.order._id] } });

        // 43. Universal Nexus Phase: Collaboration, Planning, Checklists, Batch Cart, Bidirectional Brand Balance, Review Resubmission, Reconciled Earnings & Brand Metrics
        console.log("\n👉 Test 43: Universal Nexus Collaboration, Planning, Checklists, Batch Cart, Bidirectional Balance, Resubmission & Reconciled Ledger");
        {

        // 43.1 Product Templates & Executive Batch Cart (mixed new + saved, directly approved -> unassigned)
        const tplRes = await request("/executive/product-templates", {
            method: "GET",
            headers: execHeaders,
        });
        assert(tplRes.status === 200 && Array.isArray(tplRes.data.templates), "Executive product templates endpoint returns 200 + templates array");

        const cartCreateRes = await request("/executive/order/batch-cart", {
            method: "POST",
            headers: execHeaders,
            body: {
                items: [
                    {
                        brandUserId: brandUserId,
                        productName: "Universal Cart Saved Item",
                        productLink: "https://amazon.in/dp/B0UNIVCART1",
                        orderPlatform: "Amazon",
                        price: 500,
                        quantity: 2,
                        additionalFeePerUnit: 25,
                        season: "4",
                    },
                    {
                        brandUserId: brandUserId,
                        productName: "Universal Cart Second Item",
                        productLink: "https://flipkart.com/p/UNIVCART2",
                        orderPlatform: "Flipkart",
                        price: 300,
                        quantity: 1,
                        additionalFeePerUnit: 0,
                        season: "4",
                    },
                ],
                paymentMode: "UPI Combined",
                transactionId: `ECART_TXN_${timestamp}`,
                verified: true,
            },
        });
        assert(cartCreateRes.status === 201, "Executive Batch Cart creates combined verified batches (201)");
        assert((cartCreateRes.data.orders || []).length === 2, "Batch Cart created 2 order batches");
        assert(cartCreateRes.data.orders.every((o) => o.approvalStatus === "approved"), "Verified Batch Cart orders released directly as approved/unassigned");
        assert(Boolean(cartCreateRes.data.combinedPaymentGroupId), "Batch Cart attaches shared combinedPaymentGroupId");
        const cartOrder1 = cartCreateRes.data.orders[0];
        const cartOrder2 = cartCreateRes.data.orders[1];

        // 43.2 Communication (Executive <-> Mediator chat & auto-popup notifications)
        const chatSendRes = await request("/comm/messages", {
            method: "POST",
            headers: execHeaders,
            body: {
                receiverId: mediatorUserId,
                message: "Priority batch ready — start placements today.",
            },
        });
        assert(chatSendRes.status === 201 && chatSendRes.data.chatMessage?.message.includes("Priority batch"), "Executive sends chat message to mediator (201)");

        const medUnreadRes = await request("/comm/unread", { method: "GET", headers: medHeaders });
        assert(medUnreadRes.status === 200 && medUnreadRes.data.unreadChatCount >= 1, "Mediator unread summary reflects new executive chat & popup");
        assert((medUnreadRes.data.popupNotifications || []).length >= 1, "Popup notifications queued for mediator");

        const seenPopupsRes = await request("/comm/popups/seen", {
            method: "POST",
            headers: medHeaders,
            body: { notificationIds: medUnreadRes.data.popupNotifications.map((n) => n._id) },
        });
        assert(seenPopupsRes.status === 200, "Popups marked as seen cleanly");

        const medThreadsRes = await request("/comm/threads", { method: "GET", headers: medHeaders });
        assert(medThreadsRes.status === 200 && (medThreadsRes.data.threads || []).some((t) => String(t._id) === String(testExecUserId)), "Mediator chat threads include executive");

        // 43.3 Planning Section (Executive CRUD, Mediator 403 block, Mediator read + acknowledge)
        const medPlanWriteBlocked = await request("/planning", {
            method: "POST",
            headers: medHeaders,
            body: { title: "Unauthorized Plan" },
        });
        assert(medPlanWriteBlocked.status === 403, "Mediator strictly blocked from creating order plans (403)");

        const createPlanRes = await request("/planning", {
            method: "POST",
            headers: execHeaders,
            body: {
                title: "Phase 1 Amazon Dispatch Plan",
                brandUserId,
                linkedOrderIds: [cartOrder1._id],
                platform: "Amazon",
                targetUnits: 2,
                dailyTargetUnits: 2,
                priority: "high",
                dispatchStrategy: "Stagger across 2 buyer IDs",
                reviewGuidelines: "Attach unboxing photo",
                idSafetyRule: "Max 1 per week per ID",
            },
        });
        assert(createPlanRes.status === 201 && createPlanRes.data.plan?.title === "Phase 1 Amazon Dispatch Plan", "Executive creates Order Plan (201)");
        const createdPlanId = createPlanRes.data.plan._id;

        const medPlansRes = await request("/planning", { method: "GET", headers: medHeaders });
        assert(medPlansRes.status === 200 && (medPlansRes.data.plans || []).some((p) => p._id === createdPlanId && p.canEdit === false), "Mediator reads team plans strictly read-only");

        const ackPlanRes = await request(`/planning/${createdPlanId}/acknowledge`, { method: "POST", headers: medHeaders });
        assert(ackPlanRes.status === 200 && (ackPlanRes.data.acknowledgments || []).some((a) => String(a.mediatorId) === String(mediatorUserId)), "Mediator acknowledges order plan cleanly");

        // 43.4 Auto Daily Checklist + History + Executive Team Oversight & Nudge
        const myChecklistRes = await request("/checklists/my-today", { method: "GET", headers: medHeaders });
        assert(myChecklistRes.status === 200 && Array.isArray(myChecklistRes.data.checklist?.tasks) && myChecklistRes.data.checklist.tasks.length > 0, "Auto-generated today checklist returns tasks");
        const firstTaskKey = myChecklistRes.data.checklist.tasks[0].key;

        const toggleTaskRes = await request(`/checklists/my-today/task/${firstTaskKey}`, {
            method: "PATCH",
            headers: medHeaders,
            body: { completed: true, mediatorNote: "Checked via test" },
        });
        assert(toggleTaskRes.status === 200 && toggleTaskRes.data.checklist.completedCount >= 1, "Mediator checks off daily checklist task");

        const teamChecklistRes = await request("/checklists/team", { method: "GET", headers: execHeaders });
        assert(teamChecklistRes.status === 200 && (teamChecklistRes.data.entries || []).some((e) => String(e.mediator._id) === String(mediatorUserId)), "Executive team checklists show mediator completion rate");

        const nudgeRes = await request(`/checklists/nudge/${mediatorUserId}`, {
            method: "POST",
            headers: execHeaders,
            body: { message: "Please finish pending checklist tasks." },
        });
        assert(nudgeRes.status === 200, "Executive sends checklist nudge notification + chat to mediator");

        // 43.5 Review Rejection + Mediator Resubmission Bug Fix + 7-Bucket Mediator Ledger Reconciliation
        const cartUnit1Id = cartOrder1.orderUnits[0]._id;
        const cartUnit2Id = cartOrder1.orderUnits[1]._id;
        // Put Unit 1 into pending_review_verification (delivered + advance paid) and Unit 2 into unfunded pending_payment (no advance sent yet)
        await Order.updateOne(
            { _id: cartOrder1._id, "orderUnits._id": cartUnit1Id },
            {
                $set: {
                    "orderUnits.$.mediatorId": mediatorUserId,
                    "orderUnits.$.status": "pending_review_verification",
                    "orderUnits.$.orderId": "UNIV-REV-1001",
                    "orderUnits.$.paymentScreenshot": "https://res.cloudinary.com/demo/image/upload/exec_advance.jpg",
                    "orderUnits.$.paymentSentAt": new Date(),
                    "orderUnits.$.purchasePrice": 555,
                    "orderUnits.$.postDeliveryDetails": {
                        success: true,
                        productReviewScreenshot: "https://res.cloudinary.com/demo/image/upload/old_review.jpg",
                        invoiceScreenshot: "https://res.cloudinary.com/demo/image/upload/invoice_keep.jpg",
                        sellerFeedbackScreenShot: null,
                    },
                    "orderUnits.$.liveReviewUrl": "amazon.in/gp/profile/old",
                },
            }
        );
        await Order.updateOne(
            { _id: cartOrder1._id, "orderUnits._id": cartUnit2Id },
            {
                $set: {
                    "orderUnits.$.mediatorId": mediatorUserId,
                    "orderUnits.$.status": "pending_payment",
                    "orderUnits.$.orderId": "UNIV-AWAIT-ADV",
                },
            }
        );

        const rejectRevRes = await request("/executive/order/reject-review", {
            method: "POST",
            headers: execHeaders,
            body: { orderId: cartOrder1._id, unitId: cartUnit1Id, reason: "Review screenshot cropped — upload full URL" },
        });
        assert(rejectRevRes.status === 200, "Executive rejects review proof with reason (200)");

        const cartResubmitRes = await request(`/mediator/review/resubmit/${cartUnit1Id}`, {
            method: "POST",
            headers: medHeaders,
            body: {
                productReviewScreenshot: "https://res.cloudinary.com/demo/image/upload/new_review.jpg",
                liveReviewUrl: "www.amazon.in/gp/customer-reviews/R_NEW_123",
            },
        });
        assert(cartResubmitRes.status === 200 && cartResubmitRes.data.success === true, "Mediator review resubmission succeeds (200)");
        assert(cartResubmitRes.data.unit.liveReviewUrl === "https://www.amazon.in/gp/customer-reviews/R_NEW_123", "Resubmitted URL auto-normalized with https://");
        assert(cartResubmitRes.data.unit.rejectedAt === null || cartResubmitRes.data.unit.rejectedAt === undefined, "Resubmission clears rejectedAt flag so card updates out of rejected state");
        assert(Boolean(cartResubmitRes.data.unit.reviewResubmittedAt), "Resubmission stamps reviewResubmittedAt");
        assert(cartResubmitRes.data.unit.postDeliveryDetails?.invoiceScreenshot === "https://res.cloudinary.com/demo/image/upload/invoice_keep.jpg", "Resubmission preserves original invoiceScreenshot (subdocument spread fixed)");
        assert((cartResubmitRes.data.unit.reviewHistory || []).length >= 1, "Resubmission archives old review proof in reviewHistory");

        const medEarningsRes = await request("/mediator/earnings", { method: "GET", headers: medHeaders });
        assert(medEarningsRes.status === 200 && medEarningsRes.data.summary !== undefined, "Mediator earnings returns 7-bucket ledger & reconciliation summary");
        assert(medEarningsRes.data.summary?.awaitingAdvanceCount >= 1, "Unfunded pending_payment unit isolated in awaitingAdvanceCount (not deducted from cash advance)");
        assert(medEarningsRes.data.summary?.pendingReviewVerificationCount >= 1, "Resubmitted review unit counted cleanly in pendingReviewVerificationCount bucket");
        assert(typeof medEarningsRes.data.summary?.netCapitalRemaining === "number", "Net capital remaining cashflow reconciliation computed");
        const hbMed = medEarningsRes.data.heldBreakdown;
        assert(hbMed && typeof hbMed.totalHeld === "number", "Mediator earnings exposes heldBreakdown object");
        const hbSum =
            (hbMed.assigned?.amount || 0) +
            (hbMed.refundAwaitingProof?.amount || 0) +
            (hbMed.refundProofPendingVerify?.amount || 0) +
            (hbMed.placedPriceSavings?.amount || 0) -
            (hbMed.placedPriceHikes?.amount || 0) +
            (hbMed.cancelledRefundVariance?.amount || 0) +
            (hbMed.directBalanceNet?.amount || 0);
        assert(Math.abs(hbSum - medEarningsRes.data.summary.netCapitalRemaining) < 0.05, `Held breakdown sections (with savings vs hikes split) sum identically to netCapitalRemaining (${hbSum} vs ${medEarningsRes.data.summary.netCapitalRemaining})`);

        const execEarningsRes = await request("/executive/mediators-earnings", { method: "GET", headers: execHeaders });
        assert(execEarningsRes.status === 200 && Array.isArray(execEarningsRes.data.mediators), "Executive mediator earnings oversight returns aligned ledgers");
        assert(execEarningsRes.data.mediators.every((m) => m.heldBreakdown && Math.abs(((m.heldBreakdown.assigned?.amount || 0) + (m.heldBreakdown.refundAwaitingProof?.amount || 0) + (m.heldBreakdown.refundProofPendingVerify?.amount || 0) + (m.heldBreakdown.placedPriceVariance?.amount || 0) + (m.heldBreakdown.cancelledRefundVariance?.amount || 0) + (m.heldBreakdown.directBalanceNet?.amount || 0)) - (m.cashflow?.netCapitalRemaining || 0)) < 0.05), "All executive mediator ledgers have exact algebraic heldBreakdown sums");

        // 43.6 Bidirectional Executive <-> Brand Balance Payments
        const execToBrandRes = await request("/balance/send", {
            method: "POST",
            headers: execHeaders,
            body: {
                partyType: "brand",
                receiverId: brandUserId,
                amount: 750,
                reason: "Cancelled Order Refund Back to Brand",
                paymentScreenshot: "https://res.cloudinary.com/demo/image/upload/brand_refund.jpg",
            },
        });
        assert(execToBrandRes.status === 201 && execToBrandRes.data.transaction.direction === "executive_to_brand", "Executive records payment to Brand (executive_to_brand)");

        const brandVerifyRes = await request(`/balance/verify/${execToBrandRes.data.transaction._id}`, {
            method: "POST",
            headers: brandHeaders,
        });
        assert(brandVerifyRes.status === 200 && brandVerifyRes.data.transaction.status === "verified", "Brand verifies Executive -> Brand payment");

        const brandToExecRes = await request("/balance/send", {
            method: "POST",
            headers: brandHeaders,
            body: {
                receiverId: testExecUserId,
                amount: 1200,
                reason: "Campaign Balance Top-Up",
                paymentScreenshot: "https://res.cloudinary.com/demo/image/upload/brand_topup.jpg",
            },
        });
        assert(brandToExecRes.status === 201 && brandToExecRes.data.transaction.direction === "brand_to_executive", "Brand records payment to Executive (brand_to_executive)");

        const execVerifyBrandPay = await request(`/balance/verify/${brandToExecRes.data.transaction._id}`, {
            method: "POST",
            headers: execHeaders,
        });
        assert(execVerifyBrandPay.status === 200 && execVerifyBrandPay.data.transaction.status === "verified", "Executive verifies Brand -> Executive balance payment");

        // 43.7 Brand Dashboard Financial & Live Review Metrics
        const brandDashRes = await request("/brand/order", { method: "GET", headers: brandHeaders });
        const dm = brandDashRes.data.dashboardMetrics;
        assert(brandDashRes.status === 200 && dm !== undefined, "Brand orders returns dashboardMetrics");
        assert(
            typeof dm.totalAmountPaid === "number" &&
            typeof dm.totalAmountInProgress === "number" &&
            typeof dm.pendingOrdersCount === "number" &&
            typeof dm.underVerificationCount === "number" &&
            typeof dm.completedUnitsCount === "number" &&
            typeof dm.totalLiveReviews === "number" &&
            typeof dm.totalNotLiveReviews === "number",
            "Brand dashboardMetrics exposes Paid, In Progress, Pending, Verification, Completed, Live & Not-Live Review metrics"
        );

        // 43.8 Edge-Case Lifecycle: Legacy Fee Guard, Reassigned Unit returnReason Isolation, refundHistory Archival & Direct Return Verification
        const { resolveInclusiveUnitPrice } = require("./utils/platformFees");
        const { computeMediatorLedger } = require("./utils/earningsHelper");
        const legacyExecBatch = {
            source: "executive",
            price: "454",
            paymentBreakdown: { unitPrice: 454, platformFeePerUnit: 30, inclusiveUnitPrice: 0 },
        };
        assert(
            resolveInclusiveUnitPrice(legacyExecBatch) === 454,
            "Legacy Dec 17 executive batch price (454) does not falsely inflate mediator advance with platformFee"
        );

        // Create second mediator in test team to test cross-mediator reassignment isolation
        const medBCode = `MEDB_${timestamp}`;
        const medBSignup = await request("/auth/signup/mediator", {
            method: "POST",
            headers: execHeaders,
            body: { name: "Bob Second Mediator", password: "medPassword123", mediatorCode: medBCode, teamCode: testTeamCode },
        });
        assert(medBSignup.status === 201, "Second mediator created for reassignment ledger test");
        const medBUser = medBSignup.data.user;

        // Simulate Mediator A (mediatorUserId) returning cartOrder2's unit earlier (`refundedByMediatorId` + `returnReason`)
        const c2UnitId = cartOrder2.orderUnits[0]._id;
        await Order.updateOne(
            { _id: cartOrder2._id, "orderUnits._id": c2UnitId },
            {
                $set: {
                    "orderUnits.$.status": "unassigned",
                    "orderUnits.$.mediatorId": null,
                    "orderUnits.$.refundedByMediatorId": mediatorUserId,
                    "orderUnits.$.returnReason": "Buyer Cancelled: Legacy Leftover",
                    "orderUnits.$.mediatorPaymentStatus": null,
                },
            }
        );

        // Assign that previously returned unit to Mediator B -> archives Med A into refundHistory as verified automatically & wipes live returnReason
        const reassignToMedB = await request(`/executive/order/assign/${cartOrder2._id}`, {
            method: "POST",
            headers: execHeaders,
            body: { mediatorId: medBUser.id, quantity: 1, paymentScreenshot: "https://res.cloudinary.com/demo/image/upload/adv_b.jpg" },
        });
        assert(reassignToMedB.status === 200, "Previously refunded unit reassigned to Mediator B (200)");
        const reassignedOrderDoc = await Order.findById(cartOrder2._id).lean();
        const reassignedUnit = reassignedOrderDoc.orderUnits.find((u) => String(u._id) === String(c2UnitId));
        assert(
            Array.isArray(reassignedUnit.refundHistory) &&
            reassignedUnit.refundHistory.length === 1 &&
            String(reassignedUnit.refundHistory[0].mediatorId) === String(mediatorUserId) &&
            reassignedUnit.refundHistory[0].paymentStatus === "verified",
            "Reassignment archives Mediator A return safely into unit.refundHistory and auto-marks it verified"
        );
        assert(!reassignedUnit.returnReason && !reassignedUnit.refundedByMediatorId, "Reassignment clears stale returnReason & refundedByMediatorId so Mediator B is not polluted");

        // Move Mediator B's unit to in_progress & compute both ledgers
        await Order.updateOne(
            { _id: cartOrder2._id, "orderUnits._id": c2UnitId },
            { $set: { "orderUnits.$.status": "in_progress", "orderUnits.$.returnReason": "Stale Reason Leftover Guard Test" } }
        );
        const reloadedOrdersForLedger = await Order.find({ _id: { $in: [cartOrder1._id, cartOrder2._id] } }).lean();
        const ledgerMedB = computeMediatorLedger({ mediatorUser: { _id: medBUser.id, name: medBUser.name }, orders: reloadedOrdersForLedger, balanceTransactions: [] });
        assert(ledgerMedB.summary.inProgressCount === 1 && ledgerMedB.summary.cancelledCount === 0, "Mediator B active in_progress unit strictly counted in inProgress (never misclassified by stale returnReason)");

        // Set up an unassigned (not-reassigned) return unit on Mediator A to test manual Proof Upload + Executive 1-click Verification
        await Order.updateOne(
            { _id: cartOrder1._id, "orderUnits._id": cartUnit2Id },
            {
                $set: {
                    "orderUnits.$.status": "unassigned",
                    "orderUnits.$.mediatorId": null,
                    "orderUnits.$.refundedByMediatorId": mediatorUserId,
                    "orderUnits.$.returnReason": "Cancelled awaiting manual verify",
                    "orderUnits.$.mediatorPaymentStatus": null,
                    "orderUnits.$.mediatorPaymentScreenshot": null,
                },
            }
        );

        const medASubmitProof = await request("/mediator/return-refund-submit", {
            method: "POST",
            headers: medHeaders,
            body: {
                orderDocId: cartOrder1._id,
                unitId: cartUnit2Id,
                amount: 555,
                paymentScreenshot: "https://res.cloudinary.com/demo/image/upload/med_a_return.jpg",
                message: "Returned via UPI ref #555TEST",
            },
        });
        assert(medASubmitProof.status === 200, "Mediator A uploads refund return proof directly from Earnings (200)");

        const medEarningsPendingProof = await request("/mediator/earnings", { method: "GET", headers: medHeaders });
        assert(medEarningsPendingProof.data.summary.refundProofPendingVerifyCount >= 1, "Submitted return proof reflected in refundProofPendingVerifyCount");
        assert((medEarningsPendingProof.data.stageUnits?.cancelledReturned || []).length >= 2, "Earnings exposes stageUnits.cancelledReturned (both auto-verified reassigned + pending un-reassigned)");

        const execVerifyReturnRes = await request(`/executive/mediators/${mediatorUserId}/verify-return`, {
            method: "POST",
            headers: execHeaders,
            body: {
                orderDocId: cartOrder1._id,
                unitId: cartUnit2Id,
                actualRefundAmount: 555,
                note: "Verified bank receipt",
            },
        });
        assert(execVerifyReturnRes.status === 200, "Executive 1-click verifies non-reassigned return refund (200)");

        const medEarningsAfterVerify = await request("/mediator/earnings", { method: "GET", headers: medHeaders });
        assert(medEarningsAfterVerify.data.summary.refundReturnedVerifiedCount >= 2, "Verified returns include both reassigned auto-verified and manually verified units");

        // Clean up Test 43 temporary artifacts
        const OrderPlan = require("./models/orderPlan");
        const DailyChecklist = require("./models/dailyChecklist");
        const ChatMessage = require("./models/chatMessage");
        const Notification = require("./models/notification");
        await Promise.all([
            Order.deleteMany({ _id: { $in: [cartOrder1._id, cartOrder2._id] } }),
            OrderPlan.deleteMany({ _id: createdPlanId }),
            DailyChecklist.deleteMany({ mediatorId: mediatorUserId }),
            ChatMessage.deleteMany({ $or: [{ senderId: testExecUserId }, { senderId: mediatorUserId }, { senderId: medBUser.id }] }),
            Notification.deleteMany({ userId: { $in: [testExecUserId, mediatorUserId, medBUser.id, brandUserId] } }),
            BalanceTransaction.deleteMany({ _id: { $in: [execToBrandRes.data.transaction._id, brandToExecRes.data.transaction._id] } }),
            User.deleteMany({ _id: medBUser.id }),
        ]);
        }

        console.log("\n🎉 ALL 43 TEST SUITES PASSED PERFECTLY! EVERY LEGACY + UNIVERSAL NEXUS FEATURE 100% VERIFIED!");
    } catch (err) {
        console.error("\n❌ Test failed with error:", err);
        process.exitCode = 1;
    } finally {
        if (server) {
            server.close();
        }
        await mongoose.disconnect();
        console.log("\nServer & Database connections closed.");
    }
}

runTests();
