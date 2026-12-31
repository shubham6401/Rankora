import { useState, useEffect, useMemo } from "react";
import {
    addExecutiveOrder,
    fetchAllBrands,
    fetchProductTemplates,
    createExecutiveBatchCart,
} from "../../services/executive/order";
import { useNavigate } from "react-router-dom";
import { PLATFORM_OPTIONS, getDefaultPlatformFee } from "../../utils/campaignConfig";
import {
    ShoppingCartIcon,
    PlusIcon,
    TrashIcon,
    CheckCircleIcon,
    RefreshIcon,
    SearchIcon,
    PackageIcon,
} from "../../component/common/Icons";
import "../../styles/orderForm.css";

export default function AddNewOrder() {
    const navigate = useNavigate();
    const user = JSON.parse(localStorage.getItem("user") || "{}");

    const createBlankItem = () => ({
        brandUserId: "",
        productName: "",
        productLink: "",
        orderPlatform: "Amazon",
        quantity: "1",
        price: "",
        season: "1",
        initialRating: "",
        platformFeePerUnit: getDefaultPlatformFee("Amazon"),
        additionalFeePerUnit: 0,
        isReused: false,
    });

    const [formData, setFormData] = useState(createBlankItem);
    const [brands, setBrands] = useState([]);
    const [templates, setTemplates] = useState([]);
    const [templateSearch, setTemplateSearch] = useState("");
    const [showTemplates, setShowTemplates] = useState(false);

    // Combined Multi-Item Batch Cart
    const [cartItems, setCartItems] = useState([]);
    const [step, setStep] = useState("build"); // "build" | "verify"
    const [paymentMode, setPaymentMode] = useState("Combined Verified Batch");
    const [transactionId, setTransactionId] = useState("");
    const [paymentNotes, setPaymentNotes] = useState("");
    const [paymentScreenshot, setPaymentScreenshot] = useState(null);
    const [verifiedChecked, setVerifiedChecked] = useState(true);

    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");
    const [toast, setToast] = useState("");

    const loadInitialData = async () => {
        try {
            const [bRes, tRes] = await Promise.all([
                fetchAllBrands(),
                fetchProductTemplates().catch(() => ({ data: { templates: [] } })),
            ]);
            setBrands(bRes.data?.users || []);
            setTemplates(tRes.data?.templates || []);
        } catch (err) {
            console.error("Error loading brands/templates:", err);
        }
    };

    useEffect(() => {
        loadInitialData();
    }, []);

    const filteredTemplates = useMemo(() => {
        const q = templateSearch.trim().toLowerCase();
        if (!q) return templates.slice(0, 30);
        return templates.filter(
            (t) =>
                (t.productName || "").toLowerCase().includes(q) ||
                (t.brand || "").toLowerCase().includes(q) ||
                (t.orderPlatform || "").toLowerCase().includes(q)
        );
    }, [templates, templateSearch]);

    const applyTemplate = (tpl) => {
        // Resolve matching brandUserId if missing from template object
        let matchedBrandId = tpl.brandUserId || "";
        if (!matchedBrandId && tpl.brand) {
            const b = brands.find(
                (x) => (x.brand || x.name || "").toLowerCase() === tpl.brand.toLowerCase()
            );
            if (b) matchedBrandId = b._id;
        }

        const plat = tpl.orderPlatform || "Amazon";
        setFormData({
            brandUserId: matchedBrandId,
            productName: tpl.productName || "",
            productLink: tpl.productLink || "",
            orderPlatform: plat,
            quantity: String(tpl.lastQuantity || 1),
            price: String(tpl.basePrice ?? tpl.price ?? ""),
            season: String(tpl.season || "1"),
            initialRating: tpl.initialRating ?? "",
            platformFeePerUnit: tpl.platformFeePerUnit ?? getDefaultPlatformFee(plat),
            additionalFeePerUnit: tpl.additionalFeePerUnit ?? 0,
            isReused: true,
        });
        setShowTemplates(false);
        setToast(`Loaded saved product details for "${tpl.productName}". Adjust qty/price and add to cart!`);
        setTimeout(() => setToast(""), 3500);
    };

    const computeLineCalc = (item) => {
        const q = Math.max(0, Number(item.quantity) || 0);
        const baseU = Math.max(0, Number(item.price) || 0);
        const platU = Math.max(0, Number(item.platformFeePerUnit) || 0);
        const addU = Math.max(0, Number(item.additionalFeePerUnit) || 0);
        const inclusiveU = Number((baseU + platU + addU).toFixed(2));
        const sub = Math.round(q * baseU);
        const platTot = Math.round(q * platU);
        const addTot = Math.round(q * addU);
        const grandTot = sub + platTot + addTot;
        return { q, baseU, platU, addU, inclusiveU, sub, platTot, addTot, grandTot };
    };

    const validateItem = (item) => {
        if (!item.productName?.trim()) return "Product Name is required.";
        if (!item.productLink?.trim()) return "Product Link is required.";
        if (!item.brandUserId) return "Please select a Brand Partner.";
        const q = Number(item.quantity);
        if (!Number.isFinite(q) || q < 1) return "Quantity must be at least 1.";
        const p = Number(item.price);
        if (!Number.isFinite(p) || p < 0) return "Base Price must be 0 or greater.";
        const s = Number(item.season);
        if (!Number.isFinite(s) || s < 1) return "Campaign Season must be a valid positive number (e.g. 1, 2, 3).";
        return null;
    };

    const handleAddToCart = () => {
        setError("");
        const err = validateItem(formData);
        if (err) {
            setError(err);
            return;
        }
        const brandObj = brands.find((b) => b._id === formData.brandUserId);
        const cartRow = {
            ...formData,
            cartKey: `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            brandLabel: brandObj ? `${brandObj.brand || brandObj.name}` : "Brand",
        };
        setCartItems((prev) => [...prev, cartRow]);
        setFormData(createBlankItem());
        setToast(`Added "${cartRow.productName}" (${cartRow.quantity} units) to Batch Cart!`);
        setTimeout(() => setToast(""), 3000);
    };

    const updateCartRow = (cartKey, field, val) => {
        setCartItems((prev) =>
            prev.map((row) => {
                if (row.cartKey !== cartKey) return row;
                const next = { ...row, [field]: val };
                if (field === "orderPlatform") {
                    next.platformFeePerUnit = getDefaultPlatformFee(val);
                }
                return next;
            })
        );
    };

    const removeCartRow = (cartKey) => {
        setCartItems((prev) => prev.filter((r) => r.cartKey !== cartKey));
    };

    const cartTotals = useMemo(() => {
        return cartItems.reduce(
            (acc, item) => {
                const c = computeLineCalc(item);
                acc.units += c.q;
                acc.baseSubtotal += c.sub;
                acc.platformFees += c.platTot;
                acc.additionalFees += c.addTot;
                acc.grandTotal += c.grandTot;
                return acc;
            },
            { units: 0, baseSubtotal: 0, platformFees: 0, additionalFees: 0, grandTotal: 0 }
        );
    }, [cartItems]);

    // Submit single item directly (if user didn't add multiple items to cart)
    const handleSingleQuickCreate = async (e) => {
        e.preventDefault();
        setError("");
        const err = validateItem(formData);
        if (err) {
            setError(err);
            return;
        }
        try {
            setLoading(true);
            const addPerUnit = Math.max(0, Number(formData.additionalFeePerUnit) || 0);
            await addExecutiveOrder({
                ...formData,
                additionalFeePerUnit: addPerUnit,
                additionalFee: addPerUnit,
                season: String(Number(formData.season)),
                teamCode: user.teamCode,
                executiveName: user.name,
            });
            navigate("/executive-pending-order");
        } catch (errRes) {
            setError(errRes?.response?.data?.message || "Error submitting order.");
        } finally {
            setLoading(false);
        }
    };

    // Submit Verified Combined Batch Cart -> Moves all items directly to Unassigned
    const handleVerifyAndLaunchCart = async () => {
        setError("");
        if (!cartItems.length) {
            setError("Your batch cart is empty.");
            return;
        }
        for (let i = 0; i < cartItems.length; i++) {
            const itemErr = validateItem(cartItems[i]);
            if (itemErr) {
                setError(`Item #${i + 1} (${cartItems[i].productName}): ${itemErr}`);
                return;
            }
        }
        if (!verifiedChecked) {
            setError("Please confirm verification of all line items before releasing to Unassigned.");
            return;
        }

        try {
            setLoading(true);
            const fd = new FormData();
            fd.append("items", JSON.stringify(cartItems));
            fd.append("paymentMode", paymentMode);
            fd.append("transactionId", transactionId);
            fd.append("paymentNotes", paymentNotes);
            fd.append("paidAmount", String(cartTotals.grandTotal));
            fd.append("verified", "true");
            fd.append("teamCode", user.teamCode || "");
            if (paymentScreenshot) {
                fd.append("paymentScreenshot", paymentScreenshot);
            }

            await createExecutiveBatchCart(fd);
            navigate("/executive-pending-order");
        } catch (errRes) {
            setError(errRes?.response?.data?.message || "Failed to launch combined batch cart.");
        } finally {
            setLoading(false);
        }
    };

    const currentCalc = computeLineCalc(formData);

    return (
        <div className="form-page-container" style={{ maxWidth: "1360px", margin: "0 auto", padding: "20px 24px 60px" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "14px", flexWrap: "wrap", gap: "10px" }}>
                <button
                    type="button"
                    className="form-nav-back"
                    style={{ margin: 0 }}
                    onClick={() => navigate("/dashboard-executive")}
                >
                    ← Back to Executive Dashboard
                </button>
                <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
                    <button
                        type="button"
                        onClick={() => setShowTemplates((v) => !v)}
                        className="saas-btn"
                        style={{
                            background: showTemplates ? "#2563eb" : "#eff6ff",
                            color: showTemplates ? "#ffffff" : "#1d4ed8",
                            border: "1px solid #bfdbfe",
                            padding: "8px 14px",
                            fontSize: "12.5px",
                        }}
                    >
                        <RefreshIcon size={14} />
                        <span>Reuse Saved / Existing Products ({templates.length})</span>
                    </button>
                    {cartItems.length > 0 && (
                        <button
                            type="button"
                            onClick={() => setStep(step === "build" ? "verify" : "build")}
                            className="saas-btn"
                            style={{ background: "#059669", color: "#ffffff", padding: "8px 14px", fontSize: "12.5px" }}
                        >
                            <ShoppingCartIcon size={14} />
                            <span>Cart ({cartItems.length} batches • {cartTotals.units}u)</span>
                        </button>
                    )}
                </div>
            </div>

            {toast && (
                <div style={{ background: "#ecfdf5", border: "1px solid #a7f3d0", color: "#047857", padding: "10px 14px", borderRadius: "8px", fontSize: "13px", fontWeight: 700, marginBottom: "14px" }}>
                    {toast}
                </div>
            )}
            {error && (
                <div style={{ color: "#b91c1c", padding: "10px 14px", background: "#fef2f2", border: "1px solid #fecaca", borderRadius: "8px", marginBottom: "14px", fontSize: "13px", fontWeight: 600 }}>
                    {error}
                </div>
            )}

            {/* SAVED / PREVIOUS PRODUCT PICKER */}
            {showTemplates && (
                <div className="saas-card" style={{ padding: "16px 20px", marginBottom: "18px", border: "1.5px solid #bfdbfe", background: "#f8faff" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "10px", marginBottom: "12px" }}>
                        <div>
                            <h3 style={{ margin: 0, fontSize: "15px", fontWeight: 800, color: "#0f172a" }}>
                                Saved Catalog — Reuse Previously Added Products
                            </h3>
                            <p style={{ margin: "2px 0 0", fontSize: "12px", color: "#64748b" }}>
                                Click any product below to auto-fill all details, customize qty/price, and add straight to your Batch Cart.
                            </p>
                        </div>
                        <div style={{ position: "relative", minWidth: "240px" }}>
                            <span style={{ position: "absolute", left: "10px", top: "50%", transform: "translateY(-50%)", color: "#64748b" }}><SearchIcon size={13} /></span>
                            <input
                                type="text"
                                className="saas-input"
                                placeholder="Search saved product or brand..."
                                value={templateSearch}
                                onChange={(e) => setTemplateSearch(e.target.value)}
                                style={{ paddingLeft: "30px", fontSize: "12.5px" }}
                            />
                        </div>
                    </div>

                    {filteredTemplates.length === 0 ? (
                        <div style={{ padding: "20px", textAlign: "center", color: "#64748b", fontSize: "13px" }}>No matching saved products found.</div>
                    ) : (
                        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))", gap: "10px", maxHeight: "260px", overflowY: "auto" }}>
                            {filteredTemplates.map((tpl) => (
                                <div
                                    key={tpl.templateId}
                                    onClick={() => applyTemplate(tpl)}
                                    style={{
                                        background: "#ffffff",
                                        border: "1px solid #dbeafe",
                                        borderRadius: "10px",
                                        padding: "11px 13px",
                                        cursor: "pointer",
                                        display: "flex",
                                        flexDirection: "column",
                                        gap: "5px",
                                    }}
                                >
                                    <div style={{ display: "flex", justifyContent: "space-between", gap: "6px", alignItems: "center" }}>
                                        <span style={{ fontSize: "10.5px", fontWeight: 700, padding: "2px 7px", borderRadius: "999px", background: "#eff6ff", color: "#1d4ed8" }}>
                                            {tpl.orderPlatform}
                                        </span>
                                        <span style={{ fontSize: "11px", fontWeight: 700, color: "#059669" }}>
                                            ₹{tpl.inclusiveUnitPrice}/unit
                                        </span>
                                    </div>
                                    <div style={{ fontSize: "12.5px", fontWeight: 700, color: "#0f172a", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                                        {tpl.productName}
                                    </div>
                                    <div style={{ display: "flex", justifyContent: "space-between", fontSize: "11px", color: "#64748b" }}>
                                        <span>Brand: <b>{tpl.brand}</b></span>
                                        <span>Base: ₹{tpl.basePrice} • Last Qty: {tpl.lastQuantity}</span>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            )}

            {step === "verify" ? (
                /* STEP 2: COMBINED CART VERIFICATION & SINGLE RELEASE TO UNASSIGNED */
                <div className="saas-card" style={{ padding: "24px", borderTop: "3px solid #059669" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "12px", marginBottom: "18px" }}>
                        <div>
                            <span style={{ fontSize: "11px", fontWeight: 800, color: "#059669", textTransform: "uppercase", letterSpacing: "0.05em" }}>
                                Combined Batch Verification
                            </span>
                            <h2 style={{ margin: "2px 0 0", fontSize: "20px", fontWeight: 800, color: "#0f172a" }}>
                                Verify &amp; Release Combined Batch ({cartItems.length} Products • {cartTotals.units} Units)
                            </h2>
                        </div>
                        <button type="button" onClick={() => setStep("build")} className="saas-btn saas-btn-outline">
                            ← Back to Edit Cart Items
                        </button>
                    </div>

                    <div style={{ overflowX: "auto", marginBottom: "18px", border: "1px solid #e2e8f0", borderRadius: "10px" }}>
                        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "12.5px" }}>
                            <thead>
                                <tr style={{ background: "#f8fafc", borderBottom: "1px solid #e2e8f0", textAlign: "left" }}>
                                    <th style={{ padding: "10px 12px" }}>#</th>
                                    <th style={{ padding: "10px 12px" }}>Product &amp; Brand</th>
                                    <th style={{ padding: "10px 12px" }}>Platform</th>
                                    <th style={{ padding: "10px 12px" }}>Qty</th>
                                    <th style={{ padding: "10px 12px" }}>Base Price</th>
                                    <th style={{ padding: "10px 12px" }}>Plat. Fee</th>
                                    <th style={{ padding: "10px 12px" }}>Add. Fee</th>
                                    <th style={{ padding: "10px 12px" }}>Inclusive / Unit</th>
                                    <th style={{ padding: "10px 12px", textAlign: "right" }}>Line Total</th>
                                </tr>
                            </thead>
                            <tbody>
                                {cartItems.map((item, idx) => {
                                    const c = computeLineCalc(item);
                                    return (
                                        <tr key={item.cartKey} style={{ borderBottom: "1px solid #f1f5f9" }}>
                                            <td style={{ padding: "10px 12px", color: "#64748b" }}>{idx + 1}</td>
                                            <td style={{ padding: "10px 12px" }}>
                                                <div style={{ fontWeight: 700, color: "#0f172a" }}>{item.productName}</div>
                                                <div style={{ fontSize: "11px", color: "#64748b" }}>
                                                    Brand: <b>{item.brandLabel}</b> • Season {item.season}
                                                    {item.isReused && <span style={{ marginLeft: "6px", color: "#2563eb", fontWeight: 700 }}>(Reused)</span>}
                                                </div>
                                            </td>
                                            <td style={{ padding: "10px 12px" }}>{item.orderPlatform}</td>
                                            <td style={{ padding: "10px 12px", fontWeight: 700 }}>{c.q}</td>
                                            <td style={{ padding: "10px 12px" }}>₹{c.baseU}</td>
                                            <td style={{ padding: "10px 12px" }}>₹{c.platU}</td>
                                            <td style={{ padding: "10px 12px" }}>₹{c.addU}</td>
                                            <td style={{ padding: "10px 12px", fontWeight: 700, color: "#2563eb" }}>₹{c.inclusiveU}</td>
                                            <td style={{ padding: "10px 12px", textAlign: "right", fontWeight: 800, color: "#059669" }}>₹{c.grandTot.toLocaleString("en-IN")}</td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>

                    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: "16px", marginBottom: "18px" }}>
                        <div style={{ background: "#f8fafc", border: "1px solid #e2e8f0", borderRadius: "10px", padding: "16px" }}>
                            <h4 style={{ margin: "0 0 10px", fontSize: "14px", fontWeight: 800, color: "#0f172a" }}>Combined Payment Summary (Optional Proof)</h4>
                            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px", marginBottom: "10px" }}>
                                <div>
                                    <label style={{ fontSize: "11.5px", fontWeight: 700, color: "#475569", display: "block", marginBottom: "3px" }}>Payment Mode</label>
                                    <select className="saas-select" value={paymentMode} onChange={(e) => setPaymentMode(e.target.value)}>
                                        <option value="Combined Verified Batch">Combined Verified Batch</option>
                                        <option value="UPI">UPI</option>
                                        <option value="Bank Transfer / NEFT">Bank Transfer / NEFT</option>
                                        <option value="IMPS">IMPS</option>
                                        <option value="Wallet / Credit">Wallet / Credit</option>
                                    </select>
                                </div>
                                <div>
                                    <label style={{ fontSize: "11.5px", fontWeight: 700, color: "#475569", display: "block", marginBottom: "3px" }}>UTR / Ref ID</label>
                                    <input type="text" className="saas-input" placeholder="e.g. UTR123456" value={transactionId} onChange={(e) => setTransactionId(e.target.value)} />
                                </div>
                            </div>
                            <div style={{ marginBottom: "10px" }}>
                                <label style={{ fontSize: "11.5px", fontWeight: 700, color: "#475569", display: "block", marginBottom: "3px" }}>Combined Payment Screenshot (Optional)</label>
                                <input type="file" accept="image/*,application/pdf" onChange={(e) => setPaymentScreenshot(e.target.files?.[0] || null)} />
                            </div>
                            <div>
                                <label style={{ fontSize: "11.5px", fontWeight: 700, color: "#475569", display: "block", marginBottom: "3px" }}>Notes</label>
                                <input type="text" className="saas-input" placeholder="Optional batch notes..." value={paymentNotes} onChange={(e) => setPaymentNotes(e.target.value)} />
                            </div>
                        </div>

                        <div style={{ background: "#ecfdf5", border: "1px solid #a7f3d0", borderRadius: "10px", padding: "16px", display: "flex", flexDirection: "column", justifyContent: "space-between" }}>
                            <div>
                                <h4 style={{ margin: "0 0 10px", fontSize: "14px", fontWeight: 800, color: "#065f46" }}>Grand Payable Totals</h4>
                                <div style={{ display: "flex", flexDirection: "column", gap: "6px", fontSize: "13px", color: "#064e3b" }}>
                                    <div style={{ display: "flex", justifyContent: "space-between" }}><span>Total Batches / Units:</span><b>{cartItems.length} batches / {cartTotals.units} units</b></div>
                                    <div style={{ display: "flex", justifyContent: "space-between" }}><span>Base Products Subtotal:</span><b>₹{cartTotals.baseSubtotal.toLocaleString("en-IN")}</b></div>
                                    <div style={{ display: "flex", justifyContent: "space-between" }}><span>Total Platform Fees:</span><b>₹{cartTotals.platformFees.toLocaleString("en-IN")}</b></div>
                                    <div style={{ display: "flex", justifyContent: "space-between" }}><span>Total Additional Fees:</span><b>₹{cartTotals.additionalFees.toLocaleString("en-IN")}</b></div>
                                    <div style={{ display: "flex", justifyContent: "space-between", borderTop: "1px dashed #6ee7b7", paddingTop: "8px", fontSize: "16px" }}>
                                        <span>Grand Combined Total:</span>
                                        <b style={{ color: "#047857" }}>₹{cartTotals.grandTotal.toLocaleString("en-IN")}</b>
                                    </div>
                                </div>
                            </div>

                            <label style={{ display: "flex", alignItems: "center", gap: "8px", marginTop: "14px", fontSize: "12.5px", fontWeight: 700, color: "#065f46", cursor: "pointer" }}>
                                <input type="checkbox" checked={verifiedChecked} onChange={(e) => setVerifiedChecked(e.target.checked)} style={{ accentColor: "#059669" }} />
                                I have verified all products, quantities, prices &amp; release combined batch to Unassigned.
                            </label>
                        </div>
                    </div>

                    <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px" }}>
                        <button type="button" onClick={() => setStep("build")} className="saas-btn saas-btn-outline">Edit Cart</button>
                        <button
                            type="button"
                            disabled={loading}
                            onClick={handleVerifyAndLaunchCart}
                            className="saas-btn"
                            style={{ background: "#059669", color: "#ffffff", padding: "10px 20px", fontSize: "13.5px" }}
                        >
                            <CheckCircleIcon size={15} />
                            <span>{loading ? "Launching Combined Batch..." : "Verify & Move Combined Batch to Unassigned →"}</span>
                        </button>
                    </div>
                </div>
            ) : (
                /* STEP 1: COMPOSER + LIVE COMBINED CART */
                <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1.3fr) minmax(320px, 1fr)", gap: "18px", alignItems: "start" }}>
                    <div className="form-card" style={{ margin: 0, maxWidth: "none" }}>
                        <div className="form-header" style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "10px" }}>
                            <div>
                                <span className="form-header-badge badge-blue">Campaign &amp; Cart Builder</span>
                                <h1 className="form-title">Create New Brand Order Batch</h1>
                                <p className="form-subtitle" style={{ marginBottom: 0 }}>
                                    Enter a new product or reuse a saved product, adjust quantities &amp; pricing, and queue into your Batch Cart.
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={() => setShowTemplates(true)}
                                style={{ border: "1px solid #bfdbfe", background: "#eff6ff", color: "#1d4ed8", borderRadius: "8px", padding: "7px 11px", fontSize: "12px", fontWeight: 700, cursor: "pointer", display: "inline-flex", alignItems: "center", gap: "5px" }}
                            >
                                <PackageIcon size={13} /> Pick Saved Order
                            </button>
                        </div>

                        <form onSubmit={handleSingleQuickCreate} className="form-body">
                            <div className="context-summary-box">
                                <div className="context-summary-title">Executive Identity</div>
                                <div className="context-grid">
                                    <div className="context-item"><span className="context-label">Executive: </span>{user.name || "Executive"}</div>
                                    <div className="context-item"><span className="context-label">Team Code: </span>{user.teamCode || "N/A"}</div>
                                </div>
                            </div>

                            <div className="form-field">
                                <label className="form-field-label">Product Name <span className="form-field-req">*</span></label>
                                <input
                                    type="text"
                                    className="form-input-text"
                                    placeholder="e.g. Wireless Noise-Cancelling Earbuds Pro"
                                    value={formData.productName}
                                    onChange={(e) => setFormData({ ...formData, productName: e.target.value })}
                                />
                            </div>

                            <div className="form-field">
                                <label className="form-field-label">Product Link <span className="form-field-req">*</span></label>
                                <input
                                    type="text"
                                    className="form-input-text"
                                    placeholder="https://www.amazon.in/dp/..."
                                    value={formData.productLink}
                                    onChange={(e) => setFormData({ ...formData, productLink: e.target.value })}
                                />
                            </div>

                            <div className="form-row-2col">
                                <div className="form-field">
                                    <label className="form-field-label">Brand Partner <span className="form-field-req">*</span></label>
                                    <select
                                        className="form-select-dropdown"
                                        value={formData.brandUserId || ""}
                                        onChange={(e) => setFormData({ ...formData, brandUserId: e.target.value })}
                                    >
                                        <option value="">Select Brand</option>
                                        {brands.map((brand) => (
                                            <option key={brand._id} value={brand._id}>
                                                {brand.brand} ({brand.name})
                                            </option>
                                        ))}
                                    </select>
                                </div>

                                <div className="form-field">
                                    <label className="form-field-label">Order Platform <span className="form-field-req">*</span></label>
                                    <select
                                        className="form-select-dropdown"
                                        value={formData.orderPlatform || "Amazon"}
                                        onChange={(e) =>
                                            setFormData({
                                                ...formData,
                                                orderPlatform: e.target.value,
                                                platformFeePerUnit: getDefaultPlatformFee(e.target.value),
                                            })
                                        }
                                    >
                                        {PLATFORM_OPTIONS.map((platform) => (
                                            <option key={platform} value={platform}>
                                                {platform} (Fee: ₹{getDefaultPlatformFee(platform)}/unit)
                                            </option>
                                        ))}
                                    </select>
                                </div>
                            </div>

                            <div className="form-row-2col">
                                <div className="form-field">
                                    <label className="form-field-label">Unit Quantity <span className="form-field-req">*</span></label>
                                    <input
                                        type="number"
                                        className="form-input-text"
                                        placeholder="Total units (e.g. 20)"
                                        min="1"
                                        value={formData.quantity}
                                        onChange={(e) => setFormData({ ...formData, quantity: e.target.value })}
                                    />
                                </div>

                                <div className="form-field">
                                    <label className="form-field-label">Price Per Unit (₹) <span className="form-field-req">*</span></label>
                                    <input
                                        type="number"
                                        className="form-input-text"
                                        placeholder="e.g. 1499"
                                        min="0"
                                        value={formData.price}
                                        onChange={(e) => setFormData({ ...formData, price: e.target.value })}
                                    />
                                </div>
                            </div>

                            <div className="form-row-2col">
                                <div className="form-field">
                                    <label className="form-field-label">Campaign Season (Number) <span className="form-field-req">*</span></label>
                                    <input
                                        type="number"
                                        className="form-input-text"
                                        min="1"
                                        step="1"
                                        value={formData.season}
                                        onChange={(e) => setFormData({ ...formData, season: e.target.value })}
                                    />
                                </div>

                                <div className="form-field">
                                    <label className="form-field-label">Initial Rating (Out of 5)</label>
                                    <input
                                        type="number"
                                        className="form-input-text"
                                        placeholder="e.g. 2.3"
                                        min="0"
                                        max="5"
                                        step="0.1"
                                        value={formData.initialRating}
                                        onChange={(e) => setFormData({ ...formData, initialRating: e.target.value })}
                                    />
                                </div>
                            </div>

                            <div style={{ background: "#f8fafc", border: "1px solid #cbd5e1", borderRadius: "10px", padding: "14px", marginBottom: "14px" }}>
                                <div style={{ fontSize: "13px", fontWeight: 800, color: "#0f172a", marginBottom: "8px" }}>
                                    {formData.orderPlatform || "Platform"} Fees &amp; Price Breakdown
                                </div>
                                <div className="form-row-2col" style={{ marginBottom: "8px" }}>
                                    <div className="form-field" style={{ marginBottom: 0 }}>
                                        <label className="form-field-label">Platform Fee / Unit (₹)</label>
                                        <input
                                            type="number"
                                            className="form-input-text"
                                            min="0"
                                            value={formData.platformFeePerUnit}
                                            onChange={(e) => setFormData({ ...formData, platformFeePerUnit: e.target.value })}
                                        />
                                    </div>
                                    <div className="form-field" style={{ marginBottom: 0 }}>
                                        <label className="form-field-label">Additional Fee / Unit (₹)</label>
                                        <input
                                            type="number"
                                            className="form-input-text"
                                            min="0"
                                            value={formData.additionalFeePerUnit}
                                            onChange={(e) => setFormData({ ...formData, additionalFeePerUnit: e.target.value })}
                                        />
                                    </div>
                                </div>
                                <div style={{ fontSize: "12.5px", color: "#334155", display: "flex", gap: "14px", flexWrap: "wrap", paddingTop: "8px", borderTop: "1px dashed #cbd5e1" }}>
                                    <span>Base: <b>₹{currentCalc.sub.toLocaleString("en-IN")}</b></span>
                                    <span>Plat. Fees: <b>₹{currentCalc.platTot.toLocaleString("en-IN")}</b></span>
                                    <span>Add. Fees: <b>₹{currentCalc.addTot.toLocaleString("en-IN")}</b></span>
                                    <span>Inclusive / Unit: <b style={{ color: "#2563eb" }}>₹{currentCalc.inclusiveU.toLocaleString("en-IN")}</b></span>
                                    <span>Line Total: <b style={{ color: "#059669" }}>₹{currentCalc.grandTot.toLocaleString("en-IN")}</b></span>
                                </div>
                            </div>

                            <div style={{ display: "flex", gap: "10px", justifyContent: "space-between", flexWrap: "wrap" }}>
                                <button
                                    type="button"
                                    onClick={handleAddToCart}
                                    className="saas-btn"
                                    style={{ background: "#059669", color: "#ffffff", padding: "10px 18px", fontSize: "13px", flex: 1 }}
                                >
                                    <PlusIcon size={14} />
                                    <span>Add to Batch Cart</span>
                                </button>
                                <button
                                    type="submit"
                                    className="saas-btn"
                                    disabled={loading}
                                    style={{ background: "#2563eb", color: "#ffffff", padding: "10px 18px", fontSize: "13px" }}
                                >
                                    {loading ? "Saving..." : "Quick Create Single Batch →"}
                                </button>
                            </div>
                        </form>
                    </div>

                    {/* RIGHT PANEL: BATCH CART & COMBINED SUMMARY */}
                    <div className="saas-card" style={{ padding: "18px 20px", position: "sticky", top: "16px", borderTop: "3px solid #2563eb" }}>
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "12px" }}>
                            <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                                <div style={{ width: "30px", height: "30px", borderRadius: "8px", background: "#eff6ff", color: "#2563eb", display: "flex", alignItems: "center", justifyContent: "center" }}>
                                    <ShoppingCartIcon size={16} />
                                </div>
                                <div>
                                    <h3 style={{ margin: 0, fontSize: "15px", fontWeight: 800, color: "#0f172a" }}>Combined Batch Cart</h3>
                                    <span style={{ fontSize: "11px", color: "#64748b" }}>{cartItems.length} item(s) • {cartTotals.units} total units</span>
                                </div>
                            </div>
                        </div>

                        {cartItems.length === 0 ? (
                            <div style={{ padding: "36px 14px", textAlign: "center", background: "#f8fafc", border: "1px dashed #cbd5e1", borderRadius: "10px" }}>
                                <ShoppingCartIcon size={26} style={{ color: "#94a3b8" }} />
                                <div style={{ fontSize: "13px", fontWeight: 700, color: "#334155", marginTop: "8px" }}>Cart is Empty</div>
                                <div style={{ fontSize: "12px", color: "#64748b", marginTop: "4px" }}>
                                    Pick saved orders or enter a new product on the left and click <b>Add to Batch Cart</b> to combine them into one verified launch.
                                </div>
                            </div>
                        ) : (
                            <>
                                <div style={{ display: "flex", flexDirection: "column", gap: "9px", maxHeight: "360px", overflowY: "auto", marginBottom: "14px" }}>
                                    {cartItems.map((row) => {
                                        const c = computeLineCalc(row);
                                        return (
                                            <div key={row.cartKey} style={{ padding: "10px 12px", background: "#f8fafc", border: "1px solid #e2e8f0", borderRadius: "9px" }}>
                                                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "6px" }}>
                                                    <div style={{ fontSize: "12.5px", fontWeight: 700, color: "#0f172a", lineHeight: 1.3 }}>
                                                        {row.productName}
                                                    </div>
                                                    <button
                                                        type="button"
                                                        onClick={() => removeCartRow(row.cartKey)}
                                                        style={{ border: "none", background: "transparent", color: "#dc2626", cursor: "pointer", padding: "2px" }}
                                                        title="Remove from cart"
                                                    >
                                                        <TrashIcon size={13} />
                                                    </button>
                                                </div>
                                                <div style={{ fontSize: "11px", color: "#64748b", margin: "2px 0 8px" }}>
                                                    {row.brandLabel} • {row.orderPlatform} • Inclusive: <b style={{ color: "#2563eb" }}>₹{c.inclusiveU}/u</b>
                                                </div>
                                                <div style={{ display: "flex", gap: "8px", alignItems: "center", justifyContent: "space-between" }}>
                                                    <div style={{ display: "flex", gap: "6px", alignItems: "center" }}>
                                                        <label style={{ fontSize: "11px", color: "#475569", fontWeight: 600 }}>Qty:</label>
                                                        <input
                                                            type="number"
                                                            min="1"
                                                            value={row.quantity}
                                                            onChange={(e) => updateCartRow(row.cartKey, "quantity", e.target.value)}
                                                            style={{ width: "54px", padding: "3px 6px", fontSize: "12px", border: "1px solid #cbd5e1", borderRadius: "5px" }}
                                                        />
                                                        <label style={{ fontSize: "11px", color: "#475569", fontWeight: 600 }}>Base ₹:</label>
                                                        <input
                                                            type="number"
                                                            min="0"
                                                            value={row.price}
                                                            onChange={(e) => updateCartRow(row.cartKey, "price", e.target.value)}
                                                            style={{ width: "68px", padding: "3px 6px", fontSize: "12px", border: "1px solid #cbd5e1", borderRadius: "5px" }}
                                                        />
                                                    </div>
                                                    <span style={{ fontSize: "13px", fontWeight: 800, color: "#059669" }}>
                                                        ₹{c.grandTot.toLocaleString("en-IN")}
                                                    </span>
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>

                                <div style={{ background: "#eff6ff", border: "1px solid #bfdbfe", borderRadius: "9px", padding: "12px", marginBottom: "12px", fontSize: "12.5px" }}>
                                    <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "4px", color: "#334155" }}>
                                        <span>Total Units:</span><b>{cartTotals.units}</b>
                                    </div>
                                    <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "4px", color: "#334155" }}>
                                        <span>Platform + Add. Fees:</span><b>₹{(cartTotals.platformFees + cartTotals.additionalFees).toLocaleString("en-IN")}</b>
                                    </div>
                                    <div style={{ display: "flex", justifyContent: "space-between", fontSize: "15px", fontWeight: 800, color: "#1d4ed8", borderTop: "1px dashed #93c5fd", paddingTop: "6px" }}>
                                        <span>Combined Grand Total:</span>
                                        <span>₹{cartTotals.grandTotal.toLocaleString("en-IN")}</span>
                                    </div>
                                </div>

                                <button
                                    type="button"
                                    onClick={() => setStep("verify")}
                                    className="saas-btn"
                                    style={{ width: "100%", background: "#2563eb", color: "#ffffff", padding: "10px 16px", fontSize: "13px" }}
                                >
                                    <CheckCircleIcon size={15} />
                                    <span>Proceed to Verify &amp; Launch →</span>
                                </button>
                            </>
                        )}
                    </div>
                </div>
            )}
        </div>
    );
}
