import { isValidObjectId } from "../../middleware/validateRequest.js";
import {
  createAreaInDB,
  deleteAreaFromDB,
  getActiveAreasFromDB,
  getAreaByIdFromDB,
  getAreasPaginatedFromDB,
  isAreaUsedInRequests,
  updateAreaInDB,
} from "./model.js";

export async function listActiveAreas(_req, res) {
  try {
    const areas = await getActiveAreasFromDB();
    res.status(200).json({
      success: true,
      data: areas,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Failed to fetch active service areas",
      error: error.message,
    });
  }
}

export async function listAllAreasAdmin(req, res) {
  try {
    const { search = "", status = "all", page = "1", limit = "10" } = req.query;
    const result = await getAreasPaginatedFromDB({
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
      message: "Failed to fetch service areas",
      error: error.message,
    });
  }
}

export async function createArea(req, res) {
  try {
    const created = await createAreaInDB(req.validatedBody);
    res.status(201).json({
      success: true,
      message: "Service area created successfully",
      data: created,
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "This service area already exists in the selected city",
      });
    }
    res.status(500).json({
      success: false,
      message: "Failed to create service area",
      error: error.message,
    });
  }
}

export async function updateArea(req, res) {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid area ID",
      });
    }

    if (Object.keys(req.validatedBody).length === 0) {
      return res.status(400).json({
        success: false,
        message: "At least one field is required to update",
      });
    }

    const updated = await updateAreaInDB(id, req.validatedBody);
    if (!updated) {
      return res.status(404).json({
        success: false,
        message: "Service area not found",
      });
    }

    res.status(200).json({
      success: true,
      message: "Service area updated successfully",
      data: updated,
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "Another service area already uses this name in that city",
      });
    }
    res.status(500).json({
      success: false,
      message: "Failed to update service area",
      error: error.message,
    });
  }
}

export async function deleteOrDeactivateArea(req, res) {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid area ID",
      });
    }

    const existing = await getAreaByIdFromDB(id);
    if (!existing) {
      return res.status(404).json({
        success: false,
        message: "Service area not found",
      });
    }

    const used = await isAreaUsedInRequests(id);
    if (used) {
      const deactivated = await updateAreaInDB(id, { isActive: false });
      return res.status(200).json({
        success: true,
        action: "deactivated",
        message:
          "Area has historical collection requests and was deactivated instead of deleted.",
        data: deactivated,
      });
    }

    await deleteAreaFromDB(id);
    res.status(200).json({
      success: true,
      action: "deleted",
      message: "Unused service area deleted permanently",
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Failed to delete service area",
      error: error.message,
    });
  }
}
