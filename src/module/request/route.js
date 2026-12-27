import express from "express";
import { verifyToken } from "../../middleware/verifyToken.js";
import {
  requireRoles,
  verifyAdmin,
  verifyCustomer,
  verifyOperator,
} from "../../middleware/verifyRole.js";
import { validateBody } from "../../middleware/validateRequest.js";
import {
  approveRequestSchema,
  createRequestSchema,
  reassignOperatorSchema,
  recordCollectionSchema,
  recordRecyclingSchema,
  rejectRequestSchema,
  schedulePickupSchema,
} from "./validation.js";
import {
  approveAndAssignRequest,
  cancelCollectionRequest,
  completeCollectionRequest,
  confirmFinalFee,
  confirmPickupSchedule,
  createCollectionRequest,
  deleteRequestAdmin,
  getRequestById,
  listAllRequestsAdmin,
  listAssignedRequests,
  listMyRequests,
  reassignOperator,
  recordRecyclingProcessing,
  recordWasteCollection,
  rejectCollectionRequest,
} from "./controller.js";

const router = express.Router();

router.use(verifyToken);

// Customer routes
router.post(
  "/",
  verifyCustomer,
  validateBody(createRequestSchema),
  createCollectionRequest
);
router.get("/my", verifyCustomer, listMyRequests);

// Operator listing
router.get("/assigned", verifyOperator, listAssignedRequests);

// Admin listing
router.get("/", verifyAdmin, listAllRequestsAdmin);

// Single request detail (Admin, owning Customer, or assigned Operator)
router.get("/:id", getRequestById);

// Shared cancellation before collection starts (Customer or Admin)
router.patch(
  "/:id/cancel",
  requireRoles("customer", "admin"),
  cancelCollectionRequest
);

// Admin workflow actions
router.patch(
  "/:id/approve",
  verifyAdmin,
  validateBody(approveRequestSchema),
  approveAndAssignRequest
);
router.patch(
  "/:id/reassign",
  verifyAdmin,
  validateBody(reassignOperatorSchema),
  reassignOperator
);
router.patch(
  "/:id/reject",
  verifyAdmin,
  validateBody(rejectRequestSchema),
  rejectCollectionRequest
);
router.delete("/:id", verifyAdmin, deleteRequestAdmin);

// Operator workflow actions
router.patch(
  "/:id/schedule",
  verifyOperator,
  validateBody(schedulePickupSchema),
  confirmPickupSchedule
);
router.patch(
  "/:id/collect",
  verifyOperator,
  validateBody(recordCollectionSchema),
  recordWasteCollection
);
router.patch("/:id/confirm-fee", verifyOperator, confirmFinalFee);
router.patch(
  "/:id/recycling",
  verifyOperator,
  validateBody(recordRecyclingSchema),
  recordRecyclingProcessing
);
router.patch("/:id/complete", verifyOperator, completeCollectionRequest);

export default router;
