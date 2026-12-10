import PDFDocument from "pdfkit";
import { Parser } from "json2csv";
import { asyncHandler } from "../utils/asyncHandler.js";
import { HttpError } from "../utils/httpError.js";
import { Event } from "../models/Event.js";
import { Subevent } from "../models/Subevent.js";
import { Registration } from "../models/Registration.js";
import { Attendance } from "../models/Attendance.js";
import { Feedback } from "../models/Feedback.js";
import { Certificate } from "../models/Certificate.js";
import { Expense } from "../models/Expense.js";
import { VolunteerSignup } from "../models/Volunteer.js";
import { Announcement } from "../models/Announcement.js";
import { User } from "../models/User.js";
import { PerformanceNote } from "../models/PerformanceNote.js";
import { isValidId } from "../utils/eventAccess.js";
import { parseRange } from "./reportController.js";
import { audit } from "../utils/audit.js";

/*
 * TEAM PERFORMANCE (HOD; head coordinators read-only, without notes)
 *
 *   GET /api/performance?from&to&group=coordinators|faculty&format=json|csv|pdf
 *   GET /api/performance/:userId?from&to          one person: totals, events,
 *                                                  semester trend, low feedback
 *   GET/POST /api/performance/:userId/notes        HOD-only private notes
 *   DELETE   /api/performance/notes/:noteId
 *
 * Built from records the app already keeps. Events count for everyone who
 * manages them (creator and co-coordinators); approval figures (approval
 * rate, revisions, time to approval) only for the person who proposed them.
 * Everything is a rate or an average so people with more events are not
 * favoured; "fewEvents" flags rows built on fewer than two events.
 */

const GROUP_ROLES = { coordinators: ["coordinator", "head_coordinator"], faculty: ["faculty"] };
const SEAT = ["registered", "payment_pending", "paid", "attended"];
const DAY = 86400000;
const pct = (a, b) => (b ? Math.round((a / b) * 1000) / 10 : null);
const round1 = (n) => Math.round(n * 10) / 10;
const avg = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
const IST = { timeZone: "Asia/Kolkata" };
const day = (d) => new Date(d).toLocaleDateString("en-IN", { ...IST, dateStyle: "medium" });

/** Per-event figures for a set of events (one pass over each collection). */
const eventFigures = async (events) => {
  const eventIds = events.map((e) => e._id);
  const subs = await Subevent.find({ event: { $in: eventIds }, deletedAt: null })
    .select("event status maxParticipants endAt")
    .lean();
  const approvedSubs = subs.filter((s) => s.status === "approved");
  const subIds = approvedSubs.map((s) => s._id);
  const subEnded = new Map(approvedSubs.map((s) => [String(s._id), new Date(s.endAt) < new Date()]));

  const regs = await Registration.find({ subevent: { $in: subIds }, status: { $in: [...SEAT, "waitlisted"] } })
    .select("subevent status certificate")
    .lean();
  const attendedSet = new Set(
    (await Attendance.distinct("registration", { registration: { $in: regs.map((r) => r._id) } })).map(String)
  );
  const certSet = new Set(
    (await Certificate.distinct("registration", { registration: { $in: regs.map((r) => r._id) } })).map(String)
  );
  const fb = await Feedback.find({ subevent: { $in: subIds } }).select("subevent rating").lean();
  const spent = await Expense.aggregate([
    { $match: { event: { $in: eventIds } } },
    { $group: { _id: "$event", spent: { $sum: "$amount" } } },
  ]);
  const spentBy = new Map(spent.map((x) => [String(x._id), x.spent]));
  const vol = await VolunteerSignup.aggregate([
    { $match: { event: { $in: eventIds }, status: "completed" } },
    { $group: { _id: "$event", hours: { $sum: "$hours" } } },
  ]);
  const volBy = new Map(vol.map((x) => [String(x._id), x.hours]));

  const out = new Map();
  for (const e of events) {
    const id = String(e._id);
    const mySubs = approvedSubs.filter((s) => String(s.event) === id);
    const mySubIds = new Set(mySubs.map((s) => String(s._id)));
    const myRegs = regs.filter((r) => mySubIds.has(String(r.subevent)));
    const seated = myRegs.filter((r) => SEAT.includes(r.status));
    const attended = seated.filter((r) => r.status === "attended" || attendedSet.has(String(r._id)));
    const past = seated.filter((r) => subEnded.get(String(r.subevent)));
    const pastAttended = past.filter((r) => r.status === "attended" || attendedSet.has(String(r._id)));
    const capacity = mySubs.reduce((t, s) => t + (s.maxParticipants > 0 ? s.maxParticipants : 0), 0);
    const cappedSeats = seated.filter((r) => (mySubs.find((s) => String(s._id) === String(r.subevent))?.maxParticipants || 0) > 0);
    const ratings = fb.filter((f) => mySubIds.has(String(f.subevent))).map((f) => f.rating);
    const afterApprovalEdits = (e.changeLog || []).filter((c) => c.afterApproval && c.action === "edited");
    const ended = mySubs.length ? mySubs.every((s) => subEnded.get(String(s._id))) : new Date(e.date) < new Date();
    out.set(id, {
      sessions: mySubs.length,
      registrations: seated.length,
      waitlisted: myRegs.filter((r) => r.status === "waitlisted").length,
      capacity,
      capacitySeats: cappedSeats.length,
      attended: attended.length,
      pastSeats: past.length,
      pastAttended: pastAttended.length,
      certificates: attended.filter((r) => certSet.has(String(r._id)) || r.certificate).length,
      ratings,
      editsAfterApproval: afterApprovalEdits.length,
      notifiedChanges: afterApprovalEdits.filter((c) => c.notified > 0).length,
      planned: Number(e.budgetEstimate || 0),
      spent: spentBy.get(id) || 0,
      volunteerHours: volBy.get(id) || 0,
      ended,
      reportFiled: !!e.report?.submittedAt,
    });
  }
  return out;
};

