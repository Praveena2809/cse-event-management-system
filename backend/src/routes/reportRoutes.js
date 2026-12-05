import express from "express";
import { departmentReport } from "../controllers/reportController.js";
import { protect, requireRole } from "../middleware/authMiddleware.js";

const router = express.Router();

// ?from=YYYY-MM-DD&to=YYYY-MM-DD&format=json|csv|pdf
router.get("/department", protect, requireRole("hod", "head_coordinator"), departmentReport);

export default router;
