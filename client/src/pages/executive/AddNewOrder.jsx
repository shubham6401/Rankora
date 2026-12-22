import { useState, useEffect } from "react";
import { addExecutiveOrder, fetchAllBrands } from "../../services/executive/order";
import { useNavigate } from "react-router-dom";
import { PLATFORM_OPTIONS, getDefaultPlatformFee } from "../../utils/campaignConfig";
import "../../styles/orderForm.css";

export default function AddNewOrder() {
    const navigate = useNavigate();
    const [formData, setFormData] = useState({ season: "", orderPlatform: "Amazon", platformFeePerUnit: getDefaultPlatformFee("Amazon"), additionalFeePerUnit: 0, additionalFee: 0 });
    const [brands, setBrands] = useState([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");
    const user = JSON.parse(localStorage.getItem("user") || "{}");

    const platforms = PLATFORM_OPTIONS;

    useEffect(() => {
        handleFetchAllBrands();
    }, []);

    const handleFetchAllBrands = async () => {
        try {
            const response = await fetchAllBrands();
            setBrands(response.data.users || []);
        } catch (err) {
            console.error("Error loading brands:", err);
        }
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        setError("");
        try {
            setLoading(true);
            const seasonNum = Number(formData.season);
            if (!formData.season || !Number.isFinite(seasonNum) || seasonNum < 1) {
                setError("Campaign Season must be a valid positive number (e.g. 1, 2, 3).");
                setLoading(false);
                return;
            }

            const qty = Math.max(1, Number(formData.quantity) || 1);
            const addPerUnit = Math.max(0, Number(formData.additionalFeePerUnit ?? formData.additionalFee) || 0);
            const data = {
                ...formData,
                additionalFeePerUnit: addPerUnit,
                additionalFee: addPerUnit,
                season: String(seasonNum),
                teamCode: user["teamCode"],
                executiveName: user["name"],
            };

            await addExecutiveOrder(data);
            navigate("/dashboard-executive");
        } catch (err) {
            console.error("Order submission error:", err);
            setError(err.response?.data?.message || "Error submitting order. Please verify details.");
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="form-page-container">
            <button 
                type="button" 
                className="form-nav-back"
                onClick={() => navigate("/dashboard-executive")}
            >
                ← Back to Executive Dashboard
            </button>

            <div className="form-card">
                <div className="form-header">
                    <span className="form-header-badge badge-blue">Campaign Management</span>
                    <h1 className="form-title">Create New Brand Order Batch</h1>
                    <p className="form-subtitle">
                        Register a new product campaign order batch for mediator allocation and fulfillment.
                    </p>
                </div>

                {error && <div style={{ color: "#e11d48", padding: "10px", background: "#fff1f2", borderRadius: "6px", marginBottom: "16px", fontSize: "13px" }}>{error}</div>}

                <form onSubmit={handleSubmit} className="form-body">
                    {/* Readonly Executive Info */}
                    <div className="context-summary-box">
                        <div className="context-summary-title">Executive Identity</div>
                        <div className="context-grid">
                            <div className="context-item">
                                <span className="context-label">Executive Name: </span>
                                {user["name"] || "Current Executive"}
                            </div>
                            <div className="context-item">
                                <span className="context-label">Team Code: </span>
                                {user["teamCode"] || "N/A"}
                            </div>
                        </div>
                    </div>

                    <div className="form-field">
                        <label className="form-field-label">
                            Product Name <span className="form-field-req">*</span>
                        </label>
                        <input
                            type="text"
                            className="form-input-text"
                            placeholder="e.g. Wireless Noise-Cancelling Earbuds Pro"
                            required
                            onChange={(e) => setFormData({ ...formData, productName: e.target.value })}
                        />
                    </div>

                    <div className="form-field">
                        <label className="form-field-label">
                            Product Link <span className="form-field-req">*</span>
                        </label>
                        <input
                            type="url"
                            className="form-input-text"
                            placeholder="https://www.amazon.in/dp/..."
                            required
                            onChange={(e) => setFormData({ ...formData, productLink: e.target.value })}
                        />
                    </div>

                    <div className="form-row-2col">
                        <div className="form-field">
                            <label className="form-field-label">
                                Brand Partner <span className="form-field-req">*</span>
                            </label>
                            <select
                                className="form-select-dropdown"
                                value={formData.brandUserId || ""}
                                required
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
                            <label className="form-field-label">
                                Order Platform <span className="form-field-req">*</span>
                            </label>
                            <select
                                className="form-select-dropdown"
                                value={formData.orderPlatform || "Amazon"}
                                required
                                onChange={(e) =>
                                    setFormData({
                                        ...formData,
                                        orderPlatform: e.target.value,
                                        platformFeePerUnit: getDefaultPlatformFee(e.target.value),
                                    })
                                }
                            >
                                <option value="">Select Platform</option>
                                {platforms.map((platform) => (
                                    <option key={platform} value={platform}>
                                        {platform} (Fee: ₹{getDefaultPlatformFee(platform)}/unit)
                                    </option>
                                ))}
                            </select>
                        </div>
                    </div>

                    <div className="form-row-2col">
                        <div className="form-field">
                            <label className="form-field-label">
                                Unit Quantity <span className="form-field-req">*</span>
                            </label>
                            <input
                                type="number"
                                className="form-input-text"
                                placeholder="Total units (e.g. 20)"
                                min="1"
                                required
                                onChange={(e) => setFormData({ ...formData, quantity: e.target.value })}
                            />
                        </div>

                        <div className="form-field">
                            <label className="form-field-label">
                                Price Per Unit (₹) <span className="form-field-req">*</span>
                            </label>
                            <input
                                type="number"
                                className="form-input-text"
                                placeholder="e.g. 1499"
                                min="0"
                                required
                                onChange={(e) => setFormData({ ...formData, price: e.target.value })}
                            />
                        </div>
                    </div>

                    <div className="form-row-2col">
                        <div className="form-field">
                            <label className="form-field-label">
                                Campaign Season (Number) <span className="form-field-req">*</span>
                            </label>
                            <input
                                type="number"
                                className="form-input-text"
                                placeholder="e.g. 1, 2, 3"
                                min="1"
                                step="1"
                                value={formData.season}
                                required
                                onChange={(e) => setFormData({ ...formData, season: e.target.value })}
                            />
                        </div>

                        <div className="form-field">
                            <label className="form-field-label">
                                Initial Product Rating (Out of 5)
                            </label>
                            <input
                                type="number"
                                className="form-input-text"
                                placeholder="e.g. 2.3"
                                min="0"
                                max="5"
                                step="0.1"
                                value={formData.initialRating || ""}
                                onChange={(e) => setFormData({ ...formData, initialRating: e.target.value })}
                            />
                        </div>
                    </div>

                    {/* Platform-Based Platform Fee Breakdown */}
                    <div
                        style={{
                            background: "#f8fafc",
                            border: "1px solid #cbd5e1",
                            borderRadius: "10px",
                            padding: "14px",
                            marginBottom: "14px",
                        }}
                    >
                        <div style={{ fontSize: "13px", fontWeight: "800", color: "#0f172a", marginBottom: "8px" }}>
                            🏷️ {formData.orderPlatform || "Platform"} Fees & Batch Breakdown
                        </div>
                        <div className="form-row-2col" style={{ marginBottom: "8px" }}>
                            <div className="form-field" style={{ marginBottom: 0 }}>
                                <label className="form-field-label">
                                    {formData.orderPlatform || "Platform"} Fee / Unit (₹)
                                </label>
                                <input
                                    type="number"
                                    className="form-input-text"
                                    min="0"
                                    value={formData.platformFeePerUnit ?? getDefaultPlatformFee(formData.orderPlatform)}
                                    onChange={(e) => setFormData({ ...formData, platformFeePerUnit: e.target.value })}
                                />
                            </div>
                            <div className="form-field" style={{ marginBottom: 0 }}>
                                <label className="form-field-label">
                                    Additional / Handling Fee / Unit (₹)
                                </label>
                                <input
                                    type="number"
                                    className="form-input-text"
                                    min="0"
                                    value={formData.additionalFeePerUnit ?? 0}
                                    onChange={(e) => setFormData({ ...formData, additionalFeePerUnit: e.target.value, additionalFee: e.target.value })}
                                />
                            </div>
                        </div>
                        {(() => {
                            const q = Math.max(0, Number(formData.quantity) || 0);
                            const baseU = Math.max(0, Number(formData.price) || 0);
                            const platU = Math.max(0, Number(formData.platformFeePerUnit) || 0);
                            const addU = Math.max(0, Number(formData.additionalFeePerUnit ?? formData.additionalFee) || 0);
                            const inclusiveU = baseU + platU + addU;
                            const sub = Math.round(q * baseU);
                            const platTot = Math.round(q * platU);
                            const addTot = Math.round(q * addU);
                            const grandTot = sub + platTot + addTot;
                            return (
                                <div style={{ fontSize: "12.5px", color: "#334155", display: "flex", gap: "14px", flexWrap: "wrap", paddingTop: "8px", borderTop: "1px dashed #cbd5e1", fontVariantNumeric: "tabular-nums" }}>
                                    <span>Base Subtotal: <b>₹{sub.toLocaleString("en-IN")}</b></span>
                                    <span>Platform Fees: <b>₹{platTot.toLocaleString("en-IN")}</b></span>
                                    <span>Additional Fees ({q} × ₹{addU}): <b>₹{addTot.toLocaleString("en-IN")}</b></span>
                                    <span>Inclusive Price / Product: <b style={{ color: "#2563eb" }}>₹{inclusiveU.toLocaleString("en-IN")}</b></span>
                                    <span>Total Payable: <b style={{ color: "#0f172a" }}>₹{grandTot.toLocaleString("en-IN")}</b></span>
                                </div>
                            );
                        })()}
                    </div>

                    <div className="form-submit-row">
                        <button
                            type="button"
                            className="form-nav-back"
                            onClick={() => navigate("/dashboard-executive")}
                            style={{ margin: 0 }}
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            className="form-btn-submit btn-theme-blue"
                            disabled={loading}
                        >
                            {loading ? "Registering Order..." : "Create Order Batch →"}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}