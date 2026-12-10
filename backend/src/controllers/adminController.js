import crypto from "crypto";
import { asyncHandler } from "../utils/asyncHandler.js";
import { User, roles, PARTICIPANT_TYPES, CEG_TYPES, HOME_COLLEGE } from "../models/User.js";
import { HeadCoordinatorAppointment } from "../models/HeadCoordinatorAppointment.js";
import { sendEmail } from "../utils/email.js";
import { audit } from "../utils/audit.js";

export const listUsers = asyncHandler(async (req, res) => {
  const users = await User.find().select("-password").sort({ createdAt: -1 });
  res.json({ users });
});

export const createUser = asyncHandler(async (req, res) => {
  const { name, email, role } = req.body;
  if (!name || !email || !role) {
    res.status(400);
    throw new Error("name, email, role are required");
  }
  if (!roles.includes(role) || role === "head_coordinator") {
    res.status(400);
    throw new Error(
      role === "head_coordinator"
        ? "Head coordinators are appointed by the HOD from the coordinator list"
        : "Invalid role"
    );
  }
  const exists = await User.findOne({ email });
  if (exists) {
    res.status(400);
    throw new Error("Email already exists");
  }

  const tempPassword = crypto.randomBytes(6).toString("hex");
  const user = await User.create({
    name,
    email,
    password: tempPassword,
    role,
    isEmailVerified: true,
  });

  // Send credentials by email (as requested). In production, send password-reset link instead.
  // try {
  //   await sendEmail({
  //     to: email,
  //     subject: "Your CSE Event System account",
  //     html: `<p>Hello ${name},</p>
  //       <p>Your account has been created with role <b>${role}</b>.</p>
  //       <p><b>Login Email:</b> ${email}<br/><b>Temporary Password:</b> ${tempPassword}</p>
  //       <p>Please login and change your password immediately.</p>`,
  //   });
  // } catch (e) {
  //   // ignore in dev
  // }
  try {
    await sendEmail({
      to: email,
      subject: "Email System Test",
      html: `
        <h1>✅ Email System Working</h1>
        <p>Hello ${name},</p>
        <p>Your SMTP configuration is working correctly.</p>
        <p>CSEA Event Management System</p>
      `,
    });
  } catch (e) {
    console.log("Email test failed:", e.message);
  }
  await audit(req, { action: "user.created", targetType: "user", targetId: user._id, targetLabel: `${user.name} <${user.email}>`, details: { role } });
  res.status(201).json({
    user: { id: user._id, name: user.name, email: user.email, role: user.role, isEmailVerified: user.isEmailVerified },
  });
});

export const updateUserRole = asyncHandler(async (req, res) => {
  const { role } = req.body;
  if (!roles.includes(role)) {
    res.status(400);
    throw new Error("Invalid role");
  }
  const user = await User.findById(req.params.id);
  if (!user) {
    res.status(404);
    throw new Error("User not found");
  }
  // The head coordinator role is appointment-based: only the HOD grants or
  // removes it (Manage Head Coordinators), so the appointment record and the
  // role can never disagree.
  if (role === "head_coordinator" && user.role !== "head_coordinator") {
    res.status(403);
    throw new Error("Head coordinators are appointed by the HOD from the coordinator list");
  }
  if (user.role === "head_coordinator" && role !== "head_coordinator") {
    res.status(409);
    throw new Error("Ask the HOD to revoke the head coordinator appointment first");
  }
  const previousRole = user.role;
  user.role = role;
  await user.save();
  if (previousRole !== role) {
    await audit(req, { action: "user.role_changed", targetType: "user", targetId: user._id, targetLabel: user.name, details: { from: previousRole, to: role } });
  }
  res.json({ user: { id: user._id, name: user.name, email: user.email, role: user.role } });
});

export const deleteUser = asyncHandler(async (req, res) => {
  const user = await User.findById(req.params.id);
  if (!user) {
    res.status(404);
    throw new Error("User not found");
  }
  await user.deleteOne();
  // keep the appointment history, but end any active appointment
  await HeadCoordinatorAppointment.updateMany(
    { user: user._id, status: "active" },
    { $set: { status: "revoked", endedAt: new Date(), endedBy: req.user._id, endRemarks: "Account deleted" } }
  );
  await audit(req, { action: "user.deleted", targetType: "user", targetId: user._id, targetLabel: `${user.name} <${user.email}>`, details: { role: user.role } });
  res.json({ message: "User deleted" });
});


/**
 * HOD / admin: correct a student's type (CEG CSE, other CEG department,
 * other college, external). Students cannot change it themselves.
 */
export const updateParticipantType = asyncHandler(async (req, res) => {
  const { participantType } = req.body || {};
  if (!PARTICIPANT_TYPES.includes(participantType)) {
    res.status(400);
    throw new Error("Invalid participant type");
  }
  const user = await User.findById(req.params.id);
  if (!user) {
    res.status(404);
    throw new Error("User not found");
  }
  if (["coordinator", "head_coordinator"].includes(user.role) && participantType !== "ceg_cse") {
    res.status(409);
    throw new Error("Coordinators must be CEG CSE students");
  }
  const previousType = user.participantType;
  user.participantType = participantType;
  if (CEG_TYPES.includes(participantType)) user.collegeName = HOME_COLLEGE;
  if (participantType === "ceg_cse") user.department = "CSE";
  await user.save();
  if (previousType !== participantType) {
    await audit(req, { action: "user.participant_type_changed", targetType: "user", targetId: user._id, targetLabel: user.name, details: { from: previousType, to: participantType } });
  }
  res.json({ user: { id: user._id, name: user.name, participantType: user.participantType } });
});
