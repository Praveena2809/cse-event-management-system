import crypto from "crypto";
import QRCode from "qrcode";
import { asyncHandler } from "../utils/asyncHandler.js";
import { Registration } from "../models/Registration.js";
import { Subevent } from "../models/Subevent.js";
import { User } from "../models/User.js";
import { Attendance } from "../models/Attendance.js";
import { sendEmail } from "../utils/email.js";
import { evaluateCertificateEligibility } from "../utils/certificateEligibility.js";
import { getOrIssueCertificate, sendCertificatePdf } from "../utils/certificateService.js";
import { ACTIVE_REGISTRATION_STATUSES, isValidId, loadManagedSubevent } from "../utils/eventAccess.js";
import { SEAT_STATUSES } from "../utils/waitlist.js";
import { guestLinkAllowed } from "../utils/eligibility.js";
import { getGuestRetentionDays } from "../utils/guestRetention.js";
import { findGuestAnnouncements } from "./announcementController.js";
import { guestAccessLinkTemplate, guestRegistrationTemplate } from "../templates/emailTemplates.js";

/*
 * Temporary guest registration for students of other colleges.
 * Guests never get a User account. They access their registration with a
 * secret link (random 256-bit token, only its SHA-256 hash is stored).
 */

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PHONE_RE = /^\+?[0-9][0-9\s-]{6,18}$/;
const TOKEN_RE = /^[a-f0-9]{64}$/;

const hashToken = (token) => crypto.createHash("sha256").update(token).digest("hex");
const newAccessToken = () => crypto.randomBytes(32).toString("hex");

const clientUrl = (path) => `${process.env.CLIENT_URL || "http://localhost:5175"}${path}`;
const accessUrlFor = (token) => clientUrl(`/guest/access?token=${token}`);

/** Whether guest registration is currently open for a subevent. */
export const guestWindowState = (subevent, now = new Date()) => {
  const g = subevent.guestRegistration || {};
  if (!g.enabled) return { open: false, state: "disabled", message: "Guest registration is not available for this event" };
  if (Number(subevent.entryFee) > 0)
    return { open: false, state: "disabled", message: "Guest registration is not available for paid events" };
  if (subevent.team?.enabled)
    return { open: false, state: "disabled", message: "Guest links are not available for team events" };
  if (g.opensAt && now < new Date(g.opensAt))
    return { open: false, state: "not_open", message: "Guest registration has not opened yet" };
  if ((g.closesAt && now > new Date(g.closesAt)) || new Date(subevent.endAt) < now)
    return { open: false, state: "closed", message: "Guest registration is closed" };
  if (subevent.registrationsClosed)
    return { open: false, state: "closed", message: "Registrations closed by coordinator" };
  return { open: true, state: "open", message: "Guest registration is open" };
};

/** Approved subevent of an approved event with guest registration enabled. */
const loadGuestSubevent = async (res, subeventId) => {
  if (!isValidId(subeventId)) {
    res.status(404);
    throw new Error("Guest registration is not available for this event");
  }
  const subevent = await Subevent.findById(subeventId)
    .populate("event", "name date status deletedAt audience")
    .populate("venue", "name location");
  if (
    !subevent ||
    subevent.deletedAt ||
    subevent.event?.deletedAt ||
    !guestLinkAllowed(subevent.event) ||
    subevent.status !== "approved" ||
    subevent.event?.status !== "approved" ||
    !subevent.guestRegistration?.enabled
  ) {
    res.status(404);
    throw new Error("Guest registration is not available for this event");
  }
  return subevent;
};

const publicSubevent = (s) => ({
  _id: s._id,
  name: s.name,
  description: s.description,
  type: s.type,
  posterUrl: s.posterUrl,
  startAt: s.startAt,
  endAt: s.endAt,
  entryFee: s.entryFee,
  venue: s.venue ? { name: s.venue.name, location: s.venue.location } : null,
  eventManager: s.eventManager,
  managerPhone: s.managerPhone,
});

const formatDate = (d) =>
  d
    ? new Date(d).toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long", year: "numeric" })
    : "TBA";
const formatTime = (d) =>
  d ? new Date(d).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" }) : "TBA";

// GET /api/guest/subevents/:id  (public)
export const getGuestRegistrationInfo = asyncHandler(async (req, res) => {
  const subevent = await loadGuestSubevent(res, req.params.id);
  const count = await Registration.countDocuments({
    subevent: subevent._id,
    status: { $in: SEAT_STATUSES },
  });

  res.json({
    subevent: publicSubevent(subevent),
    event: { _id: subevent.event._id, name: subevent.event.name, date: subevent.event.date },
    guestRegistration: {
      opensAt: subevent.guestRegistration.opensAt,
      closesAt: subevent.guestRegistration.closesAt,
      extraFields: subevent.guestRegistration.extraFields || [],
    },
    window: guestWindowState(subevent),
    spotsLeft: subevent.maxParticipants ? Math.max(subevent.maxParticipants - count, 0) : null,
    retentionDays: getGuestRetentionDays(),
  });
});

