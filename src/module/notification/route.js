import express from "express";
import { verifyToken } from "../../middleware/verifyToken.js";
import {
  listMyNotifications,
  markAllMyNotificationsAsRead,
  markNotificationAsRead,
} from "./controller.js";

const router = express.Router();

router.use(verifyToken);

router.get("/", listMyNotifications);
router.patch("/read-all", markAllMyNotificationsAsRead);
router.patch("/:id/read", markNotificationAsRead);

export default router;
