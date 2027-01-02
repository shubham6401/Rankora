const baseProps = (size = 16, className = "", style = {}) => ({
    width: size,
    height: size,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.75,
    strokeLinecap: "round",
    strokeLinejoin: "round",
    className,
    style: { flexShrink: 0, display: "inline-block", verticalAlign: "middle", ...style },
    "aria-hidden": "true",
});

export function DashboardIcon({ size = 16, className = "", style }) {
    return (
        <svg {...baseProps(size, className, style)}>
            <rect width="7" height="9" x="3" y="3" rx="1.5" />
            <rect width="7" height="5" x="14" y="3" rx="1.5" />
            <rect width="7" height="9" x="14" y="12" rx="1.5" />
            <rect width="7" height="5" x="3" y="16" rx="1.5" />
        </svg>
    );
}

export function AnalyticsIcon({ size = 16, className = "", style }) {
    return (
        <svg {...baseProps(size, className, style)}>
            <path d="M3 3v18h18" />
            <path d="m19 9-5 5-4-4-3 3" />
        </svg>
    );
}

export function ShieldCheckIcon({ size = 16, className = "", style }) {
    return (
        <svg {...baseProps(size, className, style)}>
            <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10" />
            <path d="m9 12 2 2 4-4" />
        </svg>
    );
}

export function BuildingIcon({ size = 16, className = "", style }) {
    return (
        <svg {...baseProps(size, className, style)}>
            <path d="M6 22V4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v18Z" />
            <path d="M6 12H4a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h2" />
            <path d="M18 9h2a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-2" />
            <path d="M10 6h4" />
            <path d="M10 10h4" />
            <path d="M10 14h4" />
            <path d="M10 18h4" />
        </svg>
    );
}

export function MapPinIcon({ size = 16, className = "", style }) {
    return (
        <svg {...baseProps(size, className, style)}>
            <path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z" />
            <circle cx="12" cy="10" r="3" />
        </svg>
    );
}

export function PackageIcon({ size = 16, className = "", style }) {
    return (
        <svg {...baseProps(size, className, style)}>
            <path d="m7.5 4.27 9 5.15" />
            <path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z" />
            <path d="m3.3 7 8.7 5 8.7-5" />
            <path d="M12 22V12" />
        </svg>
    );
}

export function CreditCardIcon({ size = 16, className = "", style }) {
    return (
        <svg {...baseProps(size, className, style)}>
            <rect width="20" height="14" x="2" y="5" rx="2" />
            <line x1="2" x2="22" y1="10" y2="10" />
        </svg>
    );
}

export function SendIcon({ size = 16, className = "", style }) {
    return (
        <svg {...baseProps(size, className, style)}>
            <path d="m22 2-7 20-4-9-9-4Z" />
            <path d="M22 2 11 13" />
        </svg>
    );
}

export function ClockIcon({ size = 16, className = "", style }) {
    return (
        <svg {...baseProps(size, className, style)}>
            <circle cx="12" cy="12" r="10" />
            <polyline points="12 6 12 12 16 14" />
        </svg>
    );
}

export function RefreshIcon({ size = 16, className = "", style }) {
    return (
        <svg {...baseProps(size, className, style)}>
            <path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8" />
            <path d="M21 3v5h-5" />
            <path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16" />
            <path d="M8 16H3v5" />
        </svg>
    );
}

export function SearchIcon({ size = 16, className = "", style }) {
    return (
        <svg {...baseProps(size, className, style)}>
            <circle cx="11" cy="11" r="8" />
            <path d="m21 21-4.3-4.3" />
        </svg>
    );
}

export function StarIcon({ size = 16, className = "", style }) {
    return (
        <svg {...baseProps(size, className, style)}>
            <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
        </svg>
    );
}

export function CheckCircleIcon({ size = 16, className = "", style }) {
    return (
        <svg {...baseProps(size, className, style)}>
            <circle cx="12" cy="12" r="10" />
            <path d="m9 12 2 2 4-4" />
        </svg>
    );
}

export function WalletIcon({ size = 16, className = "", style }) {
    return (
        <svg {...baseProps(size, className, style)}>
            <path d="M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1" />
            <path d="M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4" />
        </svg>
    );
}

export function ScaleIcon({ size = 16, className = "", style }) {
    return (
        <svg {...baseProps(size, className, style)}>
            <path d="m16 16 3-8 3 8c-.87.65-1.92 1-3 1s-2.13-.35-3-1Z" />
            <path d="m2 16 3-8 3 8c-.87.65-1.92 1-3 1s-2.13-.35-3-1Z" />
            <path d="M7 21h10" />
            <path d="M12 3v18" />
            <path d="M3 7h2c2 0 5-1 7-2 2 1 5 2 7 2h2" />
        </svg>
    );
}

export function PlusIcon({ size = 16, className = "", style }) {
    return (
        <svg {...baseProps(size, className, style)}>
            <path d="M5 12h14" />
            <path d="M12 5v14" />
        </svg>
    );
}

