import { Event } from "../models/Event.js";
import { Subevent } from "../models/Subevent.js";
import { Venue } from "../models/Venue.js";
import { Registration } from "../models/Registration.js";
import { Announcement } from "../models/Announcement.js";
import { sendEmail } from "./email.js";
import { ACTIVE_REGISTRATION_STATUSES } from "./eventAccess.js";
import { eventChangedTemplate } from "../templates/emailTemplates.js";
import { AUDIENCE_LABELS } from "./eligibility.js";
import { pushToUsers } from "./webPush.js";

/**
 * EVENT CHANGE LOG + REGISTRANT NOTIFICATIONS
 * -------------------------------------------
 * Every edit is diffed and written to event.changeLog (newest first, 50
 * entries), so the HOD can review changes made without re-approval.
 *
 * When an approved event's schedule changes (name, date, time, venue,
 * sub-event start/end/venue/name), its registered participants are told:
 * an in-app event announcement plus an email (students and guests, BCC).
 */

const LOG_LIMIT = 50;
const IST = { timeZone: "Asia/Kolkata" };

const fmtDateTime = (d) =>
  d ? new Date(d).toLocaleString("en-IN", { ...IST, dateStyle: "medium", timeStyle: "short" }) : "—";
const fmtDay = (d) => (d ? new Date(d).toLocaleDateString("en-IN", { ...IST, dateStyle: "medium" }) : "—");

// fields compared, how they are shown, and whether registrants are told
const EVENT_FIELDS = [
  ["name", "Name", String, true],
  ["date", "Date", fmtDay, true],
  ["time", "Time", String, true],
  ["venue", "Venue", String, true],
  ["description", "Description", String, false],
  ["audience", "Who can register", (v) => AUDIENCE_LABELS[v] || String(v), true],
];
const SUB_FIELDS = [
  ["name", "Name", String, true],
  ["startAt", "Starts", fmtDateTime, true],
  ["endAt", "Ends", fmtDateTime, true],
  ["venue", "Venue", (v) => v, true],
  ["type", "Type", String, false],
  ["maxParticipants", "Capacity", String, false],
  ["entryFee", "Entry fee", String, false],
  ["description", "Description", String, false],
];

const plain = (doc) => (doc?.toObject ? doc.toObject() : doc || {});
const cmp = (v) => (v instanceof Date ? v.getTime() : v == null ? "" : String(v?._id ?? v));

/** Captures what an edit may change. */
export const snapshot = async (eventId) => {
  const [event, subevents] = await Promise.all([
    Event.findById(eventId).lean(),
    Subevent.find({ event: eventId }).lean(),
  ]);
  return { event, subevents };
};

const venueNames = async (subs) => {
  const ids = [...new Set(subs.map((s) => s.venue).filter(Boolean).map(String))];
  const venues = await Venue.find({ _id: { $in: ids } }).select("name").lean();
  return new Map(venues.map((v) => [String(v._id), v.name]));
};

/** Differences between two snapshots: [{ scope, field, from, to, notify }]. */
export const diffSnapshots = async (before, after) => {
  const changes = [];
  const e0 = plain(before.event);
  const e1 = plain(after.event);
  for (const [key, label, show, notify] of EVENT_FIELDS) {
    if (cmp(e0[key]) !== cmp(e1[key])) {
      changes.push({ scope: "event", field: label, from: show(e0[key] ?? ""), to: show(e1[key] ?? ""), notify });
    }
  }

  const subs0 = before.subevents.map(plain);
  const subs1 = after.subevents.map(plain);
  const names = await venueNames([...subs0, ...subs1]);
  const venueName = (v) => (v ? names.get(String(v?._id ?? v)) || "venue" : "TBA");
  const byId0 = new Map(subs0.map((s) => [String(s._id), s]));

  for (const s1 of subs1) {
    const s0 = byId0.get(String(s1._id));
    if (!s0) {
      changes.push({ scope: s1.name, field: "Sub-event", from: "", to: "added", notify: false, subevent: s1._id });
      continue;
    }
    for (const [key, label, show, notify] of SUB_FIELDS) {
      if (cmp(s0[key]) !== cmp(s1[key])) {
        const fmt = key === "venue" ? venueName : show;
        changes.push({
          scope: s0.name,
          field: label,
          from: fmt(s0[key] ?? ""),
          to: fmt(s1[key] ?? ""),
          notify,
          subevent: s1._id,
        });
      }
    }
  }
  return changes;
};

