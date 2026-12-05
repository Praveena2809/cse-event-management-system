import crypto from "crypto";
import PDFDocument from "pdfkit";
import QRCode from "qrcode";
import { asyncHandler } from "../utils/asyncHandler.js";
import { HttpError } from "../utils/httpError.js";
import { VolunteerSignup, VolunteerSlot } from "../models/Volunteer.js";
import { Event } from "../models/Event.js";
import { User } from "../models/User.js";
import { canManageEvent, getManagedScope, isValidId } from "../utils/eventAccess.js";
import { STUDENT_ROLES } from "../middleware/authMiddleware.js";

/*
 * VOLUNTEER SLOTS
 *   event team (canManageEvent)  create / edit / delete slots, see sign-ups,
 *                                mark completed (with hours) or no-show
 *   students                     browse open slots, sign up, cancel,
 *                                download a certificate once completed
 *   anyone                       verify a certificate by its token
 */

const IST = { timeZone: "Asia/Kolkata" };
const apiUrl = (path) => `${(process.env.API_URL || "http://localhost:8000").replace(/\/+$/, "")}${path}`;

const loadSlotForTeam = async (req, slotId) => {
  if (!isValidId(slotId)) throw new HttpError(404, "Volunteer slot not found");
  const slot = await VolunteerSlot.findById(slotId);
  if (!slot) throw new HttpError(404, "Volunteer slot not found");
  const event = await Event.findById(slot.event);
  if (!event || !canManageEvent(req.user, event)) throw new HttpError(403, "Only the event's team can manage its volunteers");
  return { slot, event };
};

const validateSlot = (body, existing = {}) => {
  const title = typeof body.title === "string" ? body.title.trim() : existing.title;
  if (!title || title.length > 120) throw new HttpError(400, "Title is required (max 120 characters)");
  const startAt = body.startAt ? new Date(body.startAt) : existing.startAt;
  const endAt = body.endAt ? new Date(body.endAt) : existing.endAt;
  if (!startAt || !endAt || Number.isNaN(+startAt) || Number.isNaN(+endAt)) throw new HttpError(400, "Start and end times are required");
  if (endAt <= startAt) throw new HttpError(400, "The slot must end after it starts");
  const capacity = body.capacity !== undefined ? Number(body.capacity) : existing.capacity;
  if (!Number.isInteger(capacity) || capacity < 1 || capacity > 500) throw new HttpError(400, "Capacity must be between 1 and 500");
  const description = typeof body.description === "string" ? body.description.trim().slice(0, 1000) : existing.description || "";
  const location = typeof body.location === "string" ? body.location.trim().slice(0, 150) : existing.location || "";
  return { title, startAt, endAt, capacity, description, location };
};

/** Sign-up counts per slot. */
const counts = async (slotIds) => {
  const rows = await VolunteerSignup.aggregate([
    { $match: { slot: { $in: slotIds }, status: { $ne: "cancelled" } } },
    { $group: { _id: "$slot", taken: { $sum: 1 }, completed: { $sum: { $cond: [{ $eq: ["$status", "completed"] }, 1, 0] } } } },
  ]);
  return new Map(rows.map((r) => [String(r._id), r]));
};

/** Students: open slots of live, approved events (with my sign-up state). */
export const listOpenSlots = asyncHandler(async (req, res) => {
  const events = await Event.find({ status: "approved", deletedAt: null }).select("name date").lean();
  const byId = new Map(events.map((e) => [String(e._id), e]));
  const slots = await VolunteerSlot.find({ event: { $in: events.map((e) => e._id) }, endAt: { $gte: new Date() } })
    .sort({ startAt: 1 })
    .lean();
  const ids = slots.map((s) => s._id);
  const [c, mine] = await Promise.all([
    counts(ids),
    VolunteerSignup.find({ slot: { $in: ids }, user: req.user._id }).select("slot status").lean(),
  ]);
  const myBySlot = new Map(mine.map((m) => [String(m.slot), m]));
  res.json({
    slots: slots.map((s) => ({
      ...s,
      event: byId.get(String(s.event)),
      taken: c.get(String(s._id))?.taken || 0,
      mySignup: myBySlot.get(String(s._id)) || null,
    })),
  });
});

