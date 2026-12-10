import express from "express";
import {
  addPerformanceNote,
  deletePerformanceNote,
  personPerformance,
  teamPerformance,
} from "../controllers/performanceController.js";
import { protect, requireRole } from "../middleware/authMiddleware.js";

const router = express.Router();

// HOD; head coordinators may read (no notes)
router.get("/", protect, requireRole("hod", "head_coordinator"), teamPerformance);
router.delete("/notes/:noteId", protect, requireRole("hod"), deletePerformanceNote);
router.get("/:userId", protect, requireRole("hod", "head_coordinator"), personPerformance);
router.post("/:userId/notes", protect, requireRole("hod"), addPerformanceNote);

export default router;
