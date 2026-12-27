import { getNativeDB } from "../../config/db.js";
import { buildUserIdFilter, findAuthUserById } from "../../utils/userLookup.js";

export async function getUserProfileFromDB(userId) {
  return findAuthUserById(userId);
}

export async function updateUserProfileInDB(userId, updateData) {
  const filter = buildUserIdFilter(userId);
  if (!filter) return null;

  await getNativeDB()
    .collection("user")
    .updateOne(filter, {
      $set: {
        ...updateData,
        updatedAt: new Date(),
      },
    });

  return findAuthUserById(userId);
}
