import express from "express";
import { verifyToken } from "../../middleware/verifyToken.js";
import { verifyAdmin } from "../../middleware/verifyRole.js";
import { validateBody } from "../../middleware/validateRequest.js";
import { createCategorySchema, updateCategorySchema } from "./validation.js";
import {
  createCategory,
  deleteOrDeactivateCategory,
  getSingleCategory,
  listActiveCategories,
  listAllCategoriesAdmin,
  updateCategory,
} from "./controller.js";

const router = express.Router();

// Public routes for website & customer selection
router.get("/active", listActiveCategories);

// Admin CRUD routes
router.get("/", verifyToken, verifyAdmin, listAllCategoriesAdmin);
router.get("/:id", getSingleCategory);
router.post(
  "/",
  verifyToken,
  verifyAdmin,
  validateBody(createCategorySchema),
  createCategory
);
router.patch(
  "/:id",
  verifyToken,
  verifyAdmin,
  validateBody(updateCategorySchema),
  updateCategory
);
router.delete("/:id", verifyToken, verifyAdmin, deleteOrDeactivateCategory);

export default router;
