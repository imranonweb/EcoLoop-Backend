import mongoose from "mongoose";

const paymentSchema = new mongoose.Schema(
  {
    requestId: {
      type: String,
      required: true,
      index: true,
    },
    requestNumber: {
      type: String,
      required: true,
      index: true,
    },
    customerId: {
      type: String,
      required: true,
      index: true,
    },
    customerName: {
      type: String,
      default: "",
      trim: true,
    },
    customerEmail: {
      type: String,
      required: true,
      trim: true,
    },
    amount: {
      type: Number,
      required: true,
      min: 0,
    },
    currency: {
      type: String,
      default: "usd",
      lowercase: true,
    },
    paymentMethod: {
      type: String,
      default: "Stripe Checkout",
      trim: true,
    },
    paymentStatus: {
      type: String,
      enum: ["UNPAID", "PENDING", "PAID", "FAILED"],
      default: "PENDING",
      index: true,
    },
    stripeSessionId: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    stripePaymentIntentId: {
      type: String,
      default: "",
      index: true,
    },
    stripeStatus: {
      type: String,
      default: "open",
    },
    stripePaymentStatus: {
      type: String,
      default: "unpaid",
    },
    paidAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
    collection: "payments",
  }
);

// Challenge 4 DB-level protection: NEVER allow multiple PAID payments for the same request
paymentSchema.index(
  { requestId: 1 },
  {
    unique: true,
    partialFilterExpression: { paymentStatus: "PAID" },
  }
);

export const Payment =
  mongoose.models.Payment || mongoose.model("Payment", paymentSchema);

export async function createPaymentInDB(payload) {
  return Payment.create(payload);
}

export async function findPaymentBySessionId(sessionId) {
  return Payment.findOne({ stripeSessionId: sessionId });
}

export async function findPaidPaymentForRequest(requestId) {
  return Payment.findOne({
    requestId: String(requestId),
    paymentStatus: "PAID",
  }).lean();
}

export async function markStalePendingPaymentsFailed(requestId, excludeSessionId = "") {
  const filter = {
    requestId: String(requestId),
    paymentStatus: "PENDING",
  };
  if (excludeSessionId) {
    filter.stripeSessionId = { $ne: excludeSessionId };
  }
  return Payment.updateMany(filter, {
    $set: { paymentStatus: "FAILED", stripeStatus: "expired" },
  });
}

export async function getPaymentByIdFromDB(id) {
  return Payment.findById(id).lean();
}

export async function queryPaymentsFromDB({
  baseFilter = {},
  search = "",
  status = "all",
  page = 1,
  limit = 10,
}) {
  const filter = { ...baseFilter };

  if (search) {
    filter.$or = [
      { requestNumber: { $regex: search, $options: "i" } },
      { stripePaymentIntentId: { $regex: search, $options: "i" } },
      { stripeSessionId: { $regex: search, $options: "i" } },
      { customerName: { $regex: search, $options: "i" } },
      { customerEmail: { $regex: search, $options: "i" } },
    ];
  }

  if (status && status !== "all") {
    filter.paymentStatus = status;
  }

  const safePage = Math.max(1, Number(page) || 1);
  const safeLimit = Math.min(50, Math.max(1, Number(limit) || 10));
  const skip = (safePage - 1) * safeLimit;

  const [items, total] = await Promise.all([
    Payment.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(safeLimit)
      .lean(),
    Payment.countDocuments(filter),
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
