import mongoose from "mongoose";
import { asyncHandler } from "../utils/asyncHandler.js";
import { HttpError } from "../utils/httpError.js";
import {
  CoordinatorApplication,
  POSITIONS,
  EVENT_CATEGORIES,
  SKILLS,
  APPLICATION_STATUSES,
  DECLARATION_TEXT,
} from "../models/CoordinatorApplication.js";
import { User, PASSED_OUT } from "../models/User.js";
import { MAX_PROOFS_PER_KIND } from "../models/CoordinatorApplication.js";
import { contentMatchesType, privatePath, removeFiles } from "../utils/privateUpload.js";
import { sendEmail } from "../utils/email.js";
import {
  coordinatorApplicationSubmittedTemplate,
  coordinatorApprovalTemplate,
  coordinatorRejectionTemplate,
} from "../templates/emailTemplates.js";

const clientUrl = (path) => `${(process.env.CLIENT_URL || "http://localhost:5173").replace(/\/+$/, "")}${path}`;

const LIMITS = {
  motivation: { min: 50, max: 2000 },
  previousExperience: { min: 20, max: 2000 },
  additionalInfo: { max: 1000 },
  remarks: { min: 5, max: 1000 },
};

const fmtDate = (d) =>
  new Date(d).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" });

// Emails never block or fail the request (sendEmail already logs failures).
const notify = (mail) => {
  Promise.resolve()
    .then(() => sendEmail(mail))
    .catch(() => {});
};

const isId = (id) => mongoose.Types.ObjectId.isValid(id);

/** Why a user may not submit a new application right now (null = may apply). */
const TYPE_BLOCKERS = {
  ceg_other: "Coordinator applications are open to CSE students of CEG only",
  other_college: "Guest participants from other colleges cannot apply to become coordinators",
  external: "External guests cannot apply to become coordinators",
};

const applyBlocker = (user, latest) => {
  if (["coordinator", "head_coordinator"].includes(user.role)) return "You are already a coordinator";
  if (user.role !== "participant") return "Only participants can apply to become coordinators";
  const typeReason = TYPE_BLOCKERS[user.participantType];
  if (typeReason) return typeReason;
  if (user.year === PASSED_OUT) return "Passed-out students cannot apply to become coordinators";
  if (latest?.status === "pending") return "You already have an application pending approval";
  return null;
};

const pickList = (value, allowed, label) => {
  const list = Array.isArray(value) ? value : value ? [value] : [];
  const clean = [...new Set(list.map((v) => String(v).trim()))];
  if (!clean.length) throw new HttpError(400, `Select at least one ${label}`);
  const bad = clean.find((v) => !allowed.includes(v));
  if (bad) throw new HttpError(400, `Invalid ${label}: ${bad}`);
  return clean;
};

const text = (value, label, { min = 0, max }) => {
  const v = typeof value === "string" ? value.trim() : "";
  if (min && v.length < min) {
    throw new HttpError(400, v ? `${label} must be at least ${min} characters` : `${label} is required`);
  }
  if (v.length > max) throw new HttpError(400, `${label} must be at most ${max} characters`);
  return v;
};

const validateApplication = (body) => {
  const position = String(body.position || "").trim();
  if (!POSITIONS.includes(position)) throw new HttpError(400, "Select the position you are applying for");

  const eventCategories = pickList(body.eventCategories, EVENT_CATEGORIES, "event category");
  const motivation = text(body.motivation, "Why you want to become a coordinator", LIMITS.motivation);
  const previousExperience = text(body.previousExperience, "Previous event organising experience", LIMITS.previousExperience);
  const skills = pickList(body.skills, SKILLS, "skill");
  const additionalInfo = text(body.additionalInfo, "Additional information", LIMITS.additionalInfo);

  let cgpa;
  if (body.cgpa !== undefined && body.cgpa !== null && String(body.cgpa).trim() !== "") {
    cgpa = Number(body.cgpa);
    if (!Number.isFinite(cgpa) || cgpa < 0 || cgpa > 10) throw new HttpError(400, "CGPA must be between 0 and 10");
  }

  if (body.declarationAccepted !== true) throw new HttpError(400, "Please accept the declaration to submit");

  return { position, eventCategories, motivation, previousExperience, skills, additionalInfo, cgpa };
};

// GET /api/coordinator-applications/options
export const applicationOptions = asyncHandler(async (req, res) => {
  res.json({
    positions: POSITIONS,
    eventCategories: EVENT_CATEGORIES,
    skills: SKILLS,
    declaration: DECLARATION_TEXT,
    limits: LIMITS,
  });
});

// POST /api/coordinator-applications  (participant)
/**
 * The form arrives as JSON, or as multipart (with proof files) where the
 * form itself is the JSON field "data".
 */
const formBody = (req) => {
  if (typeof req.body?.data === "string") {
    try {
      return JSON.parse(req.body.data);
    } catch {
      throw new HttpError(400, "Invalid application data");
    }
  }
  return req.body || {};
};

