import { useNavigate } from "react-router-dom";
import BrandAddOrderModal from "../../component/brand/BrandAddOrderModal";

export default function BrandAddOrder() {
    const navigate = useNavigate();
    const user = JSON.parse(localStorage.getItem("user") || "{}");

    return (
        <BrandAddOrderModal
            variant="page"
            brandUser={user}
            onClose={() => navigate("/brand-dashboard")}
            onSuccess={(createdOrder) => {
                if (createdOrder?.approvalStatus === "payment_pending") {
                    navigate("/brand-payment-pending");
                } else {
                    navigate("/brand-verification");
                }
            }}
        />
    );
}
