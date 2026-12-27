import mongoose from "mongoose";
import { getNativeDB } from "../../config/db.js";

const recyclingCenterSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      unique: true,
    },
    location: {
      type: String,
      required: true,
      trim: true,
    },
    description: {
      type: String,
      default: "",
      trim: true,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  {
    timestamps: true,
    collection: "recyclingcenters",
  }
);

export const RecyclingCenter =
  mongoose.models.RecyclingCenter ||
  mongoose.model("RecyclingCenter", recyclingCenterSchema);

export async function createRecyclingCenterInDB(payload) {
  return RecyclingCenter.create(payload);
}

export async function getActiveRecyclingCentersFromDB() {
  return RecyclingCenter.find({ isActive: true }).sort({ name: 1 }).lean();
}

export async function getRecyclingCentersPaginatedFromDB({
  search = "",
  status = "all",
  page = 1,
  limit = 10,
}) {
  const filter = {};
  if (search) {
    filter.$or = [
      { name: { $regex: search, $options: "i" } },
      { location: { $regex: search, $options: "i" } },
    ];
  }
  if (status === "active") filter.isActive = true;
  if (status === "inactive") filter.isActive = false;

  const safePage = Math.max(1, Number(page) || 1);
  const safeLimit = Math.min(50, Math.max(1, Number(limit) || 10));
  const skip = (safePage - 1) * safeLimit;

  const [items, total] = await Promise.all([
    RecyclingCenter.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(safeLimit)
      .lean(),
    RecyclingCenter.countDocuments(filter),
  ]);

  return {
    items,
    pagination: {
      page: safePage,
      limit: safeLimit,
      total,
      totalPages: Math.max(1, Math.ceil(total / safeLimit)),
    },
  };
}

export async function getRecyclingCenterByIdFromDB(id) {
  return RecyclingCenter.findById(id).lean();
}

export async function updateRecyclingCenterInDB(id, updateData) {
  return RecyclingCenter.findByIdAndUpdate(
    id,
    { $set: updateData },
    { new: true, runValidators: true }
  ).lean();
}

export async function isRecyclingCenterUsedInRequests(id) {
  const count = await getNativeDB()
    .collection("collectionrequests")
    .countDocuments({
      $or: [
        { "items.recyclingCenterId": String(id) },
        { "items.recyclingCenterId": new mongoose.Types.ObjectId(id) },
      ],
    });
  return count > 0;
}

export async function deleteRecyclingCenterFromDB(id) {
  return RecyclingCenter.findByIdAndDelete(id).lean();
}
