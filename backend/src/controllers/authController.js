import crypto from "crypto";
import { validationResult } from "express-validator";
import { User, STUDENT_YEARS, PASSED_OUT, PARTICIPANT_TYPES, GUEST_TYPES, CEG_TYPES, HOME_COLLEGE } from "../models/User.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { signToken } from "../utils/token.js";
import { sendEmail } from "../utils/email.js";
import { checkEmailOtp, clearEmailOtp, issueEmailOtp, otpCooldown, OTP_MINUTES } from "../utils/emailOtp.js";

const buildClientUrl = (path = "/") => {
  const base = process.env.CLIENT_URL || "http://localhost:5175";
  return `${base}${path}`;
};

const okUser = (user) => ({
  id: user._id,
  name: user.name,
  email: user.email,
  role: user.role,
  phone: user.phone,
  registerNumber: user.registerNumber,
  year: user.year,
  section: user.section,
  passedOutAt: user.passedOutAt,
  department: user.department,
  collegeName: user.collegeName,
  participantType: user.participantType || "ceg_cse",
  isGuest: GUEST_TYPES.includes(user.participantType),
  isEmailVerified: user.isEmailVerified,
});

const cleanSection = (v) => (typeof v === "string" ? v.trim().toUpperCase().slice(0, 10) : undefined);

export const registerParticipant = asyncHandler(async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    res.status(400);
    throw new Error(errors.array()[0].msg);
  }

  const { name, email, password, registerNumber, year, phone, section } = req.body;
  const participantType = req.body.participantType || "ceg_cse";
  const trim = (v) => (typeof v === "string" ? v.trim() : "");
  const fail = (msg) => {
    res.status(400);
    throw new Error(msg);
  };

  if (!PARTICIPANT_TYPES.includes(participantType)) fail("Choose who you are: CEG CSE, another CEG department, another college or external guest");
  const isCeg = CEG_TYPES.includes(participantType);
  const isStudent = participantType !== "external";

  // CEG students: college is fixed; CSE students: department is fixed
  const collegeName = isCeg ? HOME_COLLEGE : trim(req.body.collegeName);
  const department = participantType === "ceg_cse" ? "CSE" : trim(req.body.department);

  if (isStudent && !STUDENT_YEARS.includes(String(year || ""))) fail("Choose your year of study (1st to 4th year, or Others for PG / M.Sc / research scholars)");
  if (!isStudent && year) fail("External guests do not have a year of study");
  if (isCeg && !trim(registerNumber)) fail("Register number is required for CEG students");
  if (participantType === "ceg_other" && (!department || /^cse$/i.test(department))) {
    fail("Enter your department (CSE students should choose “CEG — CSE”)");
  }
  if (participantType === "other_college") {
    if (!collegeName) fail("College name is required");
    if (/guindy|\bceg\b/i.test(collegeName)) fail("CEG students should choose a CEG option");
    if (!department) fail("Department is required");
  }
  if (!isCeg && !/^[+\d][\d\s-]{7,15}$/.test(trim(phone))) fail("A valid phone number is required for guest participants");

  const exists = await User.findOne({ email });
  if (exists) {
    res.status(400);
    throw new Error("Email already registered");
  }

  const user = await User.create({
    name,
    email,
    password,
    role: "participant",
    participantType,
    registerNumber: trim(registerNumber) || undefined,
    year: isStudent ? String(year) : undefined,
    section: cleanSection(section),
    department: department || undefined,
    phone: trim(phone) || undefined,
    collegeName: collegeName || undefined,
  });

  // a 6-digit code is emailed; the account is signed in once it is entered
  // (no token yet: unverified accounts cannot use the app)
  await issueEmailOtp(user);
  res.status(201).json({
    user: okUser(user),
    needsVerification: true,
    email: user.email,
    message: `We emailed a 6-digit code to ${user.email}. It expires in ${OTP_MINUTES} minutes.`,
  });
});

export const login = asyncHandler(async (req, res) => {
  //const { email, password } = req.body;
  const { email, password, role } = req.body;
  if (!email || !password) {
    res.status(400);
    throw new Error("Email and password are required");
  }

  const user = await User.findOne({ email }).select("+password");
  if (!user) {
    res.status(401);
    throw new Error("Invalid credentials");
  }
 
  
  const match = await user.matchPassword(password);
  
  
  
  if (!match) {
    res.status(401);
    throw new Error("Invalid credentials");
  }
  if (!user.isEmailVerified) {
    // the client opens the code screen for this email
    return res.status(403).json({
      code: "EMAIL_NOT_VERIFIED",
      email: user.email,
      message: "Please verify your email first: enter the 6-digit code we emailed you, or send a new one.",
    });
  }
  if (role && user.role !== role) {
    res.status(403);
    throw new Error(`This login page is only for ${role}s`);
   }
  if (role && user.role.toLowerCase() !== role.toLowerCase()) {
    res.status(403);
    throw new Error(`This login page is only for ${role}s`);
  }
  const token = signToken({ id: user._id, role: user.role });
  res.json({ user: okUser(user), token });
});

export const me = asyncHandler(async (req, res) => {
  res.json({ user: okUser(req.user) });
});