// rejectEvent and cancellation also stamp approvedAt, so the status decides
const WAS_APPROVED = (e) =>
  ["approved", "cancel_requested", "cancelled"].includes(e.status) ||
  (!!e.approvedAt && !["rejected", "draft"].includes(e.status));

/** Totals for one person from their events. */
const summarise = (user, events, figures, announcementsSent) => {
  const uid = String(user._id);
  const led = events.filter((e) => String(e.createdBy) === uid);
  const managed = events.filter(
    (e) => String(e.createdBy) === uid || (e.coCoordinators || []).some((c) => String(c) === uid)
  );
  const live = managed.filter((e) => WAS_APPROVED(e) && e.status !== "cancelled");
  const f = live.map((e) => figures.get(String(e._id))).filter(Boolean);
  const sum = (k) => f.reduce((t, x) => t + x[k], 0);
  const decided = led.filter((e) => WAS_APPROVED(e) || e.status === "rejected");
  const approvedLed = led.filter(WAS_APPROVED);
  // cancellation re-stamps approvedAt, so cancelled events say nothing about turnaround
  const turnaround = approvedLed
    .filter((e) => e.status !== "cancelled")
    .map((e) => (e.approvedAt || e.reviewedAt ? (new Date(e.approvedAt || e.reviewedAt) - new Date(e.createdAt)) / DAY : null))
    .filter((d) => d !== null && d >= 0);
  const ratings = f.flatMap((x) => x.ratings);
  const planned = sum("planned");
  const spent = sum("spent");
  const endedEvents = live.filter((e) => figures.get(String(e._id))?.ended);
  const overBudget = live.filter((e) => {
    const x = figures.get(String(e._id));
    return x && x.planned > 0 && x.spent > x.planned;
  }).length;

  return {
    user: {
      _id: user._id,
      name: user.name,
      email: user.email,
      role: user.role,
      registerNumber: user.registerNumber || "",
      year: user.year || "",
    },
    // output
    eventsLed: led.length,
    eventsCoCoordinated: managed.length - led.length,
    eventsRun: live.length,
    sessions: sum("sessions"),
    // planning quality (own proposals)
    proposals: led.length,
    approvalRate: pct(approvedLed.length, decided.length),
    revisionsRequested: led.reduce((t, e) => t + (e.revisionCount || 0), 0),
    avgDaysToApproval: turnaround.length ? round1(avg(turnaround)) : null,
    // reach
    registrations: sum("registrations"),
    fillRate: pct(f.reduce((t, x) => t + x.capacitySeats, 0), sum("capacity")),
    waitlisted: sum("waitlisted"),
    // delivery
    attendanceRate: pct(sum("pastAttended"), sum("pastSeats")),
    noShowRate: sum("pastSeats") ? round1(100 - pct(sum("pastAttended"), sum("pastSeats"))) : null,
    certificateRate: pct(sum("certificates"), sum("attended")),
    reportsFiled: endedEvents.filter((e) => e.report?.submittedAt).length,
    reportsDue: endedEvents.length,
    // participant view
    averageRating: ratings.length ? round1(avg(ratings)) : null,
    feedbackCount: ratings.length,
    // stability
    editsAfterApproval: sum("editsAfterApproval"),
    notifiedChanges: sum("notifiedChanges"),
    // money
    budgetPlanned: Math.round(planned),
    budgetSpent: Math.round(spent),
    budgetUse: pct(spent, planned),
    overBudgetEvents: overBudget,
    // extras
    volunteerHours: round1(sum("volunteerHours")),
    announcementsSent,
    fewEvents: live.length < 2,
  };
};