/** Appends a change-log entry (newest first). */
export const recordChange = (eventId, { user, action = "edited", afterApproval = false, changes = [], notified = 0 }) =>
  Event.updateOne(
    { _id: eventId },
    {
      $push: {
        changeLog: {
          $each: [
            {
              at: new Date(),
              by: user?._id,
              byName: user?.name,
              byRole: user?.role,
              action,
              afterApproval,
              notified,
              changes: changes.map(({ scope, field, from, to }) => ({
                scope,
                field,
                from: String(from ?? "").slice(0, 300),
                to: String(to ?? "").slice(0, 300),
              })),
            },
          ],
          $position: 0,
          $slice: LOG_LIMIT,
        },
      },
    }
  );

/**
 * Tells registrants of an approved event about schedule changes.
 * Returns the number of people emailed.
 */
export const notifyRegistrants = async ({ event, changes, user }) => {
  const relevant = changes.filter((c) => c.notify);
  if (!relevant.length) return 0;

  // whole-event changes reach everyone registered; sub-event changes only theirs
  const eventWide = relevant.some((c) => c.scope === "event");
  const subIds = eventWide
    ? (await Subevent.find({ event: event._id }).select("_id").lean()).map((s) => s._id)
    : [...new Set(relevant.map((c) => String(c.subevent)))];

  const regs = await Registration.find({
    subevent: { $in: subIds },
    status: { $in: ACTIVE_REGISTRATION_STATUSES },
  })
    .select("participant guest isGuest")
    .populate("participant", "email")
    .lean();
  const emails = [
    ...new Set(regs.map((r) => (r.isGuest ? r.guest?.email : r.participant?.email)).filter(Boolean)),
  ];

  const lines = relevant.map((c) => `${c.scope === "event" ? "" : `${c.scope}: `}${c.field} changed from ${c.from || "—"} to ${c.to || "—"}`);

  // in-app: an event announcement registrants already see in their inbox
  await Announcement.create({
    title: `Update: ${event.name}`.slice(0, 150),
    message: `The following details have changed:\n\n${lines.map((l) => `• ${l}`).join("\n")}`.slice(0, 5000),
    audience: "event",
    type: "event",
    event: event._id,
    createdBy: user._id,
  });

  pushToUsers(
    [...new Set(regs.filter((r) => !r.isGuest && r.participant?._id).map((r) => String(r.participant._id)))],
    { title: `Update: ${event.name}`.slice(0, 120), body: lines.join("; ").slice(0, 180), url: "/dashboard/participant/registrations", tag: `event-${event._id}` }
  ).catch(() => {});

  if (emails.length) {
    const html = eventChangedTemplate({ eventName: event.name, lines, editorName: user.name });
    for (let i = 0; i < emails.length; i += 50) {
      await sendEmail({ bcc: emails.slice(i, i + 50), subject: `Event update: ${event.name}`, html });
    }
  }
  return emails.length;
};

/**
 * Diffs, logs and (for approved events) notifies. `before` comes from
 * snapshot() taken before the edit. Never throws: an edit must not fail
 * because a notification could not be sent.
 */
export const trackEventChange = async ({ eventId, before, user, action = "edited", notify }) => {
  try {
    const after = await snapshot(eventId);
    const changes = await diffSnapshots(before, after);
    if (!changes.length) return { changes: [], notified: 0 };
    const afterApproval = before.event?.status === "approved";
    let notified = 0;
    if (notify ?? afterApproval) {
      notified = await notifyRegistrants({ event: after.event, changes, user });
    }
    await recordChange(eventId, { user, action, afterApproval, changes, notified });
    return { changes, notified };
  } catch (err) {
    console.error("Event change tracking failed:", err.message);
    return { changes: [], notified: 0 };
  }
};
