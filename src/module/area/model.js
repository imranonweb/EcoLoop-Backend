import mongoose from "mongoose";
import { getNativeDB } from "../../config/db.js";

const serviceAreaSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },
    city: {
      type: String,
      required: true,
      trim: true,
    },
    description: {
      type: String,
      required: true,
      trim: true,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  {
    timestamps: true,
    collection: "serviceareas",
  }
);

serviceAreaSchema.index({ name: 1, city: 1 }, { unique: true });

export const ServiceArea =
  mongoose.models.ServiceArea ||
  mongoose.model("ServiceArea", serviceAreaSchema);

export async function createAreaInDB(payload) {
  return ServiceArea.create(payload);
}

export async function getActiveAreasFromDB() {
  return ServiceArea.find({ isActive: true }).sort({ city: 1, name: 1 }).lean();
}

export async function getAreasPaginatedFromDB({
  search = "",
  status = "all",
  page = 1,
  limit = 10,
}) {
  const filter = {};
  if (search) {
    filter.$or = [
      { name: { $regex: search, $options: "i" } },
      { city: { $regex: search, $options: "i" } },
      { description: { $regex: search, $options: "i" } },
    ];
  }
  if (status === "active") filter.isActive = true;
  if (status === "inactive") filter.isActive = false;

  const safePage = Math.max(1, Number(page) || 1);
  const safeLimit = Math.min(50, Math.max(1, Number(limit) || 10));
  const skip = (safePage - 1) * safeLimit;

  const [items, total] = await Promise.all([
    ServiceArea.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(safeLimit)
      .lean(),
    ServiceArea.countDocuments(filter),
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

export async function getAreaByIdFromDB(id) {
  return ServiceArea.findById(id).lean();
}

export async function updateAreaInDB(id, updateData) {
  return ServiceArea.findByIdAndUpdate(
    id,
    { $set: updateData },
    { new: true, runValidators: true }
  ).lean();
}

export async function isAreaUsedInRequests(id) {
  const count = await getNativeDB()
    .collection("collectionrequests")
    .countDocuments({
      $or: [
        { serviceAreaId: String(id) },
        { serviceAreaId: new mongoose.Types.ObjectId(id) },
      ],
    });
  return count > 0;
}

export async function deleteAreaFromDB(id) {
  return ServiceArea.findByIdAndDelete(id).lean();
}