const loadPeople = (group) =>
  User.find({ role: { $in: GROUP_ROLES[group] } })
    .select("name email role registerNumber year")
    .sort({ name: 1 })
    .lean();

const eventsInRange = ({ from, to }, extra = {}) =>
  Event.find({ deletedAt: null, date: { $gte: from, $lte: to }, status: { $ne: "draft" }, ...extra })
    .select("name date status createdBy coCoordinators approvedAt reviewedAt createdAt revisionCount changeLog.afterApproval changeLog.action changeLog.notified budgetEstimate report.submittedAt")
    .lean();

const announcementCounts = async (ids, { from, to }) => {
  const rows = await Announcement.aggregate([
    { $match: { createdBy: { $in: ids }, createdAt: { $gte: from, $lte: to } } },
    { $group: { _id: "$createdBy", n: { $sum: 1 } } },
  ]);
  return new Map(rows.map((r) => [String(r._id), r.n]));
};

export const buildTeamPerformance = async ({ from, to, group }) => {
  const people = await loadPeople(group);
  const ids = people.map((p) => p._id);
  const events = await eventsInRange({ from, to }, { $or: [{ createdBy: { $in: ids } }, { coCoordinators: { $in: ids } }] });
  const figures = await eventFigures(events.filter((e) => WAS_APPROVED(e)));
  const ann = await announcementCounts(ids, { from, to });
  const rows = people.map((p) => summarise(p, events, figures, ann.get(String(p._id)) || 0));
  const active = rows.filter((r) => r.eventsLed || r.eventsCoCoordinated || r.announcementsSent);
  const field = (k) => avg(active.map((r) => r[k]).filter((v) => v !== null && v !== undefined));
  return {
    range: { from, to },
    group,
    rows,
    department: {
      people: rows.length,
      active: active.length,
      approvalRate: field("approvalRate") === null ? null : round1(field("approvalRate")),
      attendanceRate: field("attendanceRate") === null ? null : round1(field("attendanceRate")),
      averageRating: field("averageRating") === null ? null : round1(field("averageRating")),
      fillRate: field("fillRate") === null ? null : round1(field("fillRate")),
    },
  };
};

const CSV_FIELDS = [
  ["user.name", "Name"],
  ["user.role", "Role"],
  ["eventsLed", "Events led"],
  ["eventsCoCoordinated", "Co-coordinated"],
  ["sessions", "Sessions"],
  ["approvalRate", "Approval rate %"],
  ["revisionsRequested", "Revisions requested"],
  ["avgDaysToApproval", "Days to approval"],
  ["registrations", "Registrations"],
  ["fillRate", "Fill rate %"],
  ["attendanceRate", "Attendance %"],
  ["noShowRate", "No-show %"],
  ["certificateRate", "Certificates issued %"],
  ["averageRating", "Avg rating"],
  ["feedbackCount", "Feedback responses"],
  ["editsAfterApproval", "Edits after approval"],
  ["budgetPlanned", "Planned (Rs)"],
  ["budgetSpent", "Spent (Rs)"],
  ["overBudgetEvents", "Over-budget events"],
  ["reportsFiled", "Reports filed"],
  ["reportsDue", "Reports due"],
  ["volunteerHours", "Volunteer hours"],
  ["announcementsSent", "Announcements"],
];

