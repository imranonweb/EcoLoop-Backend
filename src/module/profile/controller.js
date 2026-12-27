import { sanitizeUserDoc } from "../../utils/userLookup.js";
import { getUserProfileFromDB, updateUserProfileInDB } from "./model.js";

export async function getMyProfile(req, res) {
  try {
    const userDoc = await getUserProfileFromDB(req.user.id);
    if (!userDoc) {
      return res.status(404).json({
        success: false,
        message: "Profile not found",
      });
    }

    res.status(200).json({
      success: true,
      data: sanitizeUserDoc(userDoc),
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Failed to fetch profile",
      error: error.message,
    });
  }
}

export async function updateMyProfile(req, res) {
  try {
    // Only allow safe profile fields; users can NEVER alter role, email, or isActive
    const { name, phone, address, image } = req.validatedBody;
    const updatePayload = {};

    if (name !== undefined) updatePayload.name = name;
    if (phone !== undefined) updatePayload.phone = phone;
    if (address !== undefined) updatePayload.address = address;
    if (image !== undefined) updatePayload.image = image;

    if (Object.keys(updatePayload).length === 0) {
      return res.status(400).json({
        success: false,
        message: "At least one profile field is required to update",
      });
    }

    const updatedUser = await updateUserProfileInDB(req.user.id, updatePayload);
    if (!updatedUser) {
      return res.status(404).json({
        success: false,
        message: "Profile not found",
      });
    }

    res.status(200).json({
      success: true,
      message: "Profile updated successfully",
      data: sanitizeUserDoc(updatedUser),
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Failed to update profile",
      error: error.message,
    });
  }
}
