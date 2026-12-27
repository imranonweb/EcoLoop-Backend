import { isValidObjectId } from "../../middleware/validateRequest.js";
import {
  getUserNotificationsFromDB,
  markAllNotificationsReadInDB,
  markNotificationReadInDB,
} from "./model.js";

export async function listMyNotifications(req, res) {
  try {
    const { limit = "25" } = req.query;
    const result = await getUserNotificationsFromDB(req.user.id, Number(limit));
    res.status(200).json({
      success: true,
      data: result.items,
      unreadCount: result.unreadCount,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Failed to fetch notifications",
      error: error.message,
    });
  }
}

export async function markNotificationAsRead(req, res) {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid notification ID",
      });
    }

    const updated = await markNotificationReadInDB(id, req.user.id);
    if (!updated) {
      return res.status(404).json({
        success: false,
        message: "Notification not found",
      });
    }

    res.status(200).json({
      success: true,
      data: updated,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Failed to update notification",
      error: error.message,
    });
  }
}

export async function markAllMyNotificationsAsRead(req, res) {
  try {
    await markAllNotificationsReadInDB(req.user.id);
    res.status(200).json({
      success: true,
      message: "All notifications marked as read",
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Failed to mark notifications as read",
      error: error.message,
    });
  }
}
