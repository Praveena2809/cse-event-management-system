import express from "express";
import {
  downloadGuestCertificate,
  getGuestAccess,
  getGuestRegistrationInfo,
  registerGuest,
  resendGuestAccess,
} from "../controllers/guestController.js";
import { rateLimit } from "../middleware/authMiddleware.js";

// Public endpoints for temporary guest participants (no account).
// Access to a registration requires its secret access token.
const router = express.Router();

const FIFTEEN_MIN = 15 * 60 * 1000;

router.get("/subevents/:id", getGuestRegistrationInfo);

router.post(
  "/subevents/:id/register",
  rateLimit({ windowMs: FIFTEEN_MIN, max: 30, message: "Too many registration attempts. Please try again later." }),
  registerGuest
);

router.post("/access", rateLimit({ windowMs: FIFTEEN_MIN, max: 120 }), getGuestAccess);
router.post("/access/certificate", rateLimit({ windowMs: FIFTEEN_MIN, max: 60 }), downloadGuestCertificate);

router.post(
  "/resend-access",
  rateLimit({ windowMs: FIFTEEN_MIN, max: 10, message: "Too many requests. Please try again later." }),
  resendGuestAccess
);

export default router;
