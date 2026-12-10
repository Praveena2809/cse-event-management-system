import crypto from "crypto";
import { asyncHandler } from "../utils/asyncHandler.js";
import { HttpError } from "../utils/httpError.js";
import { User } from "../models/User.js";
import { Registration } from "../models/Registration.js";
import { Subevent } from "../models/Subevent.js";
import { VolunteerSignup } from "../models/Volunteer.js";
import { buildIcs } from "../utils/ics.js";
import { isValidId } from "../utils/eventAccess.js";

/*
 * CALENDAR SYNC
 *   GET  /api/calendar/feed          the user's private subscribe link
 *   POST /api/calendar/feed/reset    new link (the old one stops working)
 *   GET  /api/calendar/<token>.ics   public feed: registrations + volunteering
 *   GET  /api/calendar/subevents/:id.ics   one session ("Add to calendar")
 */

const apiUrl = (path) => `${(process.env.API_URL || "http://localhost:8000").replace(/\/+$/, "")}${path}`;
const clientUrl = (path) => `${(process.env.CLIENT_URL || "http://localhost:5173").replace(/\/+$/, "")}${path}`;
const FEED_STATUSES = ["registered", "payment_pending", "paid", "attended"];

const feedUrl = (token) => apiUrl(`/api/calendar/${token}.ics`);

export const getFeed = asyncHandler(async (req, res) => {
  let user = await User.findById(req.user._id).select("calendarToken");
  if (!user.calendarToken) {
    user.calendarToken = crypto.randomBytes(20).toString("hex");
    await user.save();
  }
  res.json({ url: feedUrl(user.calendarToken), webcal: feedUrl(user.calendarToken).replace(/^https?:/, "webcal:") });
});

export const resetFeed = asyncHandler(async (req, res) => {
  const token = crypto.randomBytes(20).toString("hex");
  await User.updateOne({ _id: req.user._id }, { $set: { calendarToken: token } });
  res.json({ url: feedUrl(token), webcal: feedUrl(token).replace(/^https?:/, "webcal:") });
});

const sessionEvent = (s, status) => ({
  uid: `subevent-${s._id}@cse-events`,
  title: `${s.name}${s.event?.name ? ` · ${s.event.name}` : ""}${status === "payment_pending" ? " (payment pending)" : ""}`,
  start: s.startAt,
  end: s.endAt,
  location: [s.venue?.name, s.venue?.location].filter(Boolean).join(", "),
  description: [s.type ? `${s.type[0].toUpperCase()}${s.type.slice(1)}` : "", s.description || "", "CSE Department, CEG"]
    .filter(Boolean)
    .join("\n"),
  url: clientUrl("/dashboard/participant/registrations"),
  alarmMinutes: 60,
});

export const feed = asyncHandler(async (req, res) => {
  const token = String(req.params.token || "").replace(/\.ics$/, "");
  if (!/^[a-f0-9]{40}$/.test(token)) throw new HttpError(404, "Calendar not found");
  const user = await User.findOne({ calendarToken: token }).select("name").lean();
  if (!user) throw new HttpError(404, "Calendar not found");

  const regs = await Registration.find({ participant: user._id, status: { $in: FEED_STATUSES } })
    .populate({ path: "subevent", populate: [{ path: "event", select: "name deletedAt" }, { path: "venue", select: "name location" }] })
    .lean();
  const sessions = regs
    .filter((r) => r.subevent && !r.subevent.deletedAt && !r.subevent.event?.deletedAt)
    .map((r) => sessionEvent(r.subevent, r.status));

  const vols = await VolunteerSignup.find({ user: user._id, status: "signed_up" })
    .populate("slot")
    .populate("event", "name deletedAt")
    .lean();
  const volunteering = vols
    .filter((v) => v.slot && !v.event?.deletedAt)
    .map((v) => ({
      uid: `volunteer-${v._id}@cse-events`,
      title: `Volunteering: ${v.slot.title}${v.event?.name ? ` · ${v.event.name}` : ""}`,
      start: v.slot.startAt,
      end: v.slot.endAt,
      location: v.slot.location,
      description: v.slot.description,
      alarmMinutes: 60,
    }));

  res.setHeader("Content-Type", "text/calendar; charset=utf-8");
  res.setHeader("Cache-Control", "private, max-age=300");
  res.send(buildIcs({ name: `CSE Events · ${user.name}`, events: [...sessions, ...volunteering] }));
});

export const sessionIcs = asyncHandler(async (req, res) => {
  const id = String(req.params.id || "").replace(/\.ics$/, "");
  if (!isValidId(id)) throw new HttpError(404, "Session not found");
  const s = await Subevent.findById(id).populate("event", "name status deletedAt").populate("venue", "name location").lean();
  if (!s || s.status !== "approved" || s.deletedAt || s.event?.deletedAt || s.event?.status !== "approved") {
    throw new HttpError(404, "Session not found");
  }
  res.setHeader("Content-Type", "text/calendar; charset=utf-8");
  res.setHeader("Content-Disposition", `attachment; filename="${s.name.replace(/[^\w-]+/g, "-").slice(0, 60) || "session"}.ics"`);
  res.send(buildIcs({ name: s.name, events: [{ ...sessionEvent(s), url: clientUrl("/events") }] }));
});

/**
 * GET /api/calendar/department?from&to   (staff)
 * Every scheduled session in the department for a period (max ~2 months),
 * with venue and status, for the month calendar and clash spotting.
 * Pending proposals are included so clashes show up before approval.
 */
export const departmentCalendar = asyncHandler(async (req, res) => {
  const from = new Date(req.query.from);
  const to = new Date(req.query.to);
  if (Number.isNaN(+from) || Number.isNaN(+to) || to <= from) throw new HttpError(400, "Choose a valid period");
  if (to - from > 70 * 86400000) throw new HttpError(400, "Choose a period of at most 70 days");
  const sessions = await Subevent.find({
    deletedAt: null,
    status: { $nin: ["rejected", "cancelled", "draft"] },
    startAt: { $lt: to },
    endAt: { $gt: from },
  })
    .select("name type startAt endAt status venue event")
    .populate("venue", "name")
    .populate({ path: "event", select: "name status deletedAt createdBy", populate: { path: "createdBy", select: "name" } })
    .sort({ startAt: 1 })
    .lean();
  const live = sessions.filter((s) => s.event && !s.event.deletedAt && !["rejected", "cancelled"].includes(s.event.status));
  // venue clashes inside the period
  const clashes = new Set();
  for (let i = 0; i < live.length; i++) {
    for (let j = i + 1; j < live.length; j++) {
      const a = live[i];
      const b = live[j];
      if (new Date(b.startAt) >= new Date(a.endAt)) continue;
      if (a.venue && b.venue && String(a.venue._id) === String(b.venue._id) && new Date(a.startAt) < new Date(b.endAt)) {
        clashes.add(String(a._id));
        clashes.add(String(b._id));
      }
    }
  }
  res.json({
    sessions: live.map((s) => ({
      _id: s._id,
      name: s.name,
      type: s.type,
      startAt: s.startAt,
      endAt: s.endAt,
      status: s.status,
      venue: s.venue?.name || "",
      eventId: s.event._id,
      event: s.event.name,
      eventStatus: s.event.status,
      organiser: s.event.createdBy?.name || "",
      clash: clashes.has(String(s._id)),
    })),
  });
});
