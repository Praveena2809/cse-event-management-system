import express from "express";

import {
  createAnnouncement,
  getAnnouncements,
  deleteAnnouncement,
  getAnnouncementById,
  getMyAnnouncements,
  getSentAnnouncements,
  markAllAnnouncementsRead,
  markAnnouncementRead,
} from "../controllers/announcementController.js";

import {
  protect,
  requireRole,
  COORDINATOR_ROLES,
} from "../middleware/authMiddleware.js";
import { attachmentUpload } from "../utils/upload.js";

const router = express.Router();

// The controller decides which audiences each role may post to.
// Accepts JSON, or multipart with an optional "attachment" file.
router.post(
  "/",
  protect,
  requireRole(...COORDINATOR_ROLES, "hod"),
  attachmentUpload.single("attachment"),
  createAnnouncement
);

// Everything the user may see (HOD/admin: all)
router.get("/", protect, getAnnouncements);

// Inbox (addressed to me, with unread count) and sent history
router.get("/my", protect, getMyAnnouncements);
router.get("/sent", protect, requireRole(...COORDINATOR_ROLES, "hod", "admin"), getSentAnnouncements);
router.patch("/read-all", protect, markAllAnnouncementsRead);
router.patch("/:id/read", protect, markAnnouncementRead);

// Same visibility rules as the list; not-visible => 404
router.get("/:id", protect, getAnnouncementById);

// creator, HOD or admin (checked in the controller)
router.delete(
  "/:id",
  protect,
  requireRole(...COORDINATOR_ROLES, "hod", "admin"),
  deleteAnnouncement
);

export default router;
