import { useParams, useNavigate } from "react-router-dom";
import { useState, useEffect } from "react";
import { mediatorRefundSubmit, getOrder } from "../../services/orders";
import { fetchMediatorPlatformIds } from "../../services/mediator/orders";
import { resolveInclusiveUnitPrice } from "../../utils/campaignConfig";
import ProofThumbnail from "../../component/common/ProofThumbnail";
import ProofPreviewModal from "../../component/common/ProofPreviewModal";
import "../../styles/orderForm.css";

const OTHER_LINK_VALUE = "__OTHER__";

export default function RefundSubmission() {
    const { id } = useParams();
    const navigate = useNavigate();

    const [order, setOrder] = useState(null);
    const [formData, setFormData] = useState({});
    const [filePreviews, setFilePreviews] = useState({});
    const [previewModal, setPreviewModal] = useState(null);
    const [loading, setLoading] = useState(true);
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState("");
    const [platformIds, setPlatformIds] = useState([]);
    const [selectedLinkChoice, setSelectedLinkChoice] = useState("");
    const [downloadingImg, setDownloadingImg] = useState(false);

    useEffect(() => {
        fetchOrder();
    }, [id]);

    const fetchOrder = async () => {
        try {
            setLoading(true);
            const [response, pidRes] = await Promise.all([
                getOrder(id),
                fetchMediatorPlatformIds().catch(() => ({ data: { platformIds: [] } })),
            ]);
            const ord = response.data.order;
            setOrder(ord);
            const activeIds = (pidRes?.data?.platformIds || []).filter((p) => p.status === "active");
            setPlatformIds(activeIds);

            const matchedUnit =
                (ord?.orderUnits || []).find((u) => u._id === id) ||
                (ord?.orderUnits || []).find((u) => u.status === "pending_refund") ||
                {};
            const existingUrl = (matchedUnit.liveReviewUrl || matchedUnit.reviewerProfileUrl || "").trim();

            // Auto-select matching saved Buyer ID if present
            const matchedPid = activeIds.find(
                (p) =>
                    (matchedUnit.platformId && p._id?.toString() === matchedUnit.platformId.toString()) ||
                    (existingUrl && p.profileUrl?.trim() === existingUrl)
            );
            if (matchedPid) {
                setSelectedLinkChoice(matchedPid.profileUrl || "");
                setFormData((prev) => ({
                    ...prev,
                    liveReviewUrl: matchedPid.profileUrl || existingUrl,
                }));
            } else if (existingUrl) {
                setSelectedLinkChoice(OTHER_LINK_VALUE);
                setFormData((prev) => ({
                    ...prev,
                    liveReviewUrl: existingUrl,
                }));
            } else if (activeIds.length > 0 && activeIds[0].profileUrl) {
                setSelectedLinkChoice(activeIds[0].profileUrl);
                setFormData((prev) => ({
                    ...prev,
                    liveReviewUrl: activeIds[0].profileUrl,
                }));
            } else {
                setSelectedLinkChoice(OTHER_LINK_VALUE);
            }
        } catch (err) {
            console.error("Failed to load order:", err);
            setError("Failed to retrieve order details.");
        } finally {
            setLoading(false);
        }
    };

    const handleDownloadReferenceImage = async (imageUrl, index = 0) => {
        if (!imageUrl) return;
        try {
            setDownloadingImg(true);
            const response = await fetch(imageUrl, { mode: "cors" });
            const blob = await response.blob();
            const blobUrl = URL.createObjectURL(blob);
            const ext = blob.type.includes("png") ? "png" : "jpg";
            const a = document.createElement("a");
            a.href = blobUrl;
            a.download = `${(order?.productName || "product_review_photo").replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 28)}_${index + 1}.${ext}`;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            URL.revokeObjectURL(blobUrl);
        } catch {
            // Fallback direct open in new tab if CORS blocks blob download
            window.open(imageUrl, "_blank", "noopener,noreferrer");
        } finally {
            setDownloadingImg(false);
        }
    };

    const handleFilePick = (fieldName, file) => {
        if (!file) return;
        setFormData((prev) => ({ ...prev, [fieldName]: file }));
        const previewUrl = URL.createObjectURL(file);
        setFilePreviews((prev) => ({ ...prev, [fieldName]: { file, url: previewUrl } }));
    };

    const handleClearFile = (fieldName) => {
        setFormData((prev) => {
            const copy = { ...prev };
            delete copy[fieldName];
            return copy;
        });
        if (filePreviews[fieldName]?.url) {
            URL.revokeObjectURL(filePreviews[fieldName].url);
        }
        setFilePreviews((prev) => {
            const copy = { ...prev };
            delete copy[fieldName];
            return copy;
        });
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        setError("");

        const currentUnit =
            (order?.orderUnits || []).find((u) => u._id === id) ||
            (order?.orderUnits || []).find((u) => u.status === "pending_refund") ||
            {};

        const existingReview = currentUnit.postDeliveryDetails?.productReviewScreenshot;
        if (!formData.productReviewScreenshot && !existingReview) {
            setError("Please upload a Product Review Proof (Image or PDF).");
            return;
        }

        try {
            setSubmitting(true);
            const data = new FormData();
            Object.keys(formData).forEach((key) => {
                if (formData[key] !== undefined && formData[key] !== null) {
                    data.append(key, formData[key]);
                }
            });

            await mediatorRefundSubmit(id, data);
            alert("Delivery & review proofs submitted successfully! Sent to Executive for verification.");
            navigate("/mediator-refund_pending-orders", { replace: true });
        } catch (err) {
            console.error("Error submitting refund proofs:", err);
            setError(err.response?.data?.message || "Error submitting refund details. Please try again.");
        } finally {
            setSubmitting(false);
        }
    };

    if (loading) {
        return (
            <div className="form-page-container" style={{ textAlign: "center", padding: "60px 0" }}>
                <h2>Loading order details...</h2>
            </div>
        );
    }

    if (!order) {
        return (
            <div className="form-page-container">
                <div className="form-card" style={{ textAlign: "center", padding: "40px" }}>
                    <h2>Order Not Found</h2>
                    <p>The specified order could not be located.</p>
                    <button className="form-nav-back" onClick={() => navigate(-1)}>
                        ← Return to Orders
                    </button>
                </div>
            </div>
        );
    }

    const currentUnit =
        (order.orderUnits || []).find((u) => u._id === id) ||
        (order.orderUnits || []).find((u) => u.status === "pending_refund") ||
        {};

    const previousProofs = {
        productReviewScreenshot: currentUnit.postDeliveryDetails?.productReviewScreenshot,
        invoiceScreenshot: currentUnit.postDeliveryDetails?.invoiceScreenshot,
        sellerFeedbackScreenShot: currentUnit.postDeliveryDetails?.sellerFeedbackScreenShot,
    };

    const renderProofUploadField = (fieldName, label, isRequired, note) => {
        const previousFile = previousProofs[fieldName];
        const newFile = filePreviews[fieldName];

        return (
            <div className="form-field" style={{ background: "#f8fafc", padding: "16px", borderRadius: "10px", border: "1px solid #e2e8f0", marginBottom: "18px" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: "8px" }}>
                    <div>
                        <label className="form-field-label" style={{ marginBottom: "2px" }}>
                            {label} {isRequired && !previousFile && <span className="form-field-req">*</span>}
                        </label>
                        <span style={{ fontSize: "11px", color: "#64748b" }}>
                            {note || "Accepts Image (PNG, JPG, WEBP) or PDF"}
                        </span>
                    </div>
                    {previousFile && !newFile && (
                        <span className="status-badge" style={{ background: "#ecfdf5", color: "#059669", borderColor: "#a7f3d0", fontSize: "11px" }}>
                            ✓ Current File Active
                        </span>
                    )}
                    {newFile && (
                        <span className="status-badge" style={{ background: "#eff6ff", color: "#2563eb", borderColor: "#bfdbfe", fontSize: "11px" }}>
                            ★ New File Selected
                        </span>
                    )}
                </div>

                {/* Display Previously Submitted Proof if present */}
                {previousFile && !newFile && (
                    <div
                        style={{
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "space-between",
                            background: "#ffffff",
                            padding: "10px 14px",
                            borderRadius: "8px",
                            border: "1px solid #cbd5e1",
                            marginBottom: "12px",
                        }}
                    >
                        <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                            <ProofThumbnail
                                url={previousFile}
                                alt={label}
                                size={44}
                                onClick={() => setPreviewModal({ url: previousFile, title: label })}
                            />
                            <div>
                                <div style={{ fontSize: "12.5px", fontWeight: 700, color: "#1e293b" }}>
                                    Previously Submitted Proof
                                </div>
                                <div style={{ fontSize: "11px", color: "#64748b" }}>
                                    Keep this proof, or choose a new file below to replace it.
                                </div>
                            </div>
                        </div>
                        <button
                            type="button"
                            onClick={() => setPreviewModal({ url: previousFile, title: label })}
                            className="table-btn table-btn-outline"
                            style={{ fontSize: "11.5px", padding: "4px 10px" }}
                        >
                            View Proof
                        </button>
                    </div>
                )}

                {/* Display Newly Selected File Preview */}
                {newFile && (
                    <div
                        style={{
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "space-between",
                            background: "#eff6ff",
                            padding: "10px 14px",
                            borderRadius: "8px",
                            border: "1px solid #93c5fd",
                            marginBottom: "12px",
                        }}
                    >
                        <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                            <ProofThumbnail
                                url={newFile.file}
                                alt="New File Preview"
                                size={44}
                                onClick={() => setPreviewModal({ url: newFile.url, title: `New ${label}` })}
                            />
                            <div>
                                <div style={{ fontSize: "12.5px", fontWeight: 700, color: "#1d4ed8" }}>
                                    ✓ New Replacement Attached
                                </div>
                                <div style={{ fontSize: "11px", color: "#64748b", wordBreak: "break-all" }}>
                                    {newFile.file.name}
                                </div>
                            </div>
                        </div>
                        <div style={{ display: "flex", gap: "6px" }}>
                            <button
                                type="button"
                                onClick={() => setPreviewModal({ url: newFile.url, title: `New ${label}` })}
                                className="table-btn table-btn-outline"
                                style={{ fontSize: "11px", padding: "4px 8px" }}
                            >
                                Preview
                            </button>
                            <button
                                type="button"
                                onClick={() => handleClearFile(fieldName)}
                                className="table-btn table-btn-danger"
                                style={{ fontSize: "11px", padding: "4px 8px" }}
                            >
                                Clear
                            </button>
                        </div>
                    </div>
                )}

                {/* File input (Accepts Image & PDF) */}
                <input
                    type="file"
                    id={`file-input-${fieldName}`}
                    accept="image/*,application/pdf"
                    className="form-file-input"
                    required={isRequired && !previousFile && !newFile}
                    onChange={(e) => handleFilePick(fieldName, e.target.files[0])}
                    style={{ background: "#ffffff" }}
                />
            </div>
        );
    };

    return (
        <div className="form-page-container">
            <button
                type="button"
                className="form-nav-back"
                onClick={() => navigate(-1)}
            >
                ← Back
            </button>

            <div className="form-card">
                <div className="form-header">
                    <span className="form-header-badge badge-purple">Verification Submission</span>
                    <h1 className="form-title">Submit Post-Delivery & Review Proofs</h1>
                    <p className="form-subtitle">
                        Upload screenshots of the review, invoice, and seller feedback (Images or PDFs accepted). Your submission will be sent to the Executive team for verification before moving to Completed.
                    </p>
                </div>

                {/* EXECUTIVE REVISION FEEDBACK ALERT */}
                {currentUnit.verificationRejectionReason && (
                    <div className="revision-feedback-callout" style={{ marginBottom: "20px" }}>
                        <div className="callout-header">
                            <span>Executive Requested Revision</span>
                            <span className="callout-badge" style={{ background: "#fee2e2", color: "#991b1b" }}>
                                Action Required
                            </span>
                        </div>
                        <div className="callout-message">
                            "{currentUnit.verificationRejectionReason}"
                        </div>
                        <div className="callout-action-hint">
                            Your previously submitted proofs are shown below. You can view them, replace only the incorrect one(s), or keep what was already verified.
                        </div>
                    </div>
                )}

                {error && (
                    <div style={{ color: "#e11d48", padding: "10px", background: "#fff1f2", borderRadius: "6px", marginBottom: "16px", fontSize: "13px" }}>
                        {error}
                    </div>
                )}

                {/* Order Summary Box */}
                <div className="context-summary-box">
                    <div className="context-summary-title">Order Information</div>
                    <div className="context-grid">
                        <div className="context-item">
                            <span className="context-label">Product: </span>{order.productName}
                        </div>
                        <div className="context-item">
                            <span className="context-label">Brand: </span>{order.brand}
                        </div>
                        <div className="context-item">
                            <span className="context-label">Order ID: </span>{currentUnit.orderId || order.orderId || "Submitted"}
                        </div>
                        <div className="context-item">
                            <span className="context-label">Price: </span>₹{resolveInclusiveUnitPrice(order) || order.price}
                        </div>
                        {currentUnit.orderedScreenshot && (
                            <div className="context-item" style={{ gridColumn: "1 / -1", display: "flex", alignItems: "center", gap: "8px" }}>
                                <span className="context-label">Stage 3 Order Screenshot: </span>
                                <button
                                    type="button"
                                    onClick={() => setPreviewModal({ url: currentUnit.orderedScreenshot, title: "Order Placement Screenshot" })}
                                    className="table-btn table-btn-outline"
                                    style={{ fontSize: "11px", padding: "2px 8px" }}
                                >
                                    View Order Screenshot
                                </button>
                            </div>
                        )}
                    </div>
                </div>

                {/* Brand Reference Product Photo(s) Download Card */}
                {(() => {
                    const refImgs =
                        Array.isArray(currentUnit.reviewReferenceImages) && currentUnit.reviewReferenceImages.length > 0
                            ? currentUnit.reviewReferenceImages
                            : currentUnit.reviewReferenceImage
                            ? [currentUnit.reviewReferenceImage]
                            : [];
                    if (refImgs.length === 0) return null;
                    return (
                        <div style={{ background: "#eff6ff", border: "1px solid #bfdbfe", borderRadius: "10px", padding: "14px 16px", marginBottom: "18px" }}>
                            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "8px", marginBottom: "10px" }}>
                                <div>
                                    <div style={{ fontSize: "13px", fontWeight: 800, color: "#1e40af" }}>
                                        Brand Reference Product Photo ({refImgs.length}) — Download for Amazon Review
                                    </div>
                                    <div style={{ fontSize: "11.5px", color: "#3b82f6" }}>
                                        Download this photo and attach it while submitting your review on Amazon/Flipkart.
                                    </div>
                                </div>
                            </div>
                            <div style={{ display: "flex", gap: "12px", flexWrap: "wrap", alignItems: "center" }}>
                                {refImgs.map((imgUrl, idx) => (
                                    <div key={idx} style={{ background: "#fff", border: "1px solid #cbd5e1", borderRadius: "8px", padding: "8px", display: "flex", alignItems: "center", gap: "10px" }}>
                                        <div onClick={() => setPreviewModal({ url: imgUrl, title: `Brand Reference Product Photo #${idx + 1}` })} style={{ cursor: "pointer" }}>
                                            <ProofThumbnail url={imgUrl} size={56} />
                                        </div>
                                        <div style={{ display: "flex", flexDirection: "column", gap: "5px" }}>
                                            <button
                                                type="button"
                                                disabled={downloadingImg}
                                                onClick={() => handleDownloadReferenceImage(imgUrl, idx)}
                                                style={{
                                                    padding: "6px 11px",
                                                    borderRadius: "6px",
                                                    border: "none",
                                                    background: "#2563eb",
                                                    color: "#fff",
                                                    fontSize: "11.5px",
                                                    fontWeight: 700,
                                                    cursor: "pointer",
                                                }}
                                            >
                                                {downloadingImg ? "Downloading..." : "⬇ Download Photo"}
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => setPreviewModal({ url: imgUrl, title: `Brand Reference Photo #${idx + 1}` })}
                                                style={{
                                                    padding: "3px 8px",
                                                    borderRadius: "5px",
                                                    border: "1px solid #cbd5e1",
                                                    background: "#f8fafc",
                                                    color: "#334155",
                                                    fontSize: "11px",
                                                    fontWeight: 600,
                                                    cursor: "pointer",
                                                }}
                                            >
                                                Preview Fullscreen
                                            </button>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>
                    );
                })()}

                <form onSubmit={handleSubmit} className="form-body">
                    {/* Live Review / Buyer Profile URL Dropdown + Paste Other Link */}
                    <div className="form-field" style={{ background: "#f8fafc", padding: "16px", borderRadius: "10px", border: "1px solid #e2e8f0", marginBottom: "18px" }}>
                        <label className="form-field-label">
                            Buyer Profile / Live Review Link
                        </label>
                        <select
                            className="form-select-dropdown"
                            value={selectedLinkChoice}
                            onChange={(e) => {
                                const val = e.target.value;
                                setSelectedLinkChoice(val);
                                if (val !== OTHER_LINK_VALUE) {
                                    setFormData((prev) => ({ ...prev, liveReviewUrl: val }));
                                } else {
                                    setFormData((prev) => ({ ...prev, liveReviewUrl: "" }));
                                }
                            }}
                            style={{ background: "#ffffff", marginBottom: selectedLinkChoice === OTHER_LINK_VALUE ? "10px" : "0" }}
                        >
                            {platformIds.length === 0 && (
                                <option value={OTHER_LINK_VALUE}>No saved Buyer IDs — Paste Other Link</option>
                            )}
                            {platformIds.map((pid) => (
                                <option key={pid._id} value={pid.profileUrl || ""}>
                                    {pid.platform} • {pid.profileName} {pid.profileUrl ? `(${pid.profileUrl.slice(0, 42)}...)` : ""}
                                </option>
                            ))}
                            <option value={OTHER_LINK_VALUE}>Paste Other Link / Custom Live Review URL</option>
                        </select>

                        {(selectedLinkChoice === OTHER_LINK_VALUE || platformIds.length === 0) && (
                            <input
                                type="url"
                                className="form-input-text"
                                placeholder="https://www.amazon.in/gp/profile/... or paste live review link"
                                value={formData.liveReviewUrl || ""}
                                onChange={(e) => setFormData((prev) => ({ ...prev, liveReviewUrl: e.target.value }))}
                                style={{ background: "#ffffff" }}
                            />
                        )}
                        <span style={{ fontSize: "11px", color: "#64748b", display: "block", marginTop: "6px" }}>
                            Select one of your saved Buyer Platform IDs or pick "Paste Other Link" to enter a custom live review URL.
                        </span>
                    </div>

                    {/* Proof 1: Product Review Proof */}
                    {renderProofUploadField(
                        "productReviewScreenshot",
                        "1. Product Review Proof (Image or PDF)",
                        true,
                        "Required: Screenshot showing the live rating, star count, and review comments."
                    )}

                    {/* Proof 2: Platform Invoice Proof */}
                    {renderProofUploadField(
                        "invoiceScreenshot",
                        "2. Platform Invoice Proof (Image or PDF)",
                        false,
                        "Optional: Invoice downloaded or captured from Amazon/Flipkart."
                    )}

                    {/* Proof 3: Seller Feedback Proof */}
                    {renderProofUploadField(
                        "sellerFeedbackScreenShot",
                        "3. Seller Feedback Proof (Image or PDF)",
                        false,
                        "Optional: Screenshot showing seller storefront feedback submission."
                    )}

                    <div className="form-submit-row">
                        <button
                            type="button"
                            className="form-nav-back"
                            onClick={() => navigate(-1)}
                            style={{ margin: 0 }}
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            className="form-btn-submit btn-theme-purple"
                            disabled={submitting}
                        >
                            {submitting ? "Uploading Proofs..." : "Complete & Finalize Order →"}
                        </button>
                    </div>
                </form>
            </div>

            {/* Proof Preview Modal (Supports Image & PDF) */}
            {previewModal && (
                <ProofPreviewModal
                    url={previewModal.url}
                    title={previewModal.title}
                    onClose={() => setPreviewModal(null)}
                />
            )}
        </div>
    );
}