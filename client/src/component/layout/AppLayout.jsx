import { useState, useEffect } from "react";
import { useLocation, useNavigate, Link } from "react-router-dom";
import Logout from "../Logout";
import PopupNotificationManager from "../common/PopupNotificationManager";
import { isRunningInsideAndroidApp } from "../../config/appLinks";
import { persistSession } from "../../utils/authSession";
import {
    DashboardIcon,
    AnalyticsIcon,
    ShieldCheckIcon,
    BuildingIcon,
    MapPinIcon,
    PackageIcon,
    CreditCardIcon,
    SendIcon,
    RefreshIcon,
    SearchIcon,
    StarIcon,
    CheckCircleIcon,
    WalletIcon,
    ScaleIcon,
    PlusIcon,
    UsersIcon,
    UserPlusIcon,
    TagIcon,
    TargetIcon,
    ClockIcon,
    LayersIcon,
    ReceiptIcon,
    XIcon,
    AvatarInitial,
    MessageSquareIcon,
    ClipboardCheckIcon,
    SmartphoneIcon,
} from "../common/Icons";
import "../../styles/appLayout.css";

export default function AppLayout({ children }) {
    const location = useLocation();
    const navigate = useNavigate();

    // Desktop open rail (>= 1024px) for authentic workspace structure; mobile drawer closed by default
    const [sidebarOpen, setSidebarOpen] = useState(() =>
        typeof window !== "undefined" ? window.innerWidth >= 1024 : true
    );

    // Auto-close mobile drawer on route change; keep persistent desktop rail stable
    useEffect(() => {
        if (typeof window !== "undefined" && window.innerWidth < 1024) {
            const t = setTimeout(() => setSidebarOpen(false), 0);
            return () => clearTimeout(t);
        }
        return undefined;
    }, [location.pathname]);

    const [adminBackup, setAdminBackup] = useState(() => {
        try {
            const raw = localStorage.getItem("adminBackupSession");
            if (!raw) return null;
            const parsed = JSON.parse(raw);
            if (
                parsed &&
                parsed.token &&
                parsed.user &&
                (parsed.user.isSuperAdmin === true ||
                    parsed.user.username === "AdminShubhamsecreate" ||
                    parsed.user.name === "AdminShubhamsecreate")
            ) {
                return parsed;
            }
            localStorage.removeItem("adminBackupSession");
            return null;
        } catch {
            localStorage.removeItem("adminBackupSession");
            return null;
        }
    });

    useEffect(() => {
        const t = setTimeout(() => {
            try {
                const raw = localStorage.getItem("adminBackupSession");
                if (!raw) {
                    setAdminBackup(null);
                    return;
                }
                const parsed = JSON.parse(raw);
                if (
                    parsed &&
                    parsed.token &&
                    parsed.user &&
                    (parsed.user.isSuperAdmin === true ||
                        parsed.user.username === "AdminShubhamsecreate" ||
                        parsed.user.name === "AdminShubhamsecreate")
                ) {
                    setAdminBackup(parsed);
                } else {
                    localStorage.removeItem("adminBackupSession");
                    setAdminBackup(null);
                }
            } catch {
                localStorage.removeItem("adminBackupSession");
                setAdminBackup(null);
            }
        }, 0);
        return () => clearTimeout(t);
    }, [location.pathname]);

    const handleReturnToSuperAdmin = () => {
        const raw = localStorage.getItem("adminBackupSession");
        if (raw) {
            try {
                const parsed = JSON.parse(raw);
                if (parsed && parsed.token && parsed.user) {
                    persistSession({
                        token: parsed.token,
                        user: parsed.user,
                        adminBackupSession: null,
                    });
                    setAdminBackup(null);
                    navigate(parsed.returnPath || "/admin/dashboard", { replace: true });
                    return;
                }
            } catch (err) {
                console.error("Failed to restore admin session:", err);
            }
        }
        localStorage.removeItem("adminBackupSession");
        setAdminBackup(null);
        navigate("/admin/login");
    };

    const user = JSON.parse(localStorage.getItem("user")) || {};
    const role = (user.role || "").toLowerCase();

    const isAdmin = role === "admin" || location.pathname.includes("admin");
    const isExecutive = !isAdmin && (role === "executive" || location.pathname.includes("executive"));
    const isBrand = !isAdmin && (role === "brand" || location.pathname.includes("brand"));
    const isMediator = !isAdmin && !isExecutive && !isBrand;

    const userRoleDisplay = isAdmin
        ? user.isSuperAdmin
            ? "Super Admin"
            : "Admin"
        : isExecutive
        ? "Executive"
        : isBrand
        ? "Brand"
        : "Mediator";

    const roleBadgeClass = isAdmin
        ? "admin"
        : isExecutive
        ? "executive"
        : isBrand
        ? "brand"
        : "mediator";

    const isVerifierExec = Boolean(
        user?.isVerifierExecutive ||
            user?.teamCode === "Am11" ||
            /^Anuj Kashyap$/i.test(user?.name || "")
    );

    const adminNavSections = [
        {
            title: "Control Console",
            items: [{ title: "Admin Dashboard", path: "/admin/dashboard", Icon: ShieldCheckIcon }],
        },
        {
            title: "Operations",
            items: [
                { title: "Brands Overview", path: "/executive-brands", Icon: BuildingIcon },
                { title: "Master Analytics", path: "/executive-analytics", Icon: AnalyticsIcon },
            ],
        },
    ];

    const executiveNavSections = [
        {
            title: "Overview",
            items: [
                { title: "Dashboard", path: "/dashboard-executive", Icon: DashboardIcon },
                { title: "Planning Section", path: "/executive-planning", Icon: TargetIcon },
                { title: "Daily Checklists", path: "/executive-checklists", Icon: ClipboardCheckIcon },
                { title: "Messages & Chat", path: "/messages", Icon: MessageSquareIcon },
                ...(isVerifierExec
                    ? [{ title: "Brand Approvals", path: "/executive-brand-approvals", Icon: ShieldCheckIcon }]
                    : []),
                { title: "Brands Overview", path: "/executive-brands", Icon: BuildingIcon },
                { title: "Master Analytics", path: "/executive-analytics", Icon: AnalyticsIcon },
                { title: "Address Book", path: "/executive-addresses", Icon: MapPinIcon },
            ],
        },
        {
            title: "Fulfillment Pipeline",
            items: [
                { title: "Unassigned", path: "/executive-pending-order", Icon: PackageIcon },
                { title: "Advance Payment", path: "/executive-pending-payment", Icon: CreditCardIcon },
                { title: "Assigned", path: "/executive-assigned-order", Icon: SendIcon },
                { title: "In Progress", path: "/executive-in_progress-order", Icon: ClockIcon },
                { title: "Pending Refund", path: "/executive-pending_refund-order", Icon: RefreshIcon },
                { title: "Verify Deliveries", path: "/executive-verify-orders", Icon: SearchIcon },
                { title: "Verify Reviews", path: "/executive-verify-reviews", Icon: StarIcon },
                { title: "Completed", path: "/executive-completed-order", Icon: CheckCircleIcon },
                { title: "Settled Orders", path: "/executive-settled-orders", Icon: ReceiptIcon },
            ],
        },
        {
            title: "Finance",
            items: [
                { title: "Verify Refunds", path: "/executive-mediator-sent-payment", Icon: RefreshIcon },
                { title: "Balance Settlement", path: "/executive-balance", Icon: ScaleIcon },
                { title: "Mediator Earnings", path: "/executive-mediator-earnings", Icon: WalletIcon },
            ],
        },
        {
            title: "Team & Setup",
            items: [
                { title: "New Order", path: "/executive-add-order", Icon: PlusIcon },
                { title: "Mediators", path: "/executive-mediators", Icon: UsersIcon },
                { title: "Add Mediator", path: "/signup-mediator", Icon: UserPlusIcon },
                { title: "Add Brand", path: "/signup-brand", Icon: TagIcon },
            ],
        },
    ];

    const mediatorNavSections = [
        {
            title: "Workspace",
            items: [
                { title: "Dashboard", path: "/panel-mediator", Icon: DashboardIcon },
                { title: "Daily Checklist", path: "/mediator-checklist", Icon: ClipboardCheckIcon },
                { title: "Planning Section", path: "/mediator-planning", Icon: TargetIcon },
                { title: "Messages & Chat", path: "/messages", Icon: MessageSquareIcon },
                { title: "Order Tracker", path: "/mediator-tracker", Icon: LayersIcon },
                { title: "Buyer Platform IDs", path: "/mediator-ids", Icon: CreditCardIcon },
            ],
        },
        {
            title: "Pipeline",
            items: [
                { title: "New Offers", path: "/mediator-neworders", Icon: PackageIcon },
                { title: "In Progress", path: "/mediator-pending-orders", Icon: ClockIcon },
                { title: "Pending Refund", path: "/mediator-refund_pending-orders", Icon: RefreshIcon },
                { title: "Verification", path: "/mediator-pending-verification", Icon: ShieldCheckIcon },
                { title: "Completed", path: "/mediator-completed-orders", Icon: CheckCircleIcon },
                { title: "Settled Orders", path: "/mediator-settled-orders", Icon: ReceiptIcon },
            ],
        },
        {
            title: "Finance & Returns",
            items: [
                { title: "Return Refunds", path: "/mediator-pending-payment", Icon: RefreshIcon },
                { title: "Balance Settlement", path: "/mediator-balance", Icon: ScaleIcon },
                { title: "Earnings", path: "/mediator-earnings", Icon: WalletIcon },
            ],
        },
    ];

    const brandNavSections = [
        {
            title: "Workspace",
            items: [{ title: "Master Orders", path: "/brand-dashboard", Icon: LayersIcon }],
        },
        {
            title: "Batch Operations",
            items: [
                { title: "New Order Batch", path: "/brand-add-order", Icon: PlusIcon },
                { title: "Payment Pending", path: "/brand-payment-pending", Icon: CreditCardIcon },
                { title: "Verification Queue", path: "/brand-verification", Icon: ShieldCheckIcon },
                { title: "All Batches", path: "/brand-batches", Icon: ReceiptIcon },
            ],
        },
    ];

    const navSections = isAdmin
        ? adminNavSections
        : isExecutive
        ? executiveNavSections
        : isBrand
        ? brandNavSections
        : mediatorNavSections;

    const findBreadcrumb = (path) => {
        for (const sec of navSections) {
            for (const item of sec.items) {
                if (item.path === path) return item.title;
            }
        }
        return "Overview";
    };

    const currentBreadcrumb = findBreadcrumb(location.pathname);

    return (
        <div className="app-shell" style={{ paddingTop: adminBackup ? "40px" : "0" }}>
            {adminBackup && (
                <header
                    id="super-admin-return-header"
                    style={{
                        position: "fixed",
                        top: 0,
                        left: 0,
                        right: 0,
                        height: "40px",
                        zIndex: 99999,
                        background: "#1e1b4b",
                        borderBottom: "1px solid rgba(255,255,255,0.12)",
                        color: "#ffffff",
                        padding: "0 20px",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        boxSizing: "border-box",
                    }}
                >
                    <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
                        <ShieldCheckIcon size={15} style={{ color: "#c4b5fd" }} />
                        <span style={{ fontSize: "12px", fontWeight: 700, color: "#e0e7ff", letterSpacing: "0.02em" }}>
                            SUPER ADMIN OVERRIDE
                        </span>
                        <span style={{ fontSize: "12px", color: "#c7d2fe" }}>
                            Acting as <b style={{ color: "#fff" }}>{user.name || user.brand || "User"}</b> ({userRoleDisplay})
                        </span>
                        <span
                            style={{
                                fontSize: "10.5px",
                                background: "rgba(255, 255, 255, 0.1)",
                                border: "1px solid rgba(255, 255, 255, 0.18)",
                                padding: "2px 8px",
                                borderRadius: "999px",
                                color: "#e0e7ff",
                                fontWeight: 600,
                            }}
                        >
                            Full Field Access
                        </span>
                    </div>

                    <button
                        type="button"
                        id="return-to-super-admin-btn"
                        onClick={handleReturnToSuperAdmin}
                        style={{
                            background: "#ffffff",
                            color: "#1e1b4b",
                            border: "none",
                            borderRadius: "6px",
                            padding: "4px 12px",
                            fontWeight: 700,
                            fontSize: "12px",
                            cursor: "pointer",
                            display: "inline-flex",
                            alignItems: "center",
                            gap: "5px",
                            whiteSpace: "nowrap",
                        }}
                    >
                        <span>Exit to Admin Console</span>
                    </button>
                </header>
            )}

            {sidebarOpen && (
                <div className="sidebar-overlay" onClick={() => setSidebarOpen(false)} />
            )}

            {/* SIDEBAR RAIL */}
            <aside
                className={`app-sidebar ${sidebarOpen ? "open" : "collapsed"}`}
                style={{
                    top: adminBackup ? "40px" : "0",
                    height: adminBackup ? "calc(100vh - 40px)" : "100vh",
                }}
            >
                <div className="app-sidebar-header">
                    <Link
                        to={
                            isAdmin
                                ? "/admin/dashboard"
                                : isExecutive
                                ? "/dashboard-executive"
                                : isBrand
                                ? "/dashboard-brand"
                                : "/panel-mediator"
                        }
                        className="app-brand"
                    >
                        <div className="app-brand-icon">UN</div>
                        <span className="app-brand-text">Universal Nexus</span>
                    </Link>
                    <button
                        type="button"
                        className="sidebar-close-btn"
                        onClick={() => setSidebarOpen(false)}
                        title="Collapse Sidebar"
                        aria-label="Collapse Sidebar"
                    >
                        <XIcon size={14} />
                    </button>
                </div>

                <div className={`app-sidebar-role-badge ${roleBadgeClass}`}>
                    <span className="role-dot" />
                    <span>{userRoleDisplay} Workspace</span>
                </div>

                <nav className="app-sidebar-nav">
                    {navSections.map((sec, sIdx) => (
                        <div key={sIdx} className="nav-section">
                            <div className="nav-section-title">{sec.title}</div>
                            {sec.items.map((item) => {
                                const isActive = location.pathname === item.path;
                                const NavIcon = item.Icon;
                                return (
                                    <Link
                                        key={item.path}
                                        to={item.path}
                                        onClick={() => {
                                            if (typeof window !== "undefined" && window.innerWidth < 1024) {
                                                setSidebarOpen(false);
                                            }
                                        }}
                                        className={`nav-item ${isActive ? "active" : ""}`}
                                    >
                                        <span className="nav-item-icon">
                                            <NavIcon size={15} />
                                        </span>
                                        <span className="nav-item-text">{item.title}</span>
                                    </Link>
                                );
                            })}
                        </div>
                    ))}
                </nav>

                {!isRunningInsideAndroidApp() && (
                    <div style={{ padding: "8px 14px 4px" }}>
                        <Link
                            to="/download-apk"
                            style={{
                                display: "flex",
                                alignItems: "center",
                                gap: "8px",
                                padding: "8px 10px",
                                borderRadius: "8px",
                                background: "#ecfdf5",
                                border: "1px solid #a7f3d0",
                                color: "#047857",
                                textDecoration: "none",
                                fontSize: "12px",
                                fontWeight: 700,
                            }}
                        >
                            <SmartphoneIcon size={14} />
                            <span>Get Android App (.apk)</span>
                        </Link>
                    </div>
                )}

                <div className="app-sidebar-footer">
                    <div className="sidebar-user-info">
                        <AvatarInitial name={user.name || user.brand || (isAdmin ? "Admin" : "U")} size={30} />
                        <div className="sidebar-user-details">
                            <div className="sidebar-user-name">
                                {user.name || user.brand || (isAdmin ? "System Admin" : "User")}
                            </div>
                            <div className="sidebar-user-meta">
                                {user.teamCode
                                    ? `Team ${user.teamCode}`
                                    : user.mediatorCode
                                    ? `Code ${user.mediatorCode}`
                                    : userRoleDisplay}
                            </div>
                        </div>
                    </div>
                    <Logout className="sidebar-logout-btn" />
                </div>
            </aside>

            {/* MAIN CONTENT */}
            <div className={`app-main ${sidebarOpen ? "sidebar-open" : "sidebar-collapsed"}`}>
                <header className="app-topbar">
                    <div className="app-topbar-inner">
                        <div className="app-topbar-left">
                            <button
                                type="button"
                                className="hamburger-btn"
                                onClick={() => setSidebarOpen((prev) => !prev)}
                                title={sidebarOpen ? "Collapse sidebar" : "Expand sidebar"}
                                aria-label="Toggle navigation sidebar"
                            >
                                <span className="hamburger-bar" />
                                <span className="hamburger-bar" />
                                <span className="hamburger-bar" />
                            </button>

                            <div className="app-breadcrumbs">
                                <span className="breadcrumb-root">{userRoleDisplay}</span>
                                <span className="breadcrumb-sep">/</span>
                                <span className="breadcrumb-current">{currentBreadcrumb}</span>
                            </div>

                            <div className="topbar-mobile-brand">
                                <span className="topbar-mobile-brand-badge">UN</span>
                                <span className="topbar-mobile-brand-title">{currentBreadcrumb}</span>
                            </div>
                        </div>

                        <div className="app-topbar-right">
                            {isAdmin && (
                                <div className="app-meta-pill">
                                    <span>Console</span>
                                    <b>Root Admin</b>
                                </div>
                            )}

                            {user.teamCode && (
                                <div className="app-meta-pill">
                                    <span>Team</span>
                                    <b style={{ fontFamily: "var(--mono)" }}>{user.teamCode}</b>
                                </div>
                            )}

                            {user.mediatorCode && (
                                <div className="app-meta-pill">
                                    <span>ID</span>
                                    <b style={{ fontFamily: "var(--mono)" }}>{user.mediatorCode}</b>
                                </div>
                            )}

                            {isExecutive && (
                                <button
                                    type="button"
                                    onClick={() => navigate("/executive-add-order")}
                                    className="app-btn app-btn-primary app-btn-sm topbar-secondary-cta"
                                >
                                    <PlusIcon size={13} />
                                    <span>New Order</span>
                                </button>
                            )}

                            {isMediator && (
                                <button
                                    type="button"
                                    onClick={() => navigate("/mediator-earnings")}
                                    className="app-btn app-btn-primary app-btn-sm topbar-secondary-cta"
                                >
                                    <WalletIcon size={13} />
                                    <span>Earnings</span>
                                </button>
                            )}

                            <PopupNotificationManager />

                            <Logout className="topbar-logout-btn" />
                        </div>
                    </div>
                </header>

                <main className="app-content">{children}</main>

                <nav className="mobile-bottom-nav" aria-label="Mobile Primary Navigation">
                    {(isAdmin
                        ? [
                              { title: "Console", path: "/admin/dashboard", Icon: ShieldCheckIcon },
                              { title: "Brands", path: "/executive-brands", Icon: BuildingIcon },
                              { title: "Analytics", path: "/executive-analytics", Icon: AnalyticsIcon },
                          ]
                        : isExecutive
                        ? [
                              { title: "Home", path: "/dashboard-executive", Icon: DashboardIcon },
                              { title: "Pending", path: "/executive-pending-order", Icon: PackageIcon },
                              { title: "Verify", path: "/executive-verify-orders", Icon: SearchIcon },
                              { title: "Earnings", path: "/executive-mediator-earnings", Icon: WalletIcon },
                          ]
                        : isBrand
                        ? [
                              { title: "Overview", path: "/dashboard-brand", Icon: DashboardIcon },
                              { title: "New Order", path: "/brand-add-order", Icon: PlusIcon },
                              { title: "Batches", path: "/brand-batches", Icon: LayersIcon },
                              { title: "Verify", path: "/brand-verification", Icon: ShieldCheckIcon },
                          ]
                        : [
                              { title: "Home", path: "/panel-mediator", Icon: DashboardIcon },
                              { title: "Offers", path: "/mediator-neworders", Icon: PackageIcon },
                              { title: "Orders", path: "/mediator-pending-orders", Icon: ClockIcon },
                              { title: "Earnings", path: "/mediator-earnings", Icon: WalletIcon },
                          ]
                    ).map((item) => {
                        const isActive = location.pathname === item.path;
                        const NavIcon = item.Icon;
                        return (
                            <Link
                                key={item.path}
                                to={item.path}
                                className={`mobile-bottom-nav-item ${isActive ? "active" : ""}`}
                            >
                                <span className="mobile-bottom-nav-icon">
                                    <NavIcon size={16} />
                                </span>
                                <span className="mobile-bottom-nav-label">{item.title}</span>
                            </Link>
                        );
                    })}
                    <button
                        type="button"
                        onClick={() => setSidebarOpen((prev) => !prev)}
                        className={`mobile-bottom-nav-item ${sidebarOpen ? "active" : ""}`}
                        aria-label="Open Navigation Menu"
                    >
                        <span className="mobile-bottom-nav-icon">
                            <LayersIcon size={16} />
                        </span>
                        <span className="mobile-bottom-nav-label">Menu</span>
                    </button>
                </nav>
            </div>
        </div>
    );
}
