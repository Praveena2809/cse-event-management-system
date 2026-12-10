import express from "express";
import { departmentCalendar, feed, getFeed, resetFeed, sessionIcs } from "../controllers/calendarController.js";
import { protect, requireRole, COORDINATOR_ROLES } from "../middleware/authMiddleware.js";

const router = express.Router();

router.get("/feed", protect, getFeed);
router.post("/feed/reset", protect, resetFeed);
router.get("/department", protect, requireRole(...COORDINATOR_ROLES, "hod", "admin"), departmentCalendar);
router.get("/subevents/:id", sessionIcs); // ":id" or ":id.ics"
router.get("/:token", feed); // "<token>.ics" (public: the token is the secret)

export default router;
