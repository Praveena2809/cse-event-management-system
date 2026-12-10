import express from "express";
import { checkAvailability, createVenue, deleteVenue, listVenues, updateVenue } from "../controllers/venueController.js";
import { protect, requireRole } from "../middleware/authMiddleware.js";

const router = express.Router();

router.get("/", listVenues);
router.get("/availability", protect, requireRole("coordinator", "head_coordinator", "faculty", "admin", "hod"), checkAvailability);

router.post("/", protect, requireRole("admin"), createVenue);
router.patch("/:id", protect, requireRole("admin"), updateVenue);
router.delete("/:id", protect, requireRole("admin"), deleteVenue);

export default router;

