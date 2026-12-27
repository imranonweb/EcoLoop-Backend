import { isValidObjectId } from "../../middleware/validateRequest.js";
import { findAuthUserById, sanitizeUserDoc } from "../../utils/userLookup.js";
import { generateRequestNumber } from "../../utils/requestNumber.js";
import { notifyAllAdmins, notifyUser } from "../../utils/notificationHelper.js";
import { WasteCategory } from "../category/model.js";
import { ServiceArea } from "../area/model.js";
import { RecyclingCenter } from "../recyclingCenter/model.js";
import {
  createCollectionRequestInDB,
  deleteCollectionRequestFromDB,
  getCollectionRequestByIdFromDB,
  getCollectionRequestDocById,
  hasPaymentRecordsForRequest,
  queryCollectionRequestsFromDB,
} from "./model.js";

const CANCELLABLE_STATUSES = new Set(["REQUESTED", "APPROVED", "SCHEDULED"]);
const REJECTABLE_STATUSES = new Set(["REQUESTED", "APPROVED", "SCHEDULED"]);
const REASSIGNABLE_STATUSES = new Set(["APPROVED", "SCHEDULED"]);

function roundMoney(value) {
  return Math.round((Number(value) + Number.EPSILON) * 100) / 100;
}

// 1. Customer: Create Waste Collection Request
export async function createCollectionRequest(req, res) {
  try {
    const {
      items,
      pickupAddress,
      serviceAreaId,
      preferredDate,
      preferredTimeSlot,
      instructions,
    } = req.validatedBody;

    // Validate active service area
    const area = await ServiceArea.findOne({
      _id: serviceAreaId,
      isActive: true,
    }).lean();
    if (!area) {
      return res.status(400).json({
        success: false,
        message: "Selected service area is invalid or currently inactive",
      });
    }

    // Deduplicate category IDs and verify all are active in DB
    const uniqueCategoryIds = [...new Set(items.map((item) => item.categoryId))];
    if (uniqueCategoryIds.length !== items.length) {
      return res.status(400).json({
        success: false,
        message: "Duplicate waste categories cannot be selected in one request",
      });
    }

    const dbCategories = await WasteCategory.find({
      _id: { $in: uniqueCategoryIds },
      isActive: true,
    }).lean();

    if (dbCategories.length !== uniqueCategoryIds.length) {
      return res.status(400).json({
        success: false,
        message:
          "One or more selected waste categories are unavailable or inactive",
      });
    }

    const categoryMap = new Map(
      dbCategories.map((cat) => [cat._id.toString(), cat])
    );

    // Snapshot Admin-defined unit prices and calculate estimated fee on backend
    let estimatedFee = 0;
    const snapshotItems = items.map((item) => {
      const cat = categoryMap.get(item.categoryId);
      estimatedFee += item.estimatedWeightKg * cat.pricePerKg;
      return {
        categoryId: cat._id.toString(),
        categoryName: cat.name,
        categoryImage: cat.image || "",
        unitPricePerKg: cat.pricePerKg,
        estimatedWeightKg: Number(item.estimatedWeightKg),
        actualWeightKg: null,
        description: item.description || "",
        wasteImage: item.wasteImage || "",
        recyclableWeightKg: null,
        nonRecyclableWeightKg: null,
        recyclingCenterId: "",
        recyclingCenterName: "",
        processingNotes: "",
        processingStatus: "PENDING",
      };
    });

    estimatedFee = roundMoney(estimatedFee);

    const requestNumber = generateRequestNumber();

    const created = await createCollectionRequestInDB({
      requestNumber,
      customerId: req.user.id,
      customerName: req.user.name,
      customerEmail: req.user.email,
      customerPhone: req.user.phone || "",
      items: snapshotItems,
      pickupAddress,
      serviceAreaId: area._id.toString(),
      serviceAreaName: area.name,
      city: area.city,
      preferredDate: new Date(preferredDate),
      preferredTimeSlot,
      instructions: instructions || "",
      estimatedFee,
      finalFee: null,
      requestStatus: "REQUESTED",
      paymentStatus: "UNPAID",
    });

    await notifyAllAdmins({
      title: "New Waste Collection Request",
      message: `${req.user.name} submitted pickup request ${requestNumber} (${area.name}, ${area.city}).`,
      type: "NEW_REQUEST",
      relatedRequestId: created._id.toString(),
    });

    res.status(201).json({
      success: true,
      message: "Waste collection request submitted successfully",
      data: created,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Failed to create collection request",
      error: error.message,
    });
  }
}

