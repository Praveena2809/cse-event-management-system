import express from "express";
import { createUser, deleteUser, listUsers, updateUserRole } from "../controllers/adminController.js";
import {
  closeAcademicYearNow,
  getAcademicCalendar,
  updateAcademicCalendar,
} from "../controllers/academicCalendarController.js";
import { protect, requireRole } from "../middleware/authMiddleware.js";

const router = express.Router();

router.get("/users", protect, requireRole("admin"), listUsers);
router.post("/users", protect, requireRole("admin"), createUser);
router.patch("/users/:id/role", protect, requireRole("admin"), updateUserRole);
router.delete("/users/:id", protect, requireRole("admin"), deleteUser);

// Academic calendar: drives automatic year promotion of students
router.get("/academic-calendar", protect, requireRole("admin"), getAcademicCalendar);
router.put("/academic-calendar", protect, requireRole("admin"), updateAcademicCalendar);
router.post("/academic-calendar/close-year", protect, requireRole("admin"), closeAcademicYearNow);

export default router;

