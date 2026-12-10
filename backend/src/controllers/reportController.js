import PDFDocument from "pdfkit";
import { Parser } from "json2csv";
import { asyncHandler } from "../utils/asyncHandler.js";
import { HttpError } from "../utils/httpError.js";
import { Event } from "../models/Event.js";
import { Subevent } from "../models/Subevent.js";
import { Registration } from "../models/Registration.js";
import { Attendance } from "../models/Attendance.js";
import { Feedback } from "../models/Feedback.js";
import { Expense } from "../models/Expense.js";
import { VolunteerSignup } from "../models/Volunteer.js";
import { User, PASSED_OUT } from "../models/User.js";
import { ACTIVE_REGISTRATION_STATUSES } from "../utils/eventAccess.js";

/*
 * DEPARTMENT REPORT for a date range (e.g. a semester), for the HOD and
 * head coordinators: events held, participation by year of study,
 * attendance, feedback, volunteering and budgets. JSON, CSV or PDF.
 */

const IST = { timeZone: "Asia/Kolkata" };
const day = (d) => new Date(d).toLocaleDateString("en-IN", { ...IST, dateStyle: "medium" });
const pct = (a, b) => (b ? Math.round((a / b) * 1000) / 10 : 0);
const round1 = (n) => Math.round(n * 10) / 10;

export const parseRange = (q) => {
  const from = q.from ? new Date(q.from) : null;
  const to = q.to ? new Date(q.to) : null;
  if (!from || !to || Number.isNaN(+from) || Number.isNaN(+to)) throw new HttpError(400, "Choose a start and end date");
  if (to < from) throw new HttpError(400, "The end date must be after the start date");
  if (to - from > 3 * 366 * 86400000) throw new HttpError(400, "Reports cover at most three years");
  return { from, to };
};

export const buildDepartmentReport = async ({ from, to }) => {
  const events = await Event.find({ status: "approved", deletedAt: null, date: { $gte: from, $lte: to } })
    .select("name date budgetEstimate createdBy report")
    .populate("createdBy", "name")
    .sort({ date: 1 })
    .lean();
  const eventIds = events.map((e) => e._id);
  const subevents = await Subevent.find({ event: { $in: eventIds }, status: "approved", deletedAt: null })
    .select("event name type")
    .lean();
  const subIds = subevents.map((s) => s._id);

  const regs = await Registration.find({ subevent: { $in: subIds }, status: { $in: ACTIVE_REGISTRATION_STATUSES } })
    .select("subevent participant isGuest status")
    .lean();
  const attendedIds = new Set(
    (await Attendance.distinct("registration", { registration: { $in: regs.map((r) => r._id) } })).map(String)
  );
  const isAttended = (r) => r.status === "attended" || attendedIds.has(String(r._id));

  const feedback = await Feedback.aggregate([
    { $match: { subevent: { $in: subIds } } },
    { $group: { _id: "$subevent", avg: { $avg: "$rating" }, n: { $sum: 1 } } },
  ]);
  const fbBySub = new Map(feedback.map((f) => [String(f._id), f]));

  const spent = await Expense.aggregate([
    { $match: { event: { $in: eventIds } } },
    { $group: { _id: "$event", spent: { $sum: "$amount" } } },
  ]);
  const spentByEvent = new Map(spent.map((s) => [String(s._id), s.spent]));

  const volunteers = await VolunteerSignup.aggregate([
    { $match: { event: { $in: eventIds }, status: "completed" } },
    { $group: { _id: "$event", people: { $addToSet: "$user" }, hours: { $sum: "$hours" } } },
  ]);
  const volByEvent = new Map(volunteers.map((v) => [String(v._id), v]));

  // participation by year of study (students; guests separately)
  const studentIds = [...new Set(regs.filter((r) => r.participant).map((r) => String(r.participant)))];
  const students = await User.find({ _id: { $in: studentIds } }).select("year participantType").lean();
  const yearOf = new Map(students.map((u) => [String(u._id), u.year]));
  // CEG CSE / other CEG departments / guest accounts / guest links
  const byType = { ceg_cse: 0, ceg_other: 0, other_college: 0, external: 0, guest_link: 0 };
  for (const u of students) byType[u.participantType || "ceg_cse"] += 1;
  byType.guest_link = regs.filter((r) => r.isGuest).length;
  const byYear = { 1: 0, 2: 0, 3: 0, 4: 0, other: 0, [PASSED_OUT]: 0, unknown: 0, guests: 0 };
  const seen = new Set();
  for (const r of regs) {
    if (r.isGuest) {
      byYear.guests += 1;
      continue;
    }
    const key = String(r.participant);
    if (seen.has(key)) continue;
    seen.add(key);
    const y = yearOf.get(key);
    if (y in byYear && y !== "guests" && y !== "unknown") byYear[y] += 1;
    else byYear.unknown += 1;
  }

  const rows = events.map((e) => {
    const subs = subevents.filter((s) => String(s.event) === String(e._id));
    const subSet = new Set(subs.map((s) => String(s._id)));
    const evRegs = regs.filter((r) => subSet.has(String(r.subevent)));
    const attended = evRegs.filter(isAttended).length;
    const fb = subs.map((s) => fbBySub.get(String(s._id))).filter(Boolean);
    const fbCount = fb.reduce((t, f) => t + f.n, 0);
    const vol = volByEvent.get(String(e._id));
    return {
      event: e.name,
      date: day(e.date),
      organiser: e.createdBy?.name || "",
      sessions: subs.length,
      workshops: subs.filter((s) => s.type === "workshop").length,
      competitions: subs.filter((s) => s.type === "competitive").length,
      registrations: evRegs.length,
      guests: evRegs.filter((r) => r.isGuest).length,
      attended,
      attendanceRate: pct(attended, evRegs.length),
      feedbackCount: fbCount,
      averageRating: fbCount ? round1(fb.reduce((t, f) => t + f.avg * f.n, 0) / fbCount) : null,
      volunteers: vol?.people.length || 0,
      volunteerHours: round1(vol?.hours || 0),
      budgetPlanned: Number(e.budgetEstimate || 0),
      budgetSpent: round1(spentByEvent.get(String(e._id)) || 0),
      reportFiled: e.report?.submittedAt ? "Yes" : "No",
      reportSummary: e.report?.summary || "",
      reportOutcomes: e.report?.outcomes || "",
    };
  });

  const totalRegs = regs.length;
  const totalAttended = regs.filter(isAttended).length;
  const fbAll = feedback.reduce((t, f) => t + f.n, 0);
  return {
    range: { from, to },
    summary: {
      events: events.length,
      sessions: subevents.length,
      workshops: subevents.filter((s) => s.type === "workshop").length,
      competitions: subevents.filter((s) => s.type === "competitive").length,
      registrations: totalRegs,
      uniqueStudents: studentIds.length,
      guests: byYear.guests,
      attended: totalAttended,
      attendanceRate: pct(totalAttended, totalRegs),
      feedbackCount: fbAll,
      averageRating: fbAll ? round1(feedback.reduce((t, f) => t + f.avg * f.n, 0) / fbAll) : null,
      volunteers: new Set(volunteers.flatMap((v) => v.people.map(String))).size,
      volunteerHours: round1(volunteers.reduce((t, v) => t + v.hours, 0)),
      budgetPlanned: rows.reduce((t, r) => t + r.budgetPlanned, 0),
      budgetSpent: round1(rows.reduce((t, r) => t + r.budgetSpent, 0)),
      reportsFiled: rows.filter((r) => r.reportFiled === "Yes").length,
    },
    participationByYear: byYear,
    participationByType: byType,
    events: rows,
  };
};