// 2. Customer: List Own Requests
export async function listMyRequests(req, res) {
  try {
    const {
      search = "",
      status = "all",
      paymentStatus = "all",
      sort = "newest",
      page = "1",
      limit = "10",
    } = req.query;

    const result = await queryCollectionRequestsFromDB({
      baseFilter: { customerId: req.user.id },
      search: String(search).trim(),
      searchFields: ["requestNumber", "serviceAreaName", "pickupAddress"],
      requestStatus: String(status),
      paymentStatus: String(paymentStatus),
      sort: String(sort),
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
      message: "Failed to fetch your collection requests",
      error: error.message,
    });
  }
}

// 3. Operator: List Own Assigned Requests (Challenge 1 + Ownership)
export async function listAssignedRequests(req, res) {
  try {
    const {
      search = "",
      status = "all",
      paymentStatus = "all",
      sort = "newest",
      page = "1",
      limit = "10",
    } = req.query;

    const result = await queryCollectionRequestsFromDB({
      baseFilter: { assignedOperatorId: req.user.id },
      search: String(search).trim(),
      searchFields: [
        "requestNumber",
        "customerName",
        "pickupAddress",
        "serviceAreaName",
      ],
      requestStatus: String(status),
      paymentStatus: String(paymentStatus),
      sort: String(sort),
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
      message: "Failed to fetch assigned collection requests",
      error: error.message,
    });
  }
}

// 4. Admin: List All Requests (Challenge 1)
export async function listAllRequestsAdmin(req, res) {
  try {
    const {
      search = "",
      status = "all",
      paymentStatus = "all",
      areaId = "all",
      operatorId = "all",
      sort = "newest",
      page = "1",
      limit = "10",
    } = req.query;

    const result = await queryCollectionRequestsFromDB({
      baseFilter: {},
      search: String(search).trim(),
      searchFields: [
        "requestNumber",
        "customerName",
        "customerEmail",
        "serviceAreaName",
        "assignedOperatorName",
      ],
      requestStatus: String(status),
      paymentStatus: String(paymentStatus),
      areaId: String(areaId),
      operatorId: String(operatorId),
      sort: String(sort),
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
      message: "Failed to fetch collection requests",
      error: error.message,
    });
  }
}

// 5. Get Single Request Details (Challenge 2 Resource Ownership)
export async function getRequestById(req, res) {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid collection request ID",
      });
    }

    const request = await getCollectionRequestByIdFromDB(id);
    if (!request) {
      return res.status(404).json({
        success: false,
        message: "Collection request not found",
      });
    }

    const role = req.user.role;
    if (role === "customer" && String(request.customerId) !== String(req.user.id)) {
      return res.status(403).json({
        success: false,
        message: "You do not have permission to view this request",
      });
    }

    if (
      role === "operator" &&
      String(request.assignedOperatorId) !== String(req.user.id)
    ) {
      return res.status(403).json({
        success: false,
        message: "This request is not assigned to you",
      });
    }

    res.status(200).json({
      success: true,
      data: request,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Failed to fetch collection request details",
      error: error.message,
    });
  }
}

// 6. Customer or Admin: Cancel Request (before collection starts)
export async function cancelCollectionRequest(req, res) {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid collection request ID",
      });
    }

    const doc = await getCollectionRequestDocById(id);
    if (!doc) {
      return res.status(404).json({
        success: false,
        message: "Collection request not found",
      });
    }

    if (
      req.user.role === "customer" &&
      String(doc.customerId) !== String(req.user.id)
    ) {
      return res.status(403).json({
        success: false,
        message: "You can only cancel your own collection requests",
      });
    }

    if (!CANCELLABLE_STATUSES.has(doc.requestStatus)) {
      return res.status(400).json({
        success: false,
        message: `Requests in status "${doc.requestStatus}" can no longer be cancelled`,
      });
    }

    doc.requestStatus = "CANCELLED";
    doc.cancelledBy = req.user.role;
    await doc.save();

    if (req.user.role === "customer") {
      await notifyAllAdmins({
        title: "Pickup Request Cancelled",
        message: `Customer ${doc.customerName} cancelled request ${doc.requestNumber}.`,
        type: "REQUEST_CANCELLED",
        relatedRequestId: doc._id.toString(),
      });
      if (doc.assignedOperatorId) {
        await notifyUser({
          userId: doc.assignedOperatorId,
          title: "Assigned Pickup Cancelled",
          message: `Request ${doc.requestNumber} was cancelled by the Customer.`,
          type: "REQUEST_CANCELLED",
          relatedRequestId: doc._id.toString(),
        });
      }
    } else {
      await notifyUser({
        userId: doc.customerId,
        title: "Pickup Request Cancelled",
        message: `Request ${doc.requestNumber} was cancelled by an Administrator.`,
        type: "REQUEST_CANCELLED",
        relatedRequestId: doc._id.toString(),
      });
      if (doc.assignedOperatorId) {
        await notifyUser({
          userId: doc.assignedOperatorId,
          title: "Assigned Pickup Cancelled",
          message: `Request ${doc.requestNumber} was cancelled by an Administrator.`,
          type: "REQUEST_CANCELLED",
          relatedRequestId: doc._id.toString(),
        });
      }
    }

    res.status(200).json({
      success: true,
      message: "Collection request cancelled successfully",
      data: doc,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Failed to cancel collection request",
      error: error.message,
    });
  }
}

