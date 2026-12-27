import { uploadBufferToCloudinary } from "../../config/cloudinary.js";

const ALLOWED_FOLDERS = new Set([
  "categories",
  "profiles",
  "waste",
  "proofs",
  "general",
]);

export async function uploadImageController(req, res) {
  try {
    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: "Please select an image file to upload",
      });
    }

    const rawFolder = String(req.body?.folder || "general").trim().toLowerCase();
    const subFolder = ALLOWED_FOLDERS.has(rawFolder) ? rawFolder : "general";

    const uploaded = await uploadBufferToCloudinary(
      req.file.buffer,
      `ecoloop/${subFolder}`
    );

    res.status(201).json({
      success: true,
      message: "Image uploaded successfully",
      data: uploaded,
    });
  } catch (error) {
    console.error("Image upload error:", error.message);
    res.status(500).json({
      success: false,
      message: error.message || "Failed to upload image",
    });
  }
}
