import express from "express";
import { getFlagship, updateFlagship } from "../controllers/siteController.js";
import { protect, requireRole } from "../middleware/authMiddleware.js";

const router = express.Router();

router.get("/flagship", getFlagship);
router.put("/flagship", protect, requireRole("head_coordinator", "hod", "admin"), updateFlagship);

export default router;
