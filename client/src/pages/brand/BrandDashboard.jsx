import { useState, useEffect, useMemo } from "react";
import { 
    fetchBrandOrders, 
    updateBrandUnitType, 
    bulkUpdateBrandUnitTypes,
    reportBrandUnitIssue,
    resolveBrandUnitIssue,
    clearBrandUnitIssue,
    moveBrandOrderToAllCampaigns,
    toggleBrandCampaignStatus,
    uploadBrandUnitReferenceImage,
    bulkUploadBrandUnitReferenceImages,
    deleteBrandUnitReferenceImage,
    fetchBrandPaymentHistory,
} from "../../services/brand/orders";
import PriceDisplay from "../../component/common/PriceDisplay";
import BrandAddOrderModal from "../../component/brand/BrandAddOrderModal";
import BrandBatchPaymentModal from "../../component/brand/BrandBatchPaymentModal";
import BrandBalancePanel from "../../component/brand/BrandBalancePanel";
import PaymentHistoryModal from "../../component/common/PaymentHistoryModal";
import ProofPreviewModal from "../../component/common/ProofPreviewModal";
import { exportBrandCompletedOrdersPdf } from "../../utils/brandPdfExport";
import { exportCompleteBrandExcel, exportSellerBrandExcel } from "../../utils/brandExcelExport";
import { resolveInclusiveUnitPrice } from "../../utils/campaignConfig";
import {
    PlusIcon,
    HistoryIcon,
    DownloadIcon,
    RefreshIcon,
    SearchIcon,
    ArrowUpRightIcon,
    ClockIcon,
    XIcon,
    FileTextIcon,
} from "../../component/common/Icons";
import "../../styles/brandDashboard.css";

