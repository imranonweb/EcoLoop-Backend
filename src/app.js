import express from "express";
import cors from "cors";
import { databaseMiddleware } from "./middleware/databaseMiddleware.js";
import { errorHandler, notFoundHandler } from "./middleware/errorHandler.js";
import profileRoutes from "./module/profile/route.js";
import uploadRoutes from "./module/upload/route.js";
import categoryRoutes from "./module/category/route.js";
import areaRoutes from "./module/area/route.js";
import recyclingCenterRoutes from "./module/recyclingCenter/route.js";
import operatorRoutes from "./module/operator/route.js";
import notificationRoutes from "./module/notification/route.js";
import requestRoutes from "./module/request/route.js";
import paymentRoutes from "./module/payment/route.js";
import analyticsRoutes from "./module/analytics/route.js";
import aiRoutes from "./module/ai/route.js";

const app = express();

function getAllowedOrigins() {
  return (process.env.CLIENT_URL || "http://localhost:3000")
    .split(",")
    .map((origin) => origin.trim().replace(/\/+$/, ""))
    .filter(Boolean);
}

app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin) return callback(null, true);
      const normalized = origin.replace(/\/+$/, "");
      if (getAllowedOrigins().includes(normalized)) {
        return callback(null, true);
      }
      return callback(null, false);
    },
    credentials: true,
    allowedHeaders: ["Content-Type", "Authorization"],
  })
);

app.use(express.json({ limit: "2mb" }));
app.use(express.urlencoded({ extended: true }));

app.get("/", (req, res) => {
  res.status(200).json({
    success: true,
    service: "EcoLoop Smart Waste Collection & Recycling API",
    status: "healthy",
    timestamp: new Date().toISOString(),
  });
});

// Ensure MongoDB is connected before module routes execute
app.use("/api", databaseMiddleware);

// Mount module routes
app.use("/api/profile", profileRoutes);
app.use("/api/upload", uploadRoutes);
app.use("/api/categories", categoryRoutes);
app.use("/api/areas", areaRoutes);
app.use("/api/recycling-centers", recyclingCenterRoutes);
app.use("/api/operators", operatorRoutes);
app.use("/api/notifications", notificationRoutes);
app.use("/api/requests", requestRoutes);
app.use("/api/payments", paymentRoutes);
app.use("/api/analytics", analyticsRoutes);
app.use("/api/ai", aiRoutes);

app.use(notFoundHandler);
app.use(errorHandler);

export default app;
