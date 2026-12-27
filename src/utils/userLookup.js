import mongoose from "mongoose";
import { getNativeDB } from "../config/db.js";

const { ObjectId } = mongoose.Types;

export function buildUserIdFilter(userId) {
  if (!userId) return null;
  const idStr = String(userId);
  if (ObjectId.isValid(idStr) && /^[0-9a-fA-F]{24}$/.test(idStr)) {
    return { $or: [{ _id: new ObjectId(idStr) }, { id: idStr }] };
  }
  return { id: idStr };
}

export async function findAuthUserById(userId) {
  const filter = buildUserIdFilter(userId);
  if (!filter) return null;
  return getNativeDB().collection("user").findOne(filter);
}

export async function findAuthUserByEmail(email) {
  if (!email) return null;
  return getNativeDB()
    .collection("user")
    .findOne({ email: String(email).trim().toLowerCase() });
}

export function sanitizeUserDoc(doc) {
  if (!doc) return null;
  return {
    id: doc._id ? doc._id.toString() : String(doc.id),
    name: doc.name || "",
    email: doc.email || "",
    phone: doc.phone || "",
    address: doc.address || "",
    image: doc.image || "",
    role: doc.role || "customer",
    isActive: doc.isActive !== false,
    emailVerified: Boolean(doc.emailVerified),
    createdAt: doc.createdAt || null,
    updatedAt: doc.updatedAt || null,
  };
}
