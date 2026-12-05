import express from "express";

import {
  createAnnouncement,
  getAnnouncements,
  deleteAnnouncement,
  getAnnouncementById,
} from "../controllers/announcementController.js";

import {
    protect,
    requireRole,
    COORDINATOR_ROLES,
  } from "../middleware/authMiddleware.js";

const router =
  express.Router();

router.post(
  "/",
  protect,
  createAnnouncement
);

router.get(
  "/",
  protect,
  getAnnouncements
);
// Same visibility rules as the list; not-visible => 404
router.get(
  "/:id",
  protect,
  getAnnouncementById
);

router.delete(
    "/:id",
    protect,
    requireRole(
      ...COORDINATOR_ROLES,
      "hod",
      "admin"
    ),
    deleteAnnouncement
  );

export default router;