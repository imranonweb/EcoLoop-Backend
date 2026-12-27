import mongoose from "mongoose";
import { getNativeDB } from "../../config/db.js";

const wasteCategorySchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      unique: true,
    },
    description: {
      type: String,
      required: true,
      trim: true,
    },
    image: {
      type: String,
      required: true,
      trim: true,
    },
    pricePerKg: {
      type: Number,
      required: true,
      min: 0,
    },
    examples: {
      type: [String],
      default: [],
    },
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  {
    timestamps: true,
    collection: "wastecategories",
  }
);

export const WasteCategory =
  mongoose.models.WasteCategory ||
  mongoose.model("WasteCategory", wasteCategorySchema);

export async function createCategoryInDB(payload) {
  return WasteCategory.create(payload);
}

export async function getActiveCategoriesFromDB() {
  return WasteCategory.find({ isActive: true }).sort({ name: 1 }).lean();
}

export async function getCategoriesPaginatedFromDB({
  search = "",
  status = "all",
  page = 1,
  limit = 10,
}) {
  const filter = {};
  if (search) {
    filter.$or = [
      { name: { $regex: search, $options: "i" } },
      { description: { $regex: search, $options: "i" } },
    ];
  }
  if (status === "active") filter.isActive = true;
  if (status === "inactive") filter.isActive = false;

  const safePage = Math.max(1, Number(page) || 1);
  const safeLimit = Math.min(50, Math.max(1, Number(limit) || 10));
  const skip = (safePage - 1) * safeLimit;

  const [items, total] = await Promise.all([
    WasteCategory.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(safeLimit)
      .lean(),
    WasteCategory.countDocuments(filter),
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

export async function getCategoryByIdFromDB(id) {
  return WasteCategory.findById(id).lean();
}

export async function updateCategoryInDB(id, updateData) {
  return WasteCategory.findByIdAndUpdate(
    id,
    { $set: updateData },
    { new: true, runValidators: true }
  ).lean();
}

export async function isCategoryUsedInRequests(id) {
  const count = await getNativeDB()
    .collection("collectionrequests")
    .countDocuments({
      $or: [
        { "items.categoryId": String(id) },
        { "items.categoryId": new mongoose.Types.ObjectId(id) },
      ],
    });
  return count > 0;
}

export async function deleteCategoryFromDB(id) {
  return WasteCategory.findByIdAndDelete(id).lean();
}
