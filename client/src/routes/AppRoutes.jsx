import { lazy, Suspense } from "react";
import { Route, Routes } from "react-router-dom";
import ProtectedRoutes from "./ProtectedRoutes";
import AppLayout from "../component/layout/AppLayout";

// Eager public & primary entry routes for immediate first paint
import LandingPage from "../pages/LandingPage";
import RoleSelection from "../pages/RoleSelection";
import AppDownloadPage from "../pages/AppDownloadPage";
import Login from "../pages/mediator/Login";
import SignUP from "../pages/mediator/SignUp";
import ExecutiveLogin from "../pages/executive/ExecutiveLogin";
import ExecutiveSignup from "../pages/executive/ExecutiveSignup";
import BrandLogin from "../pages/brand/BrandLogin";
import BrandSignup from "../pages/brand/BrandSignup";
import AdminLogin from "../pages/admin/AdminLogin";

// Lazy-loaded role workspaces & heavy reporting routes (code splitting)
const OrderSubmission = lazy(() => import("../pages/mediator/OrderSubmission"));
const RefundSubmission = lazy(() => import("../pages/mediator/RefundSubmission"));
const DisplayOrderDetails = lazy(() => import("../pages/mediator/DisplayOrderDetails"));
const MediatorDashboard = lazy(() => import("../pages/mediator/MediatorDashboard"));
const MediatorPendingOrders = lazy(() => import("../pages/mediator/MediatorPendingOrders"));
const MediatorRefundPendingOrders = lazy(() => import("../pages/mediator/MediatorRefundPendingOrders"));
const MediatorCompletedOrders = lazy(() => import("../pages/mediator/MediatorCompletedOrders"));
const MediatorSettledOrders = lazy(() => import("../pages/mediator/MediatorSettledOrders"));
const MediatorEarnings = lazy(() => import("../pages/mediator/MediatorEarnings"));
const MediatorPendingPayment = lazy(() => import("../pages/mediator/MediatorPendingPayment"));
const MediatorPendingVerification = lazy(() => import("../pages/mediator/MediatorPendingVerification"));
const MediatorBalance = lazy(() => import("../pages/mediator/MediatorBalance"));
const MediatorDetailedOrdersBreakdown = lazy(() => import("../pages/mediator/MediatorDetailedOrdersBreakdown"));
const NewOrders = lazy(() => import("../pages/mediator/NewOrders"));
const MediatorPlatformIds = lazy(() => import("../pages/mediator/MediatorPlatformIds"));
const MediatorOrderTracker = lazy(() => import("../pages/mediator/MediatorOrderTracker"));
const MediatorChecklistPage = lazy(() => import("../pages/mediator/MediatorChecklistPage"));
const ExecutiveChecklistsPage = lazy(() => import("../pages/executive/ExecutiveChecklistsPage"));
const OrderPlanningPage = lazy(() => import("../pages/planning/OrderPlanningPage"));
const MessagesPage = lazy(() => import("../pages/common/MessagesPage"));

const ExecutiveDashboard = lazy(() => import("../pages/executive/ExecutiveDashboard"));
const AddNewOrder = lazy(() => import("../pages/executive/AddNewOrder"));
const PendingOrders = lazy(() => import("../pages/executive/PendingOrders"));
const PendingPaymentOrders = lazy(() => import("../pages/executive/PendingPaymentOrders"));
const MediatorSentOrders = lazy(() => import("../pages/executive/MediatorSentOrders"));
const AssignedOrders = lazy(() => import("../pages/executive/AssignedOrders"));
const In_progressOrders = lazy(() => import("../pages/executive/In_progressOrders"));
const Pending_refundOrders = lazy(() => import("../pages/executive/Pending_refundOrders"));
const ExecutiveVerifyOrders = lazy(() => import("../pages/executive/ExecutiveVerifyOrders"));
const ExecutiveVerifyReviews = lazy(() => import("../pages/executive/ExecutiveVerifyReviews"));
const ExecutiveInspectOrder = lazy(() => import("../pages/executive/ExecutiveInspectOrder"));
const CompletedOrders = lazy(() => import("../pages/executive/CompletedOrders"));
const SettledOrders = lazy(() => import("../pages/executive/SettledOrders"));
const AllMediator = lazy(() => import("../pages/executive/AllMediators"));
const ExecutiveBalance = lazy(() => import("../pages/executive/ExecutiveBalance"));
const ExecutiveMediatorEarnings = lazy(() => import("../pages/executive/ExecutiveMediatorEarnings"));
const ExecutiveBrands = lazy(() => import("../pages/executive/ExecutiveBrands"));
const ExecutiveBrandDetails = lazy(() => import("../pages/executive/ExecutiveBrandDetails"));
const ExecutiveAnalytics = lazy(() => import("../pages/executive/ExecutiveAnalytics"));
const ExecutiveAddresses = lazy(() => import("../pages/executive/ExecutiveAddresses"));
const ExecutiveBrandApprovals = lazy(() => import("../pages/executive/ExecutiveBrandApprovals"));

