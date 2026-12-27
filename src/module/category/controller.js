import { isValidObjectId } from "../../middleware/validateRequest.js";
import {
  createCategoryInDB,
  deleteCategoryFromDB,
  getActiveCategoriesFromDB,
  getCategoriesPaginatedFromDB,
  getCategoryByIdFromDB,
  isCategoryUsedInRequests,
  updateCategoryInDB,
} from "./model.js";

export async function listActiveCategories(_req, res) {
  try {
    const categories = await getActiveCategoriesFromDB();
    res.status(200).json({
      success: true,
      data: categories,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Failed to fetch active waste categories",
      error: error.message,
    });
  }
}

export async function listAllCategoriesAdmin(req, res) {
  try {
    const { search = "", status = "all", page = "1", limit = "10" } = req.query;
    const result = await getCategoriesPaginatedFromDB({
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
      message: "Failed to fetch waste categories",
      error: error.message,
    });
  }
}

export async function getSingleCategory(req, res) {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid category ID",
      });
    }

    const category = await getCategoryByIdFromDB(id);
    if (!category) {
      return res.status(404).json({
        success: false,
        message: "Waste category not found",
      });
    }

    res.status(200).json({
      success: true,
      data: category,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Failed to fetch waste category",
      error: error.message,
    });
  }
}

export async function createCategory(req, res) {
  try {
    const created = await createCategoryInDB(req.validatedBody);
    res.status(201).json({
      success: true,
      message: "Waste category created successfully",
      data: created,
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "A waste category with this name already exists",
      });
    }
    res.status(500).json({
      success: false,
      message: "Failed to create waste category",
      error: error.message,
    });
  }
}

export async function updateCategory(req, res) {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid category ID",
      });
    }

    if (Object.keys(req.validatedBody).length === 0) {
      return res.status(400).json({
        success: false,
        message: "At least one field is required to update",
      });
    }

    const updated = await updateCategoryInDB(id, req.validatedBody);
    if (!updated) {
      return res.status(404).json({
        success: false,
        message: "Waste category not found",
      });
    }

    res.status(200).json({
      success: true,
      message: "Waste category updated successfully",
      data: updated,
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "Another waste category already uses this name",
      });
    }
    res.status(500).json({
      success: false,
      message: "Failed to update waste category",
      error: error.message,
    });
  }
}

export async function deleteOrDeactivateCategory(req, res) {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid category ID",
      });
    }

    const existing = await getCategoryByIdFromDB(id);
    if (!existing) {
      return res.status(404).json({
        success: false,
        message: "Waste category not found",
      });
    }

    const used = await isCategoryUsedInRequests(id);
    if (used) {
      const deactivated = await updateCategoryInDB(id, { isActive: false });
      return res.status(200).json({
        success: true,
        action: "deactivated",
        message:
          "Category is referenced by existing collection requests and was safely deactivated instead of deleted.",
        data: deactivated,
      });
    }

    await deleteCategoryFromDB(id);
    res.status(200).json({
      success: true,
      action: "deleted",
      message: "Unused waste category deleted permanently",
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Failed to delete waste category",
      error: error.message,
    });
  }
}
