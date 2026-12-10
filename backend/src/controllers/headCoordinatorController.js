import mongoose from "mongoose";
import { asyncHandler } from "../utils/asyncHandler.js";
import { HttpError } from "../utils/httpError.js";
import { HeadCoordinatorAppointment } from "../models/HeadCoordinatorAppointment.js";
import { CoordinatorApplication } from "../models/CoordinatorApplication.js";
import { User, PASSED_OUT } from "../models/User.js";
import { Event } from "../models/Event.js";
import { Subevent } from "../models/Subevent.js";
import { Registration } from "../models/Registration.js";
import { Attendance } from "../models/Attendance.js";
import { ACTIVE_REGISTRATION_STATUSES } from "../utils/eventAccess.js";
import { clientUrl, endAppointment, notify } from "../utils/headCoordinators.js";
import { headCoordinatorAppointedTemplate } from "../templates/emailTemplates.js";
import { audit } from "../utils/audit.js";

/*
 * HEAD COORDINATOR MANAGEMENT
 *
 *   HOD only        appoint, revoke, list appointments, appointment history
 *   HOD + head      coordinator list and profiles, department overview,
 *   coordinators    all events with registration/attendance numbers
 *
 * Every rule is enforced here and in the routes, never only in the client.
 */

const COORDINATOR_PEOPLE = ["coordinator", "head_coordinator"];
const isId = (id) => mongoose.isValidObjectId(id) && String(new mongoose.Types.ObjectId(id)) === String(id);

const startOfToday = () => {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
};

const PROFILE_FIELDS = "name email phone registerNumber year section department collegeName role passedOutAt createdAt";

const appointmentPopulate = (q) =>
  q
    .populate("user", PROFILE_FIELDS)
    .populate("appointedBy", "name role")
    .populate("endedBy", "name role");

/** Events created by each user: total, approved, upcoming (non-deleted). */
const eventCountsByCreator = async (userIds) => {
  const today = startOfToday();
  const rows = await Event.aggregate([
    { $match: { createdBy: { $in: userIds }, deletedAt: null } },
    {
      $group: {
        _id: "$createdBy",
        total: { $sum: 1 },
        approved: { $sum: { $cond: [{ $eq: ["$status", "approved"] }, 1, 0] } },
        upcoming: {
          $sum: { $cond: [{ $and: [{ $eq: ["$status", "approved"] }, { $gte: ["$date", today] }] }, 1, 0] },
        },
      },
    },
  ]);
  return new Map(rows.map((r) => [String(r._id), { total: r.total, approved: r.approved, upcoming: r.upcoming }]));
};

/** Latest approved coordinator application per user. */
const approvedApplicationsByUser = async (userIds) => {
  const apps = await CoordinatorApplication.find({ applicant: { $in: userIds }, status: "approved" })
    .sort({ reviewedAt: -1, createdAt: -1 })
    .select("applicant position eventCategories skills previousExperience motivation cgpa reviewedAt appliedAt createdAt")
    .lean();
  const map = new Map();
  for (const a of apps) if (!map.has(String(a.applicant))) map.set(String(a.applicant), a);
  return map;
};

const summarizeApplication = (a) =>
  a && {
    _id: a._id,
    position: a.position,
    eventCategories: a.eventCategories || [],
    skills: a.skills || [],
    previousExperience: a.previousExperience || "",
    reviewedAt: a.reviewedAt,
  };

const summarizeAppointment = (a) =>
  a && {
    _id: a._id,
    status: a.status,
    appointedAt: a.appointedAt,
    termStart: a.termStart,
    termEnd: a.termEnd,
    remarks: a.remarks,
    appointedBy: a.appointedBy ? { _id: a.appointedBy._id, name: a.appointedBy.name } : null,
  };

/**
 * All coordinators and head coordinators, with what the HOD needs to decide
 * on an appointment: profile, experience and skills from the approved
 * application, when they became a coordinator, events organised and the
 * current appointment.
 */
