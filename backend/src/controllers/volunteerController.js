import crypto from "crypto";
import PDFDocument from "pdfkit";
import QRCode from "qrcode";
import { asyncHandler } from "../utils/asyncHandler.js";
import { HttpError } from "../utils/httpError.js";
import { VOLUNTEER_TASKS, VolunteerSignup, VolunteerSlot } from "../models/Volunteer.js";
import { Event } from "../models/Event.js";
import { Subevent } from "../models/Subevent.js";
import { Registration } from "../models/Registration.js";
import { User } from "../models/User.js";
import { canManageEvent, getManagedScope, isValidId } from "../utils/eventAccess.js";
import { STUDENT_ROLES } from "../middleware/authMiddleware.js";
import { clientUrl, notify } from "../utils/headCoordinators.js";
import { volunteerDecisionTemplate, volunteerTasksTemplate } from "../templates/emailTemplates.js";

/*
 * VOLUNTEER SLOTS
 *   event team (canManageEvent)  create / edit / delete slots, see requests
 *                                with the students' details, accept / reject
 *                                each one, remove a volunteer, give accepted
 *                                volunteers tasks (attendance, certificates),
 *                                mark completed (with hours) or no-show
 *   students                     browse open slots, request a place, cancel,
 *                                do their tasks, download a certificate once
 *                                completed
 *   anyone                       verify a certificate by its token
 *
 * Only accepted volunteers take a place, so a slot can collect more
 * requests than it has places and the team picks who helps.
 */

const TASK_LABEL = { attendance: "taking attendance", certificates: "making certificates" };
// a request that still counts (not withdrawn by the student)
const LIVE = { $ne: "cancelled" };

const IST = { timeZone: "Asia/Kolkata" };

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

/** Per slot: places taken (accepted), requests waiting, completed. */
const counts = async (slotIds) => {
  const rows = await VolunteerSignup.aggregate([
    { $match: { slot: { $in: slotIds }, status: LIVE } },
    {
      $group: {
        _id: "$slot",
        taken: { $sum: { $cond: [{ $eq: ["$approval", "approved"] }, 1, 0] } },
        pending: { $sum: { $cond: [{ $eq: ["$approval", "pending"] }, 1, 0] } },
        completed: { $sum: { $cond: [{ $eq: ["$status", "completed"] }, 1, 0] } },
      },
    },
  ]);
  return new Map(rows.map((r) => [String(r._id), r]));
};

const acceptedCount = (slotId) => VolunteerSignup.countDocuments({ slot: slotId, status: LIVE, approval: "approved" });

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
    VolunteerSignup.find({ slot: { $in: ids }, user: req.user._id }).select("slot status approval").lean(),
  ]);
  const myBySlot = new Map(mine.map((m) => [String(m.slot), m]));
  // (mine selects slot, status and approval)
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
        .map((s) => ({
          ...s,
          taken: c.get(String(s._id))?.taken || 0,
          pending: c.get(String(s._id))?.pending || 0,
          completed: c.get(String(s._id))?.completed || 0,
        })),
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
  const taken = await acceptedCount(slot._id);
  if (fields.capacity < taken) throw new HttpError(400, `${taken} volunteers are accepted; capacity cannot be lower`);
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