// 7. Admin: Approve & Assign Active Operator
export async function approveAndAssignRequest(req, res) {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid collection request ID",
      });
    }

    const doc = await getCollectionRequestDocById(id);
    if (!doc) {
      return res.status(404).json({
        success: false,
        message: "Collection request not found",
      });
    }

    if (doc.requestStatus !== "REQUESTED") {
      return res.status(400).json({
        success: false,
        message: `Only REQUESTED pickups can be approved (current status: ${doc.requestStatus})`,
      });
    }

    const operatorDoc = await findAuthUserById(req.validatedBody.operatorId);
    if (!operatorDoc || operatorDoc.role !== "operator" || operatorDoc.isActive === false) {
      return res.status(400).json({
        success: false,
        message: "Selected Operator is invalid or inactive",
      });
    }

    const op = sanitizeUserDoc(operatorDoc);
    doc.assignedOperatorId = op.id;
    doc.assignedOperatorName = op.name;
    doc.assignedOperatorEmail = op.email;
    doc.assignedOperatorPhone = op.phone || "";
    doc.requestStatus = "APPROVED";
    await doc.save();

    await Promise.all([
      notifyUser({
        userId: doc.customerId,
        title: "Pickup Request Approved",
        message: `Your request ${doc.requestNumber} has been approved and assigned to Operator ${op.name}.`,
        type: "REQUEST_APPROVED",
        relatedRequestId: doc._id.toString(),
      }),
      notifyUser({
        userId: op.id,
        title: "New Pickup Assigned",
        message: `Admin assigned request ${doc.requestNumber} (${doc.serviceAreaName}) to you.`,
        type: "REQUEST_APPROVED",
        relatedRequestId: doc._id.toString(),
      }),
    ]);

    res.status(200).json({
      success: true,
      message: "Request approved and Operator assigned successfully",
      data: doc,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Failed to approve request",
      error: error.message,
    });
  }
}

// 8. Admin: Reassign Operator before collection starts
export async function reassignOperator(req, res) {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid collection request ID",
      });
    }

    const doc = await getCollectionRequestDocById(id);
    if (!doc) {
      return res.status(404).json({
        success: false,
        message: "Collection request not found",
      });
    }

    if (!REASSIGNABLE_STATUSES.has(doc.requestStatus)) {
      return res.status(400).json({
        success: false,
        message: "Operators can only be reassigned before collection starts",
      });
    }

    const operatorDoc = await findAuthUserById(req.validatedBody.operatorId);
    if (!operatorDoc || operatorDoc.role !== "operator" || operatorDoc.isActive === false) {
      return res.status(400).json({
        success: false,
        message: "Selected Operator is invalid or inactive",
      });
    }

    const op = sanitizeUserDoc(operatorDoc);
    doc.assignedOperatorId = op.id;
    doc.assignedOperatorName = op.name;
    doc.assignedOperatorEmail = op.email;
    doc.assignedOperatorPhone = op.phone || "";
    await doc.save();

    await Promise.all([
      notifyUser({
        userId: op.id,
        title: "Pickup Request Reassigned to You",
        message: `Admin reassigned request ${doc.requestNumber} (${doc.serviceAreaName}) to you.`,
        type: "OPERATOR_REASSIGNED",
        relatedRequestId: doc._id.toString(),
      }),
      notifyUser({
        userId: doc.customerId,
        title: "Assigned Operator Updated",
        message: `Operator ${op.name} is now assigned to your pickup ${doc.requestNumber}.`,
        type: "OPERATOR_REASSIGNED",
        relatedRequestId: doc._id.toString(),
      }),
    ]);

    res.status(200).json({
      success: true,
      message: "Operator reassigned successfully",
      data: doc,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Failed to reassign Operator",
      error: error.message,
    });
  }
}

