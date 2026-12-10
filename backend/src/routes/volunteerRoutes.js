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
  myTasks,
  mySignups,
  removeSignup,
  reviewSignup,
  setSignupTasks,
  signUp,
  updateSlot,
  verifyVolunteerCertificate,
  volunteerEventAccess,
  volunteerQrAccess,
  volunteerRegistrationAccess,
  volunteerSubeventAccess,
} from "../controllers/volunteerController.js";
import { getAttendanceSheet, markAttendanceByQr, setManualAttendance } from "../controllers/registrationController.js";
import {
  getCertificateTemplate,
  previewCertificateTemplate,
  resetCertificateTemplate,
  saveCertificateTemplate,
  uploadCertificateBackground,
} from "../controllers/certificateTemplateController.js";
import { COORDINATOR_ROLES, STUDENT_ROLES, protect, requireRole } from "../middleware/authMiddleware.js";
import { imageUpload } from "../utils/upload.js";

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

// accepted volunteers doing the tasks the event team gave them
// (each access check confirms the task for that event)
router.get("/tasks", protect, STUDENTS, myTasks);
router.get("/tasks/subevents/:subeventId/attendance", protect, STUDENTS, volunteerSubeventAccess, getAttendanceSheet);
router.put("/tasks/registrations/:id/attendance", protect, STUDENTS, volunteerRegistrationAccess, setManualAttendance);
router.post("/tasks/attendance/scan", protect, STUDENTS, volunteerQrAccess, markAttendanceByQr);
router.get("/tasks/events/:id/certificate-template", protect, STUDENTS, volunteerEventAccess, getCertificateTemplate);
router.put("/tasks/events/:id/certificate-template", protect, STUDENTS, volunteerEventAccess, saveCertificateTemplate);
router.delete("/tasks/events/:id/certificate-template", protect, STUDENTS, volunteerEventAccess, resetCertificateTemplate);
router.post("/tasks/events/:id/certificate-template/preview", protect, STUDENTS, volunteerEventAccess, previewCertificateTemplate);
router.post(
  "/tasks/events/:id/certificate-template/background",
  protect,
  STUDENTS,
  volunteerEventAccess,
  imageUpload.single("background"),
  uploadCertificateBackground
);

// event team (the controller checks the event)
router.get("/manage", protect, TEAM, listManagedSlots);
router.post("/slots", protect, TEAM, createSlot);
router.put("/slots/:id", protect, TEAM, updateSlot);
router.delete("/slots/:id", protect, TEAM, deleteSlot);
router.get("/slots/:id/signups", protect, TEAM, listSlotSignups);
router.patch("/signups/:id", protect, TEAM, markSignup);
router.patch("/signups/:id/review", protect, TEAM, reviewSignup);
router.put("/signups/:id/tasks", protect, TEAM, setSignupTasks);
router.delete("/signups/:id", protect, TEAM, removeSignup);

export default router;