/** Event team: slots of the events they manage (HOD / head coordinators: all). */
export const listManagedSlots = asyncHandler(async (req, res) => {
  const overseer = ["hod", "head_coordinator"].includes(req.user.role);
  const eventFilter = overseer ? { deletedAt: null } : { _id: { $in: (await getManagedScope(req.user._id)).eventIds }, deletedAt: null };
  const events = await Event.find(eventFilter).select("name date status createdBy coCoordinators").sort({ date: -1 }).lean();
  const slots = await VolunteerSlot.find({ event: { $in: events.map((e) => e._id) } }).sort({ startAt: 1 }).lean();
  const c = await counts(slots.map((s) => s._id));
  res.json({
    events: events.map((e) => ({
      _id: e._id,
      name: e.name,
      date: e.date,
      status: e.status,
      slots: slots
        .filter((s) => String(s.event) === String(e._id))
        .map((s) => ({ ...s, taken: c.get(String(s._id))?.taken || 0, completed: c.get(String(s._id))?.completed || 0 })),
    })),
  });
});

export const createSlot = asyncHandler(async (req, res) => {
  const { eventId } = req.body || {};
  if (!isValidId(eventId)) throw new HttpError(400, "Choose an event");
  const event = await Event.findById(eventId);
  if (!event || event.deletedAt) throw new HttpError(404, "Event not found");
  if (!canManageEvent(req.user, event)) throw new HttpError(403, "Only the event's team can add volunteer slots");
  const fields = validateSlot(req.body || {});
  const slot = await VolunteerSlot.create({ ...fields, event: event._id, createdBy: req.user._id });
  res.status(201).json({ slot });
});

export const updateSlot = asyncHandler(async (req, res) => {
  const { slot } = await loadSlotForTeam(req, req.params.id);
  const fields = validateSlot(req.body || {}, slot);
  const taken = (await counts([slot._id])).get(String(slot._id))?.taken || 0;
  if (fields.capacity < taken) throw new HttpError(400, `${taken} people have signed up; capacity cannot be lower`);
  slot.set(fields);
  await slot.save();
  res.json({ slot });
});

export const deleteSlot = asyncHandler(async (req, res) => {
  const { slot } = await loadSlotForTeam(req, req.params.id);
  if (await VolunteerSignup.exists({ slot: slot._id, status: "completed" })) {
    throw new HttpError(409, "Volunteers have completed this slot; it is kept for their certificates");
  }
  await VolunteerSignup.deleteMany({ slot: slot._id });
  await slot.deleteOne();
  res.json({ message: "Volunteer slot deleted" });
});

/** Event team: sign-ups for one slot. */
export const listSlotSignups = asyncHandler(async (req, res) => {
  const { slot } = await loadSlotForTeam(req, req.params.id);
  const signups = await VolunteerSignup.find({ slot: slot._id, status: { $ne: "cancelled" } })
    .populate("user", "name email registerNumber year phone")
    .sort({ createdAt: 1 })
    .lean();
  res.json({ slot, signups });
});