// 9. Admin: Reject Request before collection starts
export async function rejectCollectionRequest(req, res) {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid collection request ID",
      });
    }

    const doc = await getCollectionRequestDocById(id);
    if (!doc) {
      return res.status(404).json({
        success: false,
        message: "Collection request not found",
      });
    }

    if (!REJECTABLE_STATUSES.has(doc.requestStatus)) {
      return res.status(400).json({
        success: false,
        message: "Requests cannot be rejected after waste collection has started",
      });
    }

    doc.requestStatus = "REJECTED";
    doc.rejectionReason = req.validatedBody.rejectionReason;
    await doc.save();

    await notifyUser({
      userId: doc.customerId,
      title: "Pickup Request Rejected",
      message: `Your request ${doc.requestNumber} was rejected. Reason: ${doc.rejectionReason}`,
      type: "REQUEST_REJECTED",
      relatedRequestId: doc._id.toString(),
    });

    res.status(200).json({
      success: true,
      message: "Collection request rejected",
      data: doc,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Failed to reject collection request",
      error: error.message,
    });
  }
}

// 10. Admin: Safe Delete Request (forbidden if collection or payment records exist)
export async function deleteRequestAdmin(req, res) {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid collection request ID",
      });
    }

    const existing = await getCollectionRequestByIdFromDB(id);
    if (!existing) {
      return res.status(404).json({
        success: false,
        message: "Collection request not found",
      });
    }

    const hasPayments = await hasPaymentRecordsForRequest(id);
    const hasCollectionData =
      Boolean(existing.collectedAt) ||
      existing.finalFee !== null ||
      existing.paymentStatus !== "UNPAID" ||
      !["REJECTED", "CANCELLED"].includes(existing.requestStatus);

    if (hasPayments || hasCollectionData) {
      return res.status(400).json({
        success: false,
        message:
          "Cannot delete requests that are active or contain collection/payment records.",
      });
    }

    await deleteCollectionRequestFromDB(id);
    res.status(200).json({
      success: true,
      message: "Uncollected cancelled/rejected request deleted",
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Failed to delete request",
      error: error.message,
    });
  }
}

// 11. Operator: Confirm Pickup Schedule -> SCHEDULED
export async function confirmPickupSchedule(req, res) {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid collection request ID",
      });
    }

    const doc = await getCollectionRequestDocById(id);
    if (!doc) {
      return res.status(404).json({
        success: false,
        message: "Collection request not found",
      });
    }

    if (String(doc.assignedOperatorId) !== String(req.user.id)) {
      return res.status(403).json({
        success: false,
        message: "You can only schedule requests assigned to you",
      });
    }

    if (!["APPROVED", "SCHEDULED"].includes(doc.requestStatus)) {
      return res.status(400).json({
        success: false,
        message: `Cannot confirm schedule when request is "${doc.requestStatus}"`,
      });
    }

    doc.confirmedPickupDate = new Date(req.validatedBody.confirmedPickupDate);
    doc.confirmedTimeSlot = req.validatedBody.confirmedTimeSlot;
    doc.requestStatus = "SCHEDULED";
    await doc.save();

    await notifyUser({
      userId: doc.customerId,
      title: "Pickup Schedule Confirmed",
      message: `Operator ${req.user.name} confirmed pickup for ${doc.requestNumber} (${doc.confirmedTimeSlot}).`,
      type: "PICKUP_SCHEDULED",
      relatedRequestId: doc._id.toString(),
    });

    res.status(200).json({
      success: true,
      message: "Pickup schedule confirmed successfully",
      data: doc,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Failed to confirm pickup schedule",
      error: error.message,
    });
  }
}