export function UsersIcon({ size = 16, className = "", style }) {
    return (
        <svg {...baseProps(size, className, style)}>
            <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
            <circle cx="9" cy="7" r="4" />
            <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
            <path d="M16 3.13a4 4 0 0 1 0 7.75" />
        </svg>
    );
}

export function UserPlusIcon({ size = 16, className = "", style }) {
    return (
        <svg {...baseProps(size, className, style)}>
            <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
            <circle cx="9" cy="7" r="4" />
            <line x1="19" x2="19" y1="8" y2="14" />
            <line x1="22" x2="16" y1="11" y2="11" />
        </svg>
    );
}

export function TagIcon({ size = 16, className = "", style }) {
    return (
        <svg {...baseProps(size, className, style)}>
            <path d="M12 2H2v10l9.29 9.29c.94.94 2.48.94 3.42 0l6.58-6.58c.94-.94.94-2.48 0-3.42L12 2Z" />
            <path d="M7 7h.01" />
        </svg>
    );
}

export function TargetIcon({ size = 16, className = "", style }) {
    return (
        <svg {...baseProps(size, className, style)}>
            <circle cx="12" cy="12" r="10" />
            <circle cx="12" cy="12" r="6" />
            <circle cx="12" cy="12" r="2" />
        </svg>
    );
}

export function LayersIcon({ size = 16, className = "", style }) {
    return (
        <svg {...baseProps(size, className, style)}>
            <path d="m12.83 2.18a2 2 0 0 0-1.66 0L2.6 6.08a1 1 0 0 0 0 1.83l8.58 3.91a2 2 0 0 0 1.66 0l8.58-3.9a1 1 0 0 0 0-1.83Z" />
            <path d="m22 17.65-9.17 4.16a2 2 0 0 1-1.66 0L2 17.65" />
            <path d="m22 12.65-9.17 4.16a2 2 0 0 1-1.66 0L2 12.65" />
        </svg>
    );
}

export function ReceiptIcon({ size = 16, className = "", style }) {
    return (
        <svg {...baseProps(size, className, style)}>
            <path d="M4 2v20l2-1 2 1 2-1 2 1 2-1 2 1 2-1 2 1V2l-2 1-2-1-2 1-2-1-2 1-2-1-2 1Z" />
            <path d="M16 8h-6a2 2 0 1 0 0 4h4a2 2 0 1 1 0 4H8" />
            <path d="M12 17.5v-11" />
        </svg>
    );
}

export function ArrowUpRightIcon({ size = 14, className = "", style }) {
    return (
        <svg {...baseProps(size, className, style)}>
            <path d="M7 7h10v10" />
            <path d="M7 17 17 7" />
        </svg>
    );
}

export function ArrowDownLeftIcon({ size = 14, className = "", style }) {
    return (
        <svg {...baseProps(size, className, style)}>
            <path d="M17 7 7 17" />
            <path d="M17 17H7V7" />
        </svg>
    );
}

export function DownloadIcon({ size = 15, className = "", style }) {
    return (
        <svg {...baseProps(size, className, style)}>
            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
            <polyline points="7 10 12 15 17 10" />
            <line x1="12" x2="12" y1="15" y2="3" />
        </svg>
    );
}

export function UploadIcon({ size = 15, className = "", style }) {
    return (
        <svg {...baseProps(size, className, style)}>
            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
            <polyline points="17 8 12 3 7 8" />
            <line x1="12" x2="12" y1="3" y2="15" />
        </svg>
    );
}

export function LinkIcon({ size = 15, className = "", style }) {
    return (
        <svg {...baseProps(size, className, style)}>
            <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
            <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
        </svg>
    );
}

export function ImageIcon({ size = 15, className = "", style }) {
    return (
        <svg {...baseProps(size, className, style)}>
            <rect width="18" height="18" x="3" y="3" rx="2" ry="2" />
            <circle cx="9" cy="9" r="2" />
            <path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21" />
        </svg>
    );
}

export function HistoryIcon({ size = 15, className = "", style }) {
    return (
        <svg {...baseProps(size, className, style)}>
            <path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
            <path d="M3 3v5h5" />
            <path d="M12 7v5l4 2" />
        </svg>
    );
}

export function FileTextIcon({ size = 15, className = "", style }) {
    return (
        <svg {...baseProps(size, className, style)}>
            <path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z" />
            <path d="M14 2v4a2 2 0 0 0 2 2h4" />
            <path d="M10 9H8" />
            <path d="M16 13H8" />
            <path d="M16 17H8" />
        </svg>
    );
}

export function XIcon({ size = 15, className = "", style }) {
    return (
        <svg {...baseProps(size, className, style)}>
            <path d="M18 6 6 18" />
            <path d="m6 6 12 12" />
        </svg>
    );
}

