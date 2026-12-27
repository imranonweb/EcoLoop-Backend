import express from "express";
import { createRateLimiter } from "../../middleware/rateLimit.js";
import { validateBody } from "../../middleware/validateRequest.js";
import { aiChatSchema } from "./validation.js";
import { chatWithWasteAssistant } from "./controller.js";

const router = express.Router();

const aiLimiter = createRateLimiter({
  windowMs: 60_000,
  maxRequests: 20,
});

router.post(
  "/chat",
  aiLimiter,
  validateBody(aiChatSchema),
  chatWithWasteAssistant
);

export default router;