const CSV_FIELDS = [
  ["event", "Event"],
  ["date", "Date"],
  ["organiser", "Organiser"],
  ["sessions", "Sessions"],
  ["workshops", "Workshops"],
  ["competitions", "Competitions"],
  ["registrations", "Registrations"],
  ["guests", "Guest registrations"],
  ["attended", "Attended"],
  ["attendanceRate", "Attendance %"],
  ["feedbackCount", "Feedback responses"],
  ["averageRating", "Average rating (/5)"],
  ["volunteers", "Volunteers"],
  ["volunteerHours", "Volunteer hours"],
  ["budgetPlanned", "Budget planned (INR)"],
  ["budgetSpent", "Budget spent (INR)"],
  ["reportFiled", "Post-event report"],
  ["reportSummary", "Report summary"],
  ["reportOutcomes", "Outcomes"],
];

const renderPdf = async (report) => {
  const doc = new PDFDocument({ size: "A4", margin: 40 });
  const chunks = [];
  doc.on("data", (c) => chunks.push(c));
  const s = report.summary;

  doc.fontSize(10).fillColor("#475569").text("DEPARTMENT OF COMPUTER SCIENCE & ENGINEERING", { characterSpacing: 1.5 });
  doc.text("College of Engineering Guindy, Anna University");
  doc.moveDown(0.6);
  doc.fontSize(20).fillColor("#0f172a").text("Department Events Report");
  doc.fontSize(11).fillColor("#334155").text(`${day(report.range.from)} – ${day(report.range.to)}`);
  doc.fontSize(9).fillColor("#64748b").text(`Generated ${new Date().toLocaleString("en-IN", { ...IST, dateStyle: "medium", timeStyle: "short" })}`);
  doc.moveDown(1);

  const kv = [
    ["Events held", s.events],
    ["Sessions (workshops / competitions)", `${s.sessions} (${s.workshops} / ${s.competitions})`],
    ["Registrations", s.registrations],
    ["Unique students", s.uniqueStudents],
    ["Guest registrations", s.guests],
    ["Attended", `${s.attended} (${s.attendanceRate}%)`],
    ["Feedback", s.feedbackCount ? `${s.averageRating}/5 from ${s.feedbackCount} responses` : "No feedback"],
    ["Volunteers", `${s.volunteers} students, ${s.volunteerHours} hours`],
    ["Budget", `Rs ${s.budgetSpent.toLocaleString("en-IN")} spent of Rs ${s.budgetPlanned.toLocaleString("en-IN")} planned`],
    ["Post-event reports filed", `${s.reportsFiled} of ${s.events}`],
  ];
  doc.fontSize(12).fillColor("#0f172a").text("Summary");
  doc.moveDown(0.3);
  for (const [k, v] of kv) {
    doc.fontSize(10).fillColor("#475569").text(`${k}: `, { continued: true }).fillColor("#111827").text(String(v));
  }
  doc.moveDown(0.8);

  const y = report.participationByYear;
  doc.fontSize(12).fillColor("#0f172a").text("Participation by year of study (unique students)");
  doc.moveDown(0.3);
  doc
    .fontSize(10)
    .fillColor("#111827")
    .text(`1st year: ${y[1]}   2nd year: ${y[2]}   3rd year: ${y[3]}   4th year: ${y[4]}   PG / M.Sc / research: ${y.other ?? 0}   Passed out: ${y[PASSED_OUT]}   Not set: ${y.unknown}   Guests: ${y.guests}`);
  const t = report.participationByType;
  doc.moveDown(0.3);
  doc
    .fontSize(10)
    .fillColor("#111827")
    .text(`CEG CSE: ${t.ceg_cse}   Other CEG departments: ${t.ceg_other}   Other colleges: ${t.other_college}   External guests: ${t.external}   Guest-link registrations: ${t.guest_link}`);
  doc.moveDown(0.8);

  doc.fontSize(12).fillColor("#0f172a").text("Events");
  doc.moveDown(0.3);
  const cols = [
    ["Event", 150],
    ["Date", 70],
    ["Sess.", 35],
    ["Reg.", 35],
    ["Att. %", 45],
    ["Rating", 40],
    ["Vol. h", 40],
    ["Spent / planned", 100],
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
  for (const r of report.events) {
    if (doc.y > doc.page.height - 60) {
      doc.addPage();
      drawRow(cols.map((c) => c[0]), true);
    }
    drawRow([
      r.event,
      r.date,
      r.sessions,
      r.registrations,
      `${r.attendanceRate}%`,
      r.averageRating ?? "—",
      r.volunteerHours,
      `${r.budgetSpent.toLocaleString("en-IN")} / ${r.budgetPlanned.toLocaleString("en-IN")}`,
    ]);
  }
  if (!report.events.length) doc.fontSize(10).fillColor("#64748b").text("No approved events in this period.");

  const filed = report.events.filter((r) => r.reportFiled === "Yes");
  if (filed.length) {
    doc.addPage();
    doc.fontSize(12).fillColor("#0f172a").text(`Post-event reports (${filed.length} of ${report.events.length} events)`);
    doc.moveDown(0.4);
    for (const r of filed) {
      if (doc.y > doc.page.height - 120) doc.addPage();
      doc.fontSize(10.5).fillColor("#0f172a").text(`${r.event} · ${r.date}`);
      doc.fontSize(9).fillColor("#334155").text(r.reportSummary.slice(0, 900));
      if (r.reportOutcomes) doc.fillColor("#475569").text(`Outcomes: ${r.reportOutcomes.slice(0, 500)}`);
      doc.moveDown(0.6);
    }
  }

  doc.end();
  await new Promise((r) => doc.on("end", r));
  return Buffer.concat(chunks);
};

export const departmentReport = asyncHandler(async (req, res) => {
  const range = parseRange(req.query);
  const report = await buildDepartmentReport(range);
  const format = String(req.query.format || "json");
  const stamp = `${range.from.toISOString().slice(0, 10)}_${range.to.toISOString().slice(0, 10)}`;

  if (format === "csv") {
    const parser = new Parser({ fields: CSV_FIELDS.map(([value, label]) => ({ label, value })) });
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="cse-events-report_${stamp}.csv"`);
    return res.send("﻿" + parser.parse(report.events)); // BOM so Excel reads UTF-8
  }
  if (format === "pdf") {
    const pdf = await renderPdf(report);
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `attachment; filename="cse-events-report_${stamp}.pdf"`);
    return res.send(pdf);
  }
  if (format !== "json") throw new HttpError(400, "Format must be json, csv or pdf");
  res.json(report);
});
