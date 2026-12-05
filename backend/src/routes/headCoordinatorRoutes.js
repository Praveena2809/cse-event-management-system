import express from "express";
import {
  appointHeadCoordinator,
  appointmentHistory,
  dashboardOverview,
  getCoordinatorProfile,
  listActiveAppointments,
  listAllEvents,
  listCoordinators,
  revokeHeadCoordinator,
  listHandoverNotes,
  saveHandoverNotes,
} from "../controllers/headCoordinatorController.js";
import { protect, requireRole } from "../middleware/authMiddleware.js";

const router = express.Router();

const HOD = requireRole("hod");
const OVERSEERS = requireRole("hod", "head_coordinator");

// HOD: appointments (only the HOD can appoint or revoke)
router.get("/eligible", protect, HOD, listCoordinators);
router.get("/history", protect, HOD, appointmentHistory);
router.post("/appoint", protect, HOD, appointHeadCoordinator);
router.patch("/:id/revoke", protect, HOD, revokeHeadCoordinator);
router.get("/", protect, HOD, listActiveAppointments);

// HOD and head coordinators: oversight
router.get("/dashboard", protect, OVERSEERS, dashboardOverview);
router.get("/events", protect, OVERSEERS, listAllEvents);
router.get("/coordinators", protect, OVERSEERS, listCoordinators);
router.get("/coordinators/:userId", protect, OVERSEERS, getCoordinatorProfile);

// handover notes: written by the current head coordinator, read by all of them
router.get("/handover", protect, OVERSEERS, listHandoverNotes);
router.put("/handover", protect, requireRole("head_coordinator"), saveHandoverNotes);

export default router;