/** Student: sign up (atomic capacity check by re-counting after insert). */
export const signUp = asyncHandler(async (req, res) => {
  if (!STUDENT_ROLES.includes(req.user.role)) throw new HttpError(403, "Only students can volunteer");
  if (!isValidId(req.params.id)) throw new HttpError(404, "Volunteer slot not found");
  const slot = await VolunteerSlot.findById(req.params.id);
  if (!slot) throw new HttpError(404, "Volunteer slot not found");
  const event = await Event.findById(slot.event).select("status deletedAt");
  if (!event || event.deletedAt || event.status !== "approved") throw new HttpError(400, "This event is not taking volunteers");
  if (slot.startAt <= new Date()) throw new HttpError(400, "This slot has already started");

  const existing = await VolunteerSignup.findOne({ slot: slot._id, user: req.user._id });
  if (existing && existing.status !== "cancelled") throw new HttpError(400, "You have already signed up for this slot");

  // overlapping commitments
  const mine = await VolunteerSignup.find({ user: req.user._id, status: "signed_up", slot: { $ne: slot._id } }).select("slot").lean();
  const clash = await VolunteerSlot.exists({
    _id: { $in: mine.map((m) => m.slot) },
    startAt: { $lt: slot.endAt },
    endAt: { $gt: slot.startAt },
  });
  if (clash) throw new HttpError(409, "You are already volunteering at that time");

  let signup;
  if (existing) {
    existing.set({ status: "signed_up", hours: null, markedBy: null, markedAt: null });
    signup = await existing.save();
  } else {
    signup = await VolunteerSignup.create({ slot: slot._id, event: slot.event, user: req.user._id });
  }
  const taken = await VolunteerSignup.countDocuments({ slot: slot._id, status: { $ne: "cancelled" } });
  if (taken > slot.capacity) {
    signup.status = "cancelled";
    await signup.save();
    throw new HttpError(409, "This slot is full");
  }
  res.status(201).json({ signup });
});

export const cancelSignup = asyncHandler(async (req, res) => {
  if (!isValidId(req.params.id)) throw new HttpError(404, "Sign-up not found");
  const signup = await VolunteerSignup.findOne({ _id: req.params.id, user: req.user._id }).populate("slot", "startAt");
  if (!signup) throw new HttpError(404, "Sign-up not found");
  if (signup.status !== "signed_up") throw new HttpError(400, "Only upcoming sign-ups can be cancelled");
  if (signup.slot?.startAt && signup.slot.startAt <= new Date()) throw new HttpError(400, "This slot has already started");
  signup.status = "cancelled";
  await signup.save();
  res.json({ message: "You are no longer volunteering for this slot" });
});

/** Event team: completed (with hours) or no-show. */
export const markSignup = asyncHandler(async (req, res) => {
  if (!isValidId(req.params.id)) throw new HttpError(404, "Sign-up not found");
  const signup = await VolunteerSignup.findById(req.params.id);
  if (!signup) throw new HttpError(404, "Sign-up not found");
  const { slot } = await loadSlotForTeam(req, signup.slot);
  const { status } = req.body || {};
  if (!["completed", "no_show", "signed_up"].includes(status)) throw new HttpError(400, "Status must be completed, no_show or signed_up");
  if (signup.status === "cancelled") throw new HttpError(400, "This sign-up was cancelled");

  let hours = null;
  if (status === "completed") {
    const defaultHours = Math.round(((slot.endAt - slot.startAt) / 3600000) * 2) / 2;
    hours = req.body.hours === undefined || req.body.hours === "" ? defaultHours : Number(req.body.hours);
    if (!Number.isFinite(hours) || hours <= 0 || hours > 24) throw new HttpError(400, "Hours must be between 0 and 24");
  }
  signup.set({
    status,
    hours,
    markedBy: status === "signed_up" ? null : req.user._id,
    markedAt: status === "signed_up" ? null : new Date(),
    certificateToken: status === "completed" ? signup.certificateToken || crypto.randomBytes(16).toString("hex") : signup.certificateToken,
  });
  await signup.save();
  res.json({ signup });
});

/** Student: my volunteering. */
export const mySignups = asyncHandler(async (req, res) => {
  const signups = await VolunteerSignup.find({ user: req.user._id, status: { $ne: "cancelled" } })
    .populate("slot")
    .populate("event", "name date")
    .sort({ createdAt: -1 })
    .lean();
  const totalHours = signups.filter((s) => s.status === "completed").reduce((t, s) => t + (s.hours || 0), 0);
  res.json({ signups, totalHours });
});

