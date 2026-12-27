import { isValidObjectId } from "../../middleware/validateRequest.js";
import {
  createRecyclingCenterInDB,
  deleteRecyclingCenterFromDB,
  getActiveRecyclingCentersFromDB,
  getRecyclingCenterByIdFromDB,
  getRecyclingCentersPaginatedFromDB,
  isRecyclingCenterUsedInRequests,
  updateRecyclingCenterInDB,
} from "./model.js";

export async function listActiveRecyclingCenters(_req, res) {
  try {
    const centers = await getActiveRecyclingCentersFromDB();
    res.status(200).json({
      success: true,
      data: centers,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Failed to fetch active recycling centers",
      error: error.message,
    });
  }
}

export async function listAllRecyclingCentersAdmin(req, res) {
  try {
    const { search = "", status = "all", page = "1", limit = "10" } = req.query;
    const result = await getRecyclingCentersPaginatedFromDB({
      search: String(search).trim(),
      status: String(status),
      page: Number(page),
      limit: Number(limit),
    });

    res.status(200).json({
      success: true,
      data: result.items,
      pagination: result.pagination,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Failed to fetch recycling centers",
      error: error.message,
    });
  }
}

export async function createRecyclingCenter(req, res) {
  try {
    const created = await createRecyclingCenterInDB(req.validatedBody);
    res.status(201).json({
      success: true,
      message: "Recycling center created successfully",
      data: created,
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "A recycling center with this name already exists",
      });
    }
    res.status(500).json({
      success: false,
      message: "Failed to create recycling center",
      error: error.message,
    });
  }
}

export async function updateRecyclingCenter(req, res) {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid recycling center ID",
      });
    }

    if (Object.keys(req.validatedBody).length === 0) {
      return res.status(400).json({
        success: false,
        message: "At least one field is required to update",
      });
    }

    const updated = await updateRecyclingCenterInDB(id, req.validatedBody);
    if (!updated) {
      return res.status(404).json({
        success: false,
        message: "Recycling center not found",
      });
    }

    res.status(200).json({
      success: true,
      message: "Recycling center updated successfully",
      data: updated,
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "Another recycling center already uses this name",
      });
    }
    res.status(500).json({
      success: false,
      message: "Failed to update recycling center",
      error: error.message,
    });
  }
}

export async function deleteOrDeactivateRecyclingCenter(req, res) {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid recycling center ID",
      });
    }

    const existing = await getRecyclingCenterByIdFromDB(id);
    if (!existing) {
      return res.status(404).json({
        success: false,
        message: "Recycling center not found",
      });
    }

    const used = await isRecyclingCenterUsedInRequests(id);
    if (used) {
      const deactivated = await updateRecyclingCenterInDB(id, { isActive: false });
      return res.status(200).json({
        success: true,
        action: "deactivated",
        message:
          "Recycling center has processed waste records and was deactivated instead of deleted.",
        data: deactivated,
      });
    }

    await deleteRecyclingCenterFromDB(id);
    res.status(200).json({
      success: true,
      action: "deleted",
      message: "Unused recycling center deleted permanently",
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Failed to delete recycling center",
      error: error.message,
    });
  }
}
