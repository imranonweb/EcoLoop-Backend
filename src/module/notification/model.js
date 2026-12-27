import mongoose from "mongoose";

const notificationSchema = new mongoose.Schema(
  {
    userId: {
      type: String,
      required: true,
      index: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
    },
    message: {
      type: String,
      required: true,
      trim: true,
    },
    type: {
      type: String,
      required: true,
      enum: [
        "NEW_REQUEST",
        "REQUEST_APPROVED",
        "REQUEST_REJECTED",
        "PICKUP_SCHEDULED",
        "WASTE_COLLECTED",
        "PAYMENT_READY",
        "PAYMENT_COMPLETED",
        "RECYCLING_COMPLETED",
        "REQUEST_CANCELLED",
        "OPERATOR_REASSIGNED",
      ],
    },
    relatedRequestId: {
      type: String,
      default: "",
    },
    isRead: {
      type: Boolean,
      default: false,
      index: true,
    },
  },
  {
    timestamps: true,
    collection: "notifications",
  }
);

export const Notification =
  mongoose.models.Notification ||
  mongoose.model("Notification", notificationSchema);

export async function createNotificationInDB(payload) {
  return Notification.create(payload);
}

export async function createNotificationsBulkInDB(items) {
  if (!items.length) return [];
  return Notification.insertMany(items);
}

export async function getUserNotificationsFromDB(userId, limit = 25) {
  const safeLimit = Math.min(50, Math.max(1, Number(limit) || 25));
  const [items, unreadCount] = await Promise.all([
    Notification.find({ userId: String(userId) })
      .sort({ createdAt: -1 })
      .limit(safeLimit)
      .lean(),
    Notification.countDocuments({ userId: String(userId), isRead: false }),
  ]);

  return { items, unreadCount };
}

export async function markNotificationReadInDB(id, userId) {
  return Notification.findOneAndUpdate(
    { _id: id, userId: String(userId) },
    { $set: { isRead: true } },
    { new: true }
  ).lean();
}

export async function markAllNotificationsReadInDB(userId) {
  return Notification.updateMany(
    { userId: String(userId), isRead: false },
    { $set: { isRead: true } }
  );
}
