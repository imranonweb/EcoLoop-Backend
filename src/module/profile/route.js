import express from "express";
import { verifyToken } from "../../middleware/verifyToken.js";
import { validateBody } from "../../middleware/validateRequest.js";
import { updateProfileSchema } from "./validation.js";
import { getMyProfile, updateMyProfile } from "./controller.js";

const router = express.Router();

router.get("/", verifyToken, getMyProfile);
router.patch("/", verifyToken, validateBody(updateProfileSchema), updateMyProfile);

export default router;
