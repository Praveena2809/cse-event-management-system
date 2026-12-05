import express from "express";
import {
  cancelSignup,
  createSlot,
  deleteSlot,
  downloadVolunteerCertificate,
  listManagedSlots,
  listOpenSlots,
  listSlotSignups,
  markSignup,
  mySignups,
  signUp,
  updateSlot,
  verifyVolunteerCertificate,
} from "../controllers/volunteerController.js";
import { COORDINATOR_ROLES, STUDENT_ROLES, protect, requireRole } from "../middleware/authMiddleware.js";

const router = express.Router();
const TEAM = requireRole(...COORDINATOR_ROLES, "hod");
const STUDENTS = requireRole(...STUDENT_ROLES);

// public
router.get("/verify/:token", verifyVolunteerCertificate);

// students
router.get("/slots", protect, STUDENTS, listOpenSlots);
router.post("/slots/:id/signup", protect, STUDENTS, signUp);
router.get("/me", protect, STUDENTS, mySignups);
router.patch("/signups/:id/cancel", protect, STUDENTS, cancelSignup);
router.get("/signups/:id/certificate", protect, STUDENTS, downloadVolunteerCertificate);

// event team (the controller checks the event)
router.get("/manage", protect, TEAM, listManagedSlots);
router.post("/slots", protect, TEAM, createSlot);
router.put("/slots/:id", protect, TEAM, updateSlot);
router.delete("/slots/:id", protect, TEAM, deleteSlot);
router.get("/slots/:id/signups", protect, TEAM, listSlotSignups);
router.patch("/signups/:id", protect, TEAM, markSignup);

export default router;
