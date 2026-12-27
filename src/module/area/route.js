import express from "express";
import { verifyToken } from "../../middleware/verifyToken.js";
import { verifyAdmin } from "../../middleware/verifyRole.js";
import { validateBody } from "../../middleware/validateRequest.js";
import { createAreaSchema, updateAreaSchema } from "./validation.js";
import {
  createArea,
  deleteOrDeactivateArea,
  listActiveAreas,
  listAllAreasAdmin,
  updateArea,
} from "./controller.js";

const router = express.Router();

router.get("/active", listActiveAreas);
router.get("/", verifyToken, verifyAdmin, listAllAreasAdmin);
router.post(
  "/",
  verifyToken,
  verifyAdmin,
  validateBody(createAreaSchema),
  createArea
);
router.patch(
  "/:id",
  verifyToken,
  verifyAdmin,
  validateBody(updateAreaSchema),
  updateArea
);
router.delete("/:id", verifyToken, verifyAdmin, deleteOrDeactivateArea);

export default router;