/** An application as sent to clients: proofs without their stored file names. */
const publicApplication = (app) => {
  if (!app) return app;
  const plain = typeof app.toObject === "function" ? app.toObject({ virtuals: true }) : { ...app };
  for (const k of ["achievementProofs", "experienceProofs"]) {
    if (Array.isArray(plain[k])) plain[k] = plain[k].map(({ storedName: _hidden, ...f }) => f);
  }
  return plain;
};

const PROOF_KINDS = [
  ["achievementProofs", "achievement proof"],
  ["experienceProofs", "experience proof"],
];

/** Checks the uploaded proofs and turns them into records. */
const proofRecords = (files) => {
  const out = {};
  for (const [field, label] of PROOF_KINDS) {
    const list = files?.[field] || [];
    if (list.length > MAX_PROOFS_PER_KIND) throw new HttpError(400, `Up to ${MAX_PROOFS_PER_KIND} ${label} files`);
    for (const f of list) {
      if (!contentMatchesType(f.path, f.mimetype)) {
        throw new HttpError(400, `"${f.originalname}" is not a real PDF, PNG or JPG file`);
      }
    }
    out[field] = list.map((f) => ({
      name: String(f.originalname || "file").replace(/[\r\n"]/g, "").slice(0, 200),
      storedName: f.filename,
      mimeType: f.mimetype,
      size: f.size,
    }));
  }
  return out;
};

export const submitCoordinatorApplication = asyncHandler(async (req, res) => {
  const uploaded = Object.values(req.files || {}).flat();
  try {
    await submitApplication(req, res);
  } catch (err) {
    // nothing is kept from a refused application
    await removeFiles(uploaded);
    throw err;
  }
});

const submitApplication = async (req, res) => {
  const user = req.user;
  const latest = await CoordinatorApplication.findOne({ applicant: user._id }).sort({ createdAt: -1 });
  const blocker = applyBlocker(user, latest);
  if (blocker) throw new HttpError(latest?.status === "pending" ? 409 : 403, blocker);
  const fields = validateApplication(formBody(req));
  const proofs = proofRecords(req.files);
  let application;
  try {
    application = await CoordinatorApplication.create({
      applicant: user._id,
      // profile snapshot comes from the account, never from the request body
      name: user.name,
      registerNumber: user.registerNumber,
      year: user.year,
      department: user.department,
      section: user.section,
      phone: user.phone,
      email: user.email,
      ...fields,
      ...proofs,
      declarationAccepted: true,
      status: "pending",
      appliedAt: new Date(),
    });
  } catch (err) {
    // partial unique index: a concurrent duplicate submission
    if (err?.code === 11000) throw new HttpError(409, "You already have an application pending approval");
    throw err;
  }

  notify({
    to: user.email,
    subject: "Coordinator Application Received - CSEA Event System",
    html: coordinatorApplicationSubmittedTemplate({
      name: user.name,
      position: application.position,
      appliedAt: fmtDate(application.appliedAt),
      statusUrl: clientUrl("/dashboard/participant/apply-coordinator"),
    }),
  });

  res.status(201).json({ application: publicApplication(application) });
};

// GET /api/coordinator-applications/my-application  (and legacy /me)
export const myCoordinatorApplication = asyncHandler(async (req, res) => {
  const apps = await CoordinatorApplication.find({ applicant: req.user._id })
    .sort({ createdAt: -1 })
    .select("-__v")
    .lean();
  const application = apps[0] || null;
  const blocker = applyBlocker(req.user, application);
  res.json({
    application: publicApplication(application),
    previousCount: Math.max(0, apps.length - 1),
    canApply: !blocker,
    reason: blocker,
    role: req.user.role,
  });
});

// GET /api/coordinator-applications  (HOD) ?status=pending|approved|rejected
export const listApplications = asyncHandler(async (req, res) => {
  const filter = {};
  const { status } = req.query;
  if (status && status !== "all") {
    if (!APPLICATION_STATUSES.includes(status)) throw new HttpError(400, "Invalid status filter");
    filter.status = status;
  }

  const [applications, counts] = await Promise.all([
    CoordinatorApplication.find(filter)
      .sort({ appliedAt: -1, createdAt: -1 })
      .select("name registerNumber year department section position status appliedAt createdAt reviewedAt achievementProofs experienceProofs")
      .lean(),
    CoordinatorApplication.aggregate([{ $group: { _id: "$status", n: { $sum: 1 } } }]),
  ]);

  const stats = { total: 0, pending: 0, approved: 0, rejected: 0 };
  for (const c of counts) {
    stats.total += c.n;
    if (c._id in stats) stats[c._id] += c.n;
  }
  res.json({ applications: applications.map(publicApplication), stats });
});

// GET /api/coordinator-applications/:id  (HOD, or the applicant themself)
export const getApplication = asyncHandler(async (req, res) => {
  if (!isId(req.params.id)) throw new HttpError(404, "Application not found");
  const application = await CoordinatorApplication.findById(req.params.id)
    .populate("reviewedBy", "name role")
    .lean();
  const isHod = req.user.role === "hod";
  // 404 (not 403) so ids of other students' applications are not revealed
  if (!application || (!isHod && String(application.applicant) !== String(req.user._id))) {
    throw new HttpError(404, "Application not found");
  }
  res.json({ application: publicApplication(application) });
});

// PATCH /api/coordinator-applications/:id/approve  (HOD)
export const approveApplication = asyncHandler(async (req, res) => {
  if (!isId(req.params.id)) throw new HttpError(404, "Application not found");
  const app = await CoordinatorApplication.findById(req.params.id);
  if (!app) throw new HttpError(404, "Application not found");
  if (String(app.applicant) === String(req.user._id)) {
    throw new HttpError(403, "You cannot review your own application");
  }
  if (app.status !== "pending") throw new HttpError(409, `This application has already been ${app.status}`);

  const applicant = await User.findById(app.applicant);
  if (!applicant) throw new HttpError(409, "The applicant's account no longer exists");
  if (applicant.role !== "participant") {
    throw new HttpError(409, `The applicant is no longer a participant (current role: ${applicant.role})`);
  }
  if (applicant.year === PASSED_OUT) throw new HttpError(409, "The applicant has passed out");

  const remarks = typeof req.body?.remarks === "string" ? req.body.remarks.trim().slice(0, LIMITS.remarks.max) : "";
  const reviewedAt = new Date();

  // 1) claim the application (only one reviewer can win)
  const updated = await CoordinatorApplication.findOneAndUpdate(
    { _id: app._id, status: "pending" },
    { $set: { status: "approved", reviewedBy: req.user._id, reviewedAt, hodRemarks: remarks || undefined } },
    { new: true }
  );
  if (!updated) throw new HttpError(409, "This application was reviewed by someone else just now");

  // 2) promote the user; roll the application back if that fails
  try {
    const r = await User.updateOne({ _id: applicant._id, role: "participant" }, { $set: { role: "coordinator" } });
    if (r.modifiedCount !== 1) throw new HttpError(409, "The applicant's role changed during review");
  } catch (err) {
    await CoordinatorApplication.updateOne(
      { _id: app._id, status: "approved", reviewedAt },
      { $set: { status: "pending" }, $unset: { reviewedBy: "", reviewedAt: "", hodRemarks: "" } }
    );
    throw err;
  }

  notify({
    to: applicant.email,
    subject: "Coordinator Application Approved - CSEA Event System",
    html: coordinatorApprovalTemplate({
      name: applicant.name,
      position: updated.position,
      remarks,
      dashboardUrl: clientUrl("/dashboard/coordinator"),
    }),
  });

  res.json({ application: publicApplication(updated) });
});

// PATCH /api/coordinator-applications/:id/reject  (HOD)  { remarks }
export const rejectApplication = asyncHandler(async (req, res) => {
  if (!isId(req.params.id)) throw new HttpError(404, "Application not found");
  // `reason` kept for the earlier client
  const remarks = text(req.body?.remarks ?? req.body?.reason, "Rejection remarks", LIMITS.remarks);

  const app = await CoordinatorApplication.findById(req.params.id);
  if (!app) throw new HttpError(404, "Application not found");
  if (String(app.applicant) === String(req.user._id)) {
    throw new HttpError(403, "You cannot review your own application");
  }

  const updated = await CoordinatorApplication.findOneAndUpdate(
    { _id: app._id, status: "pending" },
    { $set: { status: "rejected", hodRemarks: remarks, reviewedBy: req.user._id, reviewedAt: new Date() } },
    { new: true }
  );
  if (!updated) throw new HttpError(409, `This application has already been ${app.status}`);

  const applicant = await User.findById(app.applicant).select("name email");
  if (applicant) {
    notify({
      to: applicant.email,
      subject: "Coordinator Application Update - CSEA Event System",
      html: coordinatorRejectionTemplate({ name: applicant.name, reason: remarks, position: updated.position }),
    });
  }

  res.json({ application: publicApplication(updated) });
});

/** A proof file of an application: the applicant or the HOD may open it. */
export const downloadProof = asyncHandler(async (req, res) => {
  const { id, fileId } = req.params;
  if (!isId(id) || !isId(fileId)) throw new HttpError(404, "File not found");
  const application = await CoordinatorApplication.findById(id)
    .select("+achievementProofs.storedName +experienceProofs.storedName")
    .lean();
  const isHod = req.user.role === "hod";
  if (!application || (!isHod && String(application.applicant) !== String(req.user._id))) {
    throw new HttpError(404, "File not found");
  }
  const file = [...(application.achievementProofs || []), ...(application.experienceProofs || [])].find(
    (f) => String(f._id) === String(fileId)
  );
  const abs = file && privatePath("applications", file.storedName);
  if (!abs) throw new HttpError(404, "File not found");
  res.setHeader("Content-Type", file.mimeType);
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Cache-Control", "private, no-store");
  res.setHeader("Content-Disposition", `inline; filename="${encodeURIComponent(file.name)}"; filename*=UTF-8''${encodeURIComponent(file.name)}`);
  res.sendFile(abs, (err) => {
    if (err && !res.headersSent) res.status(404).json({ message: "File not found" });
  });
});
