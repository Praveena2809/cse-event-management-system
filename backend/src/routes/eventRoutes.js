
// import express from "express";
// import {
//   approveEvent,
//   approveSubevent,
//   createMainEvent,
//   createSubevent,
//   deleteEvent,
//   getEventById,
//   listMyEvents,
//   listPendingApprovals,
//   listPublicEvents,
//   rejectEvent,
//   rejectSubevent,
//   toggleRegistrationStatus,
//   updateMainEvent,
//   updateWinners,
// } from "../controllers/eventController.js";

// import {
//   protect,
//   requireRole,
// } from "../middleware/authMiddleware.js";

// import { upload } from "../utils/upload.js";

// const router =
//   express.Router();

// // Public
// router.get(
//   "/public",
//   listPublicEvents
// );

// // Coordinator
// router.get(
//   "/me/list",
//   protect,
//   requireRole(
//     "coordinator"
//   ),
//   listMyEvents
// );

// router.post(
//   "/",
//   protect,
//   requireRole(
//     "coordinator"
//   ),
//   upload.single(
//     "poster"
//   ),
//   createMainEvent
// );

// router.put(
//   "/:id",
//   protect,
//   requireRole(
//     "coordinator"
//   ),
//   upload.single(
//     "poster"
//   ),
//   updateMainEvent
// );

// router.post(
//   "/:eventId/subevents",
//   protect,
//   requireRole(
//     "coordinator"
//   ),
//   upload.single(
//     "poster"
//   ),
//   createSubevent
// );

// // Winner / Runner
// router.patch(
//   "/subevents/:id/winners",
//   protect,
//   requireRole(
//     "coordinator"
//   ),
//   updateWinners
// );

// // NEW: open/close registrations
// router.patch(
//   "/subevents/:id/toggle-registration",
//   protect,
//   requireRole(
//     "coordinator"
//   ),
//   toggleRegistrationStatus
// );

// // HOD approvals
// router.get(
//   "/hod/pending",
//   protect,
//   requireRole("hod"),
//   listPendingApprovals
// );

// router.post(
//   "/hod/events/:id/approve",
//   protect,
//   requireRole("hod"),
//   approveEvent
// );

// router.post(
//   "/hod/events/:id/reject",
//   protect,
//   requireRole("hod"),
//   rejectEvent
// );

// router.post(
//   "/hod/subevents/:id/approve",
//   protect,
//   requireRole("hod"),
//   approveSubevent
// );

// router.post(
//   "/hod/subevents/:id/reject",
//   protect,
//   requireRole("hod"),
//   rejectSubevent
// );

// // NEW: Admin delete event
// router.delete(
//   "/:id",
//   protect,
//   requireRole("admin"),
//   deleteEvent
// );

// // Event details
// router.get(
//   "/:id",
//   getEventById
// );

// export default router;

import express from "express";

import {
  approveEvent,
  approveSubevent,
  getEventForEdit,
resubmitEventProposal,
  createMainEvent,
  createSubevent,
  deleteEvent,
  getEventById,
  listMyEvents,
  listAllEventsForAdmin,
  listPendingApprovals,
  listPublicEvents,
  rejectEvent,
  rejectSubevent,
  toggleRegistrationStatus,
  updateMainEvent,
  updateWinners,
  exportParticipants,
  reviewEventProposal,
  updateSubevent,

  // attendance
  openAttendance,
  closeAttendance,

  // NEW: cancellation & reschedule
  requestCancellation,
  approveCancellation,
  requestReschedule,
  approveReschedule,
  restoreEvent,
  setEventCoordinators,
  listFacultyAdvisors,
  listAdvisorQueue,
  reviewAsAdvisor,
  cloneEvent,
  getEventReport,
  saveEventReport,
} from "../controllers/eventController.js";

import {
  protect,
  requireRole,
  COORDINATOR_ROLES,
} from "../middleware/authMiddleware.js";

import { upload, imageUpload } from "../utils/upload.js";

import {
  getCertificateTemplate,
  previewCertificateTemplate,
  resetCertificateTemplate,
  saveCertificateTemplate,
  uploadCertificateBackground,
} from "../controllers/certificateTemplateController.js";
import {
  getTestResults,
  saveTestResults,
  updateTestConfig,
} from "../controllers/workshopTestController.js";
import { updateGuestRegistrationConfig } from "../controllers/guestController.js";

// Event managers (coordinators/faculty) and HOD; controllers check ownership
const EVENT_MANAGER_ROLES = [...COORDINATOR_ROLES, "hod"];

const router =
  express.Router();

//
// PUBLIC
//

router.get(
  "/public",
  listPublicEvents
);

router.get(
  "/:id",
  getEventById
);

//
// FACULTY ADVISOR SIGN-OFF
//

router.get("/advisors/faculty", protect, requireRole(...COORDINATOR_ROLES, "hod"), listFacultyAdvisors);
router.get("/advisor/queue", protect, requireRole("faculty"), listAdvisorQueue);
router.post("/:id/advisor-review", protect, requireRole("faculty"), reviewAsAdvisor);

//
// CLONE + POST-EVENT REPORT
//

router.post("/:id/clone", protect, requireRole(...COORDINATOR_ROLES, "hod"), cloneEvent);
router.get("/:id/report", protect, requireRole(...COORDINATOR_ROLES, "hod"), getEventReport);
router.put("/:id/report", protect, requireRole(...COORDINATOR_ROLES, "hod"), imageUpload.array("photos", 8), saveEventReport);

//
// COORDINATOR
//

router.get(
  "/me/list",
  protect,
  requireRole(...COORDINATOR_ROLES),
  listMyEvents
);
router.get(
  "/:id/edit",
  protect,
  // admin edits any event from the admin dashboard
  requireRole(...COORDINATOR_ROLES, "admin"),
  getEventForEdit
);

