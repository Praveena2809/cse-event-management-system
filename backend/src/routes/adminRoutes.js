import express from "express";
import { createUser, deleteUser, listUsers, updateParticipantType, updateUserRole } from "../controllers/adminController.js";
import {
  closeAcademicYearNow,
  getAcademicCalendar,
  updateAcademicCalendar,
} from "../controllers/academicCalendarController.js";
import { protect, requireRole } from "../middleware/authMiddleware.js";

const router = express.Router();

// HOD reads the list too (to correct student types)
router.get("/users", protect, requireRole("admin", "hod"), listUsers);
router.post("/users", protect, requireRole("admin"), createUser);
router.patch("/users/:id/role", protect, requireRole("admin"), updateUserRole);
router.delete("/users/:id", protect, requireRole("admin"), deleteUser);
// student type (CEG CSE / other CEG dept / other college / external): HOD or admin
router.patch("/users/:id/participant-type", protect, requireRole("admin", "hod"), updateParticipantType);

// Academic calendar: drives automatic year promotion of students
router.get("/academic-calendar", protect, requireRole("admin"), getAcademicCalendar);
router.put("/academic-calendar", protect, requireRole("admin"), updateAcademicCalendar);
router.post("/academic-calendar/close-year", protect, requireRole("admin"), closeAcademicYearNow);

export default router;