// 12. Operator: Record Waste Collection (Actual Weights) -> COLLECTED + backend Final Fee calculation
export async function recordWasteCollection(req, res) {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid collection request ID",
      });
    }

    const doc = await getCollectionRequestDocById(id);
    if (!doc) {
      return res.status(404).json({
        success: false,
        message: "Collection request not found",
      });
    }

    if (String(doc.assignedOperatorId) !== String(req.user.id)) {
      return res.status(403).json({
        success: false,
        message: "You can only record collections assigned to you",
      });
    }

    if (!["SCHEDULED", "COLLECTED"].includes(doc.requestStatus)) {
      return res.status(400).json({
        success: false,
        message: `Collection weights can only be recorded after scheduling (current: ${doc.requestStatus})`,
      });
    }

    const submittedMap = new Map(
      req.validatedBody.items.map((item) => [
        String(item.categoryId),
        Number(item.actualWeightKg),
      ])
    );

    // Every selected waste category must have a valid positive actual weight
    let computedFinalFee = 0;
    for (const item of doc.items) {
      const actualKg = submittedMap.get(String(item.categoryId));
      if (actualKg === undefined || Number.isNaN(actualKg) || actualKg <= 0) {
        return res.status(400).json({
          success: false,
          message: `Actual collected weight (> 0 kg) is required for ${item.categoryName}`,
        });
      }
      item.actualWeightKg = roundMoney(actualKg);
      // Backend-only fee formula using saved Admin unitPricePerKg
      computedFinalFee += item.actualWeightKg * item.unitPricePerKg;
    }

    doc.finalFee = roundMoney(computedFinalFee);
    doc.collectionProofImage =
      req.validatedBody.collectionProofImage || doc.collectionProofImage || null;
    doc.collectionNotes = req.validatedBody.collectionNotes || "";
    doc.collectedAt = req.validatedBody.collectedAt
      ? new Date(req.validatedBody.collectedAt)
      : new Date();
    doc.requestStatus = "COLLECTED";

    await doc.save();

    await notifyUser({
      userId: doc.customerId,
      title: "Waste Collected",
      message: `Operator ${req.user.name} collected your waste for ${doc.requestNumber} and recorded actual weights.`,
      type: "WASTE_COLLECTED",
      relatedRequestId: doc._id.toString(),
    });

    res.status(200).json({
      success: true,
      message:
        "Actual collected weights recorded and final fee calculated on backend",
      data: doc,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Failed to record waste collection",
      error: error.message,
    });
  }
}

// 13. Operator: Confirm Final Fee -> AWAITING_PAYMENT (backend recomputes; read-only prices)
export async function confirmFinalFee(req, res) {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid collection request ID",
      });
    }

    const doc = await getCollectionRequestDocById(id);
    if (!doc) {
      return res.status(404).json({
        success: false,
        message: "Collection request not found",
      });
    }

    if (String(doc.assignedOperatorId) !== String(req.user.id)) {
      return res.status(403).json({
        success: false,
        message: "You can only confirm fees for your assigned requests",
      });
    }

    if (doc.requestStatus !== "COLLECTED") {
      return res.status(400).json({
        success: false,
        message: `Final fee can only be confirmed after collection is recorded (current: ${doc.requestStatus})`,
      });
    }

    // Recompute strictly on backend from actual weights * saved unit prices
    let verifiedTotal = 0;
    for (const item of doc.items) {
      if (item.actualWeightKg === null || item.actualWeightKg <= 0) {
        return res.status(400).json({
          success: false,
          message: `Missing actual weight for ${item.categoryName}`,
        });
      }
      verifiedTotal += item.actualWeightKg * item.unitPricePerKg;
    }

    doc.finalFee = roundMoney(verifiedTotal);
    doc.requestStatus = "AWAITING_PAYMENT";
    await doc.save();

    await notifyUser({
      userId: doc.customerId,
      title: "Final Collection Fee Ready",
      message: `Your final fee for ${doc.requestNumber} is $${doc.finalFee.toFixed(2)}. Please complete payment to begin recycling.`,
      type: "PAYMENT_READY",
      relatedRequestId: doc._id.toString(),
    });

    res.status(200).json({
      success: true,
      message: "Final collection fee confirmed. Customer notified for payment.",
      data: doc,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Failed to confirm final collection fee",
      error: error.message,
    });
  }
}

