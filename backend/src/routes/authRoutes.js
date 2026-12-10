import express from "express";
import { body } from "express-validator";
import {
  forgotPassword,
  login,
  me,
  registerParticipant,
  resendVerification,
  resetPassword,
  updateMe,
  verifyEmail,
  verifyEmailOtp,
  resendEmailOtp,
} from "../controllers/authController.js";
import { protect, rateLimit } from "../middleware/authMiddleware.js";

const router = express.Router();

const MIN = 60 * 1000;
const account = (req) => `${req.ip}|${String(req.body?.email || "").trim().toLowerCase()}`;

// Login: 10 failed attempts per account (from one address) per 15 minutes;
// successful logins are never counted. Plus a generous per-address cap for
// shared campus networks.
const loginPerAccount = rateLimit({
  windowMs: 15 * MIN,
  max: 10,
  key: account,
  countIf: (status) => status === 401 || status === 403,
  message: "Too many failed login attempts. Please wait 15 minutes or reset your password.",
});
const loginPerAddress = rateLimit({
  windowMs: 15 * MIN,
  max: 300,
  message: "Too many login attempts from this network. Please try again later.",
});
const registerLimit = rateLimit({
  windowMs: 60 * MIN,
  max: 60,
  message: "Too many sign-ups from this network. Please try again later.",
});
const resetPerAccount = rateLimit({
  windowMs: 60 * MIN,
  max: 5,
  key: account,
  message: "Too many password reset requests. Please check your email or try again in an hour.",
});
const resetPerAddress = rateLimit({ windowMs: 60 * MIN, max: 60 });
// codes: a few wrong guesses per account (each code also allows only 5)
const otpVerifyPerAccount = rateLimit({
  windowMs: 15 * MIN,
  max: 15,
  key: account,
  countIf: (status) => status === 400,
  message: "Too many wrong codes. Please wait 15 minutes and send a new code.",
});
const otpVerifyPerAddress = rateLimit({ windowMs: 15 * MIN, max: 100 });
const otpSendPerAccount = rateLimit({
  windowMs: 60 * MIN,
  max: 6,
  key: account,
  message: "Too many codes requested. Please try again in an hour.",
});

router.post(
  "/register",
  registerLimit,
  [
    body("name").notEmpty().withMessage("Name is required"),
    body("email").isEmail().withMessage("Valid email is required"),
    body("password").isLength({ min: 6 }).withMessage("Password must be at least 6 characters"),
  ],
  registerParticipant
);

router.post("/login", loginPerAddress, loginPerAccount, login);
router.get("/me", protect, me);
router.put("/me", protect, updateMe);

router.get("/verify-email", verifyEmail); // links emailed before codes replaced them
router.post("/verify-otp", otpVerifyPerAddress, otpVerifyPerAccount, verifyEmailOtp);
router.post("/resend-otp", resetPerAddress, otpSendPerAccount, resendEmailOtp);
router.post("/resend-verification", protect, resendVerification);

router.post("/forgot-password", resetPerAddress, resetPerAccount, forgotPassword);
router.post("/reset-password", resetPerAddress, resetPassword);

export default router;