// POST /api/guest/subevents/:id/register  (public)
export const registerGuest = asyncHandler(async (req, res) => {
  const subevent = await loadGuestSubevent(res, req.params.id);

  const window = guestWindowState(subevent);
  if (!window.open) {
    res.status(400);
    throw new Error(window.message);
  }

  const body = req.body || {};
  const str = (v) => (typeof v === "string" ? v.trim() : "");
  const name = str(body.name);
  const email = str(body.email).toLowerCase();
  const phone = str(body.phone);
  const collegeName = str(body.collegeName);

  if (name.length < 2 || name.length > 100) {
    res.status(400);
    throw new Error("Please enter your full name");
  }
  if (!EMAIL_RE.test(email) || email.length > 254) {
    res.status(400);
    throw new Error("Please enter a valid email address");
  }
  if (!PHONE_RE.test(phone)) {
    res.status(400);
    throw new Error("Please enter a valid phone number");
  }
  if (collegeName.length < 2 || collegeName.length > 150) {
    res.status(400);
    throw new Error("Please enter your college name");
  }

  // Event-specific questions configured by the coordinator
  const answers = body.extraFields && typeof body.extraFields === "object" ? body.extraFields : {};
  const extraFields = [];
  for (const field of subevent.guestRegistration.extraFields || []) {
    const value = str(answers[field.label]);
    if (field.required && !value) {
      res.status(400);
      throw new Error(`"${field.label}" is required`);
    }
    if (value.length > 500) {
      res.status(400);
      throw new Error(`"${field.label}" is too long`);
    }
    if (value) extraFields.push({ label: field.label, value });
  }

  // Guests must not duplicate existing accounts
  if (await User.exists({ email })) {
    res.status(409);
    throw new Error("An account already exists with this email. Please log in to register.");
  }

  if (await Registration.exists({ isGuest: true, subevent: subevent._id, "guest.email": email })) {
    res.status(409);
    throw new Error("This email is already registered for this event");
  }

  if (subevent.maxParticipants) {
    const count = await Registration.countDocuments({ subevent: subevent._id, status: { $in: SEAT_STATUSES } });
    if (count >= subevent.maxParticipants) {
      res.status(400);
      throw new Error("Registrations closed: maximum participants reached");
    }
  }

  const qrToken = crypto.randomBytes(16).toString("hex");
  const qrPngDataUrl = await QRCode.toDataURL(JSON.stringify({ qrToken }), { width: 240, margin: 1 });
  const accessToken = newAccessToken();

  let registration;
  try {
    registration = await Registration.create({
      isGuest: true,
      guest: { name, email, phone, collegeName, extraFields },
      subevent: subevent._id,
      status: "registered",
      qrToken,
      qrPngDataUrl,
      guestAccessTokenHash: hashToken(accessToken),
    });
  } catch (err) {
    if (err?.code === 11000) {
      res.status(409);
      throw new Error("This email is already registered for this event");
    }
    throw err;
  }

  await sendEmail({
    to: email,
    subject: `🎉 Guest Registration Confirmed - ${subevent.name}`,
    html: guestRegistrationTemplate({
      name,
      collegeName,
      subeventName: subevent.name,
      eventName: subevent.event.name,
      dateText: formatDate(subevent.event.date),
      timeText: formatTime(subevent.startAt),
      venueName: subevent.venue?.name || "TBA",
      registrationId: String(registration._id),
      accessUrl: accessUrlFor(accessToken),
    }),
    attachments: [
      {
        filename: "event-qr.png",
        content: qrPngDataUrl.replace(/^data:image\/png;base64,/, ""),
        encoding: "base64",
        cid: "eventqr",
      },
    ],
  });

  res.status(201).json({
    message: "Registered successfully. A confirmation email with your QR code has been sent.",
    registrationId: registration._id,
    // Returned once to the registering browser so it can open the access page
    accessToken,
  });
});

/** Finds an active (non-purged) guest registration by its access token. */
const findByToken = async (res, token) => {
  if (typeof token !== "string" || !TOKEN_RE.test(token)) {
    res.status(404);
    throw new Error("Invalid or expired access link");
  }
  const registration = await Registration.findOne({
    isGuest: true,
    guestPurgedAt: null,
    guestAccessTokenHash: hashToken(token),
  });
  if (!registration) {
    res.status(404);
    throw new Error("Invalid or expired access link");
  }
  return registration;
};

