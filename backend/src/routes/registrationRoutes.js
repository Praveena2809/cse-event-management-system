// import express from "express";
// import {
//   downloadCertificate,
//   markAttendanceByQr,
//   myRegistrations,
//   registerForSubevent,
//   submitFeedback,
//   verifyCertificate,
//   verifyRazorpayPayment,
// } from "../controllers/registrationController.js";
// import { protect, requireRole } from "../middleware/authMiddleware.js";

// const router = express.Router();

// // Participant
// router.get("/me", protect, requireRole("participant"), myRegistrations);
// router.post("/:subeventId/register", protect, requireRole("participant"), registerForSubevent);
// router.post("/razorpay/verify", protect, requireRole("participant"), verifyRazorpayPayment);
// router.post("/feedback/:registrationId", protect, requireRole("participant"), submitFeedback);
// router.get("/certificate/:registrationId", protect, requireRole("participant"), downloadCertificate);

// // Coordinator - QR scan
// router.post("/attendance/scan", protect, requireRole("coordinator"), markAttendanceByQr);

// // Public certificate verification
// router.get("/certificates/verify/:token", verifyCertificate);

// export default router;
import express from "express";

import {
  downloadCertificate,
  getSubeventRegistrations,
  markAttendanceByQr,
  myRegistrations,
  registerForSubevent,
  submitFeedback,
  verifyCertificate,
  verifyRazorpayPayment,
  getEventFeedbacks,
  payForRegistration,
  cancelMyRegistration,
  getAttendanceSheet,
  setManualAttendance,
} from "../controllers/registrationController.js";
import { cancelTeam, myTeam, registerTeam } from "../controllers/teamController.js";

import {
  protect,
  requireRole,
  COORDINATOR_ROLES,
  STUDENT_ROLES,
} from "../middleware/authMiddleware.js";

const router = express.Router();

/* ===========================
   PARTICIPANT ROUTES
=========================== */

// My registrations
router.get(
  "/me",
  protect,
  requireRole(...STUDENT_ROLES),
  myRegistrations
);

// Register for subevent
router.post(
  "/:subeventId/register",
  protect,
  requireRole(...STUDENT_ROLES),
  registerForSubevent
);

// Team events: the leader registers / cancels the whole team
router.post("/:subeventId/team", protect, requireRole(...STUDENT_ROLES), registerTeam);
router.patch("/team/:id/cancel", protect, requireRole(...STUDENT_ROLES), cancelTeam);
router.get("/team/:id", protect, requireRole(...STUDENT_ROLES), myTeam);

// Razorpay payment verify
router.post(
  "/razorpay/verify",
  protect,
  requireRole(...STUDENT_ROLES),
  verifyRazorpayPayment
);

// Pay for a payment_pending registration (e.g. promoted from the waitlist)
router.post(
  "/:id/pay",
  protect,
  requireRole(...STUDENT_ROLES),
  payForRegistration
);

// Cancel my registration / leave the waitlist
router.patch(
  "/:id/cancel",
  protect,
  requireRole(...STUDENT_ROLES),
  cancelMyRegistration
);

// Submit feedback
router.post(
  "/feedback/:registrationId",
  protect,
  requireRole(...STUDENT_ROLES),
  submitFeedback
);

// Download certificate
router.get(
  "/certificate/:registrationId",
  protect,
  requireRole(...STUDENT_ROLES),
  downloadCertificate
);

/* ===========================
   COORDINATOR ROUTES
=========================== */

// QR attendance scan
router.post(
  "/attendance/scan",
  protect,
  requireRole(...COORDINATOR_ROLES),
  markAttendanceByQr
);

// Get participants of subevent
// Used for selecting winner/runner
// Manual attendance (roll call): view the list, tick people present
router.get(
  "/subevent/:subeventId/attendance",
  protect,
  // controller restricts to the subevent's managers, HOD and admin
  requireRole(...COORDINATOR_ROLES, "hod", "admin"),
  getAttendanceSheet
);

router.put(
  "/:id/attendance",
  protect,
  // controller restricts to the subevent's managers
  requireRole(...COORDINATOR_ROLES),
  setManualAttendance
);

router.get(
  "/subevent/:subeventId",
  protect,
  // controller restricts to the subevent's managers, HOD and admin
  requireRole(...COORDINATOR_ROLES, "hod", "admin"),
  getSubeventRegistrations
);

/* ===========================
   PUBLIC ROUTES
=========================== */

// Certificate verification
router.get(
  "/certificates/verify/:token",
  verifyCertificate
);
router.get(
  "/feedbacks/:subeventId",
  protect,
  getEventFeedbacks
);

export default router;
