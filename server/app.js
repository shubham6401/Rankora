const dns = require("dns");
const net = require("net");
if (typeof dns.setDefaultResultOrder === "function") dns.setDefaultResultOrder("ipv4first");
if (typeof net.setDefaultAutoSelectFamily === "function") net.setDefaultAutoSelectFamily(false);

const express = require("express");
const cors = require("cors");
const compression = require("compression");
const path = require("path");
require("dotenv").config({ path: path.join(__dirname, ".env") });

const connectDB = require("./config/db");
const { queryCacheMiddleware } = require("./utils/queryCache");
const authRoutes = require("./routes/authRoutes");
const executiveRoutes = require("./routes/executiveRoutes");
const mediatorRoutes = require("./routes/mediatorRoutes");
const brandRoutes = require("./routes/brandRoutes");
const adminRoutes = require("./routes/adminRoutes");
const orderRoutes = require("./routes/orderRoutes");
const balanceRoutes = require("./routes/balanceRoutes");
const communicationRoutes = require("./routes/communicationRoutes");
const planningRoutes = require("./routes/planningRoutes");
const checklistRoutes = require("./routes/checklistRoutes");
const { notFound, errorHandler } = require("./middleware/errorMiddleware");

const app = express();

// ==========================================
// MIDDLEWARES
// ==========================================
app.use(cors());
app.use(compression({
    level: 6,
    threshold: 1024, // Only compress responses > 1KB
}));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Root & Health check endpoints
app.get("/", (req, res) => {
    res.status(200).json({
        success: true,
        message: "Universal Nexus Backend API is active and operational",
        version: "1.0.0",
        timestamp: new Date().toISOString(),
    });
});

app.get("/api/health", (req, res) => {
    res.status(200).json({
        success: true,
        message: "Server is healthy and running",
        timestamp: new Date().toISOString(),
    });
});

// ==========================================
// ROUTES
// ==========================================
app.use("/api", queryCacheMiddleware);
app.use("/api/auth", authRoutes);
app.use("/api/executive", executiveRoutes);
app.use("/api/mediator", mediatorRoutes);
app.use("/api/brand", brandRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/balance", balanceRoutes);
app.use("/api/comm", communicationRoutes);
app.use("/api/planning", planningRoutes);
app.use("/api/checklists", checklistRoutes);
app.use("/api", orderRoutes);

// ==========================================
// ERROR HANDLING MIDDLEWARE
// ==========================================
app.use(notFound);
app.use(errorHandler);

// ==========================================
// SERVER INITIALIZATION
// ==========================================
const PORT = process.env.PORT || 8000;

if (process.env.NODE_ENV !== "test") {
    connectDB().then(() => {
        app.listen(PORT, () => {
            console.log(`Server Running on port ${PORT}`);
        });
    }).catch((err) => {
        console.error("Failed to connect to database:", err);
    });
}

module.exports = app;