// POST /api/guest/access  { token }
export const getGuestAccess = asyncHandler(async (req, res) => {
  const registration = await findByToken(res, req.body?.token);
  const subevent = await Subevent.findById(registration.subevent)
    .populate("event", "name date status")
    .populate("venue", "name location");

  const attendanceCount = await Attendance.countDocuments({ registration: registration._id });
  const eligibility = evaluateCertificateEligibility({ registration, subevent, attendanceCount });
  const isActive = ACTIVE_REGISTRATION_STATUSES.includes(registration.status);

  res.json({
    registration: {
      _id: registration._id,
      status: registration.status,
      qrPngDataUrl: registration.qrPngDataUrl,
      createdAt: registration.createdAt,
      guest: {
        name: registration.guest?.name,
        email: registration.guest?.email,
        phone: registration.guest?.phone,
        collegeName: registration.guest?.collegeName,
        extraFields: registration.guest?.extraFields || [],
      },
    },
    subevent: subevent ? publicSubevent(subevent) : null,
    event: subevent?.event ? { name: subevent.event.name, date: subevent.event.date, status: subevent.event.status } : null,
    certificate: {
      issued: !!registration.certificate,
      canDownload: !!registration.certificate || eligibility.eligible,
      reason: eligibility.eligible ? "" : eligibility.reason,
      attendancePercentage: eligibility.attendancePercentage,
      test: eligibility.test,
    },
    // Only event announcements for this guest's own (active) registration
    announcements: isActive && subevent ? await findGuestAnnouncements(subevent) : [],
    retentionDays: getGuestRetentionDays(),
  });
});

// POST /api/guest/access/certificate  { token }  -> PDF
export const downloadGuestCertificate = asyncHandler(async (req, res) => {
  const registration = await findByToken(res, req.body?.token);
  const { cert } = await getOrIssueCertificate(registration._id);
  await sendCertificatePdf(res, cert, registration._id);
});

// POST /api/guest/resend-access  { email, subeventId? }
// Always answers the same way so it cannot be used to discover registrations.
// Without subeventId, a fresh link is sent for each active guest registration
// of that email.
export const resendGuestAccess = asyncHandler(async (req, res) => {
  const email = typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
  const { subeventId } = req.body || {};
  const generic = {
    message: "If a guest registration exists for this email, a new access link has been sent.",
  };

  if (!EMAIL_RE.test(email)) return res.json(generic);
  if (subeventId !== undefined && subeventId !== "" && !isValidId(subeventId)) return res.json(generic);

  const filter = { isGuest: true, guestPurgedAt: null, "guest.email": email };
  if (subeventId) filter.subevent = subeventId;

  const registrations = await Registration.find(filter)
    .populate("subevent", "name")
    .sort({ createdAt: -1 })
    .limit(10);

  for (const registration of registrations) {
    const token = newAccessToken();
    await Registration.updateOne(
      { _id: registration._id },
      { $set: { guestAccessTokenHash: hashToken(token) } }
    );
    await sendEmail({
      to: email,
      subject: "🔐 Your guest access link - CSEA Events",
      html: guestAccessLinkTemplate({
        name: registration.guest?.name,
        subeventName: registration.subevent?.name || "your event",
        accessUrl: accessUrlFor(token),
      }),
    });
  }

  res.json(generic);
});

// PATCH /api/events/subevents/:id/guest-registration  (event managers / HOD)
export const updateGuestRegistrationConfig = asyncHandler(async (req, res) => {
  const { subevent, event } = await loadManagedSubevent(req, res, req.params.id);
  const { enabled, opensAt, closesAt, extraFields = [] } = req.body || {};
  if (enabled === true && !guestLinkAllowed(event)) {
    res.status(400);
    throw new Error("Guest links are only available for events open to other colleges. Change “Who can register” first.");
  }

  if (typeof enabled !== "boolean") {
    res.status(400);
    throw new Error("enabled must be true or false");
  }

  const update = { "guestRegistration.enabled": enabled };

  if (enabled) {
    if (Number(subevent.entryFee) > 0) {
      res.status(400);
      throw new Error("Guest registration is not available for paid events");
    }

    const open = new Date(opensAt);
    const close = new Date(closesAt);
    if (!opensAt || !closesAt || Number.isNaN(open.getTime()) || Number.isNaN(close.getTime())) {
      res.status(400);
      throw new Error("Guest registration opening and closing dates are required");
    }
    if (close <= open) {
      res.status(400);
      throw new Error("Closing date must be after the opening date");
    }
    if (close > new Date(subevent.endAt)) {
      res.status(400);
      throw new Error("Guest registration must close before the event ends");
    }

    if (!Array.isArray(extraFields) || extraFields.length > 10) {
      res.status(400);
      throw new Error("At most 10 extra questions are allowed");
    }
    const labels = new Set();
    const cleanFields = [];
    for (const f of extraFields) {
      const label = typeof f?.label === "string" ? f.label.trim() : "";
      if (!label || label.length > 100) {
        res.status(400);
        throw new Error("Each extra question needs a label (max 100 characters)");
      }
      if (labels.has(label.toLowerCase())) {
        res.status(400);
        throw new Error(`Duplicate question "${label}"`);
      }
      labels.add(label.toLowerCase());
      cleanFields.push({ label, required: !!f.required });
    }

    update["guestRegistration.opensAt"] = open;
    update["guestRegistration.closesAt"] = close;
    update["guestRegistration.extraFields"] = cleanFields;
  }

  await Subevent.updateOne({ _id: subevent._id }, { $set: update });
  const updated = await Subevent.findById(subevent._id).lean();

  res.json({
    message: enabled ? "Guest registration enabled" : "Guest registration disabled",
    guestRegistration: updated.guestRegistration,
    window: guestWindowState(updated),
  });
});