const renderPdf = async (report) => {
  const doc = new PDFDocument({ size: "A4", layout: "landscape", margin: 36 });
  const chunks = [];
  doc.on("data", (c) => chunks.push(c));
  doc.fontSize(18).fillColor("#0f172a").text(`Team performance — ${report.group === "faculty" ? "Faculty" : "Coordinators"}`);
  doc.fontSize(10).fillColor("#334155").text(`${day(report.range.from)} – ${day(report.range.to)} · confidential, for the HOD`);
  doc.moveDown(0.8);
  const cols = [
    ["Name", 140, (r) => `${r.user.name}${r.fewEvents ? " *" : ""}`],
    ["Led/Co", 50, (r) => `${r.eventsLed}/${r.eventsCoCoordinated}`],
    ["Approval", 55, (r) => (r.approvalRate ?? "—") + (r.approvalRate !== null ? "%" : "")],
    ["Revisions", 55, (r) => r.revisionsRequested],
    ["Reg.", 45, (r) => r.registrations],
    ["Fill", 45, (r) => (r.fillRate !== null ? `${r.fillRate}%` : "—")],
    ["Attend.", 50, (r) => (r.attendanceRate !== null ? `${r.attendanceRate}%` : "—")],
    ["Certs", 45, (r) => (r.certificateRate !== null ? `${r.certificateRate}%` : "—")],
    ["Rating", 55, (r) => (r.averageRating !== null ? `${r.averageRating} (${r.feedbackCount})` : "—")],
    ["Edits", 40, (r) => r.editsAfterApproval],
    ["Budget", 90, (r) => (r.budgetPlanned ? `${r.budgetSpent}/${r.budgetPlanned}` : "—")],
    ["Reports", 50, (r) => `${r.reportsFiled}/${r.reportsDue}`],
  ];
  const drawRow = (cells, bold) => {
    let x = doc.page.margins.left;
    const top = doc.y;
    doc.fontSize(8.5).fillColor(bold ? "#0f172a" : "#334155");
    cells.forEach((c, i) => {
      doc.text(String(c), x, top, { width: cols[i][1] - 4, ellipsis: true, lineBreak: false });
      x += cols[i][1];
    });
    doc.moveDown(0.9);
    doc.x = doc.page.margins.left;
  };
  drawRow(cols.map((c) => c[0]), true);
  for (const r of report.rows) {
    if (doc.y > doc.page.height - 50) {
      doc.addPage();
      drawRow(cols.map((c) => c[0]), true);
    }
    drawRow(cols.map((c) => c[2](r)));
  }
  doc.moveDown(0.5);
  doc.fontSize(8).fillColor("#64748b").text("* fewer than two events in this period — read the figures with care.");
  doc.end();
  await new Promise((r) => doc.on("end", r));
  return Buffer.concat(chunks);
};

