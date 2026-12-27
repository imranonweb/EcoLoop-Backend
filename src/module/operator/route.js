import express from "express";
import { verifyToken } from "../../middleware/verifyToken.js";
import { verifyAdmin } from "../../middleware/verifyRole.js";
import { validateBody } from "../../middleware/validateRequest.js";
import { createOperatorSchema, updateOperatorSchema } from "./validation.js";
import {
  createOperator,
  deleteOrDeactivateOperator,
  getOperatorDetails,
  listActiveOperators,
  listAllOperatorsAdmin,
  updateOperator,
} from "./controller.js";

const router = express.Router();

// All operator management routes are strictly Admin-only
router.use(verifyToken, verifyAdmin);

router.get("/active", listActiveOperators);
router.get("/", listAllOperatorsAdmin);
router.get("/:id", getOperatorDetails);
router.post("/", validateBody(createOperatorSchema), createOperator);
router.patch("/:id", validateBody(updateOperatorSchema), updateOperator);
router.delete("/:id", deleteOrDeactivateOperator);

export default router;