export function CheckIcon({ size = 14, className = "", style }) {
    return (
        <svg {...baseProps(size, className, style)}>
            <polyline points="20 6 9 17 4 12" />
        </svg>
    );
}

export function AlertTriangleIcon({ size = 15, className = "", style }) {
    return (
        <svg {...baseProps(size, className, style)}>
            <path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z" />
            <path d="M12 9v4" />
            <path d="M12 17h.01" />
        </svg>
    );
}

export function CalendarIcon({ size = 15, className = "", style }) {
    return (
        <svg {...baseProps(size, className, style)}>
            <path d="M8 2v4" />
            <path d="M16 2v4" />
            <rect width="18" height="18" x="3" y="4" rx="2" />
            <path d="M3 10h18" />
        </svg>
    );
}

export function ShieldIcon({ size = 16, className = "", style }) {
    return (
        <svg {...baseProps(size, className, style)}>
            <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z" />
        </svg>
    );
}

export function KeyIcon({ size = 16, className = "", style }) {
    return (
        <svg {...baseProps(size, className, style)}>
            <circle cx="7.5" cy="15.5" r="5.5" />
            <path d="m21 2-9.6 9.6" />
            <path d="m15.5 7.5 3 3L22 7l-3-3" />
        </svg>
    );
}

export function MessageSquareIcon({ size = 16, className = "", style }) {
    return (
        <svg {...baseProps(size, className, style)}>
            <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
        </svg>
    );
}

export function BellIcon({ size = 16, className = "", style }) {
    return (
        <svg {...baseProps(size, className, style)}>
            <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
            <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
        </svg>
    );
}

export function ClipboardCheckIcon({ size = 16, className = "", style }) {
    return (
        <svg {...baseProps(size, className, style)}>
            <rect width="8" height="4" x="8" y="2" rx="1" ry="1" />
            <path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2" />
            <path d="m9 14 2 2 4-4" />
        </svg>
    );
}

export function ShoppingCartIcon({ size = 16, className = "", style }) {
    return (
        <svg {...baseProps(size, className, style)}>
            <circle cx="8" cy="21" r="1" />
            <circle cx="19" cy="21" r="1" />
            <path d="M2.05 2.05h2l2.66 12.42a2 2 0 0 0 2 1.58h9.78a2 2 0 0 0 1.95-1.57l1.65-7.43H5.12" />
        </svg>
    );
}

export function CopyIcon({ size = 15, className = "", style }) {
    return (
        <svg {...baseProps(size, className, style)}>
            <rect width="14" height="14" x="8" y="8" rx="2" ry="2" />
            <path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2" />
        </svg>
    );
}

export function TrashIcon({ size = 15, className = "", style }) {
    return (
        <svg {...baseProps(size, className, style)}>
            <path d="M3 6h18" />
            <path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6" />
            <path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2" />
        </svg>
    );
}

export function EditIcon({ size = 15, className = "", style }) {
    return (
        <svg {...baseProps(size, className, style)}>
            <path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z" />
        </svg>
    );
}

export function SmartphoneIcon({ size = 15, className = "", style }) {
    return (
        <svg {...baseProps(size, className, style)}>
            <rect width="14" height="20" x="5" y="2" rx="2" ry="2" />
            <path d="M12 18h.01" />
        </svg>
    );
}

export function FilterIcon({ size = 15, className = "", style }) {
    return (
        <svg {...baseProps(size, className, style)}>
            <polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3" />
        </svg>
    );
}

const AVATAR_TONES = [
    { bg: "#F1F5F9", color: "#334155", border: "#E2E8F0" },
    { bg: "#EEF2FF", color: "#3730A3", border: "#E0E7FF" },
    { bg: "#ECFDF5", color: "#065F46", border: "#D1FAE5" },
    { bg: "#FEF3C7", color: "#92400E", border: "#FDE68A" },
    { bg: "#F3E8FF", color: "#6B21A8", border: "#E9D5FF" },
];

export function AvatarInitial({ name = "?", size = 28 }) {
    const str = String(name || "?").trim();
    const parts = str.split(/\s+/).filter(Boolean);
    const initials = parts.length >= 2
        ? `${parts[0][0]}${parts[1][0]}`.toUpperCase()
        : (str.slice(0, 2) || "?").toUpperCase();
    let hash = 0;
    for (let i = 0; i < str.length; i++) {
        hash = str.charCodeAt(i) + ((hash << 5) - hash);
    }
    const tone = AVATAR_TONES[Math.abs(hash) % AVATAR_TONES.length];

    return (
        <span
            style={{
                width: size,
                height: size,
                borderRadius: "999px",
                background: tone.bg,
                color: tone.color,
                border: `1px solid ${tone.border}`,
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: Math.max(10, Math.round(size * 0.39)),
                fontWeight: 700,
                letterSpacing: "-0.02em",
                flexShrink: 0,
                userSelect: "none",
            }}
        >
            {initials}
        </span>
    );
}
