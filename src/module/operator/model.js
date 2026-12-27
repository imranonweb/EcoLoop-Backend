import mongoose from "mongoose";
import { getNativeDB } from "../../config/db.js";
import { hashPassword } from "../../utils/hashPassword.js";
import {
  buildUserIdFilter,
  findAuthUserByEmail,
  findAuthUserById,
  sanitizeUserDoc,
} from "../../utils/userLookup.js";

const { ObjectId } = mongoose.Types;

function buildOperatorRefFilter(operatorId) {
  const idStr = String(operatorId);
  if (ObjectId.isValid(idStr) && /^[0-9a-fA-F]{24}$/.test(idStr)) {
    return {
      $or: [
        { assignedOperatorId: idStr },
        { assignedOperatorId: new ObjectId(idStr) },
      ],
    };
  }
  return { assignedOperatorId: idStr };
}

async function computeOperatorStatsMap(operatorIds) {
  if (!operatorIds.length) return new Map();

  const db = getNativeDB();
  const strIds = operatorIds.map((id) => String(id));
  const objIds = strIds
    .filter((id) => ObjectId.isValid(id) && /^[0-9a-fA-F]{24}$/.test(id))
    .map((id) => new ObjectId(id));

  const pipeline = [
    {
      $match: {
        assignedOperatorId: { $in: [...strIds, ...objIds] },
      },
    },
    {
      $addFields: {
        opIdStr: { $toString: "$assignedOperatorId" },
        requestCollectedKg: {
          $sum: {
            $map: {
              input: { $ifNull: ["$items", []] },
              as: "item",
              in: { $ifNull: ["$$item.actualWeightKg", 0] },
            },
          },
        },
      },
    },
    {
      $group: {
        _id: "$opIdStr",
        totalAssigned: { $sum: 1 },
        scheduledCount: {
          $sum: { $cond: [{ $eq: ["$requestStatus", "SCHEDULED"] }, 1, 0] },
        },
        collectedCount: {
          $sum: {
            $cond: [
              {
                $in: [
                  "$requestStatus",
                  ["COLLECTED", "AWAITING_PAYMENT", "PAID"],
                ],
              },
              1,
              0,
            ],
          },
        },
        completedCount: {
          $sum: { $cond: [{ $eq: ["$requestStatus", "COMPLETED"] }, 1, 0] },
        },
        totalCollectedKg: { $sum: "$requestCollectedKg" },
      },
    },
  ];

  const rows = await db
    .collection("collectionrequests")
    .aggregate(pipeline)
    .toArray();

  const map = new Map();
  for (const row of rows) {
    map.set(row._id, {
      totalAssigned: row.totalAssigned || 0,
      scheduledCount: row.scheduledCount || 0,
      collectedCount: row.collectedCount || 0,
      completedCount: row.completedCount || 0,
      totalCollectedKg: Number((row.totalCollectedKg || 0).toFixed(2)),
    });
  }
  return map;
}

export async function createOperatorAccountInDB({
  name,
  email,
  phone,
  temporaryPassword,
  address = "",
  image = "",
}) {
  const db = getNativeDB();
  const normalizedEmail = email.trim().toLowerCase();

  const existing = await findAuthUserByEmail(normalizedEmail);
  if (existing) {
    const err = new Error("An account with this email address already exists");
    err.statusCode = 409;
    throw err;
  }

  const now = new Date();
  const userId = new ObjectId();

  const userDoc = {
    _id: userId,
    name: name.trim(),
    email: normalizedEmail,
    emailVerified: true,
    image: image || "",
    role: "operator",
    phone: phone.trim(),
    address: address.trim(),
    isActive: true,
    createdAt: now,
    updatedAt: now,
  };

  await db.collection("user").insertOne(userDoc);
  await db.collection("account").insertOne({
    _id: new ObjectId(),
    accountId: userId.toString(),
    providerId: "credential",
    userId,
    password: hashPassword(temporaryPassword),
    createdAt: now,
    updatedAt: now,
  });

  return sanitizeUserDoc(userDoc);
}

export async function getActiveOperatorsFromDB() {
  const db = getNativeDB();
  const docs = await db
    .collection("user")
    .find({ role: "operator", isActive: { $ne: false } })
    .sort({ name: 1 })
    .toArray();

  const statsMap = await computeOperatorStatsMap(
    docs.map((d) => (d._id ? d._id.toString() : String(d.id)))
  );

  return docs.map((doc) => {
    const clean = sanitizeUserDoc(doc);
    return {
      ...clean,
      stats: statsMap.get(clean.id) || {
        totalAssigned: 0,
        scheduledCount: 0,
        collectedCount: 0,
        completedCount: 0,
        totalCollectedKg: 0,
      },
    };
  });
}

