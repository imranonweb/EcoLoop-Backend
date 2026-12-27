import mongoose from "mongoose";
import { getNativeDB } from "../../config/db.js";

export const REQUEST_STATUSES = [
  "REQUESTED",
  "APPROVED",
  "REJECTED",
  "SCHEDULED",
  "COLLECTED",
  "AWAITING_PAYMENT",
  "PAID",
  "COMPLETED",
  "CANCELLED",
];

export const PAYMENT_STATUSES = ["UNPAID", "PENDING", "PAID", "FAILED"];

export const PROCESSING_STATUSES = ["PENDING", "PROCESSED"];

const requestItemSchema = new mongoose.Schema(
  {
    categoryId: {
      type: String,
      required: true,
    },
    categoryName: {
      type: String,
      required: true,
      trim: true,
    },
    categoryImage: {
      type: String,
      default: "",
    },
    unitPricePerKg: {
      type: Number,
      required: true,
      min: 0,
    },
    estimatedWeightKg: {
      type: Number,
      required: true,
      min: 0.1,
    },
    actualWeightKg: {
      type: Number,
      default: null,
      min: 0,
    },
    description: {
      type: String,
      default: "",
      trim: true,
    },
    wasteImage: {
      type: String,
      default: "",
    },
    recyclableWeightKg: {
      type: Number,
      default: null,
      min: 0,
    },
    nonRecyclableWeightKg: {
      type: Number,
      default: null,
      min: 0,
    },
    recyclingCenterId: {
      type: String,
      default: "",
    },
    recyclingCenterName: {
      type: String,
      default: "",
    },
    processingNotes: {
      type: String,
      default: "",
      trim: true,
    },
    processingStatus: {
      type: String,
      enum: PROCESSING_STATUSES,
      default: "PENDING",
    },
  },
  { _id: false }
);

const collectionRequestSchema = new mongoose.Schema(
  {
    requestNumber: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    customerId: {
      type: String,
      required: true,
      index: true,
    },
    customerName: {
      type: String,
      required: true,
      trim: true,
    },
    customerEmail: {
      type: String,
      required: true,
      trim: true,
    },
    customerPhone: {
      type: String,
      default: "",
      trim: true,
    },
    assignedOperatorId: {
      type: String,
      default: null,
      index: true,
    },
    assignedOperatorName: {
      type: String,
      default: null,
    },
    assignedOperatorEmail: {
      type: String,
      default: null,
    },
    assignedOperatorPhone: {
      type: String,
      default: null,
    },
    items: {
      type: [requestItemSchema],
      required: true,
      validate: {
        validator: (arr) => Array.isArray(arr) && arr.length > 0,
        message: "At least one waste category item is required",
      },
    },
    pickupAddress: {
      type: String,
      required: true,
      trim: true,
    },
    serviceAreaId: {
      type: String,
      required: true,
      index: true,
    },
    serviceAreaName: {
      type: String,
      required: true,
    },
    city: {
      type: String,
      required: true,
    },
    preferredDate: {
      type: Date,
      required: true,
    },
    preferredTimeSlot: {
      type: String,
      required: true,
      trim: true,
    },
    confirmedPickupDate: {
      type: Date,
      default: null,
    },
    confirmedTimeSlot: {
      type: String,
      default: null,
    },
    instructions: {
      type: String,
      default: "",
      trim: true,
    },
    estimatedFee: {
      type: Number,
      required: true,
      min: 0,
    },
    finalFee: {
      type: Number,
      default: null,
      min: 0,
    },
    requestStatus: {
      type: String,
      enum: REQUEST_STATUSES,
      default: "REQUESTED",
      index: true,
    },
    paymentStatus: {
      type: String,
      enum: PAYMENT_STATUSES,
      default: "UNPAID",
      index: true,
    },
    rejectionReason: {
      type: String,
      default: null,
      trim: true,
    },
    cancelledBy: {
      type: String,
      default: null,
    },
    collectionProofImage: {
      type: String,
      default: null,
    },
    collectionNotes: {
      type: String,
      default: null,
      trim: true,
    },
    collectedAt: {
      type: Date,
      default: null,
    },
    completedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
    collection: "collectionrequests",
  }
);

export const CollectionRequest =
  mongoose.models.CollectionRequest ||
  mongoose.model("CollectionRequest", collectionRequestSchema);

function buildSortSpec(sort = "newest") {
  switch (sort) {
    case "oldest":
      return { createdAt: 1 };
    case "date_asc":
      return { preferredDate: 1, createdAt: -1 };
    case "date_desc":
      return { preferredDate: -1, createdAt: -1 };
    case "fee_desc":
      return { finalFee: -1, estimatedFee: -1 };
    case "fee_asc":
      return { finalFee: 1, estimatedFee: 1 };
    default:
      return { createdAt: -1 };
  }
}

export async function createCollectionRequestInDB(payload) {
  return CollectionRequest.create(payload);
}

export async function getCollectionRequestByIdFromDB(id) {
  return CollectionRequest.findById(id).lean();
}

export async function getCollectionRequestDocById(id) {
  return CollectionRequest.findById(id);
}

export async function queryCollectionRequestsFromDB({
  baseFilter = {},
  search = "",
  searchFields = ["requestNumber"],
  requestStatus = "all",
  paymentStatus = "all",
  areaId = "",
  operatorId = "",
  sort = "newest",
  page = 1,
  limit = 10,
}) {
  const filter = { ...baseFilter };

  if (search) {
    filter.$or = searchFields.map((field) => ({
      [field]: { $regex: search, $options: "i" },
    }));
  }

  if (requestStatus && requestStatus !== "all") {
    filter.requestStatus = requestStatus;
  }

  if (paymentStatus && paymentStatus !== "all") {
    filter.paymentStatus = paymentStatus;
  }

  if (areaId && areaId !== "all") {
    filter.serviceAreaId = String(areaId);
  }

  if (operatorId && operatorId !== "all") {
    filter.assignedOperatorId = String(operatorId);
  }

  const safePage = Math.max(1, Number(page) || 1);
  const safeLimit = Math.min(50, Math.max(1, Number(limit) || 10));
  const skip = (safePage - 1) * safeLimit;

  const [items, total] = await Promise.all([
    CollectionRequest.find(filter)
      .sort(buildSortSpec(sort))
      .skip(skip)
      .limit(safeLimit)
      .lean(),
    CollectionRequest.countDocuments(filter),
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

export async function hasPaymentRecordsForRequest(requestId) {
  const count = await getNativeDB()
    .collection("payments")
    .countDocuments({
      $or: [
        { requestId: String(requestId) },
        { requestId: new mongoose.Types.ObjectId(requestId) },
      ],
    });
  return count > 0;
}

export async function deleteCollectionRequestFromDB(id) {
  return CollectionRequest.findByIdAndDelete(id).lean();
}
