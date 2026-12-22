import { useLocation, useNavigate } from "react-router-dom";
import "../../styles/appLayout.css";

export default function PipelineStepper({ role = "executive" }) {
    const location = useLocation();
    const navigate = useNavigate();

    const executiveSteps = [
        { num: 1, title: "Unassigned", path: "/executive-pending-order" },
        { num: 2, title: "Advance Payment", path: "/executive-pending-payment" },
        { num: 3, title: "Assigned", path: "/executive-assigned-order" },
        { num: 4, title: "In Progress", path: "/executive-in_progress-order" },
        { num: 5, title: "Pending Refund", path: "/executive-pending_refund-order" },
        { num: 6, title: "Verify Deliveries", path: "/executive-verify-orders" },
        { num: 7, title: "Verify Reviews", path: "/executive-verify-reviews" },
        { num: 8, title: "Completed", path: "/executive-completed-order" },
        { num: 9, title: "Settled", path: "/executive-settled-orders" },
    ];

    const mediatorSteps = [
        { num: 1, title: "New Offers", path: "/mediator-neworders" },
        { num: 2, title: "In Progress", path: "/mediator-pending-orders" },
        { num: 3, title: "Pending Refund", path: "/mediator-refund_pending-orders" },
        { num: 4, title: "Verification", path: "/mediator-pending-verification" },
        { num: 5, title: "Completed", path: "/mediator-completed-orders" },
        { num: 6, title: "Settled", path: "/mediator-settled-orders" },
    ];

    const steps = role === "mediator" ? mediatorSteps : executiveSteps;

    return (
        <div className="pipeline-stepper-wrapper">
            <div className="pipeline-stepper-header">
                <span className="pipeline-stepper-title">Workflow Stage</span>
            </div>

            <div className="pipeline-steps-track">
                {steps.map((step, idx) => {
                    const isActive = location.pathname === step.path;
                    return (
                        <div key={step.path} className="pipeline-step-wrapper">
                            <button
                                type="button"
                                onClick={() => navigate(step.path)}
                                className={`pipeline-step-item ${isActive ? "active" : ""}`}
                            >
                                <span className="pipeline-step-num">{step.num}</span>
                                <span className="pipeline-step-text">{step.title}</span>
                            </button>
                            {idx < steps.length - 1 && (
                                <span className="pipeline-step-arrow" aria-hidden="true">/</span>
                            )}
                        </div>
                    );
                })}
            </div>
        </div>
    );
}
