import express from "express";
import { verifyToken } from "../../middleware/verifyToken.js";
import { verifyAdmin } from "../../middleware/verifyRole.js";
import { validateBody } from "../../middleware/validateRequest.js";
import {
  createRecyclingCenterSchema,
  updateRecyclingCenterSchema,
} from "./validation.js";
import {
  createRecyclingCenter,
  deleteOrDeactivateRecyclingCenter,
  listActiveRecyclingCenters,
  listAllRecyclingCentersAdmin,
  updateRecyclingCenter,
} from "./controller.js";

const router = express.Router();

router.get("/active", verifyToken, listActiveRecyclingCenters);
router.get("/", verifyToken, verifyAdmin, listAllRecyclingCentersAdmin);
router.post(
  "/",
  verifyToken,
  verifyAdmin,
  validateBody(createRecyclingCenterSchema),
  createRecyclingCenter
);
router.patch(
  "/:id",
  verifyToken,
  verifyAdmin,
  validateBody(updateRecyclingCenterSchema),
  updateRecyclingCenter
);
router.delete(
  "/:id",
  verifyToken,
  verifyAdmin,
  deleteOrDeactivateRecyclingCenter
);

export default router;
