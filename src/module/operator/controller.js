import {
  createOperatorAccountInDB,
  deleteOrDeactivateOperatorInDB,
  getActiveOperatorsFromDB,
  getOperatorDetailsWithStatsFromDB,
  getOperatorsPaginatedFromDB,
  updateOperatorInDB,
} from "./model.js";

export async function listActiveOperators(_req, res) {
  try {
    const operators = await getActiveOperatorsFromDB();
    res.status(200).json({
      success: true,
      data: operators,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Failed to fetch active operators",
      error: error.message,
    });
  }
}

export async function listAllOperatorsAdmin(req, res) {
  try {
    const { search = "", status = "all", page = "1", limit = "10" } = req.query;
    const result = await getOperatorsPaginatedFromDB({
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
      message: "Failed to fetch operators",
      error: error.message,
    });
  }
}

export async function getOperatorDetails(req, res) {
  try {
    const { id } = req.params;
    const details = await getOperatorDetailsWithStatsFromDB(id);

    if (!details) {
      return res.status(404).json({
        success: false,
        message: "Operator account not found",
      });
    }

    res.status(200).json({
      success: true,
      data: details,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Failed to fetch operator details",
      error: error.message,
    });
  }
}

export async function createOperator(req, res) {
  try {
    const created = await createOperatorAccountInDB(req.validatedBody);
    res.status(201).json({
      success: true,
      message: "Operator account created successfully",
      data: created,
    });
  } catch (error) {
    const status = error.statusCode || 500;
    res.status(status).json({
      success: false,
      message: error.message || "Failed to create operator account",
    });
  }
}

export async function updateOperator(req, res) {
  try {
    const { id } = req.params;
    if (Object.keys(req.validatedBody).length === 0) {
      return res.status(400).json({
        success: false,
        message: "At least one field is required to update",
      });
    }

    const updated = await updateOperatorInDB(id, req.validatedBody);
    if (!updated) {
      return res.status(404).json({
        success: false,
        message: "Operator account not found",
      });
    }

    res.status(200).json({
      success: true,
      message: "Operator account updated successfully",
      data: updated,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Failed to update operator account",
      error: error.message,
    });
  }
}

export async function deleteOrDeactivateOperator(req, res) {
  try {
    const { id } = req.params;
    const outcome = await deleteOrDeactivateOperatorInDB(id);

    if (!outcome) {
      return res.status(404).json({
        success: false,
        message: "Operator account not found",
      });
    }

    if (outcome.action === "deactivated") {
      return res.status(200).json({
        success: true,
        action: "deactivated",
        message:
          "Operator has existing collection records and was safely deactivated instead of deleted.",
        data: outcome.data,
      });
    }

    res.status(200).json({
      success: true,
      action: "deleted",
      message: "Unused operator account deleted permanently",
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Failed to delete operator account",
      error: error.message,
    });
  }
}