/** Event team: every request for one slot, with the students' details. */
export const listSlotSignups = asyncHandler(async (req, res) => {
  const { slot } = await loadSlotForTeam(req, req.params.id);
  const signups = await VolunteerSignup.find({ slot: slot._id, status: LIVE })
    .select("-certificateToken")
    .populate("user", "name email registerNumber year section department phone participantType collegeName")
    .populate("reviewedBy", "name")
    .sort({ createdAt: 1 })
    .lean();
  res.json({ slot, signups, taken: signups.filter((s) => s.approval === "approved").length });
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
  if (existing && existing.status !== "cancelled") {
    throw new HttpError(
      400,
      existing.approval === "rejected"
        ? "The event team did not accept your request for this slot"
        : "You have already asked to volunteer for this slot"
    );
  }
  if ((await acceptedCount(slot._id)) >= slot.capacity) throw new HttpError(409, "This slot is full");

  // overlapping commitments (requests waiting for an answer included)
  const mine = await VolunteerSignup.find({
    user: req.user._id,
    status: "signed_up",
    approval: { $ne: "rejected" },
    slot: { $ne: slot._id },
  })
    .select("slot")
    .lean();
  const clash = await VolunteerSlot.exists({
    _id: { $in: mine.map((m) => m.slot) },
    startAt: { $lt: slot.endAt },
    endAt: { $gt: slot.startAt },
  });
  if (clash) throw new HttpError(409, "You are already volunteering at that time");

  const fresh = {
    status: "signed_up",
    approval: "pending",
    reviewedBy: null,
    reviewedAt: null,
    tasks: [],
    tasksBy: null,
    tasksAt: null,
    hours: null,
    markedBy: null,
    markedAt: null,
  };
  let signup;
  if (existing) {
    existing.set(fresh);
    signup = await existing.save();
  } else {
    try {
      signup = await VolunteerSignup.create({ ...fresh, slot: slot._id, event: slot.event, user: req.user._id });
    } catch (err) {
      if (err?.code === 11000) throw new HttpError(400, "You have already asked to volunteer for this slot");
      throw err;
    }
  }
  res.status(201).json({ signup, message: "Request sent. The event team will accept or reject it." });
});