export const listCoordinators = asyncHandler(async (req, res) => {
  const users = await User.find({ role: { $in: COORDINATOR_PEOPLE } })
    .select(PROFILE_FIELDS)
    .sort({ name: 1 })
    .lean();
  const ids = users.map((u) => u._id);

  const [apps, counts, active, pastCounts] = await Promise.all([
    approvedApplicationsByUser(ids),
    eventCountsByCreator(ids),
    appointmentPopulate(HeadCoordinatorAppointment.find({ user: { $in: ids }, status: "active" })).lean(),
    HeadCoordinatorAppointment.aggregate([
      { $match: { user: { $in: ids } } },
      { $group: { _id: "$user", n: { $sum: 1 } } },
    ]),
  ]);
  const activeByUser = new Map(active.map((a) => [String(a.user?._id), a]));
  const pastByUser = new Map(pastCounts.map((r) => [String(r._id), r.n]));

  const coordinators = users.map((u) => {
    const key = String(u._id);
    const app = apps.get(key);
    return {
      ...u,
      isHeadCoordinator: u.role === "head_coordinator",
      isPassedOut: u.year === PASSED_OUT,
      becameCoordinatorAt: app?.reviewedAt || null,
      application: summarizeApplication(app),
      events: counts.get(key) || { total: 0, approved: 0, upcoming: 0 },
      appointment: summarizeAppointment(activeByUser.get(key)),
      appointmentCount: pastByUser.get(key) || 0,
    };
  });

  res.json({
    coordinators,
    stats: {
      totalCoordinators: coordinators.length,
      totalHeadCoordinators: coordinators.filter((c) => c.isHeadCoordinator).length,
      regularCoordinators: coordinators.filter((c) => !c.isHeadCoordinator).length,
    },
  });
});

/** Full profile of one coordinator: application, events organised, appointment history. */
export const getCoordinatorProfile = asyncHandler(async (req, res) => {
  if (!isId(req.params.userId)) throw new HttpError(404, "Coordinator not found");
  const user = await User.findOne({ _id: req.params.userId, role: { $in: COORDINATOR_PEOPLE } })
    .select(PROFILE_FIELDS)
    .lean();
  if (!user) throw new HttpError(404, "Coordinator not found");

  const [application, events, subevents, appointments] = await Promise.all([
    CoordinatorApplication.findOne({ applicant: user._id, status: "approved" })
      .sort({ reviewedAt: -1, createdAt: -1 })
      .populate("reviewedBy", "name")
      .lean(),
    Event.find({ $or: [{ createdBy: user._id }, { coCoordinators: user._id }] })
      .select("name date status deletedAt createdAt createdBy")
      .sort({ date: -1 })
      .lean(),
    Subevent.find({ createdBy: user._id, deletedAt: null })
      .select("name type startAt status event")
      .populate("event", "name")
      .sort({ startAt: -1 })
      .lean(),
    appointmentPopulate(HeadCoordinatorAppointment.find({ user: user._id }).sort({ appointedAt: -1 })).lean(),
  ]);

  // registrations across the events they created
  const eventIds = events.filter((e) => !e.deletedAt).map((e) => e._id);
  const subIds = (await Subevent.find({ event: { $in: eventIds } }).select("_id").lean()).map((s) => s._id);
  const registrations = await Registration.countDocuments({
    subevent: { $in: subIds },
    status: { $in: ACTIVE_REGISTRATION_STATUSES },
  });

  res.json({
    user: { ...user, isHeadCoordinator: user.role === "head_coordinator" },
    application,
    events: events.map((e) => ({ ...e, teamRole: String(e.createdBy) === String(user._id) ? "creator" : "co-coordinator" })),
    subevents,
    registrations,
    appointments,
  });
});

/** HOD: active appointments (several may be active at once). */
export const listActiveAppointments = asyncHandler(async (req, res) => {
  const appointments = await appointmentPopulate(
    HeadCoordinatorAppointment.find({ status: "active" }).sort({ appointedAt: -1 })
  ).lean();
  res.json({ appointments });
});