router.put(
  "/:id/resubmit",
  protect,
  requireRole(...COORDINATOR_ROLES),
  upload.any(),
  resubmitEventProposal
);
router.post(
  "/",
  protect,
  requireRole(...COORDINATOR_ROLES),
  upload.any(),
  createMainEvent
);
router.put(
  "/:id",
  protect,
  requireRole(...COORDINATOR_ROLES, "admin"),
  upload.any(),
  updateMainEvent
);

// Admin: every event in every state (deleted ones too) for the admin dashboard
router.get("/admin/all", protect, requireRole("admin"), listAllEventsForAdmin);

router.post(
  "/:eventId/subevents",
  protect,
  requireRole(...COORDINATOR_ROLES),
  upload.single(
    "poster"
  ),
  createSubevent
);
router.put(
  "/subevents/:id",
  protect,
  requireRole(...COORDINATOR_ROLES),
  updateSubevent
);

//
// EXPORT PARTICIPANTS
//

router.get(
  "/export-participants/:subeventId",
  protect,
  requireRole(...COORDINATOR_ROLES),
  exportParticipants
);

//
// WINNER / RUNNER
//

router.patch(
  "/subevents/:id/winners",
  protect,
  requireRole(...COORDINATOR_ROLES),
  updateWinners
);

//
// REGISTRATION TOGGLE
//

router.patch(
  "/subevents/:id/toggle-registration",
  protect,
  requireRole(...COORDINATOR_ROLES),
  toggleRegistrationStatus
);

//
// ATTENDANCE
//

router.patch(
  "/:id/open-attendance",
  protect,
  requireRole(...COORDINATOR_ROLES),
  openAttendance
);

router.patch(
  "/:id/close-attendance",
  protect,
  requireRole(...COORDINATOR_ROLES),
  closeAttendance
);

//
// NEW: EVENT CANCELLATION
//

// coordinator requests cancellation
router.patch(
  "/:id/request-cancel",
  protect,
  requireRole(...COORDINATOR_ROLES),
  requestCancellation
);

// hod/admin approves cancellation
router.patch(
  "/hod/events/:id/approve-cancel",
  protect,
  requireRole(
    "hod",
    "admin"
  ),
  approveCancellation
);

//
// NEW: EVENT RESCHEDULE
//

// coordinator requests reschedule
router.patch(
  "/:id/request-reschedule",
  protect,
  requireRole(...COORDINATOR_ROLES),
  requestReschedule
);

// hod/admin approves reschedule
router.patch(
  "/hod/events/:id/approve-reschedule",
  protect,
  requireRole(
    "hod",
    "admin"
  ),
  approveReschedule
);

//
// HOD APPROVALS
//

router.get(
  "/hod/pending",
  protect,
  requireRole(
    "hod"
  ),
  listPendingApprovals
);
// NEW: review full event proposal
router.put(
  "/hod/events/:id/review-proposal",
  protect,
  requireRole(
    "hod"
  ),
  reviewEventProposal
);
router.post(
  "/hod/events/:id/approve",
  protect,
  requireRole(
    "hod"
  ),
  approveEvent
);

router.post(
  "/hod/events/:id/reject",
  protect,
  requireRole(
    "hod"
  ),
  rejectEvent
);

router.post(
  "/hod/subevents/:id/approve",
  protect,
  requireRole(
    "hod"
  ),
  approveSubevent
);

router.post(
  "/hod/subevents/:id/reject",
  protect,
  requireRole(
    "hod"
  ),
  rejectSubevent
);

//
// GUEST REGISTRATION SETTINGS (per subevent)
//

router.patch(
  "/subevents/:id/guest-registration",
  protect,
  requireRole(...EVENT_MANAGER_ROLES),
  updateGuestRegistrationConfig
);

//
// WORKSHOP TEST ELIGIBILITY (per workshop)
//

router.patch(
  "/subevents/:id/test-config",
  protect,
  requireRole(...EVENT_MANAGER_ROLES),
  updateTestConfig
);

router.get(
  "/subevents/:id/test-results",
  protect,
  requireRole(...EVENT_MANAGER_ROLES),
  getTestResults
);

router.put(
  "/subevents/:id/test-results",
  protect,
  requireRole(...EVENT_MANAGER_ROLES),
  saveTestResults
);

//
// CERTIFICATE TEMPLATES (per event)
//

router.get(
  "/:id/certificate-template",
  protect,
  requireRole(...EVENT_MANAGER_ROLES),
  getCertificateTemplate
);

router.put(
  "/:id/certificate-template",
  protect,
  requireRole(...EVENT_MANAGER_ROLES),
  saveCertificateTemplate
);

router.delete(
  "/:id/certificate-template",
  protect,
  requireRole(...EVENT_MANAGER_ROLES),
  resetCertificateTemplate
);

router.post(
  "/:id/certificate-template/preview",
  protect,
  requireRole(...EVENT_MANAGER_ROLES),
  previewCertificateTemplate
);

router.post(
  "/:id/certificate-template/background",
  protect,
  requireRole(...EVENT_MANAGER_ROLES),
  imageUpload.single("background"),
  uploadCertificateBackground
);

//
// ADMIN
//

// Soft delete / restore: admin, HOD and head coordinators
router.delete(
  "/:id",
  protect,
  requireRole("admin", "hod", "head_coordinator"),
  deleteEvent
);
// Event team (co-coordinators): head coordinators and the HOD
router.put(
  "/:id/coordinators",
  protect,
  requireRole("hod", "head_coordinator"),
  setEventCoordinators
);
router.patch(
  "/:id/restore",
  protect,
  requireRole("admin", "hod", "head_coordinator"),
  restoreEvent
);

export default router;