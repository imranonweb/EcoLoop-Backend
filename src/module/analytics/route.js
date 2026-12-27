import express from "express";
import { verifyToken } from "../../middleware/verifyToken.js";
import {
  verifyAdmin,
  verifyCustomer,
  verifyOperator,
} from "../../middleware/verifyRole.js";
import {
  getAdminAnalytics,
  getCustomerAnalytics,
  getOperatorAnalytics,
} from "./controller.js";

const router = express.Router();

router.use(verifyToken);

router.get("/customer", verifyCustomer, getCustomerAnalytics);
router.get("/operator", verifyOperator, getOperatorAnalytics);
router.get("/admin", verifyAdmin, getAdminAnalytics);

export default router;