/** HOD: every appointment ever made, newest first (audit trail). */
export const appointmentHistory = asyncHandler(async (req, res) => {
  const filter = {};
  if (req.query.status) {
    if (!["active", "completed", "revoked"].includes(req.query.status)) throw new HttpError(400, "Invalid status");
    filter.status = req.query.status;
  }
  if (req.query.userId) {
    if (!isId(req.query.userId)) throw new HttpError(400, "Invalid user");
    filter.user = req.query.userId;
  }
  const appointments = await appointmentPopulate(
    HeadCoordinatorAppointment.find(filter).sort({ appointedAt: -1 }).limit(500)
  ).lean();
  res.json({ appointments });
});

/** HOD: appoint a coordinator as a head coordinator. */
export const appointHeadCoordinator = asyncHandler(async (req, res) => {
  const { userId, termEnd, remarks } = req.body || {};
  if (!isId(userId)) throw new HttpError(400, "Choose a coordinator to appoint");
  if (String(userId) === String(req.user._id)) throw new HttpError(403, "You cannot appoint yourself");

  const cleanRemarks = typeof remarks === "string" ? remarks.trim() : "";
  if (cleanRemarks.length > 1000) throw new HttpError(400, "Remarks must be at most 1000 characters");

  let end = null;
  if (termEnd) {
    end = new Date(termEnd);
    if (Number.isNaN(end.getTime())) throw new HttpError(400, "Invalid term end date");
    if (end <= new Date()) throw new HttpError(400, "The term must end in the future");
  }

  const user = await User.findById(userId).select("name email role year");
  if (!user) throw new HttpError(404, "User not found");
  if (user.role === "head_coordinator") throw new HttpError(409, `${user.name} is already a head coordinator`);
  if (user.role !== "coordinator") {
    throw new HttpError(400, "Only approved coordinators can be appointed as head coordinators");
  }
  if (user.year === PASSED_OUT) throw new HttpError(400, "Passed-out students cannot be appointed");

  const now = new Date();
  let appointment;
  try {
    appointment = await HeadCoordinatorAppointment.create({
      user: user._id,
      appointedBy: req.user._id,
      appointedAt: now,
      termStart: now,
      termEnd: end,
      remarks: cleanRemarks,
    });
  } catch (err) {
    if (err?.code === 11000) throw new HttpError(409, `${user.name} already has an active appointment`);
    throw err;
  }

  // promote only if still a coordinator; otherwise undo the appointment
  const r = await User.updateOne({ _id: user._id, role: "coordinator" }, { $set: { role: "head_coordinator" } });
  if (r.modifiedCount !== 1) {
    await HeadCoordinatorAppointment.deleteOne({ _id: appointment._id });
    throw new HttpError(409, "The coordinator's role changed. Refresh and try again.");
  }

  if (user.email) {
    notify({
      to: user.email,
      subject: "You are now a Head Coordinator - CSE Events",
      html: headCoordinatorAppointedTemplate({
        name: user.name,
        appointedBy: req.user.name,
        termEnd: end,
        remarks: cleanRemarks,
        dashboardUrl: clientUrl("/dashboard/head-coordinator"),
      }),
    });
  }

  await audit(req, {
    action: "head_coordinator.appointed",
    targetType: "user",
    targetId: user._id,
    targetLabel: user.name,
    details: { termEnd: end, remarks: cleanRemarks },
  });
  const populated = await appointmentPopulate(HeadCoordinatorAppointment.findById(appointment._id)).lean();
  res.status(201).json({ message: `${user.name} is now a head coordinator`, appointment: populated });
});