export const updateMe = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user._id).select("-password");
  if (!user) {
    res.status(404);
    throw new Error("User not found");
  }

  // Year is promoted automatically each academic year (utils/academicYear.js);
  // students may correct it while studying, but not after passing out.
  if (req.body.year !== undefined && String(req.body.year) !== String(user.year ?? "")) {
    if (user.year === PASSED_OUT) {
      res.status(400);
      throw new Error("Passed-out students cannot change their year");
    }
    if (req.body.year !== "" && !STUDENT_YEARS.includes(String(req.body.year))) {
      res.status(400);
      throw new Error("Year must be 1st to 4th year, or Others (PG / M.Sc / research scholars)");
    }
  }

  // participantType is set at sign-up and changed only by the HOD / admin.
  // CEG students cannot change their college; CSE students not their department.
  const type = user.participantType || "ceg_cse";
  const allowed = ["name", "phone", "year"];
  if (type !== "ceg_cse") allowed.push("department");
  if (!CEG_TYPES.includes(type)) allowed.push("collegeName");
  if (type === "external") allowed.splice(allowed.indexOf("year"), 1);
  for (const k of allowed) {
    if (req.body[k] !== undefined && !(k === "year" && user.year === PASSED_OUT)) user[k] = req.body[k];
  }
  if (req.body.section !== undefined) user.section = cleanSection(req.body.section);
  await user.save();
  res.json({ user: okUser(user) });
});

export const resendVerification = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user._id);
  if (!user) {
    res.status(404);
    throw new Error("User not found");
  }
  if (user.isEmailVerified) return res.json({ message: "Already verified" });
  const wait = otpCooldown(user);
  if (wait) {
    res.status(429);
    throw new Error(`Please wait ${wait} seconds before asking for a new code`);
  }
  await issueEmailOtp(user);
  res.json({ message: "Verification code sent" });
});

const findByEmail = (email) =>
  typeof email === "string" && email.trim() ? User.findOne({ email: email.trim().toLowerCase() }).select("+emailOtpHash") : null;

/** Public: checks the emailed code; on success the account is verified and signed in. */
export const verifyEmailOtp = asyncHandler(async (req, res) => {
  const user = await findByEmail(req.body?.email);
  if (!user) {
    res.status(400);
    throw new Error("Incorrect code or email");
  }
  if (user.isEmailVerified) {
    res.status(400);
    throw new Error("This email is already verified. Please log in.");
  }
  const result = await checkEmailOtp(user, req.body?.otp);
  if (!result.ok) {
    res.status(400);
    throw new Error(result.message);
  }
  user.isEmailVerified = true;
  user.emailVerificationToken = undefined;
  user.emailVerificationExpires = undefined;
  clearEmailOtp(user);
  await user.save();
  const token = signToken({ id: user._id, role: user.role });
  res.json({ message: "Email verified", user: okUser(user), token });
});

/** Public: sends a new code (same answer whether or not the account exists). */
export const resendEmailOtp = asyncHandler(async (req, res) => {
  const generic = { message: "If an unverified account uses that email, a new code is on its way.", cooldown: 60 };
  const user = await findByEmail(req.body?.email);
  if (!user || user.isEmailVerified) return res.json(generic);
  const wait = otpCooldown(user);
  if (wait) {
    res.status(429);
    return res.json({ message: `Please wait ${wait} seconds before asking for a new code`, cooldown: wait });
  }
  await issueEmailOtp(user);
  res.json(generic);
});

export const verifyEmail = asyncHandler(async (req, res) => {
  const { token } = req.query;
  if (!token) {
    res.status(400);
    throw new Error("Token missing");
  }

  const user = await User.findOne({
    emailVerificationToken: token,
    emailVerificationExpires: { $gt: new Date() },
  });
  if (!user) {
    res.status(400);
    throw new Error("Invalid/expired verification token");
  }

  user.isEmailVerified = true;
  user.emailVerificationToken = undefined;
  user.emailVerificationExpires = undefined;
  await user.save();

  res.json({ message: "Email verified successfully" });
});

export const forgotPassword = asyncHandler(async (req, res) => {
  const { email } = req.body;
  if (!email) {
    res.status(400);
    throw new Error("Email required");
  }

  const user = await User.findOne({ email });
  if (!user) return res.json({ message: "If that email exists, we sent a reset link" });

  const resetToken = crypto.randomBytes(20).toString("hex");
  user.resetPasswordToken = crypto.createHash("sha256").update(resetToken).digest("hex");
  user.resetPasswordExpires = new Date(Date.now() + 30 * 60 * 1000);
  await user.save();

  const resetUrl = buildClientUrl(`/reset-password?token=${resetToken}&email=${encodeURIComponent(email)}`);
  await sendEmail({
    to: user.email,
    subject: "Reset password - CSE Event System",
    html: `<p>Reset your password:</p><p><a href="${resetUrl}">${resetUrl}</a></p>`,
  });

  res.json({ message: "Reset link sent" });
});

export const resetPassword = asyncHandler(async (req, res) => {
  const { token, email, password } = req.body;
  if (!token || !email || !password) {
    res.status(400);
    throw new Error("token, email and new password are required");
  }

  const hashed = crypto.createHash("sha256").update(token).digest("hex");
  const user = await User.findOne({
    email,
    resetPasswordToken: hashed,
    resetPasswordExpires: { $gt: new Date() },
  }).select("+password");
  if (!user) {
    res.status(400);
    throw new Error("Invalid/expired reset token");
  }

  user.password = password;
  user.resetPasswordToken = undefined;
  user.resetPasswordExpires = undefined;
  await user.save();

  res.json({ message: "Password reset successful" });
});