const renderVolunteerCertificate = async ({ name, eventName, slotTitle, hours, dateText, verifyUrl }) => {
  const doc = new PDFDocument({ size: "A4", layout: "landscape", margin: 50 });
  const chunks = [];
  doc.on("data", (c) => chunks.push(c));
  const w = doc.page.width;
  const h = doc.page.height;
  doc.rect(20, 20, w - 40, h - 40).lineWidth(2).stroke("#0f172a");
  doc.rect(30, 30, w - 60, h - 60).lineWidth(0.5).stroke("#94a3b8");
  doc.moveDown(1.5);
  doc.fontSize(12).fillColor("#475569").text("DEPARTMENT OF COMPUTER SCIENCE & ENGINEERING", { align: "center", characterSpacing: 2 });
  doc.fontSize(11).text("College of Engineering Guindy, Anna University", { align: "center" });
  doc.moveDown(1.2);
  doc.fontSize(30).fillColor("#0f172a").text("CERTIFICATE OF VOLUNTEERING", { align: "center" });
  doc.moveDown(0.8);
  doc.fontSize(14).fillColor("#334155").text("This is to certify that", { align: "center" });
  doc.moveDown(0.4);
  doc.fontSize(26).fillColor("#111827").text(name, { align: "center" });
  doc.moveDown(0.6);
  doc
    .fontSize(14)
    .fillColor("#334155")
    .text(`volunteered as "${slotTitle}" at "${eventName}"`, { align: "center" })
    .text(`contributing ${hours} hour${hours === 1 ? "" : "s"} of service on ${dateText}.`, { align: "center" });
  const qr = await QRCode.toDataURL(verifyUrl, { margin: 1, width: 110 });
  doc.image(Buffer.from(qr.replace(/^data:image\/png;base64,/, ""), "base64"), w / 2 - 50, h - 175, { width: 100 });
  doc.fontSize(9).fillColor("#64748b").text("Scan to verify", 0, h - 70, { align: "center" });
  doc.end();
  await new Promise((r) => doc.on("end", r));
  return Buffer.concat(chunks);
};

/** Student: certificate for a completed slot. */
export const downloadVolunteerCertificate = asyncHandler(async (req, res) => {
  if (!isValidId(req.params.id)) throw new HttpError(404, "Sign-up not found");
  const signup = await VolunteerSignup.findOne({ _id: req.params.id, user: req.user._id })
    .populate("slot")
    .populate("event", "name");
  if (!signup) throw new HttpError(404, "Sign-up not found");
  if (signup.status !== "completed") throw new HttpError(400, "The certificate is available once the event team marks your slot as completed");
  const user = await User.findById(req.user._id).select("name").lean();
  const pdf = await renderVolunteerCertificate({
    name: user.name,
    eventName: signup.event?.name || "Department event",
    slotTitle: signup.slot?.title || "Volunteer",
    hours: signup.hours || 0,
    dateText: new Date(signup.slot?.startAt || signup.markedAt).toLocaleDateString("en-IN", { ...IST, dateStyle: "long" }),
    verifyUrl: apiUrl(`/api/volunteers/verify/${signup.certificateToken}`),
  });
  res.setHeader("Content-Type", "application/pdf");
  res.setHeader("Content-Disposition", `attachment; filename="volunteer-certificate-${signup._id}.pdf"`);
  res.send(pdf);
});

/** Public: verify a volunteer certificate. */
export const verifyVolunteerCertificate = asyncHandler(async (req, res) => {
  const token = String(req.params.token || "");
  if (!/^[a-f0-9]{32}$/.test(token)) throw new HttpError(404, "Certificate not found");
  const signup = await VolunteerSignup.findOne({ certificateToken: token, status: "completed" })
    .populate("user", "name")
    .populate("slot", "title startAt")
    .populate("event", "name")
    .lean();
  if (!signup) throw new HttpError(404, "Certificate not found");
  res.json({
    valid: true,
    type: "volunteer",
    name: signup.user?.name,
    event: signup.event?.name,
    role: signup.slot?.title,
    hours: signup.hours,
    date: signup.slot?.startAt,
  });
});