/** HOD: revoke an active appointment; the user goes back to coordinator. */
export const revokeHeadCoordinator = asyncHandler(async (req, res) => {
  if (!isId(req.params.id)) throw new HttpError(404, "Appointment not found");
  const remarks = typeof req.body?.remarks === "string" ? req.body.remarks.trim() : "";
  if (remarks.length > 1000) throw new HttpError(400, "Remarks must be at most 1000 characters");

  const existing = await HeadCoordinatorAppointment.findById(req.params.id).select("status");
  if (!existing) throw new HttpError(404, "Appointment not found");
  if (existing.status !== "active") throw new HttpError(409, `This appointment is already ${existing.status}`);

  const ended = await endAppointment({
    appointmentId: existing._id,
    status: "revoked",
    by: req.user._id,
    remarks,
  });
  if (!ended) throw new HttpError(409, "This appointment is no longer active");

  const populated = await appointmentPopulate(HeadCoordinatorAppointment.findById(ended._id)).lean();
  await audit(req, {
    action: "head_coordinator.revoked",
    targetType: "user",
    targetId: populated?.user?._id,
    targetLabel: populated?.user?.name,
    details: { remarks },
  });
  res.json({ message: "Head coordinator appointment revoked", appointment: populated });
});

/* ------------------------------------------------------------------ */
/* Head coordinator dashboard                                          */
/* ------------------------------------------------------------------ */

/** Registrations and attendance per subevent. */
const subeventNumbers = async (subeventIds) => {
  const [regs, attended] = await Promise.all([
    Registration.aggregate([
      { $match: { subevent: { $in: subeventIds }, status: { $in: ACTIVE_REGISTRATION_STATUSES } } },
      {
        $group: {
          _id: "$subevent",
          registrations: { $sum: 1 },
          attendedStatus: { $sum: { $cond: [{ $eq: ["$status", "attended"] }, 1, 0] } },
        },
      },
    ]),
    // participants with at least one attendance record
    Attendance.aggregate([
      { $group: { _id: "$registration" } },
      { $lookup: { from: "registrations", localField: "_id", foreignField: "_id", as: "r" } },
      { $unwind: "$r" },
      { $match: { "r.subevent": { $in: subeventIds } } },
      { $group: { _id: "$r.subevent", attended: { $sum: 1 } } },
    ]),
  ]);
  const map = new Map();
  for (const r of regs) map.set(String(r._id), { registrations: r.registrations, attended: r.attendedStatus });
  for (const a of attended) {
    const cur = map.get(String(a._id)) || { registrations: 0, attended: 0 };
    cur.attended = Math.max(cur.attended, a.attended);
    map.set(String(a._id), cur);
  }
  return map;
};

/**
 * All department events with sub-events, organiser, registrations and
 * attendance. ?deleted=1 lists the archived (soft-deleted) events instead.
 */
export const listAllEvents = asyncHandler(async (req, res) => {
  const deleted = req.query.deleted === "1" || req.query.deleted === "true";
  const events = await Event.find(deleted ? { deletedAt: { $ne: null } } : { deletedAt: null })
    .populate("createdBy", "name email registerNumber role")
    .populate("coCoordinators", "name email registerNumber role")
    .populate("deletedBy", "name role")
    .sort({ date: -1 })
    .lean();
  const subevents = await Subevent.find({ event: { $in: events.map((e) => e._id) } })
    .populate("venue", "name")
    .populate("createdBy", "name")
    .sort({ startAt: 1 })
    .lean();
  const numbers = await subeventNumbers(subevents.map((s) => s._id));

  const grouped = new Map();
  for (const s of subevents) {
    const n = numbers.get(String(s._id)) || { registrations: 0, attended: 0 };
    const list = grouped.get(String(s.event)) || [];
    list.push({ ...s, ...n });
    grouped.set(String(s.event), list);
  }

  const today = startOfToday();
  res.json({
    events: events.map((e) => {
      const subs = grouped.get(String(e._id)) || [];
      return {
        ...e,
        phase: e.status !== "approved" ? e.status : new Date(e.date) >= today ? "upcoming" : "completed",
        subevents: subs,
        registrations: subs.reduce((t, s) => t + s.registrations, 0),
        attended: subs.reduce((t, s) => t + s.attended, 0),
      };
    }),
  });
});

