import express from "express";
import { verifyToken } from "../../middleware/verifyToken.js";
import { verifyAdmin, verifyCustomer } from "../../middleware/verifyRole.js";
import { validateBody } from "../../middleware/validateRequest.js";
import {
  createCheckoutSessionSchema,
  markCancelledSchema,
  verifyCheckoutSchema,
} from "./validation.js";
import {
  createCheckoutSession,
  getPaymentById,
  listAllPaymentsAdmin,
  listMyPayments,
  markCheckoutCancelled,
  verifyCheckoutPayment,
} from "./controller.js";

const router = express.Router();

router.use(verifyToken);

// Stripe checkout & server-side verification
router.post(
  "/create-checkout-session",
  verifyCustomer,
  validateBody(createCheckoutSessionSchema),
  createCheckoutSession
);
router.post(
  "/checkout-verify",
  verifyCustomer,
  validateBody(verifyCheckoutSchema),
  verifyCheckoutPayment
);
router.post(
  "/mark-cancelled",
  verifyCustomer,
  validateBody(markCancelledSchema),
  markCheckoutCancelled
);

// Payment history & details
router.get("/my", verifyCustomer, listMyPayments);
router.get("/", verifyAdmin, listAllPaymentsAdmin);
router.get("/:id", getPaymentById);

export default router;