export async function getOperatorsPaginatedFromDB({
  search = "",
  status = "all",
  page = 1,
  limit = 10,
}) {
  const db = getNativeDB();
  const filter = { role: "operator" };

  if (search) {
    filter.$or = [
      { name: { $regex: search, $options: "i" } },
      { email: { $regex: search, $options: "i" } },
      { phone: { $regex: search, $options: "i" } },
    ];
  }

  if (status === "active") filter.isActive = { $ne: false };
  if (status === "inactive") filter.isActive = false;

  const safePage = Math.max(1, Number(page) || 1);
  const safeLimit = Math.min(50, Math.max(1, Number(limit) || 10));
  const skip = (safePage - 1) * safeLimit;

  const [docs, total] = await Promise.all([
    db
      .collection("user")
      .find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(safeLimit)
      .toArray(),
    db.collection("user").countDocuments(filter),
  ]);

  const ids = docs.map((d) => (d._id ? d._id.toString() : String(d.id)));
  const statsMap = await computeOperatorStatsMap(ids);

  const items = docs.map((doc) => {
    const clean = sanitizeUserDoc(doc);
    return {
      ...clean,
      stats: statsMap.get(clean.id) || {
        totalAssigned: 0,
        scheduledCount: 0,
        collectedCount: 0,
        completedCount: 0,
        totalCollectedKg: 0,
      },
    };
  });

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

export async function getOperatorDetailsWithStatsFromDB(operatorId) {
  const db = getNativeDB();
  const doc = await findAuthUserById(operatorId);
  if (!doc || doc.role !== "operator") return null;

  const clean = sanitizeUserDoc(doc);
  const statsMap = await computeOperatorStatsMap([clean.id]);
  const assignedRequests = await db
    .collection("collectionrequests")
    .find(buildOperatorRefFilter(clean.id))
    .sort({ createdAt: -1 })
    .limit(20)
    .toArray();

  return {
    ...clean,
    stats: statsMap.get(clean.id) || {
      totalAssigned: 0,
      scheduledCount: 0,
      collectedCount: 0,
      completedCount: 0,
      totalCollectedKg: 0,
    },
    assignedRequests,
  };
}

export async function updateOperatorInDB(operatorId, updateData) {
  const db = getNativeDB();
  const existing = await findAuthUserById(operatorId);
  if (!existing || existing.role !== "operator") return null;

  const { temporaryPassword, ...profileFields } = updateData;
  const now = new Date();

  if (Object.keys(profileFields).length > 0) {
    await db
      .collection("user")
      .updateOne(buildUserIdFilter(operatorId), {
        $set: {
          ...profileFields,
          updatedAt: now,
        },
      });
  }

  if (temporaryPassword) {
    const userObjId = existing._id;
    await db.collection("account").updateOne(
      {
        providerId: "credential",
        $or: [{ userId: userObjId }, { userId: String(userObjId) }],
      },
      {
        $set: {
          password: hashPassword(temporaryPassword),
          updatedAt: now,
        },
      }
    );
  }

  // If operator was deactivated, immediately revoke active sessions
  if (profileFields.isActive === false) {
    const userObjId = existing._id;
    await db.collection("session").deleteMany({
      $or: [{ userId: userObjId }, { userId: String(userObjId) }],
    });
  }

  const updated = await findAuthUserById(operatorId);
  return sanitizeUserDoc(updated);
}

export async function deleteOrDeactivateOperatorInDB(operatorId) {
  const db = getNativeDB();
  const existing = await findAuthUserById(operatorId);
  if (!existing || existing.role !== "operator") return null;

  const cleanId = existing._id ? existing._id.toString() : String(existing.id);
  const requestCount = await db
    .collection("collectionrequests")
    .countDocuments(buildOperatorRefFilter(cleanId));

  const userObjId = existing._id;
  const refOr = userObjId
    ? [{ userId: userObjId }, { userId: cleanId }]
    : [{ userId: cleanId }];

  if (requestCount > 0) {
    await db.collection("user").updateOne(buildUserIdFilter(cleanId), {
      $set: { isActive: false, updatedAt: new Date() },
    });
    await db.collection("session").deleteMany({ $or: refOr });

    const deactivated = await findAuthUserById(cleanId);
    return {
      action: "deactivated",
      data: sanitizeUserDoc(deactivated),
    };
  }

  await Promise.all([
    db.collection("session").deleteMany({ $or: refOr }),
    db.collection("account").deleteMany({ $or: refOr }),
    db.collection("user").deleteOne(buildUserIdFilter(cleanId)),
  ]);

  return { action: "deleted" };
}