// 14. Operator: Record Waste Sorting & Recycling (only after PAID)
export async function recordRecyclingProcessing(req, res) {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid collection request ID",
      });
    }

    const doc = await getCollectionRequestDocById(id);
    if (!doc) {
      return res.status(404).json({
        success: false,
        message: "Collection request not found",
      });
    }

    if (String(doc.assignedOperatorId) !== String(req.user.id)) {
      return res.status(403).json({
        success: false,
        message: "You can only process recycling for your assigned requests",
      });
    }

    if (doc.requestStatus !== "PAID" || doc.paymentStatus !== "PAID") {
      return res.status(400).json({
        success: false,
        message:
          "Recycling processing can only be recorded after payment is verified as PAID",
      });
    }

    // Fetch active recycling centers referenced in submission
    const centerIds = [
      ...new Set(
        req.validatedBody.items
          .map((item) => item.recyclingCenterId)
          .filter(Boolean)
      ),
    ];

    const centersMap = new Map();
    if (centerIds.length > 0) {
      const centers = await RecyclingCenter.find({
        _id: { $in: centerIds },
        isActive: true,
      }).lean();
      for (const c of centers) {
        centersMap.set(c._id.toString(), c);
      }
      if (centers.length !== centerIds.length) {
        return res.status(400).json({
          success: false,
          message: "One or more selected recycling centers are invalid or inactive",
        });
      }
    }

    const updatesMap = new Map(
      req.validatedBody.items.map((item) => [String(item.categoryId), item])
    );

    for (const item of doc.items) {
      const incoming = updatesMap.get(String(item.categoryId));
      if (!incoming) continue;

      const actualKg = Number(item.actualWeightKg || 0);
      const recKg = roundMoney(incoming.recyclableWeightKg);
      const nonRecKg = roundMoney(incoming.nonRecyclableWeightKg);

      // Strict §5.2 E Validation: Recyclable + Non-Recyclable === Actual Collected Weight
      if (Math.abs(recKg + nonRecKg - actualKg) > 0.01) {
        return res.status(400).json({
          success: false,
          message: `${item.categoryName}: Recyclable (${recKg} kg) + Non-recyclable (${nonRecKg} kg) must equal Actual Collected Weight (${actualKg} kg)`,
        });
      }

      item.recyclableWeightKg = recKg;
      item.nonRecyclableWeightKg = nonRecKg;
      item.processingNotes = incoming.processingNotes || "";
      item.processingStatus = incoming.processingStatus;

      if (incoming.recyclingCenterId) {
        const center = centersMap.get(incoming.recyclingCenterId);
        item.recyclingCenterId = center._id.toString();
        item.recyclingCenterName = center.name;
      } else {
        item.recyclingCenterId = "";
        item.recyclingCenterName = "";
      }
    }

    await doc.save();

    res.status(200).json({
      success: true,
      message: "Waste sorting and recycling records saved successfully",
      data: doc,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Failed to save recycling records",
      error: error.message,
    });
  }
}

// 15. Operator: Mark Request COMPLETED (only when all categories are PROCESSED)
export async function completeCollectionRequest(req, res) {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid collection request ID",
      });
    }

    const doc = await getCollectionRequestDocById(id);
    if (!doc) {
      return res.status(404).json({
        success: false,
        message: "Collection request not found",
      });
    }

    if (String(doc.assignedOperatorId) !== String(req.user.id)) {
      return res.status(403).json({
        success: false,
        message: "You can only complete your own assigned requests",
      });
    }

    if (doc.requestStatus !== "PAID" || doc.paymentStatus !== "PAID") {
      return res.status(400).json({
        success: false,
        message: "Only PAID requests can be completed",
      });
    }

    const unprocessed = doc.items.filter(
      (item) => item.processingStatus !== "PROCESSED"
    );
    if (unprocessed.length > 0) {
      return res.status(400).json({
        success: false,
        message: `All waste categories must be marked PROCESSED first. Remaining: ${unprocessed.map((u) => u.categoryName).join(", ")}`,
      });
    }

    doc.requestStatus = "COMPLETED";
    doc.completedAt = new Date();
    await doc.save();

    await Promise.all([
      notifyUser({
        userId: doc.customerId,
        title: "Recycling Completed!",
        message: `All waste in request ${doc.requestNumber} has been sorted and processed. View your recycling summary now.`,
        type: "RECYCLING_COMPLETED",
        relatedRequestId: doc._id.toString(),
      }),
      notifyAllAdmins({
        title: "Collection Request Completed",
        message: `Operator ${req.user.name} completed waste processing for ${doc.requestNumber}.`,
        type: "RECYCLING_COMPLETED",
        relatedRequestId: doc._id.toString(),
      }),
    ]);

    res.status(200).json({
      success: true,
      message: "Collection request marked as COMPLETED",
      data: doc,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Failed to complete collection request",
      error: error.message,
    });
  }
}