export const teamPerformance = asyncHandler(async (req, res) => {
  const range = parseRange(req.query);
  const group = String(req.query.group || "coordinators");
  if (!GROUP_ROLES[group]) throw new HttpError(400, "group must be coordinators or faculty");
  const report = await buildTeamPerformance({ ...range, group });
  const format = String(req.query.format || "json");
  const stamp = `${range.from.toISOString().slice(0, 10)}_${range.to.toISOString().slice(0, 10)}`;
  if (format === "csv") {
    const parser = new Parser({ fields: CSV_FIELDS.map(([value, label]) => ({ label, value })) });
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="team-performance_${group}_${stamp}.csv"`);
    return res.send("﻿" + parser.parse(report.rows));
  }
  if (format === "pdf") {
    const pdf = await renderPdf(report);
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `attachment; filename="team-performance_${group}_${stamp}.pdf"`);
    return res.send(pdf);
  }
  if (format !== "json") throw new HttpError(400, "Format must be json, csv or pdf");
  res.json(report);
});

/** Odd semester Jul–Dec, even Jan–Jun; the last `n`, oldest first. */
const lastSemesters = (n, now = new Date()) => {
  const out = [];
  let y = now.getFullYear();
  let odd = now.getMonth() >= 6;
  for (let i = 0; i < n; i++) {
    out.unshift(
      odd
        ? { label: `Jul–Dec ${y}`, from: new Date(`${y}-07-01T00:00:00+05:30`), to: new Date(`${y}-12-31T23:59:59+05:30`) }
        : { label: `Jan–Jun ${y}`, from: new Date(`${y}-01-01T00:00:00+05:30`), to: new Date(`${y}-06-30T23:59:59+05:30`) }
    );
    if (odd) odd = false;
    else {
      odd = true;
      y -= 1;
    }
  }
  return out;
};

export const personPerformance = asyncHandler(async (req, res) => {
  if (!isValidId(req.params.userId)) throw new HttpError(404, "Person not found");
  const range = parseRange(req.query);
  const user = await User.findById(req.params.userId).select("name email role registerNumber year").lean();
  if (!user || ![...GROUP_ROLES.coordinators, ...GROUP_ROLES.faculty].includes(user.role)) {
    throw new HttpError(404, "Person not found");
  }
  const mine = { $or: [{ createdBy: user._id }, { coCoordinators: user._id }] };

  const events = await eventsInRange(range, mine);
  const figures = await eventFigures(events.filter((e) => WAS_APPROVED(e)));
  const ann = await announcementCounts([user._id], range);
  const totals = summarise(user, events, figures, ann.get(String(user._id)) || 0);

  const eventRows = events
    .sort((a, b) => new Date(b.date) - new Date(a.date))
    .map((e) => {
      const x = figures.get(String(e._id));
      return {
        _id: e._id,
        name: e.name,
        date: e.date,
        status: e.status,
        role: String(e.createdBy) === String(user._id) ? "lead" : "co",
        revisions: e.revisionCount || 0,
        registrations: x?.registrations ?? 0,
        attendanceRate: x ? pct(x.pastAttended, x.pastSeats) : null,
        averageRating: x?.ratings.length ? round1(avg(x.ratings)) : null,
        feedbackCount: x?.ratings.length || 0,
        planned: x?.planned ?? Number(e.budgetEstimate || 0),
        spent: Math.round(x?.spent || 0),
        editsAfterApproval: x?.editsAfterApproval || 0,
        reportFiled: !!e.report?.submittedAt,
      };
    });

  // trend over the last six semesters
  const semesters = lastSemesters(6);
  const allTime = await eventsInRange({ from: semesters[0].from, to: semesters[semesters.length - 1].to }, mine);
  const allFigures = await eventFigures(allTime.filter((e) => WAS_APPROVED(e)));
  const trend = semesters.map((s) => {
    const inSem = allTime.filter((e) => new Date(e.date) >= s.from && new Date(e.date) <= s.to);
    const t = summarise(user, inSem, allFigures, 0);
    return {
      label: s.label,
      events: t.eventsRun,
      registrations: t.registrations,
      attendanceRate: t.attendanceRate,
      averageRating: t.averageRating,
    };
  });

  // lowest-rated written feedback in the period
  const subIds = await Subevent.distinct("_id", { event: { $in: events.map((e) => e._id) } });
  const lowFeedback = await Feedback.find({
    subevent: { $in: subIds },
    $or: [{ comment: { $nin: ["", null] } }, { suggestions: { $nin: ["", null] } }],
  })
    .sort({ rating: 1, createdAt: -1 })
    .limit(8)
    .select("rating comment suggestions subevent createdAt")
    .populate({ path: "subevent", select: "name event", populate: { path: "event", select: "name" } })
    .lean();

  const canNote = req.user.role === "hod";
  const notes = canNote
    ? await PerformanceNote.find({ subject: user._id }).sort({ createdAt: -1 }).populate("author", "name").lean()
    : [];

  res.json({
    user,
    totals,
    events: eventRows,
    trend,
    lowFeedback: lowFeedback.map((f) => ({
      rating: f.rating,
      text: [f.comment, f.suggestions].filter(Boolean).join(" — ").slice(0, 400),
      session: f.subevent?.name || "",
      event: f.subevent?.event?.name || "",
      at: f.createdAt,
    })),
    notes,
    canNote,
  });
});

export const addPerformanceNote = asyncHandler(async (req, res) => {
  if (!isValidId(req.params.userId)) throw new HttpError(404, "Person not found");
  const text = typeof req.body?.text === "string" ? req.body.text.trim() : "";
  if (!text) throw new HttpError(400, "Write a note");
  if (text.length > 1000) throw new HttpError(400, "Notes are at most 1000 characters");
  const subject = await User.findById(req.params.userId).select("name role").lean();
  if (!subject || ![...GROUP_ROLES.coordinators, ...GROUP_ROLES.faculty].includes(subject.role)) {
    throw new HttpError(404, "Person not found");
  }
  const note = await PerformanceNote.create({ subject: subject._id, author: req.user._id, text });
  await audit(req, { action: "performance.note_added", targetType: "user", targetId: subject._id, targetLabel: subject.name });
  res.status(201).json({ note: await PerformanceNote.findById(note._id).populate("author", "name").lean() });
});

export const deletePerformanceNote = asyncHandler(async (req, res) => {
  if (!isValidId(req.params.noteId)) throw new HttpError(404, "Note not found");
  const note = await PerformanceNote.findOneAndDelete({ _id: req.params.noteId, author: req.user._id });
  if (!note) throw new HttpError(404, "Note not found");
  await audit(req, { action: "performance.note_deleted", targetType: "user", targetId: note.subject });
  res.json({ message: "Note deleted" });
});