export default function BrandDashboard({ initialTab = null, initialBatchFilter = "all" }) {
    const [orders, setOrders] = useState([]);
    const [dashboardMetrics, setDashboardMetrics] = useState(null);
    const [loading, setLoading] = useState(true);
    const [searchQuery, setSearchQuery] = useState("");
    const [filterPlatform, setFilterPlatform] = useState("all");
    const [filterStatus, setFilterStatus] = useState("all");
    const [filterClassification, setFilterClassification] = useState("all");
    const [filterIssue, setFilterIssue] = useState("all"); // "all" | "flagged" | "no_issues"
    const [filterDatePreset, setFilterDatePreset] = useState("all");
    const [filterDateFrom, setFilterDateFrom] = useState("");
    const [filterDateTo, setFilterDateTo] = useState("");
    
    // View Switcher: "new_orders" | "pending_orders" | "all_campaigns" | "warehouse" | "empty" | "batches"
    const [activeTab, setActiveTab] = useState(initialTab || "new_orders");
    const [updatingUnitId, setUpdatingUnitId] = useState(null);
    const [movingOrderId, setMovingOrderId] = useState(null);

    // Add Order Batch & Combined Payment ("Select & Pay Together") State
    const [isAddBatchModalOpen, setIsAddBatchModalOpen] = useState(false);
    const [editingRejectedBatch, setEditingRejectedBatch] = useState(null);
    const [payingBatchOrder, setPayingBatchOrder] = useState(null);
    const [payingCombinedBatches, setPayingCombinedBatches] = useState(null);
    const [selectedBatchIds, setSelectedBatchIds] = useState(new Set());
    const [batchFilter, setBatchFilter] = useState(initialBatchFilter || "all");
    const [togglingBatchId, setTogglingBatchId] = useState(null);

    // Reference Photo Upload (Pending Orders / pending_refund) & Payment History
    const [uploadingPhotoUnitId, setUploadingPhotoUnitId] = useState(null);
    const [bulkPhotoUploading, setBulkPhotoUploading] = useState(false);
    const [previewMedia, setPreviewMedia] = useState(null);
    const [showPaymentHistory, setShowPaymentHistory] = useState(false);
    const [brandPaymentHistory, setBrandPaymentHistory] = useState([]);
    const [brandHistoryLoading, setBrandHistoryLoading] = useState(false);
    const [brandHistoryError, setBrandHistoryError] = useState("");

    // Bulk selection state
    const [selectedUnitKeys, setSelectedUnitKeys] = useState(new Set());
    const [isBulkUpdating, setIsBulkUpdating] = useState(false);

    const showAnalyticsBar = true;

    // Detailed Unit Modal (Address, Screenshot, Full Info, Issue Reporting)
    const [viewDetailsUnit, setViewDetailsUnit] = useState(null);
    const [copiedAddress, setCopiedAddress] = useState(false);
    const [copiedOrderId, setCopiedOrderId] = useState(false);

    // Modal Issue Reporting Form State
    const [isReportingIssue, setIsReportingIssue] = useState(false);
    const [issueReason, setIssueReason] = useState("Buyer Cancelled Order");
    const [issueDetails, setIssueDetails] = useState("");
    const [isSubmittingIssue, setIsSubmittingIssue] = useState(false);

    const user = JSON.parse(localStorage.getItem("user")) || {};

    const loadBrandOrders = async () => {
        try {
            setLoading(true);
            const response = await fetchBrandOrders();
            const fetchedOrders = response.data.orders || [];
            setOrders(fetchedOrders);
            setDashboardMetrics(response.data.dashboardMetrics || null);

            // If no explicit route tab and no new orders, default to All Orders
            const hasNew = fetchedOrders.some((o) => o.isMovedToAllCampaigns !== true && o.isMovedToAllCampaigns !== "true");
            if (!initialTab && !hasNew && fetchedOrders.length > 0) {
                setActiveTab("all_campaigns");
            }
        } catch (err) {
            console.error("Error loading brand orders:", err);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        const nextTab = initialTab || "new_orders";
        const nextBatch = initialBatchFilter || "all";
        const t = setTimeout(() => {
            setActiveTab(nextTab);
            setBatchFilter(nextBatch);
        }, 0);
        return () => clearTimeout(t);
    }, [initialTab, initialBatchFilter]);

    useEffect(() => {
        const t = setTimeout(() => {
            loadBrandOrders();
        }, 0);
        return () => clearTimeout(t);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    // Classify unit as Warehouse or Empty
    const handleSetUnitType = async (orderId, unitId, type) => {
        try {
            setUpdatingUnitId(unitId);

            // Optimistic update
            setOrders((prev) =>
                prev.map((ord) => {
                    if (ord._id !== orderId) return ord;
                    const newUnits = (ord.orderUnits || []).map((u) => {
                        if (u._id !== unitId) return u;
                        return { ...u, unitType: type };
                    });
                    return { ...ord, orderUnits: newUnits };
                })
            );

            // If modal is open for this unit, update it too
            if (viewDetailsUnit && viewDetailsUnit.unitId === unitId) {
                setViewDetailsUnit((prev) => prev ? { ...prev, unitType: type } : null);
            }

            await updateBrandUnitType(orderId, unitId, type);
        } catch (err) {
            console.error("Error updating unit classification:", err);
            alert("Failed to update classification. Please try again.");
            loadBrandOrders();
        } finally {
            setUpdatingUnitId(null);
        }
    };

    // Move single order to All Orders
    const handleMoveOrder = async (orderId) => {
        try {
            setMovingOrderId(orderId);

            // Optimistic update: immediately mark as moved so it disappears from New Orders
            setOrders((prev) =>
                prev.map((ord) => {
                    if (String(ord._id) === String(orderId)) {
                        return { ...ord, isMovedToAllCampaigns: true };
                    }
                    return ord;
                })
            );

            if (viewDetailsUnit && String(viewDetailsUnit.orderId) === String(orderId)) {
                setViewDetailsUnit((prev) => prev ? { ...prev, isMovedToAllCampaigns: true } : null);
            }

            await moveBrandOrderToAllCampaigns(orderId);
            await loadBrandOrders();
        } catch (err) {
            console.error("Error moving order to all orders:", err);
            alert("Failed to move order. Please try again.");
            loadBrandOrders();
        } finally {
            setMovingOrderId(null);
        }
    };

    // Toggle Active / Inactive status on a brand order batch
    const handleToggleCampaignActiveStatus = async (order) => {
        const currentStatus = order.brandCampaignStatus || "active";
        const nextStatus = currentStatus === "inactive" ? "active" : "inactive";
        try {
            setTogglingBatchId(order._id);
            const res = await toggleBrandCampaignStatus(order._id, nextStatus);
            if (res.data?.success) {
                setOrders((prev) =>
                    prev.map((o) =>
                        String(o._id) === String(order._id)
                            ? { ...o, brandCampaignStatus: nextStatus }
                            : o
                    )
                );
            }
        } catch (err) {
            console.error("Failed to toggle campaign status:", err);
            alert(err?.response?.data?.message || "Failed to update campaign status");
        } finally {
            setTogglingBatchId(null);
        }
    };

    // Move all fully classified orders to All Orders in 1-click
    const handleMoveAllClassified = async () => {
        const fullyClassifiedOrders = orders.filter((ord) => {
            if (ord.isMovedToAllCampaigns === true || ord.isMovedToAllCampaigns === "true") return false;
            const placedUnits = (ord.orderUnits || []).filter((u) => u.orderId && u.orderId.trim() !== "");
            if (placedUnits.length === 0) return false;
            return placedUnits.every((u) => u.unitType === "warehouse" || u.unitType === "empty");
        });

        if (fullyClassifiedOrders.length === 0) return;

        try {
            setLoading(true);
            for (const ord of fullyClassifiedOrders) {
                await moveBrandOrderToAllCampaigns(ord._id);
            }
            alert(`✓ Successfully moved ${fullyClassifiedOrders.length} order(s) to All Orders!`);
            loadBrandOrders();
        } catch (err) {
            console.error("Error moving classified orders:", err);
            alert("Failed to move some orders. Please refresh and try again.");
            loadBrandOrders();
        } finally {
            setLoading(false);
        }
    };

    // Copy to clipboard helper
    const handleCopy = (text, type = "address") => {
        if (!text || text === "—") return;
        navigator.clipboard.writeText(text);
        if (type === "address") {
            setCopiedAddress(true);
            setTimeout(() => setCopiedAddress(false), 2000);
        } else {
            setCopiedOrderId(true);
            setTimeout(() => setCopiedOrderId(false), 2000);
        }
    };

    // Helper to get local YYYY-MM-DD from any Date object or ISO string (timezone-safe)
    const getLocalDateString = (dateVal) => {
        if (!dateVal) return null;
        try {
            const d = new Date(dateVal);
            if (isNaN(d.getTime())) return null;
            const year = d.getFullYear();
            const month = String(d.getMonth() + 1).padStart(2, "0");
            const day = String(d.getDate()).padStart(2, "0");
            return `${year}-${month}-${day}`;
        } catch {
            return null;
        }
    };

    // Quick date preset handler (Today, Yesterday, Last 7 Days, Last 30 Days)
    const handleDatePresetChange = (preset) => {
        setFilterDatePreset(preset);
        const today = new Date();
        const todayStr = getLocalDateString(today);

        if (preset === "all") {
            setFilterDateFrom("");
            setFilterDateTo("");
        } else if (preset === "today") {
            setFilterDateFrom(todayStr);
            setFilterDateTo(todayStr);
        } else if (preset === "yesterday") {
            const yest = new Date();
            yest.setDate(yest.getDate() - 1);
            const yestStr = getLocalDateString(yest);
            setFilterDateFrom(yestStr);
            setFilterDateTo(yestStr);
        } else if (preset === "last_7") {
            const d7 = new Date();
            d7.setDate(d7.getDate() - 6);
            setFilterDateFrom(getLocalDateString(d7));
            setFilterDateTo(todayStr);
        } else if (preset === "last_30") {
            const d30 = new Date();
            d30.setDate(d30.getDate() - 29);
            setFilterDateFrom(getLocalDateString(d30));
            setFilterDateTo(todayStr);
        }
    };

    const handleDateFromChange = (val) => {
        setFilterDateFrom(val);
        setFilterDatePreset("custom");
    };

    const handleDateToChange = (val) => {
        setFilterDateTo(val);
        setFilterDatePreset("custom");
    };

    const handleClearDate = () => {
        setFilterDatePreset("all");
        setFilterDateFrom("");
        setFilterDateTo("");
    };

    // Counts for view tabs (Unit counts for 1-to-1 correspondence with table rows)
    const newPlacedUnitsCount = useMemo(() => {
        return orders.reduce((sum, o) => {
            if (o.isMovedToAllCampaigns === true || o.isMovedToAllCampaigns === "true") return sum;
            const placedUnits = (o.orderUnits || []).filter((u) => u.orderId && u.orderId.trim() !== "");
            return sum + placedUnits.length;
        }, 0);
    }, [orders]);

    const allUnitsCount = useMemo(() => {
        return orders.reduce((sum, o) => {
            const units = o.orderUnits || [];
            return sum + (units.length > 0 ? units.length : 1);
        }, 0);
    }, [orders]);

    const warehouseUnitsCount = useMemo(() => {
        return orders.reduce((sum, o) => sum + (o.orderUnits || []).filter((u) => u.unitType === "warehouse").length, 0);
    }, [orders]);

    const emptyUnitsCount = useMemo(() => {
        return orders.reduce((sum, o) => sum + (o.orderUnits || []).filter((u) => u.unitType === "empty").length, 0);
    }, [orders]);

    const pendingRefundUnitsCount = useMemo(() => {
        return orders.reduce((sum, o) => sum + (o.orderUnits || []).filter((u) => u.status === "pending_refund").length, 0);
    }, [orders]);
    
    // Count of new orders ready to move (placed units classified as warehouse or empty)
    const readyToMoveCount = useMemo(() => {
        return orders.filter((ord) => {
            if (ord.isMovedToAllCampaigns === true || ord.isMovedToAllCampaigns === "true") return false;
            const placedUnits = (ord.orderUnits || []).filter((u) => u.orderId && u.orderId.trim() !== "");
            return placedUnits.length > 0 && placedUnits.every((u) => u.unitType === "warehouse" || u.unitType === "empty");
        }).length;
    }, [orders]);

    // Format Date & Time safely
    const formatDateTime = (dateVal) => {
        if (!dateVal) return { date: "—", time: "—" };
        try {
            const d = new Date(dateVal);
            if (isNaN(d.getTime())) return { date: "—", time: "—" };
            return {
                date: d.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }),
                time: d.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", hour12: true })
            };
        } catch {
            return { date: "—", time: "—" };
        }
    };

    // Extract unique platforms
    const platformList = useMemo(() => {
        const set = new Set();
        orders.forEach((o) => {
            if (o.orderPlatform && typeof o.orderPlatform === "string") {
                set.add(o.orderPlatform.trim());
            }
        });
        return Array.from(set);
    }, [orders]);

    const activeFiltersCount = useMemo(() => {
        let count = 0;
        if (searchQuery.trim()) count++;
        if (filterPlatform !== "all") count++;
        if (filterStatus !== "all") count++;
        if (filterClassification !== "all") count++;
        if (filterIssue !== "all") count++;
        if (filterDatePreset !== "all" || filterDateFrom || filterDateTo) count++;
        return count;
    }, [searchQuery, filterPlatform, filterStatus, filterClassification, filterIssue, filterDatePreset, filterDateFrom, filterDateTo]);

    const isAnyFilterActive = activeFiltersCount > 0;

    const clearAllFilters = () => {
        setSearchQuery("");
        setFilterPlatform("all");
        setFilterStatus("all");
        setFilterClassification("all");
        setFilterIssue("all");
        setFilterDatePreset("all");
        setFilterDateFrom("");
        setFilterDateTo("");
    };

    // Flatten orders into direct unit rows for a clean, simple table format
    const flattenedUnitRows = useMemo(() => {
        let baseOrders = orders;
        if (activeTab === "new_orders") {
            baseOrders = orders.filter((o) => o.isMovedToAllCampaigns !== true && o.isMovedToAllCampaigns !== "true");
        } else if (activeTab === "pending_orders") {
            baseOrders = orders.filter((o) => (o.orderUnits || []).some((u) => u.status === "pending_refund"));
        } else if (activeTab === "warehouse") {
            baseOrders = orders.filter((o) => (o.orderUnits || []).some((u) => u.unitType === "warehouse"));
        } else if (activeTab === "empty") {
            baseOrders = orders.filter((o) => (o.orderUnits || []).some((u) => u.unitType === "empty"));
        }

        const rows = [];
        baseOrders.forEach((order) => {
            const units = order.orderUnits || [];
            const inclusiveUnit = resolveInclusiveUnitPrice(order) || Number(order.price) || 0;
            if (units.length === 0) {
                if (activeTab === "new_orders" || activeTab === "pending_orders") return;

                rows.push({
                    orderId: order._id,
                    orderObj: order,
                    unitId: null,
                    unitIndex: 1,
                    totalUnits: 1,
                    productName: order.productName,
                    orderPlatform: order.orderPlatform,
                    productLink: order.productLink,
                    basePrice: inclusiveUnit,
                    price: inclusiveUnit,
                    marketplaceOrderId: null,
                    orderedAt: order.createdAt,
                    reviewerName: "—",
                    address: "—",
                    unitType: null,
                    status: "unassigned",
                    reviewReferenceImage: null,
                    reviewReferenceImages: [],
                    isMovedToAllCampaigns: order.isMovedToAllCampaigns,
                    brandIssue: null,
                });
            } else {
                units.forEach((u, idx) => {
                    if (activeTab === "new_orders" && (!u.orderId || !u.orderId.trim())) {
                        return;
                    }
                    if (activeTab === "pending_orders" && u.status !== "pending_refund") return;
                    if (activeTab === "warehouse" && u.unitType !== "warehouse") return;
                    if (activeTab === "empty" && u.unitType !== "empty") return;

                    rows.push({
                        orderId: order._id,
                        orderObj: order,
                        unitId: u._id,
                        unitIndex: idx + 1,
                        totalUnits: units.length,
                        productName: order.productName,
                        orderPlatform: order.orderPlatform,
                        productLink: order.productLink,
                        basePrice: inclusiveUnit,
                        purchasePrice: u.purchasePrice,
                        price: u.purchasePrice !== undefined && u.purchasePrice !== null ? u.purchasePrice : inclusiveUnit,
                        marketplaceOrderId: u.orderId || null,
                        orderedAt: u.orderedAt || u.updatedAt || u.orderReceivedOn || u.createdAt || order.createdAt,
                        reviewerName: u.reviewerName || "—",
                        liveReviewUrl: u.liveReviewUrl || null,
                        reviewerProfileUrl: u.reviewerProfileUrl || null,
                        reviewLived: Boolean(u.reviewLived),
                        address: u.address || u.deliveryAddress || "—",
                        unitType: u.unitType || null,
                        status: u.status || "unassigned",
                        reviewReferenceImage: u.reviewReferenceImage || null,
                        reviewReferenceImages: Array.isArray(u.reviewReferenceImages)
                            ? u.reviewReferenceImages
                            : u.reviewReferenceImage
                            ? [u.reviewReferenceImage]
                            : [],
                        isMovedToAllCampaigns: order.isMovedToAllCampaigns,
                        orderedScreenshot: u.orderedScreenshot,
                        brandIssue: u.brandIssue || null,
                    });
                });
            }
        });

        // Filter by Search Query, Platform, Status, Classification, Issue, and Date
        return rows.filter((r) => {
            // 1. Search filter
            if (searchQuery.trim()) {
                const q = searchQuery.toLowerCase().trim();
                const match =
                    (r.productName || "").toLowerCase().includes(q) ||
                    (r.marketplaceOrderId || "").toLowerCase().includes(q) ||
                    (r.reviewerName || "").toLowerCase().includes(q) ||
                    (r.address || "").toLowerCase().includes(q) ||
                    (r.orderPlatform || "").toLowerCase().includes(q);
                if (!match) return false;
            }

            // 2. Platform filter
            if (filterPlatform !== "all") {
                const p = (r.orderPlatform || "").toLowerCase();
                if (!p.includes(filterPlatform.toLowerCase())) return false;
            }

            // 3. Status filter
            if (filterStatus !== "all") {
                const st = (r.status || "unassigned").toLowerCase().trim();
                const fs = filterStatus.toLowerCase().trim();
                if (fs === "in_progress") {
                    if (st !== "in_progress" && st !== "assigned") return false;
                } else if (st !== fs) {
                    return false;
                }
            }

            // 4. Classification filter (if not on warehouse/empty tab which are already scoped)
            if (activeTab !== "warehouse" && activeTab !== "empty" && filterClassification !== "all") {
                if (filterClassification === "warehouse" && r.unitType !== "warehouse") return false;
                if (filterClassification === "empty" && r.unitType !== "empty") return false;
                if (filterClassification === "unclassified" && (r.unitType === "warehouse" || r.unitType === "empty")) return false;
            }

            // 5. Flagged Issue filter
            if (filterIssue !== "all") {
                const isFlagged = r.brandIssue?.isReported && !r.brandIssue?.resolved;
                if (filterIssue === "flagged" && !isFlagged) return false;
                if (filterIssue === "no_issues" && isFlagged) return false;
            }

            // 6. Date filter (from & to on placement/orderedAt date in local timezone)
            if (filterDateFrom || filterDateTo) {
                const rowDateStr = getLocalDateString(r.orderedAt);
                if (!rowDateStr) return false;
                if (filterDateFrom && rowDateStr < filterDateFrom) return false;
                if (filterDateTo && rowDateStr > filterDateTo) return false;
            }

            return true;
        });
    }, [orders, activeTab, searchQuery, filterPlatform, filterStatus, filterClassification, filterIssue, filterDatePreset, filterDateFrom, filterDateTo]);

    // Format status label - follows Executive and Mediator conventions exactly
    const formatStatus = (st = "") => {
        switch (st) {
            case "unassigned": return "Unassigned";
            case "assigned": return "Assigned";
            case "in_progress": return "In Progress";
            case "pending_refund": return "Pending Refund";
            case "pending_verification": return "Verifying Delivery";
            case "pending_review_verification": return "Verifying Review";
            case "completed": return "Completed";
            case "pending_payment": return "Pending Payment";
            default: return st ? st.replace(/_/g, " ") : "Pending";
        }
    };

    // Compact Spend & Unit Analytics
    const analytics = useMemo(() => {
        const totalUnits = flattenedUnitRows.length;
        let totalSpend = 0;
        let whCount = 0;
        let emCount = 0;
        let unclassCount = 0;
        let flaggedCount = 0;

        flattenedUnitRows.forEach((r) => {
            const p = Number(r.price) || 0;
            totalSpend += p;
            if (r.unitType === "warehouse") whCount++;
            else if (r.unitType === "empty") emCount++;
            else unclassCount++;

            if (r.brandIssue?.isReported && !r.brandIssue?.resolved) {
                flaggedCount++;
            }
        });

        const whPercent = totalUnits > 0 ? Math.round((whCount / totalUnits) * 100) : 0;
        const emPercent = totalUnits > 0 ? Math.round((emCount / totalUnits) * 100) : 0;
        const unclassPercent = totalUnits > 0 ? Math.round((unclassCount / totalUnits) * 100) : 0;

        return {
            totalUnits,
            totalSpend,
            whCount,
            whPercent,
            emCount,
            emPercent,
            unclassCount,
            unclassPercent,
            flaggedCount,
        };
    }, [flattenedUnitRows]);

    // Selectable units in current filtered view
    const selectableUnits = useMemo(() => {
        return flattenedUnitRows.filter((r) => r.unitId);
    }, [flattenedUnitRows]);

    const isAllSelected = selectableUnits.length > 0 && selectableUnits.every((r) => selectedUnitKeys.has(`${r.orderId}:${r.unitId}`));
    const isIndeterminate = selectableUnits.some((r) => selectedUnitKeys.has(`${r.orderId}:${r.unitId}`)) && !isAllSelected;

    // Toggle single unit row selection
    const handleToggleUnitSelect = (orderId, unitId) => {
        if (!unitId) return;
        const key = `${orderId}:${unitId}`;
        setSelectedUnitKeys((prev) => {
            const next = new Set(prev);
            if (next.has(key)) {
                next.delete(key);
            } else {
                next.add(key);
            }
            return next;
        });
    };

    // Toggle select all
    const handleToggleSelectAll = () => {
        if (isAllSelected) {
            setSelectedUnitKeys(new Set());
        } else {
            const next = new Set();
            selectableUnits.forEach((r) => next.add(`${r.orderId}:${r.unitId}`));
            setSelectedUnitKeys(next);
        }
    };

    // Clear selection
    const handleClearSelection = () => {
        setSelectedUnitKeys(new Set());
    };

    // Bulk set unit classification
    const handleBulkSetUnitType = async (targetType) => {
        if (selectedUnitKeys.size === 0) return;

        const items = [];
        selectedUnitKeys.forEach((key) => {
            const [orderId, unitId] = key.split(":");
            if (orderId && unitId) {
                items.push({ orderId, unitId });
            }
        });

        if (items.length === 0) return;

        try {
            setIsBulkUpdating(true);
            const keySet = new Set(selectedUnitKeys);

            // Optimistic update
            setOrders((prev) =>
                prev.map((ord) => {
                    const newUnits = (ord.orderUnits || []).map((u) => {
                        if (keySet.has(`${ord._id}:${u._id}`)) {
                            return { ...u, unitType: targetType };
                        }
                        return u;
                    });
                    return { ...ord, orderUnits: newUnits };
                })
            );

            await bulkUpdateBrandUnitTypes(items, targetType);
            handleClearSelection();
        } catch (err) {
            console.error("Bulk classification failed:", err);
            alert("Failed to update classification. Refreshing data...");
            loadBrandOrders();
        } finally {
            setIsBulkUpdating(false);
        }
    };

    // Bulk move selected orders to All Orders
    const handleBulkMoveSelected = async () => {
        if (selectedUnitKeys.size === 0) return;

        const uniqueOrderIds = new Set();
        selectedUnitKeys.forEach((key) => {
            const [orderId] = key.split(":");
            if (orderId) uniqueOrderIds.add(orderId);
        });

        if (uniqueOrderIds.size === 0) return;

        try {
            setIsBulkUpdating(true);
            for (const ordId of uniqueOrderIds) {
                await moveBrandOrderToAllCampaigns(ordId);
            }
            handleClearSelection();
            await loadBrandOrders();
        } catch (err) {
            console.error("Bulk move failed:", err);
            alert("Failed to move some orders. Please refresh and try again.");
            loadBrandOrders();
        } finally {
            setIsBulkUpdating(false);
        }
    };

    // 1-Click Export to CSV / Excel
    const handleExportCSV = () => {
        if (flattenedUnitRows.length === 0) {
            alert("No units to export in the current view/filters.");
            return;
        }

        const headers = [
            "Sr No",
            "Product Name",
            "Platform",
            "Order ID",
            "Ordered Date",
            "Ordered Time",
            "Price (INR)",
            "Reviewer Name",
            "Live Review / Profile Link",
            "Delivery Address",
            "Classification",
            "Status",
            "Flagged Issue",
            "Issue Details",
            "Product Link"
        ];

        const escapeCSV = (val) => {
            if (val === null || val === undefined) return '""';
            const str = String(val).replace(/"/g, '""');
            return `"${str}"`;
        };

        const rows = flattenedUnitRows.map((r, i) => {
            const dt = formatDateTime(r.orderedAt);
            const classification = r.unitType === "warehouse" ? "Warehouse" : r.unitType === "empty" ? "Empty" : "Unclassified";
            const statusLabel = formatStatus(r.status);
            const issueFlag = r.brandIssue?.isReported ? (r.brandIssue.resolved ? "Resolved" : `Flagged: ${r.brandIssue.reason}`) : "No Issues";
            const issueNotes = r.brandIssue?.details || "";

            return [
                i + 1,
                escapeCSV(r.productName),
                escapeCSV(r.orderPlatform || "—"),
                escapeCSV(r.marketplaceOrderId ? `#${r.marketplaceOrderId}` : "Pending"),
                escapeCSV(dt.date),
                escapeCSV(dt.time),
                escapeCSV(r.price),
                escapeCSV(r.reviewerName !== "—" ? r.reviewerName : ""),
                escapeCSV(r.liveReviewUrl || r.reviewerProfileUrl || ""),
                escapeCSV(r.address !== "—" ? r.address : ""),
                escapeCSV(classification),
                escapeCSV(statusLabel),
                escapeCSV(issueFlag),
                escapeCSV(issueNotes),
                escapeCSV(r.productLink || "")
            ].join(",");
        });

        // Prepend UTF-8 BOM so Excel opens Hindi/rupee/Unicode correctly
        const csvContent = "\uFEFF" + [headers.join(","), ...rows].join("\r\n");
        const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        const brandLabel = (user.brand || user.name || "Brand").replace(/[^a-zA-Z0-9_-]/g, "_");
        link.href = url;
        link.setAttribute("download", `${brandLabel}_Orders_${activeTab}_${new Date().toISOString().slice(0, 10)}.csv`);
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
    };

    // Report Issue on Unit
    const handleReportIssue = async (orderId, unitId) => {
        if (!issueReason || !issueReason.trim()) {
            alert("Please select a reason for the issue.");
            return;
        }

        try {
            setIsSubmittingIssue(true);
            const res = await reportBrandUnitIssue(orderId, unitId, {
                reason: issueReason,
                details: issueDetails
            });

            const newIssue = res.data.brandIssue;

            // Optimistic update
            setOrders((prev) =>
                prev.map((ord) => {
                    if (ord._id !== orderId) return ord;
                    const newUnits = (ord.orderUnits || []).map((u) => {
                        if (u._id !== unitId) return u;
                        return { ...u, brandIssue: newIssue };
                    });
                    return { ...ord, orderUnits: newUnits };
                })
            );

            if (viewDetailsUnit && viewDetailsUnit.unitId === unitId) {
                setViewDetailsUnit((prev) => prev ? { ...prev, brandIssue: newIssue } : null);
            }

            setIsReportingIssue(false);
            setIssueDetails("");
        } catch (err) {
            console.error("Error reporting issue:", err);
            alert("Failed to report issue. Please try again.");
        } finally {
            setIsSubmittingIssue(false);
        }
    };

    // Mark Issue as Resolved
    const handleResolveIssue = async (orderId, unitId) => {
        try {
            setIsSubmittingIssue(true);
            await resolveBrandUnitIssue(orderId, unitId);

            const resolvedTime = new Date();

            setOrders((prev) =>
                prev.map((ord) => {
                    if (ord._id !== orderId) return ord;
                    const newUnits = (ord.orderUnits || []).map((u) => {
                        if (u._id !== unitId) return u;
                        return {
                            ...u,
                            brandIssue: {
                                ...(u.brandIssue || {}),
                                resolved: true,
                                resolvedAt: resolvedTime,
                            }
                        };
                    });
                    return { ...ord, orderUnits: newUnits };
                })
            );

            if (viewDetailsUnit && viewDetailsUnit.unitId === unitId) {
                setViewDetailsUnit((prev) =>
                    prev ? {
                        ...prev,
                        brandIssue: {
                            ...(prev.brandIssue || {}),
                            resolved: true,
                            resolvedAt: resolvedTime,
                        }
                    } : null
                );
            }
        } catch (err) {
            console.error("Error resolving issue:", err);
            alert("Failed to resolve issue. Please try again.");
        } finally {
            setIsSubmittingIssue(false);
        }
    };

    // Clear / Unflag Issue
    const handleClearIssue = async (orderId, unitId) => {
        try {
            setIsSubmittingIssue(true);
            await clearBrandUnitIssue(orderId, unitId);

            setOrders((prev) =>
                prev.map((ord) => {
                    if (ord._id !== orderId) return ord;
                    const newUnits = (ord.orderUnits || []).map((u) => {
                        if (u._id !== unitId) return u;
                        return {
                            ...u,
                            brandIssue: {
                                isReported: false,
                                reason: null,
                                details: null,
                                reportedAt: null,
                                resolved: false,
                                resolvedAt: null,
                            }
                        };
                    });
                    return { ...ord, orderUnits: newUnits };
                })
            );

            if (viewDetailsUnit && viewDetailsUnit.unitId === unitId) {
                setViewDetailsUnit((prev) =>
                    prev ? {
                        ...prev,
                        brandIssue: {
                            isReported: false,
                            reason: null,
                            details: null,
                            reportedAt: null,
                            resolved: false,
                            resolvedAt: null,
                        }
                    } : null
                );
            }
        } catch (err) {
            console.error("Error clearing issue:", err);
            alert("Failed to clear issue. Please try again.");
        } finally {
            setIsSubmittingIssue(false);
        }
    };

    const handleOpenPaymentHistory = async () => {
        setShowPaymentHistory(true);
        setBrandHistoryLoading(true);
        setBrandHistoryError("");
        try {
            const res = await fetchBrandPaymentHistory();
            if (res.data?.success) {
                setBrandPaymentHistory(res.data.history || []);
            } else {
                setBrandHistoryError("Could not load payment history.");
            }
        } catch (err) {
            console.error("Failed to fetch payment history:", err);
            setBrandHistoryError(err?.response?.data?.message || "Failed to load payment history.");
        } finally {
            setBrandHistoryLoading(false);
        }
    };

    const handleUploadUnitReferencePhoto = async (orderId, unitId, fileList) => {
        if (!fileList || fileList.length === 0) return;
        try {
            setUploadingPhotoUnitId(unitId);
            const fd = new FormData();
            Array.from(fileList).forEach((f) => fd.append("images", f));
            await uploadBrandUnitReferenceImage(orderId, unitId, fd);
            await loadBrandOrders();
        } catch (err) {
            console.error("Failed to upload reference photo:", err);
            alert(err?.response?.data?.message || "Failed to upload reference photo.");
        } finally {
            setUploadingPhotoUnitId(null);
        }
    };

    const handleBulkUploadReferencePhotos = async (fileList) => {
        if (!fileList || fileList.length === 0 || selectedUnitKeys.size === 0) return;
        const items = [];
        selectedUnitKeys.forEach((key) => {
            const [orderId, unitId] = key.split(":");
            if (orderId && unitId) items.push({ orderId, unitId });
        });
        if (items.length === 0) return;
        try {
            setBulkPhotoUploading(true);
            const fd = new FormData();
            fd.append("items", JSON.stringify(items));
            Array.from(fileList).forEach((f) => fd.append("images", f));
            const res = await bulkUploadBrandUnitReferenceImages(fd);
            if (res.data?.success) {
                alert(res.data.message || "Reference photo uploaded to selected units!");
                handleClearSelection();
                await loadBrandOrders();
            }
        } catch (err) {
            console.error("Bulk photo upload failed:", err);
            alert(err?.response?.data?.message || "Failed to upload photos.");
        } finally {
            setBulkPhotoUploading(false);
        }
    };

    const handleDeleteUnitReferencePhoto = async (orderId, unitId, imageUrl) => {
        try {
            await deleteBrandUnitReferenceImage(orderId, unitId, imageUrl);
            await loadBrandOrders();
        } catch (err) {
            console.error("Failed to remove reference photo:", err);
        }
    };

    const handleToggleBatchSelect = (batchId) => {
        setSelectedBatchIds((prev) => {
            const next = new Set(prev);
            if (next.has(batchId)) next.delete(batchId);
            else next.add(batchId);
            return next;
        });
    };

    const selectedPayableBatches = useMemo(() => {
        return orders.filter(
            (o) => selectedBatchIds.has(o._id) && o.approvalStatus === "payment_pending"
        );
    }, [orders, selectedBatchIds]);

    const liveMetrics = useMemo(() => {
        if (dashboardMetrics) return dashboardMetrics;
        const m = {
            totalUnitsCount: 0,
            totalAmountPaid: 0,
            totalAmountInProgress: 0,
            pendingOrdersCount: 0,
            pendingOrdersAmount: 0,
            underVerificationCount: 0,
            underVerificationAmount: 0,
            completedUnitsCount: 0,
            completedAmount: 0,
            totalLiveReviews: 0,
            totalNotLiveReviews: 0,
        };
        orders.forEach((ord) => {
            const unitPrice = resolveInclusiveUnitPrice(ord) || Number(ord.price) || 0;
            if (ord.approvalStatus === "approved" || !ord.approvalStatus) {
                const payable = Number(ord.paymentBreakdown?.totalPayable);
                m.totalAmountPaid += !Number.isNaN(payable) && payable > 0 ? payable : Math.round(unitPrice * (ord.quantity || 1));
            }
            const units = Array.isArray(ord.orderUnits) && ord.orderUnits.length > 0 ? ord.orderUnits : [];
            units.forEach((u) => {
                m.totalUnitsCount += 1;
                const st = u.status || "unassigned";
                if (st === "completed") {
                    m.completedUnitsCount += 1;
                    m.completedAmount += unitPrice;
                } else if (st === "pending_verification" || st === "pending_review_verification") {
                    m.underVerificationCount += 1;
                    m.underVerificationAmount += unitPrice;
                } else if (st === "pending_refund") {
                    m.pendingOrdersCount += 1;
                    m.pendingOrdersAmount += unitPrice;
                    m.totalAmountInProgress += unitPrice;
                } else if (["assigned", "in_progress", "pending_payment", "unassigned"].includes(st)) {
                    m.totalAmountInProgress += unitPrice;
                }
                if (u.postDeliveryDetails?.isReviewLive === true) {
                    m.totalLiveReviews += 1;
                } else if (u.status === "completed" || u.postDeliveryDetails?.productReviewLink || u.postDeliveryDetails?.productReviewScreenshot) {
                    m.totalNotLiveReviews += 1;
                }
            });
        });
        return m;
    }, [dashboardMetrics, orders]);

    return (
        <div className="brand-simple-container brand-emitly-shell">
            {/* Dribbble #7 Emitly Clean SaaS Header */}
            <div className="brand-simple-header brand-clean-header">
                <div>
                    <div className="dash-eyebrow" style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "4px" }}>
                        <span style={{ fontSize: "11px", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.06em", color: "#6b7280" }}>
                            Brand Workspace
                        </span>
                        <span className="dot-pill" style={{ background: "#ecfdf5", color: "#065f46", borderColor: "#d1fae5", padding: "1px 8px" }}>
                            <span className="dot" style={{ background: "#059669" }} /> Verified
                        </span>
                    </div>
                    <h1 className="brand-simple-title">
                        {user.brand || user.name || "Brand"} Orders
                    </h1>
                    <p className="brand-simple-sub">
                        Batches, payments &amp; exports
                    </p>
                </div>
                <div className="brand-simple-actions" style={{ flexWrap: "wrap", gap: "8px" }}>
                    <button
                        type="button"
                        onClick={() => {
                            setEditingRejectedBatch(null);
                            setIsAddBatchModalOpen(true);
                        }}
                        className="saas-btn saas-btn-primary"
                    >
                        <PlusIcon size={14} />
                        <span>New Order Batch</span>
                    </button>
                    <button
                        type="button"
                        onClick={handleOpenPaymentHistory}
                        className="saas-btn saas-btn-outline"
                    >
                        <HistoryIcon size={14} />
                        <span>Payment History</span>
                    </button>
                    <button
                        type="button"
                        onClick={() => setActiveTab("balance")}
                        className="saas-btn"
                        style={{
                            background: activeTab === "balance" ? "#059669" : "#ecfdf5",
                            color: activeTab === "balance" ? "#ffffff" : "#047857",
                            border: "1px solid #a7f3d0",
                        }}
                    >
                        <span>₹ Balance Settlement</span>
                    </button>
                    <div className="brand-segmented-exports">
                        <button type="button" onClick={() => exportSellerBrandExcel(user.brand || user.name || "Brand", orders)}>
                            <DownloadIcon size={12} />
                            <span>Seller Excel</span>
                        </button>
                        <button type="button" onClick={() => exportCompleteBrandExcel(user.brand || user.name || "Brand", orders)}>
                            <DownloadIcon size={12} />
                            <span>Master Excel</span>
                        </button>
                        <button type="button" onClick={() => exportBrandCompletedOrdersPdf(user.brand || user.name || "Brand", orders, { onlyCompleted: true })}>
                            <FileTextIcon size={12} />
                            <span>Completed PDF</span>
                        </button>
                        <button type="button" onClick={handleExportCSV}>
                            <span>CSV</span>
                        </button>
                    </div>
                    <button
                        type="button"
                        onClick={loadBrandOrders}
                        className="saas-btn saas-btn-outline"
                        title="Refresh orders"
                    >
                        <RefreshIcon size={13} />
                    </button>
                </div>
            </div>

            {/* Clean Fintech Analytics Ribbon (Zero AI Emoji Spam) */}
            {showAnalyticsBar && (
                <div className="simple-analytics-ribbon brand-clean-kpi-grid">
                    <div className="analytics-card brand-clean-kpi">
                        <div className="analytics-content">
                            <span className="analytics-label"><span className="kpi-dot" style={{ background: "#475569" }} /> Total Units</span>
                            <span className="analytics-value">{analytics.totalUnits} <span className="analytics-sub">units</span></span>
                        </div>
                    </div>

                    <div className="analytics-card brand-clean-kpi">
                        <div className="analytics-content">
                            <span className="analytics-label"><span className="kpi-dot" style={{ background: "#059669" }} /> Total Inclusive Spend</span>
                            <span className="analytics-value">₹{analytics.totalSpend.toLocaleString("en-IN")}</span>
                        </div>
                    </div>

                    <div
                        className="analytics-card brand-clean-kpi"
                        onClick={() => setActiveTab("pending_orders")}
                        style={{ cursor: "pointer" }}
                    >
                        <div className="analytics-content">
                            <span className="analytics-label"><span className="kpi-dot" style={{ background: "#7c3aed" }} /> Pending Orders (Photo)</span>
                            <span className="analytics-value" style={{ color: "#6d28d9" }}>{pendingRefundUnitsCount}</span>
                        </div>
                    </div>

                    <div className="analytics-card brand-clean-kpi">
                        <div className="analytics-content">
                            <span className="analytics-label"><span className="kpi-dot" style={{ background: "#2563eb" }} /> Warehouse</span>
                            <span className="analytics-value">
                                {analytics.whCount} <span className="analytics-pct">({analytics.whPercent}%)</span>
                            </span>
                        </div>
                    </div>

                    <div className="analytics-card brand-clean-kpi">
                        <div className="analytics-content">
                            <span className="analytics-label"><span className="kpi-dot" style={{ background: "#475569" }} /> Empty</span>
                            <span className="analytics-value">
                                {analytics.emCount} <span className="analytics-pct">({analytics.emPercent}%)</span>
                            </span>
                        </div>
                    </div>

                    <div className="analytics-card brand-clean-kpi">
                        <div className="analytics-content">
                            <span className="analytics-label"><span className="kpi-dot" style={{ background: "#d97706" }} /> Unclassified</span>
                            <span className="analytics-value">
                                {analytics.unclassCount} <span className="analytics-pct">({analytics.unclassPercent}%)</span>
                            </span>
                        </div>
                    </div>
                </div>
            )}

            {/* LIVE FINANCIAL & REVIEW PERFORMANCE METRICS STRIP */}
            {showAnalyticsBar && (
                <div
                    style={{
                        display: "grid",
                        gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))",
                        gap: "10px",
                        marginBottom: "16px",
                    }}
                >
                    {[
                        {
                            label: "Live Reviews",
                            value: `${liveMetrics.totalLiveReviews || 0}`,
                            sub: "Verified & active",
                            bg: "#ecfdf5",
                            border: "#a7f3d0",
                            accent: "#047857",
                            tab: "all_campaigns",
                        },
                        {
                            label: "Not Live Reviews",
                            value: `${liveMetrics.totalNotLiveReviews || 0}`,
                            sub: "Pending / Offline",
                            bg: "#fff7ed",
                            border: "#fed7aa",
                            accent: "#c2410c",
                            tab: "all_campaigns",
                        },
                        {
                            label: "Total Amount Paid",
                            value: `₹${Math.round(liveMetrics.totalAmountPaid || 0).toLocaleString("en-IN")}`,
                            sub: "Approved campaign spend",
                            bg: "#eff6ff",
                            border: "#bfdbfe",
                            accent: "#1d4ed8",
                            tab: "batches",
                        },
                        {
                            label: "Amount in Progress",
                            value: `₹${Math.round(liveMetrics.totalAmountInProgress || 0).toLocaleString("en-IN")}`,
                            sub: "Active execution capital",
                            bg: "#f0f9ff",
                            border: "#bae6fd",
                            accent: "#0369a1",
                            tab: "all_campaigns",
                        },
                        {
                            label: "Pending Orders",
                            value: `${liveMetrics.pendingOrdersCount || 0}`,
                            sub: `₹${Math.round(liveMetrics.pendingOrdersAmount || 0).toLocaleString("en-IN")} refund stage`,
                            bg: "#faf5ff",
                            border: "#e9d5ff",
                            accent: "#7e22ce",
                            tab: "pending_orders",
                        },
                        {
                            label: "Under Verification",
                            value: `${liveMetrics.underVerificationCount || 0}`,
                            sub: `₹${Math.round(liveMetrics.underVerificationAmount || 0).toLocaleString("en-IN")} being checked`,
                            bg: "#fffbeb",
                            border: "#fde68a",
                            accent: "#b45309",
                            tab: "all_campaigns",
                        },
                        {
                            label: "Completed Units",
                            value: `${liveMetrics.completedUnitsCount || 0}`,
                            sub: `₹${Math.round(liveMetrics.completedAmount || 0).toLocaleString("en-IN")} settled`,
                            bg: "#f0fdf4",
                            border: "#bbf7d0",
                            accent: "#15803d",
                            tab: "all_campaigns",
                        },
                    ].map((card) => (
                        <button
                            key={card.label}
                            type="button"
                            onClick={() => card.tab && setActiveTab(card.tab)}
                            style={{
                                textAlign: "left",
                                background: card.bg,
                                border: `1px solid ${card.border}`,
                                borderRadius: "10px",
                                padding: "11px 13px",
                                cursor: "pointer",
                                display: "flex",
                                flexDirection: "column",
                                gap: "3px",
                                fontVariantNumeric: "tabular-nums",
                            }}
                        >
                            <span style={{ fontSize: "11px", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.04em", color: card.accent }}>
                                {card.label}
                            </span>
                            <span style={{ fontSize: "20px", fontWeight: 800, color: "#0f172a", lineHeight: 1.2 }}>
                                {card.value}
                            </span>
                            <span style={{ fontSize: "11px", color: "#475569", fontWeight: 500 }}>
                                {card.sub}
                            </span>
                        </button>
                    ))}
                </div>
            )}

            {/* FLOATING BULK ACTIONS TOOLBAR (Including Bulk Reference Photo Upload) */}
            {selectedUnitKeys.size > 0 && (
                <div className="simple-bulk-action-bar">
                    <div className="bulk-bar-info">
                        <span className="bulk-bar-count">✓ {selectedUnitKeys.size} Unit(s) Selected</span>
                    </div>
                    <div className="bulk-bar-actions">
                        <label
                            style={{
                                display: "inline-flex",
                                alignItems: "center",
                                gap: "6px",
                                padding: "6px 12px",
                                borderRadius: "7px",
                                background: "#2563eb",
                                color: "#fff",
                                fontSize: "12px",
                                fontWeight: "700",
                                cursor: bulkPhotoUploading ? "not-allowed" : "pointer",
                            }}
                        >
                            {bulkPhotoUploading ? "Uploading..." : "Upload Review Photo to Selected"}
                            <input
                                type="file"
                                accept="image/*"
                                multiple
                                style={{ display: "none" }}
                                onChange={(e) => {
                                    handleBulkUploadReferencePhotos(e.target.files);
                                    e.target.value = "";
                                }}
                            />
                        </label>
                        <button
                            type="button"
                            onClick={() => handleBulkSetUnitType("warehouse")}
                            disabled={isBulkUpdating}
                            className="bulk-btn bulk-wh-btn"
                        >
                            Mark Warehouse
                        </button>
                        <button
                            type="button"
                            onClick={() => handleBulkSetUnitType("empty")}
                            disabled={isBulkUpdating}
                            className="bulk-btn bulk-em-btn"
                        >
                            Mark Empty
                        </button>
                        <button
                            type="button"
                            onClick={() => handleBulkSetUnitType(null)}
                            disabled={isBulkUpdating}
                            className="bulk-btn bulk-unclass-btn"
                        >
                            Unclassify
                        </button>
                        {activeTab === "new_orders" && (
                            <button
                                type="button"
                                onClick={handleBulkMoveSelected}
                                disabled={isBulkUpdating}
                                className="bulk-btn bulk-move-btn"
                            >
                                Move Selected Orders
                            </button>
                        )}
                        <button
                            type="button"
                            onClick={handleClearSelection}
                            className="bulk-btn bulk-clear-btn"
                        >
                            Clear
                        </button>
                    </div>
                </div>
            )}

            {/* Minimal Editorial Campaign Workflow Bar */}
            <div
                className="saas-card"
                style={{
                    padding: "10px 16px",
                    marginBottom: "16px",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: "10px",
                    flexWrap: "wrap",
                }}
            >
                <span style={{ fontSize: "11px", fontWeight: 700, color: "#6b7280", textTransform: "uppercase", letterSpacing: "0.05em" }}>
                    Batch Pipeline
                </span>
                <div style={{ display: "flex", alignItems: "center", gap: "6px", flexWrap: "wrap" }}>
                    <button
                        type="button"
                        onClick={() => {
                            setEditingRejectedBatch(null);
                            setIsAddBatchModalOpen(true);
                        }}
                        style={{ padding: "5px 10px", borderRadius: "6px", border: "1px solid #bfdbfe", background: "#eff6ff", color: "#1d4ed8", fontSize: "12px", fontWeight: 600, cursor: "pointer" }}
                    >
                        1. Add Batch
                    </button>
                    <span style={{ color: "#cbd5e1", fontSize: "12px" }}>/</span>
                    <button
                        type="button"
                        onClick={() => {
                            setActiveTab("batches");
                            setBatchFilter("pending_spec_verification");
                        }}
                        style={{ padding: "5px 10px", borderRadius: "6px", border: batchFilter === "pending_spec_verification" && activeTab === "batches" ? "1px solid #2563eb" : "1px solid #e2e8f0", background: batchFilter === "pending_spec_verification" && activeTab === "batches" ? "#2563eb" : "#ffffff", color: batchFilter === "pending_spec_verification" && activeTab === "batches" ? "#ffffff" : "#334155", fontSize: "12px", fontWeight: 600, cursor: "pointer" }}
                    >
                        2. Spec Verify ({orders.filter((o) => o.approvalStatus === "pending_spec_verification").length})
                    </button>
                    <span style={{ color: "#cbd5e1", fontSize: "12px" }}>/</span>
                    <button
                        type="button"
                        onClick={() => {
                            setActiveTab("batches");
                            setBatchFilter("payment_pending");
                        }}
                        style={{ padding: "5px 10px", borderRadius: "6px", border: batchFilter === "payment_pending" && activeTab === "batches" ? "1px solid #2563eb" : "1px solid #e2e8f0", background: batchFilter === "payment_pending" && activeTab === "batches" ? "#2563eb" : "#ffffff", color: batchFilter === "payment_pending" && activeTab === "batches" ? "#ffffff" : "#b45309", fontSize: "12px", fontWeight: 600, cursor: "pointer" }}
                    >
                        3. Payment Pending ({orders.filter((o) => o.approvalStatus === "payment_pending").length})
                    </button>
                    <span style={{ color: "#cbd5e1", fontSize: "12px" }}>/</span>
                    <button
                        type="button"
                        onClick={() => {
                            setActiveTab("batches");
                            setBatchFilter("pending_verification");
                        }}
                        style={{ padding: "5px 10px", borderRadius: "6px", border: batchFilter === "pending_verification" && activeTab === "batches" ? "1px solid #2563eb" : "1px solid #e2e8f0", background: batchFilter === "pending_verification" && activeTab === "batches" ? "#2563eb" : "#ffffff", color: batchFilter === "pending_verification" && activeTab === "batches" ? "#ffffff" : "#1d4ed8", fontSize: "12px", fontWeight: 600, cursor: "pointer" }}
                    >
                        4. Confirm Payment ({orders.filter((o) => o.approvalStatus === "pending_verification").length})
                    </button>
                    <span style={{ color: "#cbd5e1", fontSize: "12px" }}>/</span>
                    <button
                        type="button"
                        onClick={() => {
                            setActiveTab("batches");
                            setBatchFilter("active");
                        }}
                        style={{ padding: "5px 10px", borderRadius: "6px", border: batchFilter === "active" && activeTab === "batches" ? "1px solid #059669" : "1px solid #e2e8f0", background: batchFilter === "active" && activeTab === "batches" ? "#059669" : "#ffffff", color: batchFilter === "active" && activeTab === "batches" ? "#ffffff" : "#059669", fontSize: "12px", fontWeight: 600, cursor: "pointer" }}
                    >
                        5. Live ({orders.filter((o) => !o.approvalStatus || o.approvalStatus === "approved").length})
                    </button>
                </div>
            </div>

            {/* WORKSPACE TABS */}
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "12px", flexWrap: "wrap", borderBottom: "1px solid #e2e8f0", marginBottom: "16px" }}>
                <div className="studio-tabs-bar" style={{ marginBottom: 0, borderBottom: "none", flex: 1 }}>
                    {[
                        { key: "new_orders", label: "New Orders", count: newPlacedUnitsCount },
                        { key: "pending_orders", label: "Pending Orders (Photo)", count: pendingRefundUnitsCount },
                        { key: "all_campaigns", label: "All Orders", count: allUnitsCount },
                        { key: "warehouse", label: "Warehouse", count: warehouseUnitsCount },
                        { key: "empty", label: "Empty", count: emptyUnitsCount },
                        { key: "batches", label: "Batches & Invoices", count: orders.length },
                        { key: "balance", label: "Balance Settlement", count: "₹" },
                    ].map((tab) => {
                        const isAct = activeTab === tab.key;
                        return (
                            <button
                                key={tab.key}
                                type="button"
                                onClick={() => setActiveTab(tab.key)}
                                className={`studio-tab-btn ${isAct ? "active" : ""}`}
                            >
                                <span>{tab.label}</span>
                                <span className="studio-tab-count">{tab.count}</span>
                            </button>
                        );
                    })}
                </div>

                {activeTab === "new_orders" && readyToMoveCount > 0 && (
                    <button
                        type="button"
                        onClick={handleMoveAllClassified}
                        className="saas-btn saas-btn-primary"
                        style={{ padding: "6px 12px", fontSize: "12px", marginBottom: "6px" }}
                    >
                        Move {readyToMoveCount} Classified to All Orders
                    </button>
                )}
            </div>

            {/* SEARCH & FILTERS TOOLBAR (Zero Emojis) */}
            <div className="simple-filter-row" style={{ borderRadius: activeTab === "batches" ? "10px" : undefined, borderBottom: activeTab === "batches" ? "1px solid #e5e7eb" : undefined, marginBottom: activeTab === "batches" ? "14px" : undefined }}>
                <div className="simple-search-box">
                    <span className="search-icon" style={{ display: "inline-flex", color: "#9ca3af" }}><SearchIcon size={14} /></span>
                    <input
                        type="text"
                        placeholder="Search Order ID, Reviewer, Address, or Product..."
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        className="simple-search-input"
                    />
                    {searchQuery && (
                        <button
                            type="button"
                            onClick={() => setSearchQuery("")}
                            className="simple-search-clear"
                            title="Clear search"
                        >
                            <XIcon size={13} />
                        </button>
                    )}
                </div>

                <div className="simple-dropdowns-group">
                    <div className="simple-filter-field">
                        <label className="simple-filter-label">Platform</label>
                        <select
                            value={filterPlatform}
                            onChange={(e) => setFilterPlatform(e.target.value)}
                            className="simple-filter-select"
                            title="Filter by platform"
                        >
                            <option value="all">All Platforms</option>
                            <option value="amazon">Amazon</option>
                            <option value="flipkart">Flipkart</option>
                            <option value="myntra">Myntra</option>
                            <option value="meesho">Meesho</option>
                            {platformList
                                .filter((p) => !["amazon", "flipkart", "myntra", "meesho"].includes(p.toLowerCase()))
                                .map((p) => (
                                    <option key={p} value={p}>{p}</option>
                                ))}
                        </select>
                    </div>

                    <div className="simple-filter-field">
                        <label className="simple-filter-label">Status</label>
                        <select
                            value={filterStatus}
                            onChange={(e) => setFilterStatus(e.target.value)}
                            className="simple-filter-select"
                            title="Filter by status"
                        >
                            <option value="all">All Statuses</option>
                            <option value="in_progress">In Progress</option>
                            <option value="pending_refund">Pending Refund</option>
                            <option value="pending_verification">Verifying Delivery</option>
                            <option value="pending_review_verification">Verifying Review</option>
                            <option value="completed">Completed</option>
                            <option value="unassigned">Unassigned</option>
                            <option value="assigned">Assigned</option>
                            <option value="pending_payment">Pending Payment</option>
                        </select>
                    </div>

                    <div className="simple-filter-field">
                        <label className="simple-filter-label">Issues</label>
                        <select
                            value={filterIssue}
                            onChange={(e) => setFilterIssue(e.target.value)}
                            className="simple-filter-select"
                            title="Filter by flagged issues"
                        >
                            <option value="all">All Issues</option>
                            <option value="flagged">Only Flagged</option>
                            <option value="no_issues">No Issues</option>
                        </select>
                    </div>

                    <div className="simple-filter-field">
                        <label className="simple-filter-label">Date</label>
                        <select
                            value={filterDatePreset}
                            onChange={(e) => handleDatePresetChange(e.target.value)}
                            className="simple-filter-select date-preset-select"
                            title="Quick date filter preset"
                        >
                            <option value="all">All Dates</option>
                            <option value="today">Today</option>
                            <option value="yesterday">Yesterday</option>
                            <option value="last_7">Last 7 Days</option>
                            <option value="last_30">Last 30 Days</option>
                            <option value="custom">Custom Range</option>
                        </select>

                        <div className="simple-date-picker-wrap">
                            <input
                                type="date"
                                value={filterDateFrom}
                                onChange={(e) => handleDateFromChange(e.target.value)}
                                className="simple-date-input"
                                title="From date"
                            />
                            <span className="date-separator">to</span>
                            <input
                                type="date"
                                value={filterDateTo}
                                onChange={(e) => handleDateToChange(e.target.value)}
                                className="simple-date-input"
                                title="To date"
                            />
                            {(filterDateFrom || filterDateTo || filterDatePreset !== "all") && (
                                <button
                                    type="button"
                                    onClick={handleClearDate}
                                    className="simple-date-clear"
                                    title="Clear date filter"
                                >
                                    <XIcon size={12} />
                                </button>
                            )}
                        </div>
                    </div>

                    {activeTab !== "warehouse" && activeTab !== "empty" && activeTab !== "batches" && (
                        <div className="simple-filter-field">
                            <label className="simple-filter-label">Type</label>
                            <select
                                value={filterClassification}
                                onChange={(e) => setFilterClassification(e.target.value)}
                                className="simple-filter-select"
                                title="Filter by warehouse or empty classification"
                            >
                                <option value="all">All Types</option>
                                <option value="warehouse">Warehouse</option>
                                <option value="empty">Empty</option>
                                <option value="unclassified">Unclassified</option>
                            </select>
                        </div>
                    )}

                    {isAnyFilterActive && (
                        <button
                            type="button"
                            onClick={clearAllFilters}
                            className="simple-filter-reset-btn"
                            title="Clear all filters"
                        >
                            <RefreshIcon size={12} />
                            <span>Reset ({activeFiltersCount})</span>
                        </button>
                    )}
                </div>

                <div className="simple-count-text">
                    Showing <b>{flattenedUnitRows.length}</b> unit(s)
                    {activeFiltersCount > 0 && <span className="filtered-indicator"> (Filtered)</span>}
                </div>
            </div>

            {/* BATCHES / BALANCE SETTLEMENT / DATA TABLE VIEW */}
            {activeTab === "balance" ? (
                <BrandBalancePanel />
            ) : activeTab === "batches" ? (
                <div className="data-table-container" style={{ fontVariantNumeric: "tabular-nums" }}>
                    <div style={{ padding: "12px 16px", borderBottom: "1px solid #eaecf0", display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "10px" }}>
                        <div className="studio-tabs-bar" style={{ marginBottom: 0, borderBottom: "none" }}>
                            {[
                                { key: "all", label: "All", count: orders.length },
                                { key: "pending_spec_verification", label: "1. Spec Verify", count: orders.filter((o) => o.approvalStatus === "pending_spec_verification").length },
                                { key: "payment_pending", label: "2. Payment Pending", count: orders.filter((o) => o.approvalStatus === "payment_pending").length },
                                { key: "pending_verification", label: "3. Payment Verify", count: orders.filter((o) => o.approvalStatus === "pending_verification").length },
                                { key: "active", label: "Active", count: orders.filter((o) => (o.brandCampaignStatus || "active") === "active").length },
                                { key: "inactive", label: "Inactive", count: orders.filter((o) => o.brandCampaignStatus === "inactive").length },
                                { key: "rejected", label: "Rejected", count: orders.filter((o) => o.approvalStatus === "rejected").length },
                                { key: "completed", label: "Completed", count: orders.filter((o) => (o.quantity || 0) > 0 && (o.summary?.completed || 0) >= (o.quantity || 0)).length },
                            ].map((pill) => (
                                <button
                                    key={pill.key}
                                    type="button"
                                    onClick={() => setBatchFilter(pill.key)}
                                    className={`studio-tab-btn ${batchFilter === pill.key ? "active" : ""}`}
                                    style={{ padding: "7px 11px", fontSize: "12px" }}
                                >
                                    <span>{pill.label}</span>
                                    <span className="studio-tab-count">{pill.count}</span>
                                </button>
                            ))}
                        </div>

                        <button
                            type="button"
                            onClick={() => {
                                setEditingRejectedBatch(null);
                                setIsAddBatchModalOpen(true);
                            }}
                            className="saas-btn saas-btn-primary"
                            style={{ padding: "7px 12px", fontSize: "12px" }}
                        >
                            <PlusIcon size={13} />
                            <span>New Order Batch</span>
                        </button>
                    </div>

                    {/* Floating Dribbble #4 Combined Multi-Batch Payment Action Bar */}
                    {selectedPayableBatches.length > 0 && (
                        <div
                            style={{
                                background: "linear-gradient(135deg, #1d4ed8 0%, #2563eb 100%)",
                                color: "#ffffff",
                                padding: "10px 16px",
                                display: "flex",
                                justifyContent: "space-between",
                                alignItems: "center",
                                flexWrap: "wrap",
                                gap: "12px",
                            }}
                        >
                            <div style={{ fontSize: "12.5px" }}>
                                <b>{selectedPayableBatches.length} Payment-Pending Batch(es) Selected</b>
                                <span style={{ color: "#d1d5db", marginLeft: "10px" }}>
                                    Combined Payable:{" "}
                                    <b style={{ color: "#34d399" }}>
                                        ₹
                                        {selectedPayableBatches
                                            .reduce(
                                                (sum, o) =>
                                                    sum +
                                                    (Number(o.paymentBreakdown?.totalPayable) ||
                                                        Math.round((resolveInclusiveUnitPrice(o) || Number(o.price) || 0) * (o.quantity || 1))),
                                                0
                                            )
                                            .toLocaleString("en-IN")}
                                    </b>
                                </span>
                            </div>
                            <div style={{ display: "flex", gap: "8px" }}>
                                <button
                                    type="button"
                                    onClick={() => setSelectedBatchIds(new Set())}
                                    style={{ padding: "5px 11px", borderRadius: "6px", border: "1px solid #4b5563", background: "transparent", color: "#e5e7eb", fontSize: "12px", fontWeight: 600, cursor: "pointer" }}
                                >
                                    Clear
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setPayingCombinedBatches(selectedPayableBatches)}
                                    style={{ padding: "6px 13px", borderRadius: "6px", border: "none", background: "#059669", color: "#ffffff", fontSize: "12px", fontWeight: 700, cursor: "pointer" }}
                                >
                                    Select &amp; Pay Together ({selectedPayableBatches.length})
                                </button>
                            </div>
                        </div>
                    )}

                    <div className="data-table-responsive">
                        <table className="data-table data-table-compact">
                            <thead>
                                <tr>
                                    <th style={{ width: "36px", textAlign: "center" }}>Pay</th>
                                    <th>Product &amp; Batch Specs</th>
                                    <th>Platform</th>
                                    <th style={{ textAlign: "center" }}>Progress</th>
                                    <th style={{ textAlign: "right" }}>Inclusive / Unit</th>
                                    <th style={{ textAlign: "right" }}>Invoice Total</th>
                                    <th style={{ textAlign: "right" }}>Paid</th>
                                    <th>Approval Stage</th>
                                    <th style={{ textAlign: "right" }}>Actions</th>
                                </tr>
                            </thead>
                            <tbody>
                                {orders
                                    .filter((ord) => {
                                        const q = searchQuery.toLowerCase().trim();
                                        if (q && !(ord.productName || "").toLowerCase().includes(q) && !(ord.orderPlatform || "").toLowerCase().includes(q) && !(ord.season || "").toLowerCase().includes(q)) {
                                            return false;
                                        }
                                        if (filterPlatform !== "all" && !(ord.orderPlatform || "").toLowerCase().includes(filterPlatform.toLowerCase())) {
                                            return false;
                                        }
                                        const activeState = ord.brandCampaignStatus || "active";
                                        const isCompleted = (ord.quantity || 0) > 0 && (ord.summary?.completed || 0) >= (ord.quantity || 0);
                                        if (batchFilter === "active") return activeState === "active";
                                        if (batchFilter === "inactive") return activeState === "inactive";
                                        if (batchFilter === "pending_spec_verification") return ord.approvalStatus === "pending_spec_verification";
                                        if (batchFilter === "payment_pending") return ord.approvalStatus === "payment_pending";
                                        if (batchFilter === "pending_verification") return ord.approvalStatus === "pending_verification";
                                        if (batchFilter === "rejected") return ord.approvalStatus === "rejected";
                                        if (batchFilter === "completed") return isCompleted;
                                        return true;
                                    })
                                    .map((ord) => {
                                        const pb = ord.paymentBreakdown || {};
                                        const qty = ord.quantity || (ord.orderUnits || []).length || 0;
                                        const comp = ord.summary?.completed || 0;
                                        const activeState = ord.brandCampaignStatus || "active";
                                        const approval = ord.approvalStatus || "approved";
                                        const inclusivePerUnit = resolveInclusiveUnitPrice(ord) || Number(ord.price) || 0;
                                        const totalPayable = Number(pb.totalPayable) || Math.round(inclusivePerUnit * qty);
                                        const canMultiPay = approval === "payment_pending";
                                        const isBatchChecked = selectedBatchIds.has(ord._id);

                                        return (
                                            <tr key={ord._id} style={{ background: isBatchChecked ? "#eef2ff" : activeState === "inactive" ? "#fafafa" : "#ffffff", opacity: activeState === "inactive" ? 0.85 : 1 }}>
                                                <td style={{ textAlign: "center" }}>
                                                    {canMultiPay ? (
                                                        <input
                                                            type="checkbox"
                                                            checked={isBatchChecked}
                                                            onChange={() => handleToggleBatchSelect(ord._id)}
                                                            style={{ width: "15px", height: "15px", cursor: "pointer" }}
                                                            title="Select for combined payment"
                                                        />
                                                    ) : (
                                                        <span style={{ color: "#d1d5db" }}>—</span>
                                                    )}
                                                </td>
                                                <td style={{ maxWidth: "270px" }}>
                                                    <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                                                        <span
                                                            title={ord.productName}
                                                            style={{ fontWeight: 600, color: "#111827", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", maxWidth: "215px" }}
                                                        >
                                                            {ord.productName}
                                                        </span>
                                                        {ord.productLink && (
                                                            <a
                                                                href={ord.productLink.startsWith("http") ? ord.productLink : `https://${ord.productLink}`}
                                                                target="_blank"
                                                                rel="noreferrer"
                                                                style={{ color: "#4338ca", display: "inline-flex", alignItems: "center" }}
                                                                title="Open product listing"
                                                            >
                                                                <ArrowUpRightIcon size={12} />
                                                            </a>
                                                        )}
                                                    </div>
                                                    <div style={{ fontSize: "11px", color: "#6b7280", display: "flex", gap: "8px", marginTop: "2px", flexWrap: "wrap" }}>
                                                        <span>Season {ord.season || "1"}</span>
                                                        {ord.initialRating !== null && ord.initialRating !== undefined && (
                                                            <span>Rating {Number(ord.initialRating).toFixed(1)}/5</span>
                                                        )}
                                                        {pb.combinedPaymentGroupId && <span style={{ color: "#6d28d9", fontFamily: "var(--mono)" }}>{pb.combinedPaymentGroupId}</span>}
                                                        {pb.transactionId && <span style={{ fontFamily: "var(--mono)" }}>UTR {pb.transactionId}</span>}
                                                    </div>
                                                    {ord.rejectionReason && approval === "rejected" && (
                                                        <div style={{ marginTop: "3px", color: "#be123c", fontSize: "11px", whiteSpace: "normal" }}>
                                                            Rejected: {ord.rejectionReason}
                                                        </div>
                                                    )}
                                                </td>
                                                <td>
                                                    <span className="dot-pill">{ord.orderPlatform}</span>
                                                </td>
                                                <td style={{ textAlign: "center", fontWeight: 600, color: "#059669" }}>
                                                    {comp}/{qty}
                                                </td>
                                                <td style={{ textAlign: "right", fontWeight: 700, color: "#111827" }}>
                                                    ₹{inclusivePerUnit.toLocaleString("en-IN")}
                                                </td>
                                                <td style={{ textAlign: "right" }}>
                                                    <div style={{ fontWeight: 700, color: "#111827" }}>₹{totalPayable.toLocaleString("en-IN")}</div>
                                                    {(pb.platformFeePerUnit > 0 || pb.additionalFee > 0) && (
                                                        <div style={{ fontSize: "10.5px", color: "#6b7280" }}>
                                                            Base ₹{(pb.productSubtotal || 0).toLocaleString("en-IN")} + Fee ₹{((pb.platformFeeTotal || 0) + (pb.additionalFee || 0)).toLocaleString("en-IN")}
                                                        </div>
                                                    )}
                                                </td>
                                                <td style={{ textAlign: "right", fontWeight: 600, color: (pb.paidAmount || 0) > 0 ? "#059669" : "#6b7280" }}>
                                                    <div>₹{(pb.paidAmount || 0).toLocaleString("en-IN")}</div>
                                                    {pb.paymentScreenshot && (
                                                        <button
                                                            type="button"
                                                            onClick={() => setPreviewMedia({ url: pb.paymentScreenshot, title: `${ord.productName} Payment Proof` })}
                                                            style={{ background: "transparent", border: "none", color: "#4338ca", fontSize: "10.5px", fontWeight: 600, cursor: "pointer", padding: 0 }}
                                                        >
                                                            Proof
                                                        </button>
                                                    )}
                                                </td>
                                                <td>
                                                    {approval === "pending_spec_verification" ? (
                                                        <span className="dot-pill" style={{ background: "#eef2ff", color: "#3730a3", borderColor: "#c7d2fe" }}>
                                                            <span className="dot" style={{ background: "#4f46e5" }} /> 1. Spec Verify
                                                        </span>
                                                    ) : approval === "payment_pending" ? (
                                                        <span className="dot-pill" style={{ background: "#fffbeb", color: "#92400e", borderColor: "#fde68a" }}>
                                                            <span className="dot" style={{ background: "#d97706" }} /> 2. Pay Pending
                                                        </span>
                                                    ) : approval === "pending_verification" ? (
                                                        <span className="dot-pill" style={{ background: "#fffbeb", color: "#92400e", borderColor: "#fde68a" }}>
                                                            <span className="dot" style={{ background: "#f59e0b" }} /> 3. Confirming Pay
                                                        </span>
                                                    ) : approval === "rejected" ? (
                                                        <span className="dot-pill" style={{ background: "#fef2f2", color: "#991b1b", borderColor: "#fecaca" }}>
                                                            <span className="dot" style={{ background: "#dc2626" }} /> Rejected
                                                        </span>
                                                    ) : (
                                                        <span className="dot-pill" style={{ background: "#ecfdf5", color: "#065f46", borderColor: "#d1fae5" }}>
                                                            <span className="dot" style={{ background: "#059669" }} /> Live / Unassigned
                                                        </span>
                                                    )}
                                                </td>
                                                <td style={{ textAlign: "right" }}>
                                                    <div style={{ display: "inline-flex", gap: "6px", alignItems: "center" }}>
                                                        {approval === "payment_pending" && (
                                                            <button
                                                                type="button"
                                                                onClick={() => setPayingBatchOrder(ord)}
                                                                className="table-btn table-btn-primary"
                                                                style={{ background: "#059669", borderColor: "#059669", padding: "4px 9px", fontSize: "11px" }}
                                                            >
                                                                Pay Batch
                                                            </button>
                                                        )}
                                                        {approval === "rejected" && (
                                                            <button
                                                                type="button"
                                                                onClick={() => {
                                                                    setEditingRejectedBatch(ord);
                                                                    setIsAddBatchModalOpen(true);
                                                                }}
                                                                className="table-btn table-btn-primary"
                                                                style={{ padding: "4px 9px", fontSize: "11px" }}
                                                            >
                                                                Resubmit
                                                            </button>
                                                        )}
                                                        <button
                                                            type="button"
                                                            disabled={togglingBatchId === ord._id}
                                                            onClick={() => handleToggleCampaignActiveStatus(ord)}
                                                            className="table-btn table-btn-outline"
                                                            style={{ padding: "4px 9px", fontSize: "11px", color: activeState === "active" ? "#059669" : "#4b5563" }}
                                                        >
                                                            {togglingBatchId === ord._id ? "..." : activeState === "active" ? "Active" : "Inactive"}
                                                        </button>
                                                    </div>
                                                </td>
                                            </tr>
                                        );
                                    })}
                            </tbody>
                        </table>
                    </div>
                </div>
            ) : (
            /* HIGH-DENSITY SAAS DATA TABLE (With Pending Review Photo Column for Pending Orders) */
            <div className="simple-table-wrapper">
                {loading ? (
                    <div className="simple-table-empty">
                        <div className="empty-spinner"><ClockIcon size={20} /></div>
                        <p>Loading order units...</p>
                    </div>
                ) : flattenedUnitRows.length === 0 ? (
                    <div className="simple-table-empty">
                        {isAnyFilterActive ? (
                            <div>
                                <p style={{ fontWeight: "600", color: "#374151", marginBottom: "8px" }}>
                                    No units match the applied filters in {
                                        activeTab === "new_orders" ? "New Orders" :
                                        activeTab === "all_campaigns" ? "All Orders" :
                                        activeTab === "warehouse" ? "Warehouse" : "Empty"
                                    }.
                                </p>
                                <button
                                    type="button"
                                    onClick={clearAllFilters}
                                    className="simple-filter-reset-btn"
                                    style={{ margin: "0 auto" }}
                                >
                                    <RefreshIcon size={12} /> Reset Filters
                                </button>
                            </div>
                        ) : (
                            <p>
                                {activeTab === "new_orders"
                                    ? "No new pending orders found. All orders have been moved to All Orders."
                                    : `No ${activeTab === "all_campaigns" ? "orders" : activeTab.replace("_", " ") + " units"} found.`}
                            </p>
                        )}
                    </div>
                ) : (
                    <table className="simple-data-table">
                        <thead>
                            <tr>
                                <th style={{ width: "36px", textAlign: "center" }}>
                                    <input
                                        type="checkbox"
                                        className="simple-select-checkbox master-checkbox"
                                        checked={isAllSelected}
                                        ref={(el) => {
                                            if (el) el.indeterminate = isIndeterminate;
                                        }}
                                        onChange={handleToggleSelectAll}
                                        title={isAllSelected ? "Deselect all units" : "Select all units"}
                                    />
                                </th>
                                <th style={{ width: "42px" }}>#</th>
                                <th style={{ width: "135px" }}>Product</th>
                                <th style={{ width: "185px" }}>Order ID</th>
                                <th style={{ width: "140px" }}>Date &amp; Time</th>
                                <th style={{ width: "80px" }}>Price</th>
                                <th style={{ width: "125px" }}>Reviewer</th>
                                <th style={{ width: "85px", textAlign: "center" }}>Details</th>
                                <th style={{ width: "165px", textAlign: "center" }}>Pending Review Photo</th>
                                <th style={{ width: "195px", textAlign: "center" }}>Classification</th>
                                <th style={{ width: "105px", textAlign: "center" }}>Status</th>
                                {activeTab === "new_orders" && (
                                    <th style={{ width: "115px", textAlign: "center" }}>Action</th>
                                )}
                            </tr>
                        </thead>
                        <tbody>
                            {flattenedUnitRows.map((row, idx) => {
                                const dt = formatDateTime(row.orderedAt);
                                const isUpdating = updatingUnitId === row.unitId;
                                const isWarehouse = row.unitType === "warehouse";
                                const isEmpty = row.unitType === "empty";
                                const isSelected = selectedUnitKeys.has(`${row.orderId}:${row.unitId}`);

                                const tinyProductName = row.productName && row.productName.length > 18
                                    ? row.productName.substring(0, 18) + "..."
                                    : row.productName || "Product";

                                return (
                                    <tr
                                        key={`${row.orderId}_${row.unitId || idx}`}
                                        className={`simple-row ${isWarehouse ? "row-wh-highlight" : isEmpty ? "row-em-highlight" : ""} ${isSelected ? "row-selected" : ""}`}
                                    >
                                        <td style={{ textAlign: "center" }}>
                                            {row.unitId ? (
                                                <input
                                                    type="checkbox"
                                                    className="simple-select-checkbox"
                                                    checked={isSelected}
                                                    onChange={() => handleToggleUnitSelect(row.orderId, row.unitId)}
                                                    title="Select this unit"
                                                />
                                            ) : (
                                                <span style={{ color: "#d1d5db" }}>—</span>
                                            )}
                                        </td>

                                        <td style={{ color: "#6b7280", fontWeight: 600 }}>
                                            {idx + 1}
                                        </td>

                                        <td>
                                            <div className="simple-prod-compact" title={row.productName || "Product"}>
                                                {row.productLink ? (
                                                    <a
                                                        href={row.productLink.startsWith("http") ? row.productLink : `https://${row.productLink}`}
                                                        target="_blank"
                                                        rel="noreferrer"
                                                        className="simple-prod-tiny-link"
                                                        title={`Open product listing: ${row.productName}`}
                                                    >
                                                        <span className="simple-prod-tiny-text">{tinyProductName}</span>
                                                        <ArrowUpRightIcon size={11} style={{ color: "#4338ca" }} />
                                                    </a>
                                                ) : (
                                                    <a
                                                        href={`https://www.google.com/search?q=${encodeURIComponent(`${row.productName} ${row.orderPlatform || ""}`)}`}
                                                        target="_blank"
                                                        rel="noreferrer"
                                                        className="simple-prod-tiny-link fallback"
                                                        title={`Search product: ${row.productName}`}
                                                    >
                                                        <span className="simple-prod-tiny-text">{tinyProductName}</span>
                                                        <ArrowUpRightIcon size={11} style={{ color: "#6b7280" }} />
                                                    </a>
                                                )}
                                                <span className="simple-platform-micro-tag">
                                                    {row.orderPlatform || "Store"}
                                                </span>
                                            </div>
                                        </td>

                                        <td>
                                            <div className="simple-order-id-wrapper">
                                                {row.marketplaceOrderId ? (
                                                    <span
                                                        className="simple-order-id-singleline"
                                                        title={`Order ID: ${row.marketplaceOrderId} (Click to copy)`}
                                                        onClick={() => handleCopy(row.marketplaceOrderId, "orderId")}
                                                    >
                                                        #{row.marketplaceOrderId}
                                                    </span>
                                                ) : (
                                                    <span className="simple-pending-tag-single">Pending</span>
                                                )}
                                                {row.brandIssue?.isReported && !row.brandIssue?.resolved && (
                                                    <span
                                                        className="simple-issue-pill"
                                                        title={`Flagged: ${row.brandIssue.reason}${row.brandIssue.details ? ` - ${row.brandIssue.details}` : ""}`}
                                                        onClick={() => setViewDetailsUnit(row)}
                                                    >
                                                        {row.brandIssue.reason}
                                                    </span>
                                                )}
                                                {row.brandIssue?.isReported && row.brandIssue?.resolved && (
                                                    <span
                                                        className="simple-issue-resolved-pill"
                                                        title="Flagged issue was marked resolved"
                                                        onClick={() => setViewDetailsUnit(row)}
                                                    >
                                                        Resolved
                                                    </span>
                                                )}
                                            </div>
                                        </td>

                                        <td>
                                            <div className="simple-dt-cell">
                                                <span className="simple-dt-time">{dt.time}</span>
                                                <span className="simple-dt-date">{dt.date}</span>
                                            </div>
                                        </td>

                                        {/* Price */}
                                        <td>
                                            <PriceDisplay
                                                basePrice={row.basePrice || row.price}
                                                actualPrice={row.purchasePrice}
                                                layout="stack"
                                            />
                                        </td>

                                        {/* Reviewer Name */}
                                        <td>
                                            <span className="simple-reviewer-name-compact" title={row.reviewerName}>
                                                {row.reviewerName !== "—" ? row.reviewerName : "—"}
                                            </span>
                                        </td>

                                        {/* View Details Button */}
                                        <td style={{ textAlign: "center" }}>
                                            <button
                                                type="button"
                                                onClick={() => setViewDetailsUnit(row)}
                                                className="btn-view-details"
                                            >
                                                <span>View</span>
                                            </button>
                                        </td>

                                        {/* Pending Review Reference Photo Upload Column (For Pending Refund Units) */}
                                        <td style={{ textAlign: "center" }}>
                                            {row.unitId && (row.status === "pending_refund" || row.reviewReferenceImages?.length > 0) ? (
                                                <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "4px" }}>
                                                    {row.reviewReferenceImages?.length > 0 && (
                                                        <div style={{ display: "flex", gap: "4px", alignItems: "center", justifyContent: "center", flexWrap: "wrap" }}>
                                                            {row.reviewReferenceImages.map((imgUrl, picIdx) => (
                                                                <div key={picIdx} style={{ position: "relative", display: "inline-flex" }}>
                                                                    <img
                                                                        src={imgUrl}
                                                                        alt="Ref"
                                                                        onClick={() => setPreviewMedia({ url: imgUrl, title: `Reference Photo #${picIdx + 1}` })}
                                                                        style={{ width: "28px", height: "28px", borderRadius: "5px", objectFit: "cover", border: "1px solid #cbd5e1", cursor: "pointer" }}
                                                                    />
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => handleDeleteUnitReferencePhoto(row.orderId, row.unitId, imgUrl)}
                                                                        title="Remove photo"
                                                                        style={{ position: "absolute", top: "-5px", right: "-5px", width: "14px", height: "14px", borderRadius: "50%", background: "#ef4444", color: "#fff", border: "none", fontSize: "9px", lineHeight: 1, cursor: "pointer", padding: 0 }}
                                                                    >
                                                                        ×
                                                                    </button>
                                                                </div>
                                                            ))}
                                                        </div>
                                                    )}
                                                    {row.status === "pending_refund" && (
                                                        <label
                                                            style={{
                                                                display: "inline-block",
                                                                padding: "3px 8px",
                                                                borderRadius: "6px",
                                                                border: "1px solid #bfdbfe",
                                                                background: row.reviewReferenceImages?.length ? "#f8fafc" : "#eff6ff",
                                                                color: "#1d4ed8",
                                                                fontSize: "11px",
                                                                fontWeight: "700",
                                                                cursor: uploadingPhotoUnitId === row.unitId ? "wait" : "pointer",
                                                                whiteSpace: "nowrap",
                                                            }}
                                                        >
                                                            {uploadingPhotoUnitId === row.unitId
                                                                ? "Uploading..."
                                                                : row.reviewReferenceImages?.length
                                                                ? "+ Add Photo"
                                                                : "Upload Photo"}
                                                            <input
                                                                type="file"
                                                                accept="image/*"
                                                                multiple
                                                                style={{ display: "none" }}
                                                                onChange={(e) => {
                                                                    handleUploadUnitReferencePhoto(row.orderId, row.unitId, e.target.files);
                                                                    e.target.value = "";
                                                                }}
                                                            />
                                                        </label>
                                                    )}
                                                </div>
                                            ) : (
                                                <span style={{ color: "#cbd5e1", fontSize: "11px" }}>—</span>
                                            )}
                                        </td>

                                        {/* Two Buttons: Warehouse & Empty */}
                                        <td style={{ textAlign: "center" }}>
                                            {row.unitId ? (
                                                <div className="simple-btn-group">
                                                    <button
                                                        type="button"
                                                        onClick={() => handleSetUnitType(row.orderId, row.unitId, "warehouse")}
                                                        disabled={isUpdating}
                                                        className={`simple-classify-btn btn-wh ${isWarehouse ? "active" : ""}`}
                                                        title="Classify as Warehouse"
                                                    >
                                                        🏢 Warehouse
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => handleSetUnitType(row.orderId, row.unitId, "empty")}
                                                        disabled={isUpdating}
                                                        className={`simple-classify-btn btn-em ${isEmpty ? "active" : ""}`}
                                                        title="Classify as Empty"
                                                    >
                                                        📦 Empty
                                                    </button>
                                                </div>
                                            ) : (
                                                <span style={{ color: "#94a3b8", fontSize: "12px" }}>—</span>
                                            )}
                                        </td>

                                        {/* Status Column (Shown across all tabs) */}
                                        <td style={{ textAlign: "center" }}>
                                            <span className={`simple-status-chip status-${row.status}`}>
                                                {formatStatus(row.status)}
                                            </span>
                                        </td>

                                        {/* Action Column (Only on New Orders tab) */}
                                        {activeTab === "new_orders" && (
                                            <td style={{ textAlign: "center" }}>
                                                <button
                                                    type="button"
                                                    onClick={() => handleMoveOrder(row.orderId)}
                                                    disabled={movingOrderId === row.orderId}
                                                    className="simple-move-btn ready"
                                                    title="Move this order to All Orders"
                                                >
                                                    {movingOrderId === row.orderId ? "Moving..." : "🚀 Move"}
                                                </button>
                                            </td>
                                        )}
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                )}
            </div>
            )}

            {/* ADD / RESUBMIT BRAND ORDER BATCH MODAL (STEP 1 -> SPEC VERIFICATION) */}
            {isAddBatchModalOpen && (
                <BrandAddOrderModal
                    isOpen={isAddBatchModalOpen}
                    brandUser={user}
                    editOrder={editingRejectedBatch}
                    onClose={() => {
                        setIsAddBatchModalOpen(false);
                        setEditingRejectedBatch(null);
                    }}
                    onSuccess={(createdOrder) => {
                        loadBrandOrders();
                        setActiveTab("batches");
                        setBatchFilter(createdOrder?.approvalStatus || "pending_spec_verification");
                    }}
                />
            )}

            {/* SINGLE & COMBINED PAYMENT SUBMISSION MODAL */}
            {(payingBatchOrder || payingCombinedBatches) && (
                <BrandBatchPaymentModal
                    isOpen={!!(payingBatchOrder || payingCombinedBatches)}
                    order={payingBatchOrder}
                    orders={payingCombinedBatches}
                    onClose={() => {
                        setPayingBatchOrder(null);
                        setPayingCombinedBatches(null);
                    }}
                    onSuccess={() => {
                        setSelectedBatchIds(new Set());
                        loadBrandOrders();
                        setActiveTab("batches");
                        setBatchFilter("pending_verification");
                    }}
                />
            )}

            {/* BRAND PAYMENT HISTORY MODAL */}
            <PaymentHistoryModal
                isOpen={showPaymentHistory}
                onClose={() => setShowPaymentHistory(false)}
                title={`${user.brand || user.name || "Brand"} — Batch Payment History`}
                subtitle="Complete record of single and combined batch invoice payments and proof screenshots"
                events={brandPaymentHistory}
                loading={brandHistoryLoading}
                error={brandHistoryError}
            />

            {/* PHOTO / PROOF LIGHTBOX MODAL */}
            {previewMedia && (
                <ProofPreviewModal
                    url={previewMedia.url}
                    title={previewMedia.title}
                    onClose={() => setPreviewMedia(null)}
                />
            )}

            {/* QUICK UNIT DETAILS MODAL (Address, Proof Screenshot, Complete Info) */}
            {viewDetailsUnit && (
                <div className="details-modal-overlay" onClick={() => setViewDetailsUnit(null)}>
                    <div className="details-modal-card" onClick={(e) => e.stopPropagation()}>
                        <div className="details-modal-header">
                            <div>
                                <h3 className="details-modal-title">
                                    Unit #{viewDetailsUnit.unitIndex} Details
                                </h3>
                                <span className="details-modal-subtitle">
                                    {viewDetailsUnit.orderPlatform} • Order ID: {viewDetailsUnit.marketplaceOrderId || "Pending"} • <span className={`simple-status-chip status-${viewDetailsUnit.status}`} style={{ fontSize: "11px", padding: "2px 6px" }}>{formatStatus(viewDetailsUnit.status)}</span>
                                </span>
                            </div>
                            <button
                                type="button"
                                className="details-modal-close"
                                onClick={() => setViewDetailsUnit(null)}
                            >
                                ✕
                            </button>
                        </div>

                        <div className="details-modal-body">
                            {/* Product Title */}
                            <div className="detail-item-group">
                                <span className="detail-label">Full Product Name</span>
                                <div className="detail-val-product">
                                    <span>{viewDetailsUnit.productName}</span>
                                    {viewDetailsUnit.productLink && (
                                        <a
                                            href={viewDetailsUnit.productLink}
                                            target="_blank"
                                            rel="noreferrer"
                                            className="detail-store-link"
                                        >
                                            Open Storefront Listing ↗
                                        </a>
                                    )}
                                </div>
                            </div>

                            {/* Two Column Grid */}
                            <div className="detail-two-col">
                                <div className="detail-item-group">
                                    <span className="detail-label">Order ID</span>
                                    <div className="detail-copyable-row">
                                        <span className="detail-val-mono">
                                            {viewDetailsUnit.marketplaceOrderId || "Not Placed Yet"}
                                        </span>
                                        {viewDetailsUnit.marketplaceOrderId && (
                                            <button
                                                type="button"
                                                onClick={() => handleCopy(viewDetailsUnit.marketplaceOrderId, "orderId")}
                                                className="btn-copy-chip"
                                            >
                                                {copiedOrderId ? "✓ Copied" : "📋 Copy"}
                                            </button>
                                        )}
                                    </div>
                                </div>

                                <div className="detail-item-group">
                                    <span className="detail-label">Placement Time & Date</span>
                                    <span className="detail-val">
                                        {formatDateTime(viewDetailsUnit.orderedAt).time} • {formatDateTime(viewDetailsUnit.orderedAt).date}
                                    </span>
                                </div>

                                <div className="detail-item-group">
                                    <span className="detail-label">Unit Price</span>
                                    <div style={{ marginTop: "4px" }}>
                                        <PriceDisplay
                                            basePrice={viewDetailsUnit.basePrice || viewDetailsUnit.price}
                                            actualPrice={viewDetailsUnit.purchasePrice}
                                            layout="stack"
                                        />
                                    </div>
                                </div>

                                <div className="detail-item-group">
                                    <span className="detail-label">Reviewer Name</span>
                                    <span className="detail-val">
                                        {viewDetailsUnit.reviewerName || "—"}
                                    </span>
                                </div>
                            </div>

                            {/* Full Delivery Address */}
                            <div className="detail-item-group">
                                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "4px" }}>
                                    <span className="detail-label">Complete Delivery Address</span>
                                    {viewDetailsUnit.address && viewDetailsUnit.address !== "—" && (
                                        <button
                                            type="button"
                                            onClick={() => handleCopy(viewDetailsUnit.address, "address")}
                                            className="btn-copy-chip"
                                        >
                                            {copiedAddress ? "✓ Copied Address" : "📋 Copy Address"}
                                        </button>
                                    )}
                                </div>
                                <div className="detail-address-box">
                                    {viewDetailsUnit.address && viewDetailsUnit.address !== "—" 
                                        ? viewDetailsUnit.address 
                                        : "Address not provided yet by mediator."}
                                </div>
                            </div>

                            {/* Classification Buttons in Modal */}
                            {viewDetailsUnit.unitId && (
                                <div className="detail-item-group">
                                    <span className="detail-label">Unit Classification</span>
                                    <div className="detail-classify-row">
                                        <button
                                            type="button"
                                            onClick={() => handleSetUnitType(viewDetailsUnit.orderId, viewDetailsUnit.unitId, "warehouse")}
                                            className={`simple-classify-btn btn-wh ${viewDetailsUnit.unitType === "warehouse" ? "active" : ""}`}
                                            style={{ padding: "8px 16px", fontSize: "13px" }}
                                        >
                                            🏢 Warehouse
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => handleSetUnitType(viewDetailsUnit.orderId, viewDetailsUnit.unitId, "empty")}
                                            className={`simple-classify-btn btn-em ${viewDetailsUnit.unitType === "empty" ? "active" : ""}`}
                                            style={{ padding: "8px 16px", fontSize: "13px" }}
                                        >
                                            📦 Empty
                                        </button>
                                        {viewDetailsUnit.unitType ? (
                                            <span style={{ fontSize: "12px", color: "#059669", fontWeight: "700" }}>
                                                ✓ Marked as {viewDetailsUnit.unitType.toUpperCase()}
                                            </span>
                                        ) : (
                                            <span style={{ fontSize: "12px", color: "#d97706", fontWeight: "600" }}>
                                                ⚠️ Awaiting Classification
                                            </span>
                                        )}
                                    </div>
                                </div>
                            )}

                            {/* ISSUE & FLAG MANAGEMENT (Feature 5) */}
                            {viewDetailsUnit.unitId && (
                                <div className="detail-item-group detail-issue-section">
                                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "6px" }}>
                                        <span className="detail-label">🚩 Order Issue / Dispute Status</span>
                                        {!viewDetailsUnit.brandIssue?.isReported && !isReportingIssue && (
                                            <button
                                                type="button"
                                                onClick={() => setIsReportingIssue(true)}
                                                className="btn-report-issue-trigger"
                                                title="Report an issue with this unit order"
                                            >
                                                🚩 Flag / Report Issue
                                            </button>
                                        )}
                                    </div>

                                    {viewDetailsUnit.brandIssue?.isReported ? (
                                        <div className={`detail-issue-card ${viewDetailsUnit.brandIssue.resolved ? "resolved" : "active"}`}>
                                            <div className="issue-card-header">
                                                <span className="issue-reason-tag">
                                                    {viewDetailsUnit.brandIssue.resolved ? "✓ Resolved Issue:" : "🚩 Reported Issue:"} {viewDetailsUnit.brandIssue.reason}
                                                </span>
                                                {viewDetailsUnit.brandIssue.reportedAt && (
                                                    <span className="issue-time-tag">
                                                        {formatDateTime(viewDetailsUnit.brandIssue.reportedAt).date}
                                                    </span>
                                                )}
                                            </div>
                                            {viewDetailsUnit.brandIssue.details && (
                                                <p className="issue-details-text">
                                                    "{viewDetailsUnit.brandIssue.details}"
                                                </p>
                                            )}
                                            <div className="issue-actions-row">
                                                {!viewDetailsUnit.brandIssue.resolved ? (
                                                    <button
                                                        type="button"
                                                        onClick={() => handleResolveIssue(viewDetailsUnit.orderId, viewDetailsUnit.unitId)}
                                                        disabled={isSubmittingIssue}
                                                        className="btn-resolve-issue"
                                                    >
                                                        {isSubmittingIssue ? "Updating..." : "✓ Mark as Resolved"}
                                                    </button>
                                                ) : (
                                                    <span className="issue-resolved-note">
                                                        ✓ Marked resolved {viewDetailsUnit.brandIssue.resolvedAt ? `on ${formatDateTime(viewDetailsUnit.brandIssue.resolvedAt).date}` : ""}
                                                    </span>
                                                )}
                                                <button
                                                    type="button"
                                                    onClick={() => handleClearIssue(viewDetailsUnit.orderId, viewDetailsUnit.unitId)}
                                                    disabled={isSubmittingIssue}
                                                    className="btn-clear-issue"
                                                    title="Remove this issue flag completely"
                                                >
                                                    {isSubmittingIssue ? "Removing..." : "✕ Remove Flag"}
                                                </button>
                                            </div>
                                        </div>
                                    ) : isReportingIssue ? (
                                        <div className="detail-report-issue-form">
                                            <div className="form-field-group">
                                                <label className="form-field-label">Select Issue Reason:</label>
                                                <select
                                                    value={issueReason}
                                                    onChange={(e) => setIssueReason(e.target.value)}
                                                    className="simple-filter-select issue-reason-select"
                                                >
                                                    <option value="Buyer Cancelled Order">Buyer Cancelled Order</option>
                                                    <option value="Invalid Order ID">Invalid / Fake Order ID</option>
                                                    <option value="Wrong Variant / Item">Wrong Variant or Item Ordered</option>
                                                    <option value="Address Incomplete / Delivery Failed">Address Incomplete / Delivery Failed</option>
                                                    <option value="Duplicate Order ID">Duplicate Order ID</option>
                                                    <option value="Other Issue">Other Issue</option>
                                                </select>
                                            </div>
                                            <div className="form-field-group" style={{ marginTop: "8px" }}>
                                                <label className="form-field-label">Additional Details / Notes (Optional):</label>
                                                <textarea
                                                    rows={2}
                                                    placeholder="Enter any notes or explanation for mediator/team..."
                                                    value={issueDetails}
                                                    onChange={(e) => setIssueDetails(e.target.value)}
                                                    className="issue-textarea"
                                                />
                                            </div>
                                            <div className="issue-form-actions">
                                                <button
                                                    type="button"
                                                    onClick={() => handleReportIssue(viewDetailsUnit.orderId, viewDetailsUnit.unitId)}
                                                    disabled={isSubmittingIssue}
                                                    className="btn-submit-issue"
                                                >
                                                    {isSubmittingIssue ? "Flagging..." : "🚩 Submit Issue Flag"}
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        setIsReportingIssue(false);
                                                        setIssueDetails("");
                                                    }}
                                                    className="btn-cancel-issue"
                                                >
                                                    Cancel
                                                </button>
                                            </div>
                                        </div>
                                    ) : (
                                        <div className="issue-clean-note">
                                            ✓ No issues reported for this unit.
                                        </div>
                                    )}
                                </div>
                            )}

                            {/* Order Placement Screenshot Proof (if uploaded) */}
                            {viewDetailsUnit.orderedScreenshot && (
                                <div className="detail-item-group">
                                    <span className="detail-label">Order Confirmation Screenshot</span>
                                    <div className="detail-screenshot-box">
                                        <a href={viewDetailsUnit.orderedScreenshot} target="_blank" rel="noreferrer">
                                            <img
                                                src={viewDetailsUnit.orderedScreenshot}
                                                alt="Order Confirmation Proof"
                                                className="detail-proof-img"
                                            />
                                        </a>
                                        <div style={{ marginTop: "4px" }}>
                                            <a
                                                href={viewDetailsUnit.orderedScreenshot}
                                                target="_blank"
                                                rel="noreferrer"
                                                className="simple-store-link"
                                            >
                                                Open Full Size Image ↗
                                            </a>
                                        </div>
                                    </div>
                                </div>
                            )}
                        </div>

                        <div className="details-modal-footer">
                            <button
                                type="button"
                                className="btn-close-details"
                                onClick={() => setViewDetailsUnit(null)}
                            >
                                Done
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}