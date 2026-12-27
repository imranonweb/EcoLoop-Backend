import {
  getAdminAnalyticsFromDB,
  getCustomerAnalyticsFromDB,
  getOperatorAnalyticsFromDB,
} from "./model.js";

export async function getCustomerAnalytics(req, res) {
  try {
    const data = await getCustomerAnalyticsFromDB(req.user.id);
    res.status(200).json({
      success: true,
      data,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Failed to load customer dashboard analytics",
      error: error.message,
    });
  }
}

export async function getOperatorAnalytics(req, res) {
  try {
    const data = await getOperatorAnalyticsFromDB(req.user.id);
    res.status(200).json({
      success: true,
      data,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Failed to load operator dashboard analytics",
      error: error.message,
    });
  }
}

export async function getAdminAnalytics(_req, res) {
  try {
    const data = await getAdminAnalyticsFromDB();
    res.status(200).json({
      success: true,
      data,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Failed to load admin dashboard analytics",
      error: error.message,
    });
  }
}