const BrandDashboard = lazy(() => import("../pages/brand/BrandDashboard"));
const BrandAddOrder = lazy(() => import("../pages/brand/BrandAddOrder"));
const AdminDashboard = lazy(() => import("../pages/admin/AdminDashboard"));

function RouteFallback() {
    return (
        <div style={{ padding: "48px 24px", textAlign: "center", color: "#64748b", fontSize: "13.5px", fontWeight: 600 }}>
            Loading workspace...
        </div>
    );
}

function ProtectedLayout({ children }) {
    return (
        <ProtectedRoutes>
            <AppLayout>
                <Suspense fallback={<RouteFallback />}>
                    {children}
                </Suspense>
            </AppLayout>
        </ProtectedRoutes>
    );
}

export default function AppRoutes() {
    return (
        <Routes>
            {/* Public Routes */}
            <Route path="/" element={<LandingPage />} />
            <Route path="/role-selection" element={<RoleSelection />} />
            <Route path="/download-apk" element={<AppDownloadPage />} />
            <Route path="/get-app" element={<AppDownloadPage />} />

            {/* Public Auth Routes */}
            <Route path="/login-mediator" element={<Login />} />
            <Route path="/signup-mediator" element={<SignUP />} />
            <Route path="/login-executive" element={<ExecutiveLogin />} />
            <Route path="/signup-executive" element={<ExecutiveSignup />} />
            <Route path="/login-brand" element={<BrandLogin />} />
            <Route path="/signup-brand" element={<BrandSignup />} />

            {/* Mediator Protected Routes */}
            <Route path="/dashboard" element={<ProtectedLayout><MediatorDashboard /></ProtectedLayout>} />
            <Route path="/panel-mediator" element={<ProtectedLayout><MediatorDashboard /></ProtectedLayout>} />
            <Route path="/mediator-dashboard" element={<ProtectedLayout><MediatorDashboard /></ProtectedLayout>} />
            <Route path="/mediator-neworders" element={<ProtectedLayout><NewOrders /></ProtectedLayout>} />
            <Route path="/mediator-new-orders" element={<ProtectedLayout><NewOrders /></ProtectedLayout>} />
            <Route path="/mediator-pending-orders" element={<ProtectedLayout><MediatorPendingOrders /></ProtectedLayout>} />
            <Route path="/mediator-refund_pending-orders" element={<ProtectedLayout><MediatorRefundPendingOrders /></ProtectedLayout>} />
            <Route path="/mediator-refund-pending-orders" element={<ProtectedLayout><MediatorRefundPendingOrders /></ProtectedLayout>} />
            <Route path="/mediator-pending-verification" element={<ProtectedLayout><MediatorPendingVerification /></ProtectedLayout>} />
            <Route path="/mediator-completed-orders" element={<ProtectedLayout><MediatorCompletedOrders /></ProtectedLayout>} />
            <Route path="/mediator-settled-orders" element={<ProtectedLayout><MediatorSettledOrders /></ProtectedLayout>} />
            <Route path="/mediator-earnings" element={<ProtectedLayout><MediatorEarnings /></ProtectedLayout>} />
            <Route path="/mediator-pending-payment" element={<ProtectedLayout><MediatorPendingPayment /></ProtectedLayout>} />
            <Route path="/mediator-pending_payment-orders" element={<ProtectedLayout><MediatorPendingPayment /></ProtectedLayout>} />
            <Route path="/mediator-pending-payment-orders" element={<ProtectedLayout><MediatorPendingPayment /></ProtectedLayout>} />
            <Route path="/mediator-balance" element={<ProtectedLayout><MediatorBalance /></ProtectedLayout>} />
            <Route path="/mediator-ids" element={<ProtectedLayout><MediatorPlatformIds /></ProtectedLayout>} />
            <Route path="/mediator-platform-ids" element={<ProtectedLayout><MediatorPlatformIds /></ProtectedLayout>} />
            <Route path="/mediator-tracker" element={<ProtectedLayout><MediatorOrderTracker /></ProtectedLayout>} />
            <Route path="/mediator-order-tracker" element={<ProtectedLayout><MediatorOrderTracker /></ProtectedLayout>} />
            <Route path="/mediator-planning" element={<ProtectedLayout><OrderPlanningPage /></ProtectedLayout>} />
            <Route path="/mediator-checklist" element={<ProtectedLayout><MediatorChecklistPage /></ProtectedLayout>} />
            <Route path="/messages" element={<ProtectedLayout><MessagesPage /></ProtectedLayout>} />
            <Route path="/mediator-assigned-orders-breakdown" element={<ProtectedLayout><MediatorDetailedOrdersBreakdown /></ProtectedLayout>} />
            <Route path="/mediator-detailed-orders" element={<ProtectedLayout><MediatorDetailedOrdersBreakdown /></ProtectedLayout>} />
            <Route path="/mediator-order-submission/:id" element={<ProtectedLayout><OrderSubmission /></ProtectedLayout>} />
            <Route path="/order-submission/:id" element={<ProtectedLayout><OrderSubmission /></ProtectedLayout>} />
            <Route path="/mediator-refund-submission/:id" element={<ProtectedLayout><RefundSubmission /></ProtectedLayout>} />
            <Route path="/refund-submission/:id" element={<ProtectedLayout><RefundSubmission /></ProtectedLayout>} />
            <Route path="/order/:id" element={<ProtectedLayout><DisplayOrderDetails /></ProtectedLayout>} />
            <Route path="/executive-order/:id" element={<ProtectedLayout><DisplayOrderDetails /></ProtectedLayout>} />

            {/* Executive Protected Routes */}
            <Route path="/dashboard-executive" element={<ProtectedLayout><ExecutiveDashboard /></ProtectedLayout>} />
            <Route path="/executive-dashboard" element={<ProtectedLayout><ExecutiveDashboard /></ProtectedLayout>} />
            <Route path="/executive-add-order" element={<ProtectedLayout><AddNewOrder /></ProtectedLayout>} />
            <Route path="/executive-pending-order" element={<ProtectedLayout><PendingOrders /></ProtectedLayout>} />
            <Route path="/executive-pending-payment" element={<ProtectedLayout><PendingPaymentOrders /></ProtectedLayout>} />
            <Route path="/executive-mediator-sent-payment" element={<ProtectedLayout><MediatorSentOrders /></ProtectedLayout>} />
            <Route path="/executive-assigned-order" element={<ProtectedLayout><AssignedOrders /></ProtectedLayout>} />
            <Route path="/executive-in_progress-order" element={<ProtectedLayout><In_progressOrders /></ProtectedLayout>} />
            <Route path="/executive-pending_refund-order" element={<ProtectedLayout><Pending_refundOrders /></ProtectedLayout>} />
            <Route path="/executive-verify-orders" element={<ProtectedLayout><ExecutiveVerifyOrders /></ProtectedLayout>} />
            <Route path="/executive-verify-reviews" element={<ProtectedLayout><ExecutiveVerifyReviews /></ProtectedLayout>} />
            <Route path="/executive-verify-order/:id" element={<ProtectedLayout><ExecutiveInspectOrder /></ProtectedLayout>} />
            <Route path="/executive-completed-order" element={<ProtectedLayout><CompletedOrders /></ProtectedLayout>} />
            <Route path="/executive-settled-orders" element={<ProtectedLayout><SettledOrders /></ProtectedLayout>} />
            <Route path="/executive-balance" element={<ProtectedLayout><ExecutiveBalance /></ProtectedLayout>} />
            <Route path="/executive-mediators" element={<ProtectedLayout><AllMediator /></ProtectedLayout>} />
            <Route path="/executive-brands" element={<ProtectedLayout><ExecutiveBrands /></ProtectedLayout>} />
            <Route path="/executive-brands/:brandUserId" element={<ProtectedLayout><ExecutiveBrandDetails /></ProtectedLayout>} />
            <Route path="/executive-analytics" element={<ProtectedLayout><ExecutiveAnalytics /></ProtectedLayout>} />
            <Route path="/executive-addresses" element={<ProtectedLayout><ExecutiveAddresses /></ProtectedLayout>} />
            <Route path="/executive-brand-approvals" element={<ProtectedLayout><ExecutiveBrandApprovals /></ProtectedLayout>} />
            <Route path="/executive-mediator-earnings" element={<ProtectedLayout><ExecutiveMediatorEarnings /></ProtectedLayout>} />
            <Route path="/executive-earnings" element={<ProtectedLayout><ExecutiveMediatorEarnings /></ProtectedLayout>} />
            <Route path="/executive-planning" element={<ProtectedLayout><OrderPlanningPage /></ProtectedLayout>} />
            <Route path="/executive-checklists" element={<ProtectedLayout><ExecutiveChecklistsPage /></ProtectedLayout>} />

            {/* Admin Routes */}
            <Route path="/admin/login" element={<AdminLogin />} />
            <Route path="/admin-login" element={<AdminLogin />} />
            <Route path="/admin" element={<AdminLogin />} />
            <Route path="/admin/dashboard" element={<ProtectedLayout><AdminDashboard /></ProtectedLayout>} />
            <Route path="/admin-dashboard" element={<ProtectedLayout><AdminDashboard /></ProtectedLayout>} />

            {/* Brand Protected Routes */}
            <Route path="/dashboard-brand" element={<ProtectedLayout><BrandDashboard /></ProtectedLayout>} />
            <Route path="/brand-dashboard" element={<ProtectedLayout><BrandDashboard /></ProtectedLayout>} />
            <Route path="/brand-add-order" element={<ProtectedLayout><BrandAddOrder /></ProtectedLayout>} />
            <Route path="/brand-payment-pending" element={<ProtectedLayout><BrandDashboard initialTab="batches" initialBatchFilter="payment_pending" /></ProtectedLayout>} />
            <Route path="/brand-verification" element={<ProtectedLayout><BrandDashboard initialTab="batches" initialBatchFilter="pending_verification" /></ProtectedLayout>} />
            <Route path="/brand-batches" element={<ProtectedLayout><BrandDashboard initialTab="batches" initialBatchFilter="all" /></ProtectedLayout>} />
        </Routes>
    );
}