/** Overview numbers for the head coordinator dashboard. */
export const dashboardOverview = asyncHandler(async (req, res) => {
  const today = startOfToday();
  const live = { deletedAt: null };
  const liveEventIds = (await Event.find(live).select("_id").lean()).map((e) => e._id);
  const liveSubIds = (await Subevent.find({ event: { $in: liveEventIds } }).select("_id").lean()).map((s) => s._id);

  const [totalEvents, upcomingEvents, completedEvents, pendingEvents, archivedEvents, totalRegistrations, attendedRegs, coordinators, headCoordinators, recent] =
    await Promise.all([
      Event.countDocuments(live),
      Event.countDocuments({ ...live, status: "approved", date: { $gte: today } }),
      Event.countDocuments({ ...live, status: "approved", date: { $lt: today } }),
      Event.countDocuments({ ...live, status: { $in: ["pending_review", "revision_requested"] } }),
      Event.countDocuments({ deletedAt: { $ne: null } }),
      Registration.countDocuments({ subevent: { $in: liveSubIds }, status: { $in: ACTIVE_REGISTRATION_STATUSES } }),
      Registration.countDocuments({ subevent: { $in: liveSubIds }, status: "attended" }),
      User.countDocuments({ role: { $in: COORDINATOR_PEOPLE } }),
      User.countDocuments({ role: "head_coordinator" }),
      Event.find({ ...live, status: "approved", date: { $gte: today } })
        .select("name date status createdBy")
        .populate("createdBy", "name")
        .sort({ date: 1 })
        .limit(5)
        .lean(),
    ]);

  res.json({
    stats: {
      totalEvents,
      upcomingEvents,
      completedEvents,
      pendingEvents,
      archivedEvents,
      totalRegistrations,
      attended: attendedRegs,
      totalCoordinators: coordinators,
      headCoordinators,
    },
    upcoming: recent,
  });
});

/* ------------------------------------------------------------------ */
/* Handover notes                                                      */
/* ------------------------------------------------------------------ */

/** Head coordinators and the HOD: every handover note, newest first. */
export const listHandoverNotes = asyncHandler(async (req, res) => {
  const notes = await HeadCoordinatorAppointment.find({ handoverNotes: { $ne: "" } })
    .populate("user", "name")
    .sort({ handoverUpdatedAt: -1 })
    .limit(50)
    .lean();
  const mine =
    req.user.role === "head_coordinator"
      ? await HeadCoordinatorAppointment.findOne({ user: req.user._id, status: "active" }).select("handoverNotes handoverUpdatedAt").lean()
      : null;
  res.json({
    mine: mine ? { notes: mine.handoverNotes, updatedAt: mine.handoverUpdatedAt } : null,
    notes: notes.map((n) => ({
      _id: n._id,
      author: n.user?.name || "Former head coordinator",
      term: { from: n.termStart || n.appointedAt, to: n.endedAt },
      status: n.status,
      notes: n.handoverNotes,
      updatedAt: n.handoverUpdatedAt,
    })),
  });
});

/** Head coordinator: write the notes for their current appointment. */
export const saveHandoverNotes = asyncHandler(async (req, res) => {
  const notes = typeof req.body?.notes === "string" ? req.body.notes.trim() : "";
  if (notes.length > 5000) throw new HttpError(400, "Handover notes must be at most 5000 characters");
  const appt = await HeadCoordinatorAppointment.findOneAndUpdate(
    { user: req.user._id, status: "active" },
    { $set: { handoverNotes: notes, handoverUpdatedAt: new Date() } },
    { returnDocument: "after" }
  );
  if (!appt) throw new HttpError(403, "Only a current head coordinator can write handover notes");
  res.json({ notes: appt.handoverNotes, updatedAt: appt.handoverUpdatedAt });
});
