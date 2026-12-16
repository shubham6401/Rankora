import { useState, useEffect, useMemo } from "react";
import {
    fetchExecutiveAddresses,
    createExecutiveAddress,
    updateExecutiveAddress,
    deleteExecutiveAddress,
    fetchExecutiveAddressOrders,
} from "../../services/executive/order";
import {
    INDIAN_STATES_WITH_REGIONS,
    REGION_OPTIONS,
    REASON_OPTIONS,
    normalizeIndianState,
    deriveRegionFromState,
} from "../../utils/indiaStates";
import "../../styles/theme.css";

export default function ExecutiveAddresses() {
    const [allAddresses, setAllAddresses] = useState([]);
    const [loading, setLoading] = useState(true);
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState("");
    const [success, setSuccess] = useState("");

    // Instant client-side filters
    const [searchQuery, setSearchQuery] = useState("");
    const [filterState, setFilterState] = useState("all");
    const [filterRegion, setFilterRegion] = useState("all");
    const [filterReason, setFilterReason] = useState("all");

    // Edit Mode
    const [editingId, setEditingId] = useState(null);

    // Shipped Orders Modal per Address
    const [trackingModal, setTrackingModal] = useState({
        isOpen: false,
        loading: false,
        address: null,
        shippedUnits: [],
    });

    // Form fields
    const [label, setLabel] = useState("");
    const [recipientName, setRecipientName] = useState("");
    const [phoneNumber, setPhoneNumber] = useState("");
    const [addressLine1, setAddressLine1] = useState("");
    const [addressLine2, setAddressLine2] = useState("");
    const [city, setCity] = useState("");
    const [state, setState] = useState("");
    const [region, setRegion] = useState("North");
    const [reason, setReason] = useState("Warehouse");
    const [pincode, setPincode] = useState("");

    useEffect(() => {
        loadAddresses();
    }, []);

    const loadAddresses = async () => {
        try {
            setLoading(true);
            setError("");
            const res = await fetchExecutiveAddresses();
            if (res.data.success) {
                const normalized = (res.data.addresses || []).map((addr) => {
                    const normState = normalizeIndianState(addr.state);
                    const autoReg = deriveRegionFromState(normState);
                    const rawReg = (addr.region || "").trim();
                    const normReg =
                        rawReg && !(rawReg.toLowerCase() === "other" && autoReg !== "Other")
                            ? rawReg
                            : autoReg;
                    const normReason = (addr.reason || "").trim() || "Warehouse";
                    return {
                        ...addr,
                        state: normState,
                        region: normReg,
                        reason: normReason,
                    };
                });
                setAllAddresses(normalized);
            }
        } catch (err) {
            console.error("Error loading addresses:", err);
            setError("Failed to load saved delivery addresses");
        } finally {
            setLoading(false);
        }
    };

    // Unique deduplicated filter options from normalized addresses
    const { availableStates, availableRegions, availableReasons } = useMemo(() => {
        const stateCounts = new Map();
        const regionCounts = new Map();
        const reasonCounts = new Map();

        allAddresses.forEach((a) => {
            if (a.state) stateCounts.set(a.state, (stateCounts.get(a.state) || 0) + 1);
            if (a.region) regionCounts.set(a.region, (regionCounts.get(a.region) || 0) + 1);
            if (a.reason) reasonCounts.set(a.reason, (reasonCounts.get(a.reason) || 0) + 1);
        });

        return {
            availableStates: Array.from(stateCounts.entries()).sort((a, b) => a[0].localeCompare(b[0])),
            availableRegions: Array.from(regionCounts.entries()).sort((a, b) => a[0].localeCompare(b[0])),
            availableReasons: Array.from(reasonCounts.entries()).sort((a, b) => a[0].localeCompare(b[0])),
        };
    }, [allAddresses]);

    // Instant zero-latency filtering across all 4 criteria
    const filteredAddresses = useMemo(() => {
        return allAddresses.filter((a) => {
            if (filterState !== "all") {
                if ((a.state || "").toLowerCase().trim() !== filterState.toLowerCase().trim()) return false;
            }
            if (filterRegion !== "all") {
                if ((a.region || "").toLowerCase().trim() !== filterRegion.toLowerCase().trim()) return false;
            }
            if (filterReason !== "all") {
                if ((a.reason || "").toLowerCase().trim() !== filterReason.toLowerCase().trim()) return false;
            }
            if (searchQuery.trim()) {
                const q = searchQuery.toLowerCase().trim();
                const matches =
                    (a.label || "").toLowerCase().includes(q) ||
                    (a.recipientName || "").toLowerCase().includes(q) ||
                    (a.city || "").toLowerCase().includes(q) ||
                    (a.state || "").toLowerCase().includes(q) ||
                    (a.region || "").toLowerCase().includes(q) ||
                    (a.reason || "").toLowerCase().includes(q) ||
                    (a.pincode || "").toLowerCase().includes(q) ||
                    (a.phoneNumber || "").toLowerCase().includes(q) ||
                    (a.addressLine1 || "").toLowerCase().includes(q);
                if (!matches) return false;
            }
            return true;
        });
    }, [allAddresses, filterState, filterRegion, filterReason, searchQuery]);

    const handleStateChange = (val) => {
        setState(val);
        if (val.trim()) {
            setRegion(deriveRegionFromState(val));
        }
    };

    const handleStateBlur = () => {
        if (state.trim()) {
            const canonical = normalizeIndianState(state);
            setState(canonical);
            setRegion(deriveRegionFromState(canonical));
        }
    };

    const resetForm = () => {
        setEditingId(null);
        setLabel("");
        setRecipientName("");
        setPhoneNumber("");
        setAddressLine1("");
        setAddressLine2("");
        setCity("");
        setState("");
        setRegion("North");
        setReason("Warehouse");
        setPincode("");
    };

    const handleEditClick = (addr) => {
        setEditingId(addr._id);
        setLabel(addr.label || "");
        setRecipientName(addr.recipientName || "");
        setPhoneNumber(addr.phoneNumber || "");
        setAddressLine1(addr.addressLine1 || "");
        setAddressLine2(addr.addressLine2 || "");
        setCity(addr.city || "");
        const canonical = normalizeIndianState(addr.state || "");
        setState(canonical);
        setRegion(addr.region || deriveRegionFromState(canonical));
        setReason(addr.reason || "Warehouse");
        setPincode(addr.pincode || "");
        setError("");
        setSuccess("");
        window.scrollTo({ top: 0, behavior: "smooth" });
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        setError("");
        setSuccess("");

        if (!label.trim() || !recipientName.trim() || !phoneNumber.trim() || !addressLine1.trim() || !city.trim() || !state.trim() || !pincode.trim()) {
            setError("Please fill out all required fields marked with *");
            return;
        }

        const canonicalState = normalizeIndianState(state);
        const autoReg = deriveRegionFromState(canonicalState);
        const finalRegion =
            region.trim() && !(region.trim().toLowerCase() === "other" && autoReg !== "Other")
                ? region.trim()
                : autoReg;

        const payload = {
            label: label.trim(),
            recipientName: recipientName.trim(),
            phoneNumber: phoneNumber.trim(),
            addressLine1: addressLine1.trim(),
            addressLine2: addressLine2.trim(),
            city: city.trim(),
            state: canonicalState,
            region: finalRegion,
            reason: reason.trim() || "Warehouse",
            pincode: pincode.trim(),
        };

        try {
            setSubmitting(true);
            if (editingId) {
                const res = await updateExecutiveAddress(editingId, payload);
                if (res.data.success) {
                    setSuccess(`Address "${payload.label}" updated (${canonicalState} • ${finalRegion})!`);
                    resetForm();
                    await loadAddresses();
                }
            } else {
                const res = await createExecutiveAddress(payload);
                if (res.data.success) {
                    setSuccess(`Address "${payload.label}" saved (${canonicalState} • ${finalRegion})!`);
                    resetForm();
                    await loadAddresses();
                }
            }
        } catch (err) {
            console.error("Error saving address:", err);
            setError(err.response?.data?.message || "Failed to save address");
        } finally {
            setSubmitting(false);
        }
    };

    const handleDelete = async (id) => {
        if (!window.confirm("Are you sure you want to delete this saved address?")) return;
        try {
            const res = await deleteExecutiveAddress(id);
            if (res.data.success) {
                setAllAddresses((prev) => prev.filter((a) => a._id !== id));
                if (editingId === id) resetForm();
            }
        } catch (err) {
            console.error("Error deleting address:", err);
            alert("Failed to delete address");
        }
    };

    const handleViewShippedOrders = async (addr) => {
        setTrackingModal({
            isOpen: true,
            loading: true,
            address: addr,
            shippedUnits: [],
        });
        try {
            const res = await fetchExecutiveAddressOrders(addr._id);
            if (res.data?.success) {
                setTrackingModal({
                    isOpen: true,
                    loading: false,
                    address: res.data.address || addr,
                    shippedUnits: res.data.shippedUnits || [],
                });
            }
        } catch (err) {
            console.error("Failed to fetch address orders:", err);
            setTrackingModal((p) => ({ ...p, loading: false }));
        }
    };

    const totalShippedAcrossFiltered = filteredAddresses.reduce((sum, a) => sum + (a.shippingStats?.shippedCount || 0), 0);
    const totalAssignedAcrossFiltered = filteredAddresses.reduce((sum, a) => sum + (a.shippingStats?.totalAssigned || 0), 0);
    const isFiltered = filterState !== "all" || filterRegion !== "all" || filterReason !== "all" || searchQuery.trim() !== "";
    const detectedStatePreview = state.trim() ? normalizeIndianState(state) : "";

    return (
        <div style={{ padding: "24px 28px 60px", maxWidth: "1360px", margin: "0 auto", boxSizing: "border-box" }}>
            {/* Datalist of Official Indian States & UTs */}
            <datalist id="indian-states-datalist">
                {INDIAN_STATES_WITH_REGIONS.map((item) => (
                    <option key={item.state} value={item.state} />
                ))}
            </datalist>

            {/* Header Hero Card */}
            <div className="saas-card" style={{ padding: "24px 28px", marginBottom: "24px", position: "relative", overflow: "hidden" }}>
                <div style={{ position: "absolute", top: 0, left: 0, right: 0, height: "4px", background: "linear-gradient(90deg, #2563eb, #38bdf8)" }} />

                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "16px" }}>
                    <div>
                        <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "6px" }}>
                            <span className="saas-badge" style={{ background: "#eff6ff", color: "#2563eb", border: "1px solid #bfdbfe" }}>
                                📍 Logistics &amp; Location Tracking
                            </span>
                            <span style={{ fontSize: "12px", color: "var(--slate-500)", fontWeight: "500" }}>
                                Filter by State, Region, Reason &amp; Track Shipped Volume
                            </span>
                        </div>
                        <h1 style={{ fontSize: "26px", fontWeight: "800", color: "var(--slate-900)", margin: 0 }}>
                            Executive Delivery Address Book
                        </h1>
                        <p style={{ color: "var(--slate-500)", fontSize: "13.5px", marginTop: "4px", marginBottom: 0 }}>
                            Manage regional hubs, auto-detect states &amp; regions cleanly, and track exact order volume shipped to every location.
                        </p>
                    </div>

                    <div style={{ display: "flex", gap: "10px", flexWrap: "wrap" }}>
                        <span className="saas-badge" style={{ background: "#f8fafc", color: "var(--slate-700)", border: "1px solid var(--slate-300)", padding: "6px 14px", fontSize: "13px" }}>
                            📍 Locations: <b>{filteredAddresses.length}</b>{isFiltered ? ` / ${allAddresses.length}` : ""}
                        </span>
                        <span className="saas-badge" style={{ background: "#ecfdf5", color: "#059669", border: "1px solid #a7f3d0", padding: "6px 14px", fontSize: "13px" }}>
                            🚚 Shipped: <b>{totalShippedAcrossFiltered} Units</b>
                        </span>
                        <span className="saas-badge" style={{ background: "#eff6ff", color: "#1d4ed8", border: "1px solid #bfdbfe", padding: "6px 14px", fontSize: "13px" }}>
                            📦 Assigned: <b>{totalAssignedAcrossFiltered} Units</b>
                        </span>
                    </div>
                </div>
            </div>

            {error && (
                <div style={{ padding: "12px 16px", backgroundColor: "#fef2f2", border: "1px solid #fecaca", borderRadius: "10px", color: "#dc2626", fontSize: "13.5px", marginBottom: "20px", display: "flex", alignItems: "center", gap: "8px" }}>
                    <span>⚠️</span>
                    <span>{error}</span>
                </div>
            )}

            {success && (
                <div style={{ padding: "12px 16px", backgroundColor: "#ecfdf5", border: "1px solid #a7f3d0", borderRadius: "10px", color: "#059669", fontSize: "13.5px", marginBottom: "20px", display: "flex", alignItems: "center", gap: "8px" }}>
                    <span>✓</span>
                    <span>{success}</span>
                </div>
            )}

            {/* FILTER BAR: Search + State + Region + Reason */}
            <div className="saas-card" style={{ padding: "16px 20px", marginBottom: "24px", display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: "12px", alignItems: "end" }}>
                <div>
                    <label style={{ display: "block", fontSize: "11px", fontWeight: 700, color: "var(--slate-600)", marginBottom: "4px", textTransform: "uppercase" }}>
                        🔍 Search Location
                    </label>
                    <input
                        type="text"
                        placeholder="Label, city, pin, phone..."
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        className="saas-input"
                    />
                </div>

                <div>
                    <label style={{ display: "block", fontSize: "11px", fontWeight: 700, color: "var(--slate-600)", marginBottom: "4px", textTransform: "uppercase" }}>
                        🗺️ Filter by State
                    </label>
                    <select value={filterState} onChange={(e) => setFilterState(e.target.value)} className="saas-select">
                        <option value="all">All States ({availableStates.length})</option>
                        {availableStates.map(([st, count]) => (
                            <option key={st} value={st}>{st} ({count})</option>
                        ))}
                    </select>
                </div>

                <div>
                    <label style={{ display: "block", fontSize: "11px", fontWeight: 700, color: "var(--slate-600)", marginBottom: "4px", textTransform: "uppercase" }}>
                        🧭 Filter by Region
                    </label>
                    <select value={filterRegion} onChange={(e) => setFilterRegion(e.target.value)} className="saas-select">
                        <option value="all">All Regions ({availableRegions.length})</option>
                        {availableRegions.map(([rg, count]) => (
                            <option key={rg} value={rg}>{rg} ({count})</option>
                        ))}
                    </select>
                </div>

                <div>
                    <label style={{ display: "block", fontSize: "11px", fontWeight: 700, color: "var(--slate-600)", marginBottom: "4px", textTransform: "uppercase" }}>
                        🏷️ Filter by Reason / Type
                    </label>
                    <select value={filterReason} onChange={(e) => setFilterReason(e.target.value)} className="saas-select">
                        <option value="all">All Reasons ({availableReasons.length})</option>
                        {availableReasons.map(([rs, count]) => (
                            <option key={rs} value={rs}>{rs} ({count})</option>
                        ))}
                    </select>
                </div>

                {isFiltered && (
                    <div>
                        <button
                            type="button"
                            onClick={() => {
                                setSearchQuery("");
                                setFilterState("all");
                                setFilterRegion("all");
                                setFilterReason("all");
                            }}
                            className="saas-btn saas-btn-outline"
                            style={{ width: "100%", padding: "9px" }}
                        >
                            ✕ Reset Filters
                        </button>
                    </div>
                )}
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "minmax(320px, 430px) 1fr", gap: "24px", alignItems: "start" }}>
                {/* Form to Add / Edit Address */}
                <div className="saas-card" style={{ padding: "22px", border: editingId ? "2px solid #2563eb" : undefined }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "16px" }}>
                        <h2 style={{ fontSize: "16px", fontWeight: "800", color: "var(--slate-900)", margin: 0, display: "flex", alignItems: "center", gap: "8px" }}>
                            <span>{editingId ? "✏️" : "➕"}</span>
                            <span>{editingId ? "Edit Delivery Address" : "Add New Delivery Address"}</span>
                        </h2>
                        {editingId && (
                            <button
                                type="button"
                                onClick={resetForm}
                                style={{ background: "#f1f5f9", border: "1px solid #cbd5e1", borderRadius: "6px", fontSize: "11.5px", fontWeight: 700, padding: "4px 8px", cursor: "pointer" }}
                            >
                                Cancel Edit
                            </button>
                        )}
                    </div>

                    <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: "13px" }}>
                        <div>
                            <label style={{ display: "block", fontSize: "11.5px", fontWeight: "700", color: "var(--slate-700)", marginBottom: "4px", textTransform: "uppercase" }}>
                                Address Label / Nickname *
                            </label>
                            <input
                                type="text"
                                placeholder="e.g. Delhi Warehouse Hub #1"
                                value={label}
                                onChange={(e) => setLabel(e.target.value)}
                                required
                                className="saas-input"
                            />
                        </div>

                        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px" }}>
                            <div>
                                <label style={{ display: "block", fontSize: "11.5px", fontWeight: "700", color: "var(--slate-700)", marginBottom: "4px", textTransform: "uppercase" }}>
                                    Recipient Name *
                                </label>
                                <input
                                    type="text"
                                    placeholder="Full Name"
                                    value={recipientName}
                                    onChange={(e) => setRecipientName(e.target.value)}
                                    required
                                    className="saas-input"
                                />
                            </div>
                            <div>
                                <label style={{ display: "block", fontSize: "11.5px", fontWeight: "700", color: "var(--slate-700)", marginBottom: "4px", textTransform: "uppercase" }}>
                                    Phone Number *
                                </label>
                                <input
                                    type="text"
                                    placeholder="10-digit number"
                                    value={phoneNumber}
                                    onChange={(e) => setPhoneNumber(e.target.value)}
                                    required
                                    className="saas-input"
                                />
                            </div>
                        </div>

                        <div>
                            <label style={{ display: "block", fontSize: "11.5px", fontWeight: "700", color: "var(--slate-700)", marginBottom: "4px", textTransform: "uppercase" }}>
                                Address Line 1 (Flat, House no., Building) *
                            </label>
                            <input
                                type="text"
                                placeholder="e.g. Flat 402, Lotus Towers"
                                value={addressLine1}
                                onChange={(e) => setAddressLine1(e.target.value)}
                                required
                                className="saas-input"
                            />
                        </div>

                        <div>
                            <label style={{ display: "block", fontSize: "11.5px", fontWeight: "700", color: "var(--slate-700)", marginBottom: "4px", textTransform: "uppercase" }}>
                                Address Line 2 (Area, Street, Landmark)
                            </label>
                            <input
                                type="text"
                                placeholder="e.g. Sector 62, Near Metro Station"
                                value={addressLine2}
                                onChange={(e) => setAddressLine2(e.target.value)}
                                className="saas-input"
                            />
                        </div>

                        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: "10px" }}>
                            <div>
                                <label style={{ display: "block", fontSize: "11.5px", fontWeight: "700", color: "var(--slate-700)", marginBottom: "4px", textTransform: "uppercase" }}>
                                    City *
                                </label>
                                <input
                                    type="text"
                                    placeholder="City"
                                    value={city}
                                    onChange={(e) => setCity(e.target.value)}
                                    required
                                    className="saas-input"
                                />
                            </div>
                            <div>
                                <label style={{ display: "block", fontSize: "11.5px", fontWeight: "700", color: "var(--slate-700)", marginBottom: "4px", textTransform: "uppercase" }}>
                                    State *
                                </label>
                                <input
                                    type="text"
                                    list="indian-states-datalist"
                                    placeholder="Select or type State"
                                    value={state}
                                    onChange={(e) => handleStateChange(e.target.value)}
                                    onBlur={handleStateBlur}
                                    required
                                    className="saas-input"
                                />
                            </div>
                            <div>
                                <label style={{ display: "block", fontSize: "11.5px", fontWeight: "700", color: "var(--slate-700)", marginBottom: "4px", textTransform: "uppercase" }}>
                                    PIN *
                                </label>
                                <input
                                    type="text"
                                    placeholder="6 digits"
                                    value={pincode}
                                    onChange={(e) => setPincode(e.target.value)}
                                    required
                                    className="saas-input"
                                />
                            </div>
                        </div>

                        {detectedStatePreview && (
                            <div style={{ fontSize: "11.5px", color: "#0369a1", background: "#f0f9ff", padding: "6px 10px", borderRadius: "6px", border: "1px solid #bae6fd", fontWeight: 600 }}>
                                ✨ Auto-Detected: <b>{detectedStatePreview}</b> • Region: <b>{deriveRegionFromState(detectedStatePreview)}</b>
                            </div>
                        )}

                        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px" }}>
                            <div>
                                <label style={{ display: "block", fontSize: "11.5px", fontWeight: "700", color: "var(--slate-700)", marginBottom: "4px", textTransform: "uppercase" }}>
                                    Region (Auto / Select)
                                </label>
                                <select value={region} onChange={(e) => setRegion(e.target.value)} className="saas-select">
                                    {REGION_OPTIONS.map((r) => (
                                        <option key={r} value={r}>{r}</option>
                                    ))}
                                </select>
                            </div>
                            <div>
                                <label style={{ display: "block", fontSize: "11.5px", fontWeight: "700", color: "var(--slate-700)", marginBottom: "4px", textTransform: "uppercase" }}>
                                    Purpose / Reason
                                </label>
                                <select value={reason} onChange={(e) => setReason(e.target.value)} className="saas-select">
                                    {REASON_OPTIONS.map((rs) => (
                                        <option key={rs} value={rs}>{rs}</option>
                                    ))}
                                </select>
                            </div>
                        </div>

                        <button
                            type="submit"
                            disabled={submitting}
                            className="saas-btn saas-btn-primary"
                            style={{ width: "100%", marginTop: "6px", padding: "11px" }}
                        >
                            {submitting ? "Saving..." : editingId ? "✓ Update Address" : "💾 Save Address to Book"}
                        </button>
                    </form>
                </div>

                {/* Saved Addresses List */}
                <div className="saas-card" style={{ padding: "22px" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "16px" }}>
                        <h2 style={{ fontSize: "16px", fontWeight: "800", color: "var(--slate-900)", margin: 0 }}>
                            Saved Delivery Locations ({filteredAddresses.length})
                        </h2>
                    </div>

                    {loading ? (
                        <div style={{ textAlign: "center", padding: "40px 10px", color: "var(--slate-500)", fontSize: "13px" }}>
                            Loading saved addresses &amp; shipment stats...
                        </div>
                    ) : filteredAddresses.length === 0 ? (
                        <div style={{ textAlign: "center", padding: "50px 20px" }}>
                            <div style={{ fontSize: "32px", marginBottom: "10px" }}>📍</div>
                            <div style={{ fontSize: "15px", fontWeight: "700", color: "var(--slate-700)" }}>No Matching Addresses</div>
                            <div style={{ fontSize: "13px", color: "var(--slate-500)", marginTop: "4px" }}>
                                {isFiltered ? "Try clearing or changing your filters." : "Add shipping destinations on the left to assign & track orders by location."}
                            </div>
                        </div>
                    ) : (
                        <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
                            {filteredAddresses.map((addr) => {
                                const stats = addr.shippingStats || { totalAssigned: 0, shippedCount: 0, inProgressCount: 0, completedCount: 0 };
                                return (
                                    <div
                                        key={addr._id}
                                        style={{
                                            border: editingId === addr._id ? "2px solid #2563eb" : "1px solid var(--slate-200)",
                                            borderRadius: "12px",
                                            padding: "16px",
                                            background: "var(--slate-50)",
                                        }}
                                    >
                                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: "8px", gap: "8px" }}>
                                            <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                                                <span style={{ fontSize: "16px" }}>🏷️</span>
                                                <h3 style={{ margin: 0, fontSize: "15px", fontWeight: "800", color: "var(--slate-900)" }}>
                                                    {addr.label}
                                                </h3>
                                                <span className="saas-badge" style={{ background: "#eff6ff", color: "#1d4ed8", border: "1px solid #bfdbfe", fontSize: "11px" }}>
                                                    🧭 {addr.region || "Other"}
                                                </span>
                                                <span className="saas-badge" style={{ background: "#fef3c7", color: "#92400e", border: "1px solid #fde68a", fontSize: "11px" }}>
                                                    🏷️ {addr.reason || "Warehouse"}
                                                </span>
                                            </div>
                                            <div style={{ display: "flex", gap: "6px" }}>
                                                <button
                                                    type="button"
                                                    onClick={() => handleEditClick(addr)}
                                                    style={{ background: "#eff6ff", border: "1px solid #bfdbfe", color: "#1d4ed8", cursor: "pointer", fontSize: "12px", fontWeight: "700", padding: "4px 10px", borderRadius: "6px" }}
                                                    title="Edit Address"
                                                >
                                                    ✏️ Edit
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => handleDelete(addr._id)}
                                                    style={{ background: "none", border: "none", color: "#dc2626", cursor: "pointer", fontSize: "12px", fontWeight: "600", padding: "4px 8px" }}
                                                    title="Delete Address"
                                                >
                                                    🗑️ Remove
                                                </button>
                                            </div>
                                        </div>

                                        <div style={{ fontSize: "13.5px", color: "var(--slate-800)", marginBottom: "4px" }}>
                                            <b>Recipient:</b> {addr.recipientName} • <b>Phone:</b> {addr.phoneNumber}
                                        </div>

                                        <div style={{ fontSize: "13px", color: "var(--slate-600)", lineHeight: "1.4", marginBottom: "12px" }}>
                                            {addr.addressLine1}
                                            {addr.addressLine2 && `, ${addr.addressLine2}`}
                                            <br />
                                            {addr.city}, <b>{addr.state}</b> - <b>{addr.pincode}</b>
                                        </div>

                                        {/* Shipping Metrics Strip */}
                                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "8px", paddingTop: "10px", borderTop: "1px solid #e2e8f0" }}>
                                            <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", fontSize: "11.5px", fontWeight: 700 }}>
                                                <span style={{ background: "#ffffff", border: "1px solid #cbd5e1", padding: "3px 8px", borderRadius: "6px", color: "#334155" }}>
                                                    📦 Assigned: {stats.totalAssigned}
                                                </span>
                                                <span style={{ background: "#ecfdf5", border: "1px solid #a7f3d0", padding: "3px 8px", borderRadius: "6px", color: "#047857" }}>
                                                    🚚 Shipped/Placed: {stats.shippedCount}
                                                </span>
                                                <span style={{ background: "#fffbeb", border: "1px solid #fde68a", padding: "3px 8px", borderRadius: "6px", color: "#b45309" }}>
                                                    ⏳ Active: {stats.inProgressCount}
                                                </span>
                                                <span style={{ background: "#f0fdf4", border: "1px solid #86efac", padding: "3px 8px", borderRadius: "6px", color: "#15803d" }}>
                                                    ✅ Completed: {stats.completedCount}
                                                </span>
                                            </div>

                                            <button
                                                type="button"
                                                onClick={() => handleViewShippedOrders(addr)}
                                                style={{
                                                    padding: "6px 12px",
                                                    background: "#0f172a",
                                                    color: "#ffffff",
                                                    border: "none",
                                                    borderRadius: "7px",
                                                    fontSize: "12px",
                                                    fontWeight: 700,
                                                    cursor: "pointer",
                                                }}
                                            >
                                                🚚 Track Shipped Orders ({stats.totalAssigned}) →
                                            </button>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </div>
            </div>

            {/* Shipped Orders Location Modal */}
            {trackingModal.isOpen && (
                <div className="image-modal-overlay" onClick={() => setTrackingModal((p) => ({ ...p, isOpen: false }))}>
                    <div
                        className="image-modal-content"
                        onClick={(e) => e.stopPropagation()}
                        style={{ maxWidth: "880px", width: "95vw", maxHeight: "86vh", overflowY: "auto", padding: "24px", borderRadius: "14px", background: "#fff" }}
                    >
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: "14px", borderBottom: "1px solid #e2e8f0", paddingBottom: "12px" }}>
                            <div>
                                <h3 style={{ margin: 0, fontSize: "18px", fontWeight: 800, color: "#0f172a" }}>
                                    🚚 Orders Shipped to: {trackingModal.address?.label}
                                </h3>
                                <p style={{ margin: "4px 0 0", fontSize: "12.5px", color: "#64748b" }}>
                                    {trackingModal.address?.city}, {trackingModal.address?.state} ({trackingModal.address?.region}) • {trackingModal.address?.reason}
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={() => setTrackingModal((p) => ({ ...p, isOpen: false }))}
                                className="table-btn table-btn-outline"
                            >
                                ✕ Close
                            </button>
                        </div>

                        {trackingModal.loading ? (
                            <div style={{ textAlign: "center", padding: "40px", color: "#64748b" }}>Loading shipped units...</div>
                        ) : trackingModal.shippedUnits.length === 0 ? (
                            <div style={{ textAlign: "center", padding: "40px", color: "#64748b" }}>
                                No orders have been assigned or shipped to this location yet.
                            </div>
                        ) : (
                            <div style={{ overflowX: "auto" }}>
                                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "12.5px" }}>
                                    <thead>
                                        <tr style={{ borderBottom: "2px solid #e2e8f0", textAlign: "left", background: "#f8fafc" }}>
                                            <th style={{ padding: "8px 10px" }}>Order ID</th>
                                            <th style={{ padding: "8px 10px" }}>Product &amp; Brand</th>
                                            <th style={{ padding: "8px 10px" }}>Mediator / Reviewer</th>
                                            <th style={{ padding: "8px 10px" }}>Price</th>
                                            <th style={{ padding: "8px 10px" }}>Status</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {trackingModal.shippedUnits.map((item) => (
                                            <tr key={item.unitId} style={{ borderBottom: "1px solid #f1f5f9" }}>
                                                <td style={{ padding: "8px 10px", fontWeight: 700 }}>{item.marketplaceOrderId}</td>
                                                <td style={{ padding: "8px 10px" }}>
                                                    <div style={{ fontWeight: 700 }}>{item.productName}</div>
                                                    <div style={{ fontSize: "11px", color: "#64748b" }}>{item.brand} • {item.platform}</div>
                                                </td>
                                                <td style={{ padding: "8px 10px" }}>
                                                    <div>{item.mediatorName} ({item.mediatorCode})</div>
                                                    <div style={{ fontSize: "11px", color: "#64748b" }}>Reviewer: {item.reviewerName}</div>
                                                </td>
                                                <td style={{ padding: "8px 10px", fontWeight: 700, color: "#059669" }}>₹{item.price}</td>
                                                <td style={{ padding: "8px 10px" }}>
                                                    <span style={{ background: "#f1f5f9", padding: "3px 8px", borderRadius: "6px", fontWeight: 700, fontSize: "11px", textTransform: "uppercase" }}>
                                                        {(item.status || "").replace(/_/g, " ")}
                                                    </span>
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </div>
                </div>
            )}
        </div>
    );
}