export const cancelSignup = asyncHandler(async (req, res) => {
  if (!isValidId(req.params.id)) throw new HttpError(404, "Sign-up not found");
  const signup = await VolunteerSignup.findOne({ _id: req.params.id, user: req.user._id }).populate("slot", "startAt");
  if (!signup) throw new HttpError(404, "Sign-up not found");
  if (signup.status !== "signed_up" || signup.approval === "rejected") throw new HttpError(400, "Only upcoming sign-ups can be cancelled");
  if (signup.slot?.startAt && signup.slot.startAt <= new Date()) throw new HttpError(400, "This slot has already started");
  signup.set({ status: "cancelled", tasks: [] });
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
  if (signup.approval !== "approved") throw new HttpError(400, "Accept this volunteer before marking them");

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

/**
 * Event team: accept or reject one request.
 * Accepting takes a place, so it is refused when the slot is full.
 */
export const reviewSignup = asyncHandler(async (req, res) => {
  if (!isValidId(req.params.id)) throw new HttpError(404, "Sign-up not found");
  const decision = req.body?.decision;
  if (!["approved", "rejected"].includes(decision)) throw new HttpError(400, "Decision must be approved or rejected");
  const signup = await VolunteerSignup.findById(req.params.id);
  if (!signup) throw new HttpError(404, "Sign-up not found");
  const { slot, event } = await loadSlotForTeam(req, signup.slot);
  if (signup.status === "cancelled") throw new HttpError(400, "The student withdrew this request");
  if (signup.status !== "signed_up") {
    throw new HttpError(400, "This volunteer is already marked completed or no-show; undo that first");
  }
  if (signup.approval === decision) return res.json({ signup, changed: false });

  if (decision === "approved") {
    if ((await acceptedCount(slot._id)) >= slot.capacity) {
      throw new HttpError(409, `All ${slot.capacity} places are taken. Raise the number of volunteers needed or reject someone first.`);
    }
    signup.set({ approval: "approved", reviewedBy: req.user._id, reviewedAt: new Date() });
    await signup.save();
    // two accepts at once: the later one gives its place back
    if ((await acceptedCount(slot._id)) > slot.capacity) {
      signup.set({ approval: "pending", reviewedBy: null, reviewedAt: null });
      await signup.save();
      throw new HttpError(409, "All places were just taken");
    }
  } else {
    signup.set({ approval: "rejected", reviewedBy: req.user._id, reviewedAt: new Date(), tasks: [], tasksBy: null, tasksAt: null });
    await signup.save();
  }

  const student = await User.findById(signup.user).select("name email").lean();
  if (student?.email) {
    const accepted = decision === "approved";
    notify({
      to: student.email,
      subject: accepted ? `You're volunteering at ${event.name}` : `Your volunteer request for ${event.name}`,
      html: volunteerDecisionTemplate({
        name: student.name,
        slotTitle: slot.title,
        eventName: event.name,
        accepted,
        url: clientUrl("/dashboard/participant/volunteer"),
      }),
    });
  }
  res.json({ signup, changed: true });
});

/** Event team: remove a volunteer (any state). Their tasks go with them. */
export const removeSignup = asyncHandler(async (req, res) => {
  if (!isValidId(req.params.id)) throw new HttpError(404, "Sign-up not found");
  const signup = await VolunteerSignup.findById(req.params.id);
  if (!signup) throw new HttpError(404, "Sign-up not found");
  await loadSlotForTeam(req, signup.slot);
  await signup.deleteOne();
  res.json({ message: "Volunteer removed" });
});

/** Event team: the tasks an accepted volunteer does for the slot's event. */
export const setSignupTasks = asyncHandler(async (req, res) => {
  if (!isValidId(req.params.id)) throw new HttpError(404, "Sign-up not found");
  const raw = req.body?.tasks;
  if (!Array.isArray(raw) || raw.some((t) => !VOLUNTEER_TASKS.includes(t))) {
    throw new HttpError(400, `Tasks must be a list of: ${VOLUNTEER_TASKS.join(", ")}`);
  }
  const tasks = VOLUNTEER_TASKS.filter((t) => raw.includes(t));
  const signup = await VolunteerSignup.findById(req.params.id);
  if (!signup) throw new HttpError(404, "Sign-up not found");
  const { event } = await loadSlotForTeam(req, signup.slot);
  if (signup.status === "cancelled") throw new HttpError(400, "The student withdrew this request");
  if (signup.approval !== "approved") throw new HttpError(400, "Accept this volunteer before giving them tasks");
  if (event.deletedAt) throw new HttpError(400, "This event has been deleted");

  const before = [...(signup.tasks || [])].sort().join(",");
  signup.set({ tasks, tasksBy: req.user._id, tasksAt: new Date() });
  await signup.save();

  const changed = before !== [...tasks].sort().join(",");
  if (changed) {
    const student = await User.findById(signup.user).select("name email").lean();
    if (student?.email) {
      notify({
        to: student.email,
        subject: `Your volunteer tasks for ${event.name}`,
        html: volunteerTasksTemplate({
          name: student.name,
          eventName: event.name,
          tasks: tasks.map((t) => TASK_LABEL[t]),
          url: clientUrl("/dashboard/participant/volunteer"),
        }),
      });
    }
  }
  res.json({ signup, changed });
});

/* ---------------- volunteer tasks (the volunteer's side) ---------------- */

/** Does this student have the task for this event? */
const hasTask = (userId, eventId, task) =>
  VolunteerSignup.exists({ user: userId, event: eventId, status: LIVE, approval: "approved", tasks: task });

const NO_TASK = {
  attendance: "You haven't been given the attendance task for this event",
  certificates: "You haven't been given the certificate task for this event",
};

/** Student: the events I have tasks for, with what I can do there. */
export const myTasks = asyncHandler(async (req, res) => {
  const signups = await VolunteerSignup.find({
    user: req.user._id,
    status: LIVE,
    approval: "approved",
    "tasks.0": { $exists: true },
  })
    .select("event tasks slot")
    .populate("slot", "title")
    .lean();
  const tasksByEvent = new Map();
  for (const s of signups) {
    const k = String(s.event);
    const entry = tasksByEvent.get(k) || { tasks: new Set(), roles: [] };
    for (const t of s.tasks) entry.tasks.add(t);
    if (s.slot?.title) entry.roles.push(s.slot.title);
    tasksByEvent.set(k, entry);
  }
  const events = await Event.find({ _id: { $in: [...tasksByEvent.keys()] }, deletedAt: null })
    .select("name date eventDays status")
    .sort({ date: 1 })
    .lean();
  const subevents = await Subevent.find({
    event: { $in: events.map((e) => e._id) },
    deletedAt: null,
    status: { $in: ["approved", "cancel_requested"] },
  })
    .select("event name startAt endAt totalSessions")
    .sort({ startAt: 1 })
    .lean();
  res.json({
    events: events.map((e) => {
      const entry = tasksByEvent.get(String(e._id));
      const tasks = VOLUNTEER_TASKS.filter((t) => entry.tasks.has(t));
      return {
        ...e,
        tasks,
        roles: entry.roles,
        subevents: tasks.includes("attendance") ? subevents.filter((s) => String(s.event) === String(e._id)) : [],
      };
    }),
  });
});

/*
 * Access checks for the volunteer task routes. Each one loads what the
 * route works on, checks the student was given the task for that event and
 * leaves it on req.volunteerAccess for the shared handlers (attendance in
 * registrationController, certificate templates in
 * certificateTemplateController). Only these routes set req.volunteerAccess.
 */
const deny = (msg) => new HttpError(403, msg);

// :subeventId -> attendance task for its event
export const volunteerSubeventAccess = asyncHandler(async (req, res, next) => {
  const { subeventId } = req.params;
  if (!isValidId(subeventId)) throw new HttpError(400, "Invalid subevent id");
  const subevent = await Subevent.findById(subeventId);
  if (!subevent) throw new HttpError(404, "Subevent not found");
  const event = await Event.findById(subevent.event);
  if (!event || event.deletedAt) throw new HttpError(404, "Event not found");
  if (!(await hasTask(req.user._id, event._id, "attendance"))) throw deny(NO_TASK.attendance);
  req.volunteerAccess = { subevent, event };
  next();
});

// :id (registration) -> attendance task for its event; never their own registration
export const volunteerRegistrationAccess = asyncHandler(async (req, res, next) => {
  if (!isValidId(req.params.id)) throw new HttpError(400, "Invalid registration id");
  const registration = await Registration.findById(req.params.id).select("subevent participant");
  if (!registration) throw new HttpError(404, "Registration not found");
  const subevent = await Subevent.findById(registration.subevent);
  const event = subevent && (await Event.findById(subevent.event));
  if (!event || event.deletedAt) throw new HttpError(404, "Event not found");
  if (!(await hasTask(req.user._id, event._id, "attendance"))) throw deny(NO_TASK.attendance);
  if (registration.participant && String(registration.participant) === String(req.user._id)) {
    throw deny("You can't mark your own attendance");
  }
  req.volunteerAccess = { subevent, event };
  next();
});

// body.qrToken -> attendance task for that registration's event; never their own QR
export const volunteerQrAccess = asyncHandler(async (req, res, next) => {
  const qrToken = typeof req.body?.qrToken === "string" ? req.body.qrToken : "";
  const registration = qrToken ? await Registration.findOne({ qrToken }).select("subevent participant") : null;
  if (!registration) throw new HttpError(404, "Invalid QR");
  const subevent = await Subevent.findById(registration.subevent);
  const event = subevent && (await Event.findById(subevent.event));
  if (!event || event.deletedAt) throw new HttpError(404, "Event not found");
  if (!(await hasTask(req.user._id, event._id, "attendance"))) throw deny("This QR is for an event you aren't taking attendance for");
  if (registration.participant && String(registration.participant) === String(req.user._id)) {
    throw deny("You can't mark your own attendance");
  }
  req.volunteerAccess = { subevent, event };
  next();
});

// :id (event) -> certificate task
export const volunteerEventAccess = asyncHandler(async (req, res, next) => {
  if (!isValidId(req.params.id)) throw new HttpError(400, "Invalid event id");
  const event = await Event.findById(req.params.id);
  if (!event || event.deletedAt) throw new HttpError(404, "Event not found");
  if (!(await hasTask(req.user._id, event._id, "certificates"))) throw deny(NO_TASK.certificates);
  req.volunteerAccess = { event };
  next();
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
    verifyUrl: `${(process.env.CLIENT_URL || "http://localhost:5173").replace(/\/+$/, "")}/verify/v/${signup.certificateToken}`,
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
