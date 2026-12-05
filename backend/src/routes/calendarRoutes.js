import express from "express";
import { feed, getFeed, resetFeed, sessionIcs } from "../controllers/calendarController.js";
import { protect } from "../middleware/authMiddleware.js";

const router = express.Router();

router.get("/feed", protect, getFeed);
router.post("/feed/reset", protect, resetFeed);
router.get("/subevents/:id", sessionIcs); // ":id" or ":id.ics"
router.get("/:token", feed); // "<token>.ics" (public: the token is the secret)

export default router;
