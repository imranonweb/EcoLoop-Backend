import { getNativeDB } from "../config/db.js";
import {
  createNotificationInDB,
  createNotificationsBulkInDB,
} from "../module/notification/model.js";

export async function notifyUser({
  userId,
  title,
  message,
  type,
  relatedRequestId = "",
}) {
  if (!userId) return;
  try {
    await createNotificationInDB({
      userId: String(userId),
      title,
      message,
      type,
      relatedRequestId: relatedRequestId ? String(relatedRequestId) : "",
    });
  } catch (error) {
    console.error("Failed to create user notification:", error.message);
  }
}

export async function notifyAllAdmins({
  title,
  message,
  type,
  relatedRequestId = "",
}) {
  try {
    const admins = await getNativeDB()
      .collection("user")
      .find({ role: "admin", isActive: { $ne: false } })
      .project({ _id: 1, id: 1 })
      .toArray();

    if (!admins.length) return;

    const records = admins.map((admin) => ({
      userId: admin._id ? admin._id.toString() : String(admin.id),
      title,
      message,
      type,
      relatedRequestId: relatedRequestId ? String(relatedRequestId) : "",
      isRead: false,
    }));

    await createNotificationsBulkInDB(records);
  } catch (error) {
    console.error("Failed to create admin notifications:", error.message);
  }
}
