import express from "express";
import {
  applicationOptions,
  approveApplication,
  getApplication,
  listApplications,
  myCoordinatorApplication,
  rejectApplication,
  submitCoordinatorApplication,
  downloadProof,
} from "../controllers/coordinatorApplicationController.js";
import { friendlyUpload, privateDocUpload } from "../utils/privateUpload.js";

// proof documents: up to 5 of each kind, PDF/PNG/JPG, 5 MB each
const proofUpload = friendlyUpload(
  privateDocUpload("applications").fields([
    { name: "achievementProofs", maxCount: 5 },
    { name: "experienceProofs", maxCount: 5 },
  ])
);
import { protect, requireRole } from "../middleware/authMiddleware.js";

const router = express.Router();

// Form options (positions, categories, skills, declaration)
router.get("/options", protect, applicationOptions);

// Participant (coordinators may read their approved application too)
router.get("/my-application", protect, requireRole("participant", "coordinator", "head_coordinator"), myCoordinatorApplication);
router.get("/me", protect, requireRole("participant", "coordinator", "head_coordinator"), myCoordinatorApplication); // legacy
router.post("/", protect, requireRole("participant"), proofUpload, submitCoordinatorApplication);

// HOD (role is enforced here, on the server)
router.get("/", protect, requireRole("hod"), listApplications);
router.patch("/:id/approve", protect, requireRole("hod"), approveApplication);
router.patch("/:id/reject", protect, requireRole("hod"), rejectApplication);
router.post("/:id/approve", protect, requireRole("hod"), approveApplication); // legacy
router.post("/:id/reject", protect, requireRole("hod"), rejectApplication); // legacy

// HOD, or the applicant (ownership checked in the controller)
router.get("/:id/files/:fileId", protect, downloadProof);
router.get("/:id", protect, getApplication);

export default router;
