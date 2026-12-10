import { asyncHandler } from "../utils/asyncHandler.js";
import { Event } from "../models/Event.js";
import { Subevent } from "../models/Subevent.js";
import { uploadToCloudinaryIfConfigured } from "../utils/upload.js";
import { Registration }
  from "../models/Registration.js";
  import { Parser }
  from "json2csv";
  import { Attendance } from "../models/Attendance.js";
import { User }
  from "../models/User.js";
  import { sendEmail } from "../utils/email.js";
import { evaluateCertificateEligibility } from "../utils/certificateEligibility.js";
import {
  assertNotDeleted,
  canManageEvent,
  canManageSubevent,
  isValidId,
  loadManagedSubevent,
} from "../utils/eventAccess.js";

import {
  coCoordinatorAssignedTemplate,
  eventApprovalTemplate,
  eventRejectionTemplate,
} from "../templates/emailTemplates.js";
import { recordChange, snapshot, trackEventChange } from "../utils/eventChanges.js";
import { clientUrl, notify } from "../utils/headCoordinators.js";
import { promoteFromWaitlist } from "../utils/waitlist.js";
import { EVENT_AUDIENCES } from "../utils/eligibility.js";
import { audit } from "../utils/audit.js";
import { conflictMessage, findInternalConflicts, findVenueConflicts } from "../utils/venueConflicts.js";
import { eventDayKey, istDayKey, parseEventDays, sessionDayProblem, sessionFieldProblem } from "../utils/eventDays.js";
import { normalizeTeam } from "../utils/teams.js";
import { pushToUsers } from "../utils/webPush.js";
import { advisorDecisionTemplate, advisorRequestTemplate } from "../templates/emailTemplates.js";

/** Emails (and pushes to) the faculty advisor that a proposal waits for their sign-off. */
const notifyAdvisor = async (event, coordinator, resubmitted = false) => {
  if (!event.facultyAdvisor) return;
  pushToUsers([event.facultyAdvisor], {
    title: `Sign-off requested: ${event.name}`.slice(0, 120),
    body: `${coordinator?.name || "A coordinator"} named you as faculty advisor.`,
    url: "/dashboard/coordinator/advisor",
    tag: `advisor-${event._id}`,
  }).catch(() => {});
  const advisor = await User.findById(event.facultyAdvisor).select("name email").lean();
  if (!advisor?.email) return;
  notify({
    to: advisor.email,
    subject: `${resubmitted ? "Resubmitted" : "Sign-off requested"}: ${event.name} - CSE Events`,
    html: advisorRequestTemplate({
      advisorName: advisor.name,
      eventName: event.name,
      coordinatorName: coordinator?.name || "A coordinator",
      url: clientUrl("/dashboard/coordinator/advisor"),
      resubmitted,
    }),
  });
};

/** Puts a resubmitted proposal back in its advisor's queue. */
const resetAdvisorReview = (event) => {
  if (!event.facultyAdvisor) return false;
  event.advisorReview = { status: "pending", remarks: "", by: null, at: null };
  return true;
};

/** Throws (409) when the sessions clash with each other or with bookings. */
const assertNoVenueConflicts = async (res, sessions, excludeIds = []) => {
  const internal = findInternalConflicts(sessions);
  if (internal.length) {
    res.status(409);
    throw new Error(`Venue conflict: "${internal[0][0].name}" and "${internal[0][1].name}" use the same venue at the same time`);
  }
  for (const s of sessions) {
    if (!s.venue || !s.startAt || !s.endAt || s.unchanged) continue;
    const conflicts = await findVenueConflicts({ venue: s.venue, start: s.startAt, end: s.endAt, excludeIds });
    if (conflicts.length) {
      res.status(409);
      throw new Error(conflictMessage(s.name, conflicts));
    }
  }
};

/** Validated team settings, or a 400. */
const teamOr400 = (res, raw) => {
  try {
    return normalizeTeam(raw);
  } catch (err) {
    res.status(400);
    throw err;
  }
};

const isOverlapping = (aStart, aEnd, bStart, bEnd) => {
  return aStart < bEnd && bStart < aEnd;
};


// internal fields never sent to the public listings
const PRIVATE_EVENT_FIELDS = "-changeLog -miscNotesForHod -advisorReview -hodFeedback -rescheduleRequest -deleteReason";

// Public: approved events + approved subevents (used on Home page)
export const listPublicEvents = asyncHandler(async (req, res) => {
  const events = await Event.find({ status: "approved", deletedAt: null })
    .select(PRIVATE_EVENT_FIELDS)
    .sort({ date: 1 })
    .lean();
  const eventIds = events.map((e) => e._id);
  const subevents = await Subevent.find({ event: { $in: eventIds }, status: "approved", deletedAt: null })
    .populate("venue", "name location")
    .sort({ startAt: 1 })
    .lean();

  const grouped = {};
  for (const s of subevents) {
    grouped[s.event] = grouped[s.event] || [];
    grouped[s.event].push(s);
  }

  const withResults = await attachResults(subevents);
  const grouped2 = {};
  for (const s of withResults) (grouped2[s.event] = grouped2[s.event] || []).push(s);
  res.json({
    events: events.map((e) => ({ ...e, subevents: grouped2[e._id] || grouped[e._id] || [] })),
  });
});
export const getEventForEdit = asyncHandler(async (req, res) => {
  if (!isValidId(req.params.id)) {
    res.status(400);
    throw new Error("Invalid event id");
  }

  const event = await Event.findById(req.params.id);

  if (!event) {
    res.status(404);
    throw new Error("Event not found");
  }

  if (!canManageEvent(req.user, event, { allowAdmin: true })) {
    res.status(403);
    throw new Error("You can only edit your own events");
  }
  assertNotDeleted(res, event);

  const subevents = await Subevent.find({
    event: req.params.id,
  });

  res.json({
    event,
    subevents,
  });
});
export const resubmitEventProposal = async (req, res) => {
  if (!isValidId(req.params.id)) {
    return res
      .status(400)
      .json({ message: "Invalid event id" });
  }

  const event = await Event.findById(req.params.id);

  if (!event) {
    return res
      .status(404)
      .json({ message: "Event not found" });
  }

  if (!canManageEvent(req.user, event)) {
    return res
      .status(403)
      .json({ message: "You can only resubmit your own events" });
  }
  if (event.deletedAt) {
    return res.status(410).json({ message: "This event has been deleted" });
  }

  if (!["revision_requested", "rejected"].includes(event.status)) {
    return res.status(400).json({
      message: "Only proposals with requested changes can be resubmitted",
    });
  }

  event.status = "pending_review";
  event.hodFeedback = "";
  const toAdvisor = resetAdvisorReview(event);

  await event.save();
  if (toAdvisor) await notifyAdvisor(event, req.user, true);

  await Subevent.updateMany(
    { event: event._id },
    {
      status: "pending_review",
      hodFeedback: "",
    }
  );

  res.json({
    success: true,
  });
};
export const getEventById = asyncHandler(async (req, res) => {
  if (!isValidId(req.params.id)) {
    res.status(404);
    throw new Error("Event not found");
  }
  const event = await Event.findById(req.params.id).select(PRIVATE_EVENT_FIELDS).lean();
  if (!event || event.deletedAt) {
    res.status(404);
    throw new Error("Event not found");
  }

  const subevents = await Subevent.find({ event: event._id, deletedAt: null })
    .populate("venue", "name location")
    .sort({ startAt: 1 })
    .lean();
  res.json({ event: { ...event, subevents: await attachResults(subevents) } });
});

// Coordinator
// export const createMainEvent = asyncHandler(async (req, res) => {
//   const { name, description, date, budgetEstimate, numberOfSubevents, miscNotesForHod } = req.body;
//   if (!name || !description || !date) {
//     res.status(400);
//     throw new Error("name, description and date are required");
//   }

//   let posterUrl;
//   if (req.file?.path) {
//     const uploaded = await uploadToCloudinaryIfConfigured(req.file.path, "cse-events/posters");
//     posterUrl = uploaded.url || `/uploads/${req.file.filename}`;
//   }

//   const event = await Event.create({
//     name,
//     description,
//     date: new Date(date),
//     budgetEstimate: Number(budgetEstimate || 0),
//     numberOfSubevents: Number(numberOfSubevents || 0),
//     miscNotesForHod,
//     posterUrl,
//     createdBy: req.user._id,
//   });

//   res.status(201).json({ event });
// });
export const createMainEvent =
  asyncHandler(async (req, res) => {
    const {
      name,
      description,
      budgetEstimate,
      numberOfSubevents,
      miscNotesForHod,

      // NEW
      subevents = "[]",
    } = req.body;
    const audience = req.body.audience || "open";
    if (!EVENT_AUDIENCES.includes(audience)) {
      res.status(400);
      throw new Error("Choose who can register for this event");
    }
    // optional faculty advisor (faculty-created events need none)
    let facultyAdvisor = null;
    const advisorId = req.body.facultyAdvisor;
    if (advisorId && req.user.role !== "faculty") {
      if (!isValidId(advisorId)) {
        res.status(400);
        throw new Error("Invalid faculty advisor");
      }
      const advisor = await User.findOne({ _id: advisorId, role: "faculty" }).select("_id");
      if (!advisor) {
        res.status(400);
        throw new Error("The faculty advisor must be a faculty member");
      }
      facultyAdvisor = advisor._id;
    }

    // sessions: team settings and venue clashes are checked before anything is saved
    let proposed = [];
    try {
      proposed = JSON.parse(subevents || "[]");
    } catch {
      res.status(400);
      throw new Error("Invalid sub-event data");
    }
    if (!Array.isArray(proposed)) proposed = [];

    // everything is checked before anything is saved, so a failed submit
    // never leaves a half-created proposal behind
    if (!String(name || "").trim() || !String(description || "").trim()) {
      res.status(400);
      throw new Error("Enter the event name and description");
    }
    let eventDays;
    try {
      eventDays = parseEventDays(req.body.eventDays, req.body.numberOfDays);
    } catch (err) {
      res.status(400);
      throw err;
    }
    const plannedSessions = Number(numberOfSubevents);
    if (!Number.isInteger(plannedSessions) || plannedSessions < 1) {
      res.status(400);
      throw new Error("Enter how many sub-events the event has (at least 1)");
    }
    if (proposed.length !== plannedSessions) {
      res.status(400);
      throw new Error(
        `You said the event has ${plannedSessions} sub-event${plannedSessions === 1 ? "" : "s"} but filled in ${proposed.length}`
      );
    }
    for (let i = 0; i < proposed.length; i++) {
      const problem = sessionFieldProblem(proposed[i], i + 1) || sessionDayProblem(proposed[i], eventDays);
      if (problem) {
        res.status(400);
        throw new Error(problem);
      }
    }
    const teams = proposed.map((sub) => teamOr400(res, sub.team));
    await assertNoVenueConflicts(res, proposed);

    const upload = async (file, folder) => {
      if (!file?.path) return "";
      const uploaded = await uploadToCloudinaryIfConfigured(file.path, folder);
      return uploaded.url || `/uploads/${file.filename}`;
    };
    const posterUrl = await upload(req.files?.find((f) => f.fieldname === "poster"), "cse-events/posters");

    const event = await Event.create({
      name,
      description,
      date: eventDays[0],
      numberOfDays: eventDays.length,
      eventDays,
      budgetEstimate: Number(budgetEstimate || 0),
      numberOfSubevents: plannedSessions,
      miscNotesForHod,
      posterUrl,
      audience,
      createdBy: req.user._id,
      facultyAdvisor,
      advisorReview: { status: facultyAdvisor ? "pending" : "none" },
      status: "pending_review",
    });

    try {
      for (let i = 0; i < proposed.length; i++) {
        const sub = proposed[i];
        const subeventPosterUrl = await upload(
          req.files?.find((f) => f.fieldname === `subeventPoster-${i}`),
          "cse-events/subevent-posters"
        );
        await Subevent.create({
          event: event._id,
          type: sub.type,
          name: sub.name,
          description: sub.description,
          isInitialProposal: true,
          posterUrl: subeventPosterUrl,
          venue: sub.venue || null,
          startAt: sub.startAt,
          endAt: sub.endAt,
          eligibility: sub.eligibility,
          maxParticipants: Number(sub.maxParticipants || 0),
          entryFee: Number(sub.entryFee || 0),
          eventManager: sub.eventManager,
          managerPhone: sub.managerPhone,
          prizePool: sub.prizePool,
          totalSessions: Number(sub.totalSessions || 1),
          ...(teams[i] ? { team: teams[i] } : {}),
          certificateSettings: sub.certificateSettings || {
            mode: "attendance_once",
            minimumPercentage: 80,
          },
          createdBy: req.user._id,
          status: "pending_review",
          registrationsClosed: false,
        });
      }
    } catch (err) {
      // undo the whole proposal: the HOD must never see a partial copy
      await Subevent.deleteMany({ event: event._id });
      await Event.deleteOne({ _id: event._id });
      if (err?.name === "ValidationError" || err?.name === "CastError") {
        res.status(400);
        throw new Error(`A sub-event could not be saved: ${err.message}`);
      }
      throw err;
    }

    if (facultyAdvisor) await notifyAdvisor(event, req.user);

    res.status(201).json({
      event,
      message: "Event proposal submitted successfully",
    });
  });
export const updateMainEvent = asyncHandler(async (req, res) => {
  const event = await Event.findById(req.params.id);
  if (!event) {
    res.status(404);
    throw new Error("Event not found");
  }
  if (!canManageEvent(req.user, event, { allowAdmin: true })) {
    res.status(403);
    throw new Error("You can only edit your own events");
  }
  assertNotDeleted(res, event);

  // Head coordinators (and the HOD) oversee every event and may edit an
  // approved event directly: it stays approved and is not sent back for review.
  // The admin may correct any event in any state; its status never changes.
  const before = await snapshot(event._id);
  const adminEdit = req.user.role === "admin";
  const overseer = ["hod", "head_coordinator"].includes(req.user.role);
  const directEdit = adminEdit || (overseer && ["approved", "cancel_requested"].includes(event.status));
  if (
    !directEdit &&
    ![
      "pending_review",
      "rejected",
      "revision_requested",
    ].includes(event.status)
  ) {
    res.status(400);
    throw new Error("Approved events cannot be edited (create a new version instead)");
  }

  if (req.body.audience !== undefined && !EVENT_AUDIENCES.includes(req.body.audience)) {
    res.status(400);
    throw new Error("Choose who can register for this event");
  }

  // ---- checks first: nothing is changed unless the whole edit is valid ----
  let parsedSubevents = null;
  if (req.body.subevents) {
    try {
      parsedSubevents = JSON.parse(req.body.subevents);
    } catch {
      res.status(400);
      throw new Error("Invalid sub-event data");
    }
    if (!Array.isArray(parsedSubevents)) parsedSubevents = [];
  }

  // event days: a new list replaces the old one (and sets `date`)
  let newDays = event.eventDays?.length ? event.eventDays : null;
  if (req.body.eventDays !== undefined) {
    try {
      newDays = parseEventDays(req.body.eventDays, req.body.numberOfDays, { countOptional: true });
    } catch (err) {
      res.status(400);
      throw err;
    }
  }

  const ownIds = before.subevents.map((x) => x._id);
  const liveSessions = before.subevents.filter((x) => !x.deletedAt && !["rejected", "cancelled"].includes(x.status));
  if (req.body.numberOfSubevents !== undefined && req.body.numberOfSubevents !== "") {
    const n = Number(req.body.numberOfSubevents);
    if (!Number.isInteger(n) || n < 1) {
      res.status(400);
      throw new Error("The number of sub-events must be a whole number (at least 1)");
    }
    if (!directEdit && n !== liveSessions.length) {
      res.status(400);
      throw new Error(`This proposal has ${liveSessions.length} sub-event${liveSessions.length === 1 ? "" : "s"}, not ${n}`);
    }
  }

  // the event's sessions as they will be after this edit (unchanged ones
  // included, so an edited session cannot clash with an untouched one)
  const edits = new Map((parsedSubevents || []).filter((x) => isValidId(x._id)).map((x) => [String(x._id), x]));
  const afterEdit = liveSessions.map((x) => {
    const n = edits.get(String(x._id)) || {};
    const next = {
      name: n.name ?? x.name,
      venue: n.venue !== undefined ? n.venue?._id ?? n.venue : x.venue,
      startAt: n.startAt ?? x.startAt,
      endAt: n.endAt ?? x.endAt,
    };
    // untouched bookings are not re-checked against other events
    next.unchanged =
      String(next.venue ?? "") === String(x.venue ?? "") &&
      new Date(next.startAt).getTime() === new Date(x.startAt).getTime() &&
      new Date(next.endAt).getTime() === new Date(x.endAt).getTime();
    return next;
  });
  for (const x of afterEdit) {
    const start = new Date(x.startAt);
    const end = new Date(x.endAt);
    if (Number.isNaN(+start) || Number.isNaN(+end)) {
      res.status(400);
      throw new Error(`"${x.name}": enter a valid start and end time`);
    }
    if (end <= start) {
      res.status(400);
      throw new Error(`"${x.name}": the end time must be after the start time`);
    }
    const dayProblem = newDays ? sessionDayProblem(x, newDays) : null;
    if (dayProblem) {
      res.status(400);
      throw new Error(dayProblem);
    }
  }
  if (parsedSubevents) await assertNoVenueConflicts(res, afterEdit, ownIds);
  const teamsById = new Map((parsedSubevents || []).map((x) => [String(x._id), teamOr400(res, x.team)]));

  // ---- apply ----
  const fields = ["name", "description", "budgetEstimate", "numberOfSubevents", "miscNotesForHod", "audience"];
  for (const f of fields) {
    if (req.body[f] === undefined || (f === "numberOfSubevents" && req.body[f] === "")) continue;
    event[f] = req.body[f];
  }
  if (req.body.eventDays !== undefined) {
    event.eventDays = newDays;
    event.numberOfDays = newDays.length;
    event.date = newDays[0];
  } else if (req.body.date !== undefined && !event.eventDays?.length) {
    // older events without a day list keep editing their single date
    event.date = req.body.date;
  }
  // narrowing the audience switches guest links off
  if (req.body.audience && req.body.audience !== "open") {
    await Subevent.updateMany({ event: event._id }, { $set: { "guestRegistration.enabled": false } });
  }

  // the route takes any files (upload.any), so the poster is in req.files
  const posterFile = req.file || req.files?.find((f) => f.fieldname === "poster");
  if (posterFile?.path) {
    const uploaded = await uploadToCloudinaryIfConfigured(posterFile.path, "cse-events/posters");
    event.posterUrl = uploaded.url || `/uploads/${posterFile.filename}`;
  }
  // resubmission clears rejection reason (an admin correction is not a resubmission)
  if (
    !adminEdit &&
    ["rejected", "revision_requested"].includes(
      event.status
    )
  ) {
    event.status = "pending_review";
    event.rejectionReason = "";
    event.hodFeedback = "";
    if (resetAdvisorReview(event)) await notifyAdvisor(event, req.user, true);
    await Subevent.updateMany(
      {
        event: event._id,
        isInitialProposal: true,
      },
      {
        $set: {
          status: "pending_review",
          rejectionReason: "",
          hodFeedback: "",
        },
      }
    );
  }
  if (parsedSubevents) {
    for (const sub of parsedSubevents) {
      if (!isValidId(sub._id)) continue;

      // Only subevents belonging to this event may be updated here.
      // certificateSettings is merged field-by-field so that the workshop
      // test configuration (managed separately) is never wiped.
      const certificateSettingsUpdate = {};
      if (sub.certificateSettings?.mode !== undefined)
        certificateSettingsUpdate["certificateSettings.mode"] =
          sub.certificateSettings.mode;
      if (sub.certificateSettings?.minimumPercentage !== undefined)
        certificateSettingsUpdate["certificateSettings.minimumPercentage"] =
          sub.certificateSettings.minimumPercentage;

      await Subevent.findOneAndUpdate(
        { _id: sub._id, event: event._id },
        {
          ...certificateSettingsUpdate,
          name: sub.name,
          description: sub.description,
          type: sub.type,
          venue: sub.venue,
          startAt: sub.startAt,
          endAt: sub.endAt,
          eligibility: sub.eligibility,
          maxParticipants:
            sub.maxParticipants,
          entryFee: sub.entryFee,
          totalSessions:
            sub.totalSessions,
          eventManager:
            sub.eventManager,
          managerPhone:
            sub.managerPhone,
          prizePool:
            sub.prizePool,
          ...(teamsById.get(String(sub._id)) ? { team: teamsById.get(String(sub._id)) } : {}),
          ...(directEdit
            ? {}
            : { status: "pending_review", hodFeedback: "" }),
        }
      );
    }
  
  }

  await event.save();

  // change log for every edit; registrants are told when an approved event changes
  const tracked = await trackEventChange({ eventId: event._id, before, user: req.user, notify: directEdit });
  // a raised capacity lets waitlisted students in
  for (const s of before.subevents) await promoteFromWaitlist(s._id);
  res.json({ event, changes: tracked.changes.length, notified: tracked.notified });
});

// export const listMyEvents = asyncHandler(async (req, res) => {
//   const events = await Event.find({ createdBy: req.user._id }).sort({ createdAt: -1 });
//   res.json({ events });
// });
export const listMyEvents =
  asyncHandler(async (req, res) => {
    // Head coordinators can load every department event into the same
    // management screen with ?scope=all
    const all =
      req.query.scope === "all" &&
      ["head_coordinator", "hod"].includes(req.user.role);
    const events =
      await Event.find(
        all
          ? { deletedAt: null }
          : {
              $or: [{ createdBy: req.user._id }, { coCoordinators: req.user._id }],
              deletedAt: null,
            }
      )
        .populate("createdBy", "name email registerNumber role")
        .populate("coCoordinators", "name email registerNumber role")
        .populate("facultyAdvisor", "name")
        .sort({
          createdAt: -1,
        })
        .lean();

    const eventIds =
      events.map(
        (e) => e._id
      );

    const subevents =
      await Subevent.find({
        event: {
          $in: eventIds,
        },
      })
        .sort({
          startAt: 1,
        })
        .lean();

    const grouped = {};

    for (const s of subevents) {
      grouped[s.event] =
        grouped[s.event] ||
        [];

      grouped[s.event].push(
        s
      );
    }

    res.json({
      events: events.map(
        (e) => ({
          ...e,
          subevents:
            grouped[
              e._id
            ] || [],
        })
      ),
    });
  });

/**
 * Admin: every event in every state, deleted ones included, with its
 * sub-events (venue names filled in) for the admin's Manage Events page.
 */
export const listAllEventsForAdmin = asyncHandler(async (req, res) => {
  const events = await Event.find({})
    .select("-changeLog")
    .populate("createdBy", "name email role")
    .populate("deletedBy", "name")
    .sort({ createdAt: -1 })
    .lean();
  const subevents = await Subevent.find({ event: { $in: events.map((e) => e._id) } })
    .select("event name type status startAt endAt venue maxParticipants entryFee deletedAt")
    .populate("venue", "name")
    .sort({ startAt: 1 })
    .lean();
  const grouped = {};
  for (const s of subevents) (grouped[s.event] = grouped[s.event] || []).push(s);
  res.json({ events: events.map((e) => ({ ...e, subevents: grouped[e._id] || [] })) });
});

export const createSubevent = asyncHandler(async (req, res) => {
  const { eventId } = req.params;
  const event = await Event.findById(eventId);
  if (!event) {
    res.status(404);
    throw new Error("Main event not found");
  }
  if (!canManageEvent(req.user, event)) {
    res.status(403);
    throw new Error("You can only add subevents to your own event");
  }
  assertNotDeleted(res, event);

  const {
    type,
    name,
    description,
    venue,
    startAt,
    endAt,
    eligibility,
    maxParticipants,
    entryFee,
    eventManager,
    managerPhone,
    prizePool,
  } = req.body;

  if (!type || !name || !description || !startAt || !endAt) {
    res.status(400);
    throw new Error("type, name, description, startAt, endAt are required");
  }

  const start = new Date(startAt);
  const end = new Date(endAt);
  if (start >= end) {
    res.status(400);
    throw new Error("endAt must be after startAt");
  }
  const dayProblem = sessionDayProblem({ name, startAt: start, endAt: end }, event.eventDays);
  if (dayProblem) {
    res.status(400);
    throw new Error(dayProblem);
  }

  // Venue conflict (rejected / cancelled sessions free their venue)
  if (venue) {
    const conflicts = await findVenueConflicts({ venue, start, end });
    if (conflicts.length) {
      res.status(409);
      throw new Error(conflictMessage(name, conflicts));
    }
  }
  const team = teamOr400(res, req.body.team);

let posterUrl = "";

if (req.file?.path) {
  const uploaded =
    await uploadToCloudinaryIfConfigured(
      req.file.path,
      "cse-events/subevent-posters"
    );

  posterUrl =
    uploaded.url ||
    `/uploads/${req.file.filename}`;
}


  const subevent = await Subevent.create({
    event: eventId,
    type,
    name,
    description,
    isInitialProposal: false,
    venue: venue || undefined,
    startAt: start,
    endAt: end,
    eligibility,
    maxParticipants: Number(maxParticipants || 0),
    entryFee: Number(entryFee || 0),
    eventManager,
    managerPhone,
    prizePool,
    posterUrl,
    createdBy: req.user._id,
    ...(team ? { team } : {}),
    registrationsClosed:
  false,
  });

  res.status(201).json({ subevent });
});
export const updateSubevent =
  asyncHandler(async (req, res) => {
    const subevent =
      await Subevent.findById(
        req.params.id
      );

    if (!subevent) {
      res.status(404);
      throw new Error(
        "Subevent not found"
      );
    }

    // creator, the event's creator, HOD or a head coordinator
    const parentEvent = await Event.findById(subevent.event);
    assertNotDeleted(res, parentEvent);
    if (!canManageSubevent(req.user, subevent, parentEvent)) {
      res.status(403);
      throw new Error(
        "Not authorized"
      );
    }

    const subBefore = await snapshot(parentEvent._id);
    subevent.name =
      req.body.name ??
      subevent.name;

    subevent.description =
      req.body.description ??
      subevent.description;

    subevent.type =
      req.body.type ??
      subevent.type;

    subevent.venue =
      req.body.venue ??
      subevent.venue;

    // subevent.startAt =
    //   req.body.startAt ??
    //   subevent.startAt;
    subevent.startAt =
    req.body.startAt
      ? new Date(
          req.body.startAt
        )
      : subevent.startAt;
    // subevent.endAt =
    //   req.body.endAt ??
    //   subevent.endAt;
    subevent.endAt =
  req.body.endAt
    ? new Date(
        req.body.endAt
      )
    : subevent.endAt;

    subevent.eligibility =
      req.body.eligibility ??
      subevent.eligibility;

    subevent.maxParticipants =
      req.body.maxParticipants ??
      subevent.maxParticipants;

    subevent.entryFee =
      req.body.entryFee ??
      subevent.entryFee;

    subevent.eventManager =
      req.body.eventManager ??
      subevent.eventManager;

    subevent.managerPhone =
      req.body.managerPhone ??
      subevent.managerPhone;

    subevent.prizePool =
      req.body.prizePool ??
      subevent.prizePool;
    const team = teamOr400(res, req.body.team);
    if (team) subevent.team = team;
    if (subevent.endAt <= subevent.startAt) {
      res.status(400);
      throw new Error("The end time must be after the start time");
    }
    if (subevent.isModified("startAt") || subevent.isModified("endAt")) {
      const dayProblem = sessionDayProblem(subevent, parentEvent?.eventDays);
      if (dayProblem) {
        res.status(400);
        throw new Error(dayProblem);
      }
    }
    // only a moved booking is re-checked (old clashes do not block other edits)
    if (subevent.venue && ["venue", "startAt", "endAt"].some((k) => subevent.isModified(k))) {
      const conflicts = await findVenueConflicts({
        venue: subevent.venue,
        start: subevent.startAt,
        end: subevent.endAt,
        excludeIds: [subevent._id],
      });
      if (conflicts.length) {
        res.status(409);
        throw new Error(conflictMessage(subevent.name, conflicts));
      }
    }
    // reset for HOD review
    subevent.status =
      "pending_review";

    subevent.rejectionReason =
      "";

    await subevent.save();
    await trackEventChange({
      eventId: parentEvent._id,
      before: subBefore,
      user: req.user,
      // registrants are told when an approved sub-event changes
      notify: subBefore.subevents.find((x) => String(x._id) === String(subevent._id))?.status === "approved",
    });
    await promoteFromWaitlist(subevent._id);

    res.json({
      message:
        "Subevent resubmitted successfully",
      subevent,
    });
  });
// HOD approvals
// export const listPendingApprovals =
//   asyncHandler(async (req, res) => {

//     const events =
//       await Event.find({
//         status: {
//           $in: [
//             "pending",
//             "cancel_requested",
//             "reschedule_requested",
//           ],
//         },
//       })
//         .populate(
//           "createdBy",
//           "name email"
//         )
//         .sort({
//           createdAt: -1,
//         });

//     const subevents =
//       await Subevent.find({
//         status: "pending",
//       })
//         .populate(
//           "event",
//           "name"
//         )
//         .populate(
//           "createdBy",
//           "name email"
//         )
//         .sort({
//           createdAt: -1,
//         });

//     res.json({
//       events,
//       subevents,
//     });
//   });
export const listPendingApprovals =
  asyncHandler(async (req, res) => {

    // pending event proposals
    const events = await Event.find({
      deletedAt: null,
      status: {
        $in: [
          "pending_review",
          "revision_requested",
        ],
      },
      // proposals with a faculty advisor reach the HOD once endorsed
      "advisorReview.status": { $nin: ["pending", "changes_requested"] },
    })
        .populate(
          "createdBy",
          "name email role phone"
        )
        .populate("facultyAdvisor", "name email")
        .populate("advisorReview.by", "name")
        .sort({
          createdAt: -1,
        });

    const proposalPackages =
      [];

    for (const event of events) {

      // get related subevents
      const subevents =
        await Subevent.find({
          event:
            event._id,
          deletedAt: null,
          status: {
            $in: [
              "pending_review",
              "revision_requested",
            ],
          },
        })
          .populate(
            "venue",
            "name"
          )
          .populate(
            "createdBy",
            "name email"
          )
          .sort({
            createdAt: 1,
          });

      proposalPackages.push({
        event,
        subevents,
      });
    }
    const cancellationRequests = await Event.find({
      status: "cancel_requested",
      deletedAt: null,
    })
    .populate("createdBy", "name email phone")
    .sort({ createdAt: -1 });
    // separately fetch
    // later-added subevents
    const pendingSubevents =
    await Subevent.find({
      status: "pending_review",
      deletedAt: null,
      $or: [
        { isInitialProposal: false },
        { isInitialProposal: { $exists: false } }
      ]
    })
  
      .populate("event", "name status deletedAt eventDays date")
      .populate("venue", "name")
      .populate("createdBy", "name email")
      .sort({ createdAt: -1 });
    // a session of a proposal still under review is reviewed with that
    // proposal; only sessions added to running events are listed here
    const inProposals = new Set(events.map((e) => String(e._id)));
    const addedSessions = pendingSubevents.filter(
      (s) => s.event && !s.event.deletedAt && !inProposals.has(String(s.event._id))
    );

      res.json({
        proposals: proposalPackages,
        pendingSubevents: addedSessions,
        cancellationRequests,
      });
  });
  /////
export const approveEvent = asyncHandler(async (req, res) => {
  const event = await Event.findById(req.params.id);
  if (!event) {
    res.status(404);
    throw new Error("Event not found");
  }
  event.status = "approved";
  event.rejectionReason = undefined;
  event.approvedBy = req.user._id;
  event.approvedAt = new Date();
  await event.save();
  try {
    const coordinator =
      await User.findById(
        event.createdBy
      );
  
    if (coordinator?.email) {
      await sendEmail({
        to: coordinator.email,
  
        subject:
          "Event Proposal Approved - CSEA Event System",
  
        html:
          eventApprovalTemplate({
            coordinatorName:
              coordinator.name,
  
            eventName:
              event.name,
  
            eventType:
              "Main Event",
  
            date:
              new Date(
                event.date
              ).toLocaleDateString(),
  
            venue:
              "See subevent details",
          }),
      });
    }
  } catch (error) {
    console.log(
      "Event approval email failed:",
      error.message
    );
  }
  res.json({ event });
});
// export const reviewEventProposal =
//   asyncHandler(async (req, res) => {
//     const {
//       overallFeedback,
//       subevents,
//     } = req.body;

//     const event =
//       await Event.findById(
//         req.params.id
//       );

//     if (!event) {
//       res.status(404);
//       throw new Error(
//         "Event not found"
//       );
//     }

//     if (
//       !Array.isArray(
//         subevents
//       )
//     ) {
//       res.status(400);
//       throw new Error(
//         "Subevent review data required"
//       );
//     }

//     let approvedCount = 0;
//     let revisionCount = 0;

//     // review each subevent
//     for (const item of subevents) {
//       const subevent =
//         await Subevent.findById(
//           item.subeventId
//         );

//       if (!subevent)
//         continue;

//       if (
//         item.action ===
//         "approved"
//       ) {
//         subevent.status =
//           "approved";

//         subevent.revisionReason =
//           "";

//         subevent.reviewedBy =
//           req.user._id;

//         subevent.reviewedAt =
//           new Date();

//         subevent.approvedBy =
//           req.user._id;

//         subevent.approvedAt =
//           new Date();

//         approvedCount++;
//       }

//       else if (
//         item.action ===
//         "revision_requested"
//       ) {
//         subevent.status =
//           "revision_requested";

//         subevent.revisionReason =
//           item.reason ||
//           "Revision requested";

//         subevent.reviewedBy =
//           req.user._id;

//         subevent.reviewedAt =
//           new Date();

//         revisionCount++;
//       }

//       await subevent.save();
//     }

//     // event status logic
//     if (
//       approvedCount > 0 &&
//       revisionCount > 0
//     ) {
//       event.status =
//         "revision_requested";
//     }

//     else if (
//       approvedCount > 0
//     ) {
//       event.status =
//         "approved";
//     }

//     else {
//       event.status =
//         "revision_requested";
//     }

//     event.hodFeedback =
//       overallFeedback ||
//       "";

  //   event.reviewedBy =
  //     req.user._id;

  //   event.reviewedAt =
  //     new Date();

  //   await event.save();

  //   res.json({
  //     message:
  //       "Proposal reviewed successfully",
  //     event,
  //   });
  // });
  export const reviewEventProposal =
  asyncHandler(async (req, res) => {
    const {
      overallFeedback,
      subevents,
    } = req.body;

    const event =
      await Event.findById(
        req.params.id
      );

    if (!event) {
      res.status(404);
      throw new Error(
        "Event not found"
      );
    }

    if (
      !Array.isArray(
        subevents
      )
    ) {
      res.status(400);
      throw new Error(
        "Subevent review data required"
      );
    }
    if (["pending", "changes_requested"].includes(event.advisorReview?.status)) {
      res.status(409);
      throw new Error("This proposal is still waiting for its faculty advisor's sign-off");
    }

    let approvedCount = 0;
    let revisionCount = 0;

    // review each subevent
    for (const item of subevents) {
      const subevent =
        await Subevent.findById(
          item.subeventId
        );

      // ignore unknown subevents or subevents of another event
      if (
        !subevent ||
        String(subevent.event) !== String(event._id)
      )
        continue;

      // APPROVE
      if (
        item.action ===
        "approved"
      ) {
        subevent.status =
          "approved";

        // clear previous rejection
        subevent.rejectionReason =
          "";
          subevent.hodFeedback = "";
        subevent.reviewedBy =
          req.user._id;

        subevent.reviewedAt =
          new Date();

        subevent.approvedBy =
          req.user._id;

        subevent.approvedAt =
          new Date();

        approvedCount++;
      }

      // REQUEST REVISION
      // else if (
      //   item.action ===
      //   "revision_requested"
      // ) {
      //   subevent.status =
      //     "revision_requested";

      //   // IMPORTANT:
      //   // save reason correctly
      //   subevent.rejectionReason =
      //     item.reason ||
      //     "Revision requested";

      //   subevent.reviewedBy =
      //     req.user._id;

      //   subevent.reviewedAt =
      //     new Date();

      //   revisionCount++;
      // }
      else if (
        item.action ===
        "revision_requested"
      ) {
        subevent.status =
          "revision_requested";
      
        // save revision message
        subevent.rejectionReason =
          item.reason ||
          "Revision requested";
      
        // ADD THIS
        subevent.hodFeedback =
          item.reason ||
          "Revision requested";
      
        subevent.reviewedBy =
          req.user._id;
      
        subevent.reviewedAt =
          new Date();
      
        revisionCount++;
      }
      else if (
        item.action ===
        "rejected"
      ) {
        subevent.status =
          "rejected";
      
        subevent.rejectionReason =
          item.reason ||
          "Rejected by HOD";
      
        subevent.hodFeedback =
          item.reason ||
          "Rejected by HOD";
      
        subevent.reviewedBy =
          req.user._id;
      
        subevent.reviewedAt =
          new Date();
      
        revisionCount++;
      }
      await subevent.save();
    }

    // EVENT STATUS LOGIC

    // some approved + some rejected
    

    // all approved
  

    // all revision requested
   // EVENT STATUS LOGIC

if (
  revisionCount > 0
) {
  event.status =
    "revision_requested";
  event.revisionCount = (event.revisionCount || 0) + 1;
}
else if (
  approvedCount > 0
) {
  event.status =
    "approved";
  if (!event.approvedAt) {
    event.approvedAt = new Date();
    event.approvedBy = req.user._id;
  }
}
else {
  event.status =
    "rejected";
}

    event.reviewedBy =
      req.user._id;

    event.reviewedAt =
      new Date();

    await event.save();

    res.json({
      message:
        "Proposal reviewed successfully",
      event,
    });
  });
export const rejectEvent = asyncHandler(async (req, res) => {
  const event = await Event.findById(req.params.id);
  if (!event) {
    res.status(404);
    throw new Error("Event not found");
  }
  const { reason } = req.body;
  if (!reason) {
    res.status(400);
    throw new Error("Rejection reason is required");
  }
  // event.status = "rejected";
  // event.rejectionReason = reason;
  // event.approvedBy = req.user._id;
  // event.approvedAt = new Date();
  // await event.save();
  // res.json({ event });
  event.status =
  "rejected";

event.rejectionReason =
  reason;

event.approvedBy =
  req.user._id;

event.approvedAt =
  new Date();

await event.save();

try {
  const coordinator =
    await User.findById(
      event.createdBy
    );

  if (
    coordinator?.email
  ) {
    await sendEmail({
      to:
        coordinator.email,

      subject:
        "Event Proposal Rejected - CSEA Event System",

      html:
        eventRejectionTemplate({
          coordinatorName:
            coordinator.name,

          eventName:
            event.name,

          reason,
        }),
    });
  }
} catch (error) {
  console.log(
    "Event rejection email failed:",
    error.message
  );
}

res.json({
  event,
});
});

export const requestCancellation =
  asyncHandler(async (req, res) => {
    const { reason } = req.body;

    if (!reason?.trim()) {
      res.status(400);
      throw new Error(
        "Cancellation reason is required"
      );
    }

    const event =
      await Event.findById(
        req.params.id
      );

    if (!event) {
      res.status(404);
      throw new Error(
        "Event not found"
      );
    }

    // event creator or a head coordinator
    assertNotDeleted(res, event);
    if (!canManageEvent(req.user, event, { allowHod: false })) {
      res.status(403);
      throw new Error(
        "Unauthorized"
      );
    }

    // only approved events
    if (
      event.status !==
      "approved"
    ) {
      res.status(400);
      throw new Error(
        "Only approved events can be cancelled"
      );
    }

    event.status =
      "cancel_requested";

    event.cancelReason =
      reason;

    await event.save();
    res.json({
      message:
        "Cancellation request sent to HOD",
      event,
    });
  });
  // export const approveCancellation =
  // asyncHandler(async (req, res) => {
  //   const event =
  //     await Event.findById(
  //       req.params.id
  //     );

  //   if (!event) {
  //     res.status(404);
  //     throw new Error(
  //       "Event not found"
  //     );
  //   }

  //   if (
  //     event.status !==
  //     "cancel_requested"
  //   ) {
  //     res.status(400);
  //     throw new Error(
  //       "No cancellation request found"
  //     );
  //   }

  //   event.status =
  //     "cancelled";

  //   event.approvedBy =
  //     req.user._id;

  //   event.approvedAt =
  //     new Date();

  //   await event.save();

  //   res.json({
  //     message:
  //       "Event cancelled successfully",
  //     event,
  //   });
  // });
  export const approveCancellation =
  asyncHandler(async (req, res) => {
    const event =
      await Event.findById(
        req.params.id
      );

    if (!event) {
      res.status(404);
      throw new Error(
        "Event not found"
      );
    }

    if (
      event.status !==
      "cancel_requested"
    ) {
      res.status(400);
      throw new Error(
        "No cancellation request found"
      );
    }

    // get all approved subevents
    const subevents =
      await Subevent.find({
        event: event._id,
        status: "approved",
      }).populate(
        "venue",
        "name location"
      );

    // send emails BEFORE save response
    for (const subevent of subevents) {
      const registrations =
        await Registration.find({
          subevent:
            subevent._id,
        }).populate(
          "participant",
          "name email"
        );

      for (const reg of registrations) {
        const participant =
          reg.participant;

        if (
          !participant?.email
        )
          continue;

        const formattedDate =
          subevent.startAt
            ? new Date(
                subevent.startAt
              ).toLocaleDateString(
                "en-IN",
                {
                  weekday:
                    "long",
                  day: "numeric",
                  month:
                    "long",
                  year:
                    "numeric",
                }
              )
            : "TBA";

        const formattedTime =
          subevent.startAt
            ? new Date(
                subevent.startAt
              ).toLocaleTimeString(
                "en-IN",
                {
                  hour:
                    "2-digit",
                  minute:
                    "2-digit",
                }
              )
            : "TBA";

        await sendEmail({
          to:
            participant.email,

          subject: `❌ Event Cancelled - ${subevent.name}`,

          html: `
          <div style="
            font-family:Arial,sans-serif;
            background:#f4f6f9;
            padding:30px;
          ">

            <div style="
              max-width:650px;
              margin:auto;
              background:white;
              border-radius:16px;
              overflow:hidden;
              box-shadow:0 4px 15px rgba(0,0,0,0.1);
            ">

              <div style="
                background:#dc2626;
                color:white;
                padding:25px;
                text-align:center;
              ">
                <h1>
                  Event Cancelled
                </h1>

                <p>
                  CSEA Event Management
                </p>
              </div>

              <div style="
                padding:30px;
              ">

                <p>
                  Hello
                  <b>
                    ${
                      participant.name
                    }
                  </b>,
                </p>

                <p>
                  We regret to inform
                  you that the
                  following event
                  has been cancelled.
                </p>

                <div style="
                  background:#f8fafc;
                  border:1px solid #e5e7eb;
                  border-radius:12px;
                  padding:20px;
                ">

                  <h2>
                    ${
                      subevent.name
                    }
                  </h2>

                  <p>
                    <b>
                      📌 Main Event:
                    </b>
                    ${
                      event.name
                    }
                  </p>

                  <p>
                    <b>
                      📅 Date:
                    </b>
                    ${
                      formattedDate
                    }
                  </p>

                  <p>
                    <b>
                      ⏰ Time:
                    </b>
                    ${
                      formattedTime
                    }
                  </p>

                  <p>
                    <b>
                      📍 Venue:
                    </b>
                    ${
                      subevent
                        .venue
                        ?.name ||
                      "TBA"
                    }
                  </p>

                  <p>
                    <b>
                      ❗ Cancellation Reason:
                    </b>
                    ${
                      event.cancelReason ||
                      "Not specified"
                    }
                  </p>
                </div>

                <br>

                <div style="
                  background:#eff6ff;
                  border-left:4px solid #2563eb;
                  padding:15px;
                  border-radius:8px;
                ">

                  <h3>
                    👨‍💼 Event Manager Details
                  </h3>

                  <p>
                    <b>
                      Name:
                    </b>
                    ${
                      subevent.eventManager ||
                      "Event Manager"
                    }
                  </p>

                  <p>
                    <b>
                      Phone:
                    </b>
                    ${
                      subevent.managerPhone ||
                      "N/A"
                    }
                  </p>

                </div>

                <br>

                <p>
                  We sincerely
                  apologize for
                  the inconvenience.
                </p>

                <p>
                  Please stay tuned
                  for future updates
                  or rescheduled
                  opportunities.
                </p>

                <p>
                  Regards,
                  <br>
                  <b>
                    CSEA Event Team
                  </b>
                </p>

              </div>
            </div>
          </div>
          `,
        });
      }
    }

    // approve cancellation
    event.status =
      "cancelled";

    event.approvedBy =
      req.user._id;

    event.approvedAt =
      new Date();

    await event.save();

    res.json({
      message:
        "Event cancelled successfully and emails sent",
      event,
    });
  });
  export const requestReschedule =
  asyncHandler(async (req, res) => {
    const {
      newDate,
      newVenue,
      newTime,
      reason,
    } = req.body;

    if (
      !newDate ||
      !reason
    ) {
      res.status(400);
      throw new Error(
        "New date and reason are required"
      );
    }

    const event =
      await Event.findById(
        req.params.id
      );

    if (!event) {
      res.status(404);
      throw new Error(
        "Event not found"
      );
    }

    // event creator or a head coordinator
    assertNotDeleted(res, event);
    if (!canManageEvent(req.user, event, { allowHod: false })) {
      res.status(403);
      throw new Error(
        "Unauthorized"
      );
    }

    // only approved events
    if (
      event.status !==
      "approved"
    ) {
      res.status(400);
      throw new Error(
        "Only approved events can be rescheduled"
      );
    }

    event.status =
      "reschedule_requested";

    event.rescheduleRequest = {
      requested: true,

      oldDate:
        event.date,

      newDate:
        new Date(
          newDate
        ),

      oldVenue:
        event.venue,

      newVenue:
        newVenue || "",

      oldTime:
        event.time,

      newTime:
        newTime || "",

      reason,

      requestedAt:
        new Date(),
    };

    await event.save();

    res.json({
      message:
        "Reschedule request sent to HOD",
      event,
    });
  });
  export const approveReschedule =
  asyncHandler(async (req, res) => {
    const event =
      await Event.findById(
        req.params.id
      );

    if (!event) {
      res.status(404);
      throw new Error(
        "Event not found"
      );
    }

    if (
      event.status !==
      "reschedule_requested"
    ) {
      res.status(400);
      throw new Error(
        "No reschedule request found"
      );
    }
    const rescheduleBefore = await snapshot(event._id);

    // update actual event; the day list moves with the date (same gaps)
    const dayShift = new Date(event.rescheduleRequest.newDate).getTime() - new Date(event.date).getTime();
    if (event.eventDays?.length && Number.isFinite(dayShift)) {
      event.eventDays = event.eventDays.map((d) => new Date(new Date(d).getTime() + dayShift));
    }
    event.date =
      event
        .rescheduleRequest
        .newDate;

    event.venue =
      event
        .rescheduleRequest
        .newVenue;

    event.time =
      event
        .rescheduleRequest
        .newTime;

    // reset request
    event.status =
      "approved";

    event.rescheduleRequest = {
      requested: false,
      oldDate: null,
      newDate: null,
      oldVenue: "",
      newVenue: "",
      oldTime: "",
      newTime: "",
      reason: "",
      requestedAt: null,
    };

    event.approvedBy =
      req.user._id;

    event.approvedAt =
      new Date();

    await event.save();
    await trackEventChange({ eventId: event._id, before: rescheduleBefore, user: req.user, action: "rescheduled", notify: true });

    res.json({
      message:
        "Event rescheduled successfully",
      event,
    });
  });
export const approveSubevent = asyncHandler(async (req, res) => {
  const subevent = await Subevent.findById(req.params.id);
  if (!subevent) {
    res.status(404);
    throw new Error("Subevent not found");
  }
  subevent.status = "approved";
  subevent.rejectionReason = undefined;
  subevent.approvedBy = req.user._id;
  subevent.approvedAt = new Date();
  await subevent.save();
  res.json({ subevent });
});

export const rejectSubevent = asyncHandler(async (req, res) => {
  const subevent = await Subevent.findById(req.params.id);

  if (!subevent) {
    res.status(404);
    throw new Error("Subevent not found");
  }

  const { reason, action } = req.body;

  if (!reason) {
    res.status(400);
    throw new Error("Reason is required");
  }

  if (action === "revision_requested") {
    subevent.status = "revision_requested";
  } else {
    subevent.status = "rejected";
  }

  subevent.rejectionReason = reason;
  subevent.hodFeedback = reason;

  subevent.reviewedBy = req.user._id;
  subevent.reviewedAt = new Date();

  await subevent.save();

  res.json({ subevent });
});

// Coordinator: update winner/runner registrations for competitive events
// export const updateWinners = asyncHandler(async (req, res) => {
//   const { id } = req.params; // subevent id
//   const { winnerRegistrationId, runnerRegistrationId } = req.body;

//   const subevent = await Subevent.findById(id).populate("event");
//   if (!subevent) {
//     res.status(404);
//     throw new Error("Subevent not found");
//   }

//   // Ensure coordinator owns the parent event
//   if (String(subevent.createdBy) !== String(req.user._id)) {
//     res.status(403);
//     throw new Error("You can update winners only for your subevents");
//   }

//   if (subevent.type !== "competitive") {
//     res.status(400);
//     throw new Error("Winners can be set only for competitive subevents");
//   }

//   subevent.winnerRegistration = winnerRegistrationId || undefined;
//   subevent.runnerRegistration = runnerRegistrationId || undefined;
//   await subevent.save();

//   res.json({ subevent });
// });
// export const updateWinners = asyncHandler(async (req, res) => {
//   const { id } = req.params; // subevent id

//   const {
//     winnerRegistrationId,
//     runnerRegistrationId,
//   } = req.body;

//   const subevent = await Subevent.findById(
//     id
//   ).populate("event");

//   if (!subevent) {
//     res.status(404);
//     throw new Error("Subevent not found");
//   }

//   // coordinator ownership check
//   if (
//     String(subevent.createdBy) !==
//     String(req.user._id)
//   ) {
//     res.status(403);
//     throw new Error(
//       "You can update winners only for your subevents"
//     );
//   }

//   // only for competitive events
//   if (subevent.type !== "competitive") {
//     res.status(400);
//     throw new Error(
//       "Winner/Runner only applies to competitive events"
//     );
//   }

//   subevent.winnerRegistration =
//     winnerRegistrationId || null;

//   subevent.runnerRegistration =
//     runnerRegistrationId || null;

//   await subevent.save();
//   if (winnerRegistration) {
//     const winnerReg =
//       await Registration.findById(
//         winnerRegistration
//       );
  
//     if (winnerReg) {
//       await User.findByIdAndUpdate(
//         winnerReg.participant,
//         {
//           $inc: { points: 20 },
//         }
//       );
//     }
//   }
//   res.json({
//     message:
//       "Winner and runner updated successfully",
//     subevent,
//   });
// });
const WIN_POINTS = { winner: 20, runner: 10 };

/** The registrations sharing a team with `reg` (or just `reg`). */
const withTeam = async (reg) => {
  if (!reg?.team?.leaderRegistration) return reg ? [reg] : [];
  return Registration.find({ "team.leaderRegistration": reg.team.leaderRegistration, status: { $ne: "cancelled" } });
};

/**
 * Sets a sub-event's winner and runner-up. Re-saving moves the title (and
 * its leaderboard points) instead of awarding them twice. For team events
 * the whole team wins. Guests get no points.
 */
export const updateWinners = asyncHandler(async (req, res) => {
  const { winnerRegistrationId, runnerRegistrationId } = req.body || {};
  const subeventId = req.params.id;
  if (!isValidId(subeventId)) {
    res.status(400);
    throw new Error("Invalid subevent id");
  }
  const subevent = await Subevent.findById(subeventId);
  if (!subevent) {
    res.status(404);
    throw new Error("Subevent not found");
  }
  const parentEvent = await Event.findById(subevent.event);
  if (!canManageEvent(req.user, parentEvent) && String(subevent.createdBy) !== String(req.user._id)) {
    res.status(403);
    throw new Error("You are not authorized to manage this event");
  }
  if (winnerRegistrationId && runnerRegistrationId && String(winnerRegistrationId) === String(runnerRegistrationId)) {
    res.status(400);
    throw new Error("The winner and runner-up must be different");
  }

  const pick = async (id) => {
    if (!id) return null;
    const reg = isValidId(id) ? await Registration.findOne({ _id: id, subevent: subevent._id }) : null;
    if (!reg || reg.status === "cancelled" || reg.status === "waitlisted") {
      res.status(400);
      throw new Error("Selected participant is not registered for this subevent");
    }
    return reg;
  };
  const winner = await pick(winnerRegistrationId);
  const runner = await pick(runnerRegistrationId);
  if (winner && runner && winner.team?.leaderRegistration && String(winner.team.leaderRegistration) === String(runner.team?.leaderRegistration)) {
    res.status(400);
    throw new Error("The winner and runner-up must be different teams");
  }

  const apply = async (place, reg) => {
    const flag = place === "winner" ? "isWinner" : "isRunner";
    const current = await Registration.find({ subevent: subevent._id, [flag]: true });
    const next = reg ? await withTeam(reg) : [];
    const nextIds = new Set(next.map((r) => String(r._id)));
    const currentIds = new Set(current.map((r) => String(r._id)));
    for (const r of current) {
      if (nextIds.has(String(r._id))) continue;
      await Registration.updateOne({ _id: r._id }, { $set: { [flag]: false } });
      if (r.participant) {
        await User.updateOne({ _id: r.participant, points: { $gte: WIN_POINTS[place] } }, { $inc: { points: -WIN_POINTS[place] } });
      }
    }
    for (const r of next) {
      if (currentIds.has(String(r._id))) continue;
      await Registration.updateOne({ _id: r._id }, { $set: { [flag]: true } });
      if (r.participant) await User.updateOne({ _id: r.participant }, { $inc: { points: WIN_POINTS[place] } });
    }
  };
  await apply("winner", winner);
  await apply("runner", runner);

  subevent.winnerRegistration = winner?._id || null;
  subevent.runnerRegistration = runner?._id || null;
  await subevent.save();
  res.json({ message: "Winners updated successfully" });
});

// Coordinator: open/close registrations
export const toggleRegistrationStatus =
  asyncHandler(
    async (req, res) => {
      const {
        id,
      } = req.params;

      const subevent =
        await Subevent.findById(
          id
        );

      if (!subevent) {
        res.status(404);
        throw new Error(
          "Subevent not found"
        );
      }

      // sub-event creator, the event's creator or a head coordinator
      const parentEvent = await Event.findById(subevent.event);
      assertNotDeleted(res, parentEvent);
      if (!canManageSubevent(req.user, subevent, parentEvent, { allowHod: false })) {
        res.status(403);
        throw new Error(
          "Unauthorized"
        );
      }

      subevent.registrationsClosed =
        !subevent.registrationsClosed;

      await subevent.save();

      res.json({
        message:
          subevent.registrationsClosed
            ? "Registrations closed"
            : "Registrations opened",
        subevent,
      });
    }
  );
// Coordinator: Open attendance
export const openAttendance =
  asyncHandler(
    async (req, res) => {
      const event =
        await Event.findById(
          req.params.id
        );

      if (!event) {
        res.status(404);
        throw new Error(
          "Event not found"
        );
      }

      // event creator or a head coordinator
      if (!canManageEvent(req.user, event, { allowHod: false })) {
        res.status(403);
        throw new Error(
          "Unauthorized"
        );
      }

      // already open
      if (
        event.attendanceEnabled
      ) {
        res.status(400);
        throw new Error(
          "Attendance already open"
        );
      }

      const now =
        new Date();

      event.attendanceEnabled =
        true;

      event.attendanceOpenedBy =
        req.user._id;

      event.attendanceOpenedAt =
        now;

      // attendance starts now
      event.attendanceStart =
        now;

      // auto-expire after 4 hours
      event.attendanceEnd =
        new Date(
          now.getTime() +
            4 *
              60 *
              60 *
              1000
        );

      await event.save();

      res.json({
        message:
          "Attendance opened successfully",
        event,
      });
    }
  );

// Coordinator: Close attendance
export const closeAttendance =
  asyncHandler(
    async (req, res) => {
      const event =
        await Event.findById(
          req.params.id
        );

      if (!event) {
        res.status(404);
        throw new Error(
          "Event not found"
        );
      }

      // event creator or a head coordinator
      if (!canManageEvent(req.user, event, { allowHod: false })) {
        res.status(403);
        throw new Error(
          "Unauthorized"
        );
      }

      // already closed
      if (
        !event.attendanceEnabled
      ) {
        res.status(400);
        throw new Error(
          "Attendance already closed"
        );
      }

      event.attendanceEnabled =
        false;

      event.attendanceEnd =
        new Date();

      await event.save();

      res.json({
        message:
          "Attendance closed successfully",
        event,
      });
    }
  );
// Soft delete (admin, HOD, head coordinator). Sub-events are hidden with
// the event; registrations, payments, attendance and certificates are kept.
export const deleteEvent = asyncHandler(async (req, res) => {
  if (!isValidId(req.params.id)) {
    res.status(404);
    throw new Error("Event not found");
  }
  const reason = typeof req.body?.reason === "string" ? req.body.reason.trim().slice(0, 500) : "";
  const now = new Date();
  const event = await Event.findOneAndUpdate(
    { _id: req.params.id, deletedAt: null },
    { $set: { deletedAt: now, deletedBy: req.user._id, deleteReason: reason } },
    { returnDocument: "after" }
  );
  if (!event) {
    const exists = await Event.exists({ _id: req.params.id });
    res.status(exists ? 409 : 404);
    throw new Error(exists ? "Event is already deleted" : "Event not found");
  }
  // close registration so nothing new comes in while it is deleted
  await Subevent.updateMany(
    { event: event._id, deletedAt: null },
    { $set: { deletedAt: now } }
  );
  await recordChange(event._id, {
    user: req.user,
    action: "deleted",
    changes: reason ? [{ scope: "event", field: "Reason", from: "", to: reason }] : [],
  });
  await audit(req, { action: "event.deleted", targetType: "event", targetId: event._id, targetLabel: event.name, details: { reason } });
  res.json({ message: "Event deleted (archived). Registrations and records are kept.", event });
});

// Restores a soft-deleted event and the sub-events deleted with it.
export const restoreEvent = asyncHandler(async (req, res) => {
  if (!isValidId(req.params.id)) {
    res.status(404);
    throw new Error("Event not found");
  }
  const existing = await Event.findById(req.params.id).select("deletedAt");
  if (!existing) {
    res.status(404);
    throw new Error("Event not found");
  }
  if (!existing.deletedAt) {
    res.status(409);
    throw new Error("Event is not deleted");
  }
  await Subevent.updateMany(
    { event: existing._id, deletedAt: existing.deletedAt },
    { $set: { deletedAt: null } }
  );
  const event = await Event.findByIdAndUpdate(
    existing._id,
    { $set: { deletedAt: null, deletedBy: null, deleteReason: "" } },
    { returnDocument: "after" }
  );
  await recordChange(event._id, { user: req.user, action: "restored" });
  await audit(req, { action: "event.restored", targetType: "event", targetId: event._id, targetLabel: event.name });
  res.json({ message: "Event restored", event });
});

const TEAM_ROLES = ["coordinator", "head_coordinator", "faculty"];
const TEAM_LIMIT = 10;

/**
 * Head coordinator / HOD: sets an event's co-coordinators. They manage the
 * event like its creator. Newly added people are emailed; the change is logged.
 */
export const setEventCoordinators = asyncHandler(async (req, res) => {
  if (!isValidId(req.params.id)) {
    res.status(404);
    throw new Error("Event not found");
  }
  const raw = req.body?.coordinatorIds;
  if (!Array.isArray(raw) || raw.some((id) => !isValidId(id))) {
    res.status(400);
    throw new Error("coordinatorIds must be a list of user ids");
  }
  const ids = [...new Set(raw.map(String))];
  if (ids.length > TEAM_LIMIT) {
    res.status(400);
    throw new Error(`An event can have at most ${TEAM_LIMIT} co-coordinators`);
  }

  const event = await Event.findById(req.params.id);
  if (!event) {
    res.status(404);
    throw new Error("Event not found");
  }
  assertNotDeleted(res, event);
  if (ids.includes(String(event.createdBy))) {
    res.status(400);
    throw new Error("The event's creator already manages it");
  }

  const users = await User.find({ _id: { $in: ids } }).select("name email role").lean();
  const invalid = ids.filter((id) => !users.some((u) => String(u._id) === id && TEAM_ROLES.includes(u.role)));
  if (invalid.length) {
    res.status(400);
    throw new Error("Only coordinators, head coordinators and faculty can be co-coordinators");
  }

  const previous = new Set(event.coCoordinators.map(String));
  const added = users.filter((u) => !previous.has(String(u._id)));
  const removed = [...previous].filter((id) => !ids.includes(id));

  event.coCoordinators = ids;
  await event.save();

  if (added.length || removed.length) {
    const removedUsers = await User.find({ _id: { $in: removed } }).select("name").lean();
    await recordChange(event._id, {
      user: req.user,
      action: "coordinators",
      changes: [
        ...added.map((u) => ({ scope: "event", field: "Co-coordinator added", from: "", to: u.name })),
        ...removedUsers.map((u) => ({ scope: "event", field: "Co-coordinator removed", from: u.name, to: "" })),
      ],
    });
    await audit(req, {
      action: "event.team_changed",
      targetType: "event",
      targetId: event._id,
      targetLabel: event.name,
      details: { added: added.map((u) => u.name), removed: removedUsers.map((u) => u.name) },
    });
  }
  for (const u of added) {
    if (!u.email) continue;
    notify({
      to: u.email,
      subject: `You are a co-coordinator of ${event.name} - CSE Events`,
      html: coCoordinatorAssignedTemplate({
        name: u.name,
        eventName: event.name,
        assignedBy: req.user.name,
        dashboardUrl: clientUrl("/dashboard/coordinator/my-events"),
      }),
    });
  }

  const populated = await Event.findById(event._id).populate("coCoordinators", "name email registerNumber role").lean();
  res.json({ message: "Event team updated", coCoordinators: populated.coCoordinators });
});

  export const exportParticipants =
  async (req, res) => {
    try {
      const {
        subeventId,
      } = req.params;

      const {
        type = "all",
      } = req.query;

      try {
        await loadManagedSubevent(req, res, subeventId, {
          allowAdmin: true,
        });
      } catch (err) {
        return res.status(res.statusCode || 403).json({
          message: err.message,
        });
      }

      const registrations =
        await Registration.find({
          subevent:
            subeventId,
        }).populate(
          "participant",
          "name email registerNumber department year"
        );
        const subevent =
        await Subevent.findById(subeventId);
      
      const totalSessions =
        subevent?.totalSessions || 1;
      
      const minimumPercentage =
        subevent?.certificateSettings
          ?.minimumPercentage || 80;
      let filtered =
        registrations;

      // Attended only
      if (
        type ===
        "attended"
      ) {
        filtered =
          registrations.filter(
            (r) =>
              r.status ===
              "attended"
          );
      }

      // Winners only
      if (
        type ===
        "winners"
      ) {
        const subevent =
          await Subevent.findById(
            subeventId
          );

        filtered =
          registrations.filter(
            (r) =>
              r._id.toString() ===
                subevent
                  ?.winnerRegistration
                  ?.toString() ||
              r._id.toString() ===
                subevent
                  ?.runnerRegistration
                  ?.toString()
          );
      }
      const participants = await Promise.all(
        filtered.map(async (r) => {
      
          const attendanceRecords =
            await Attendance.find({
              registration: r._id,
            });
      
          const row = r.isGuest
            ? {
                Name: r.guest?.name || "",
                Email: r.guest?.email || "",
                RegisterNumber: "",
                Department: "",
                Year: "",
                Type: "Guest",
                College: r.guest?.collegeName || "",
                Phone: r.guest?.phone || "",
              }
            : {
            Name:
              r.participant?.name || "",
      
            Email:
              r.participant?.email || "",
      
            RegisterNumber:
              r.participant?.registerNumber || "",
      
            Department:
              r.participant?.department || "",
      
            Year:
              r.participant?.year === "other"
                ? "PG / M.Sc / Research scholar"
                : r.participant?.year || "",

            Type: "Student",
            College: "",
            Phone: "",
          };
      
          let attendedCount = 0;
      
          for (
            let session = 1;
            session <= totalSessions;
            session++
          ) {
            const attended =
              attendanceRecords.some(
                (a) =>
                  a.sessionNumber === session
              );
      
            row[`S${session}`] =
              attended ? "✓" : "✗";
      
            if (attended)
              attendedCount++;
          }
      
          const percentage =
            Math.round(
              (attendedCount /
                totalSessions) *
                100
            );
      
          row["Attendance %"] =
            `${percentage}%`;
      
          // Same rules as certificate downloads (attendance + workshop test)
          const eligibility =
            evaluateCertificateEligibility({
              registration: r,
              subevent,
              attendanceCount: attendanceRecords.length,
            });

          if (eligibility.test.required) {
            row["Test Marks"] =
              eligibility.test.marks ?? "Pending";
          }

          row["Certificate Eligible"] =
            eligibility.eligible ? "Yes" : "No";
      
          return row;
        })
      );

      const parser =
        new Parser();

      const csv =
        parser.parse(
          participants
        );

      res.header(
        "Content-Type",
        "text/csv"
      );

      res.attachment(
        `${type}-participants.csv`
      );

      return res.send(csv);

    } catch (error) {
      res.status(500).json({
        message:
          error.message,
      });
    }
  };
/* ------------------------------------------------------------------ */
/* Results (public)                                                    */
/* ------------------------------------------------------------------ */

/** Adds `results: { winner, runner }` to approved sub-events with winners. */
const attachResults = async (subevents) => {
  const ids = subevents.flatMap((s) => [s.winnerRegistration, s.runnerRegistration]).filter(Boolean);
  if (!ids.length) return subevents;
  const regs = await Registration.find({ _id: { $in: ids } })
    .select("participant guest isGuest team")
    .populate("participant", "name collegeName")
    .lean();
  const byId = new Map(regs.map((r) => [String(r._id), r]));
  const show = (id) => {
    const r = id && byId.get(String(id));
    if (!r) return null;
    return {
      name: r.isGuest ? r.guest?.name || "Guest" : r.participant?.name || "Participant",
      college: r.isGuest ? r.guest?.collegeName || "" : r.participant?.collegeName || "",
      team: r.team?.name || "",
    };
  };
  return subevents.map((s) => {
    const winner = show(s.winnerRegistration);
    const runner = show(s.runnerRegistration);
    return winner || runner ? { ...s, results: { winner, runner } } : s;
  });
};
export { attachResults };

/* ------------------------------------------------------------------ */
/* Faculty advisor sign-off                                            */
/* ------------------------------------------------------------------ */

/** Faculty members who can be chosen as advisors. */
export const listFacultyAdvisors = asyncHandler(async (req, res) => {
  const faculty = await User.find({ role: "faculty" }).select("name email department").sort({ name: 1 }).lean();
  res.json({ faculty });
});

/** Faculty: proposals that name me as advisor (waiting first, then history). */
export const listAdvisorQueue = asyncHandler(async (req, res) => {
  const events = await Event.find({ facultyAdvisor: req.user._id, deletedAt: null })
    .populate("createdBy", "name email registerNumber role phone")
    .populate("advisorReview.by", "name")
    .sort({ updatedAt: -1 })
    .limit(200)
    .lean();
  const subs = await Subevent.find({ event: { $in: events.map((e) => e._id) }, deletedAt: null })
    .populate("venue", "name")
    .sort({ startAt: 1 })
    .lean();
  const withSubs = events.map((e) => ({ ...e, subevents: subs.filter((s) => String(s.event) === String(e._id)) }));
  res.json({
    pending: withSubs.filter((e) => e.advisorReview?.status === "pending" && e.status === "pending_review"),
    reviewed: withSubs.filter((e) => !(e.advisorReview?.status === "pending" && e.status === "pending_review")),
  });
});

/** Faculty advisor: endorse (sends to the HOD) or ask for changes. */
export const reviewAsAdvisor = asyncHandler(async (req, res) => {
  if (!isValidId(req.params.id)) {
    res.status(404);
    throw new Error("Event not found");
  }
  const { decision } = req.body || {};
  const remarks = typeof req.body?.remarks === "string" ? req.body.remarks.trim() : "";
  if (!["endorse", "request_changes"].includes(decision)) {
    res.status(400);
    throw new Error("Choose endorse or request_changes");
  }
  if (decision === "request_changes" && !remarks) {
    res.status(400);
    throw new Error("Tell the coordinator what to change");
  }
  if (remarks.length > 1000) {
    res.status(400);
    throw new Error("Remarks must be at most 1000 characters");
  }
  const endorsed = decision === "endorse";
  const now = new Date();
  const event = await Event.findOneAndUpdate(
    {
      _id: req.params.id,
      facultyAdvisor: req.user._id,
      deletedAt: null,
      status: "pending_review",
      "advisorReview.status": "pending",
    },
    {
      $set: {
        advisorReview: { status: endorsed ? "endorsed" : "changes_requested", remarks, by: req.user._id, at: now },
        ...(endorsed ? {} : { status: "revision_requested", hodFeedback: `Faculty advisor: ${remarks}` }),
      },
      ...(endorsed ? {} : { $inc: { revisionCount: 1 } }),
    },
    { returnDocument: "after" }
  );
  if (!event) {
    const exists = await Event.findOne({ _id: req.params.id, facultyAdvisor: req.user._id }).select("_id");
    res.status(exists ? 409 : 404);
    throw new Error(exists ? "This proposal is not waiting for your sign-off" : "Event not found");
  }
  await recordChange(event._id, {
    user: req.user,
    action: endorsed ? "advisor endorsed" : "advisor requested changes",
    changes: remarks ? [{ scope: "event", field: "Advisor remarks", from: "", to: remarks }] : [],
  });
  await audit(req, {
    action: "event.advisor_review",
    targetType: "event",
    targetId: event._id,
    targetLabel: event.name,
    details: { decision, remarks },
  });
  const owner = await User.findById(event.createdBy).select("name email").lean();
  if (owner?.email) {
    notify({
      to: owner.email,
      subject: `${endorsed ? "Endorsed" : "Changes requested"}: ${event.name} - CSE Events`,
      html: advisorDecisionTemplate({
        name: owner.name,
        eventName: event.name,
        advisorName: req.user.name,
        endorsed,
        remarks,
        url: clientUrl("/dashboard/coordinator/my-events"),
      }),
    });
  }
  res.json({ message: endorsed ? "Endorsed — the proposal is now with the HOD" : "Sent back to the coordinator", event });
});

/* ------------------------------------------------------------------ */
/* Clone an event                                                       */
/* ------------------------------------------------------------------ */

/**
 * Copies an event and its sessions as a new proposal on a new date. Session
 * times move by the same number of days. Registrations, winners, reports,
 * budgets and change logs are not copied. Venue clashes are dropped (the
 * coordinator picks a new venue) rather than blocking the copy.
 */
export const cloneEvent = asyncHandler(async (req, res) => {
  if (!isValidId(req.params.id)) {
    res.status(404);
    throw new Error("Event not found");
  }
  const source = await Event.findById(req.params.id).lean();
  if (!source) {
    res.status(404);
    throw new Error("Event not found");
  }
  if (!canManageEvent(req.user, source)) {
    res.status(403);
    throw new Error("You can only copy events you manage");
  }
  const date = new Date(req.body?.date);
  if (Number.isNaN(+date)) {
    res.status(400);
    throw new Error("Choose a date for the new event");
  }
  if (date < new Date(Date.now() - 86400000)) {
    res.status(400);
    throw new Error("The new date cannot be in the past");
  }
  const name = String(req.body?.name || `${source.name} (copy)`).trim().slice(0, 150);
  const shift = date.getTime() - new Date(source.date).getTime();
  const sessions = await Subevent.find({ event: source._id, deletedAt: null, status: { $nin: ["rejected", "cancelled"] } }).lean();

  // the copy runs on the same pattern of days, moved by the same amount;
  // an older event without a day list gets one from its (moved) sessions
  let eventDays = (source.eventDays || []).map((d) => new Date(new Date(d).getTime() + shift));
  if (!eventDays.length) {
    const keys = new Set();
    for (const x of sessions) {
      keys.add(istDayKey(new Date(x.startAt).getTime() + shift));
      keys.add(istDayKey(new Date(x.endAt).getTime() + shift));
    }
    if (!keys.size) keys.add(eventDayKey(date));
    eventDays = [...keys].sort().map((k) => new Date(`${k}T00:00:00.000Z`));
  }
  eventDays.sort((a, b) => a - b);

  const event = await Event.create({
    name,
    description: source.description,
    posterUrl: source.posterUrl,
    date: eventDays[0],
    numberOfDays: eventDays.length,
    eventDays,
    time: source.time,
    venue: source.venue,
    budgetEstimate: source.budgetEstimate,
    numberOfSubevents: sessions.length,
    miscNotesForHod: source.miscNotesForHod,
    audience: source.audience,
    createdBy: req.user._id,
    facultyAdvisor: req.user.role === "faculty" ? null : source.facultyAdvisor || null,
    advisorReview: { status: req.user.role !== "faculty" && source.facultyAdvisor ? "pending" : "none" },
    certificateTemplate: source.certificateTemplate || null,
    clonedFrom: source._id,
    status: "pending_review",
  });

  let venuesDropped = 0;
  for (const s of sessions) {
    const startAt = new Date(new Date(s.startAt).getTime() + shift);
    const endAt = new Date(new Date(s.endAt).getTime() + shift);
    let venue = s.venue || null;
    if (venue && (await findVenueConflicts({ venue, start: startAt, end: endAt })).length) {
      venue = null;
      venuesDropped += 1;
    }
    await Subevent.create({
      event: event._id,
      type: s.type,
      name: s.name,
      description: s.description,
      posterUrl: s.posterUrl,
      venue,
      startAt,
      endAt,
      eligibility: s.eligibility,
      maxParticipants: s.maxParticipants,
      entryFee: s.entryFee,
      totalSessions: s.totalSessions,
      certificateSettings: s.certificateSettings,
      team: s.team,
      eventManager: s.eventManager,
      managerPhone: s.managerPhone,
      prizePool: s.prizePool,
      isInitialProposal: true,
      createdBy: req.user._id,
      status: "pending_review",
    });
  }
  if (event.facultyAdvisor) await notifyAdvisor(event, req.user);
  await audit(req, {
    action: "event.cloned",
    targetType: "event",
    targetId: event._id,
    targetLabel: event.name,
    details: { from: source.name, sourceId: source._id },
  });
  res.status(201).json({
    message: venuesDropped
      ? `Copied as a new proposal. ${venuesDropped} venue${venuesDropped === 1 ? " was" : "s were"} already booked — pick new ones before the HOD reviews it.`
      : "Copied as a new proposal",
    event,
    venuesDropped,
  });
});

/* ------------------------------------------------------------------ */
/* Post-event report                                                    */
/* ------------------------------------------------------------------ */

const REPORT_TEXT = { summary: 4000, highlights: 2000, outcomes: 2000, challenges: 2000 };
const MAX_REPORT_PHOTOS = 8;

/** Event team, HOD, head coordinators: read an event's report. */
export const getEventReport = asyncHandler(async (req, res) => {
  if (!isValidId(req.params.id)) {
    res.status(404);
    throw new Error("Event not found");
  }
  const event = await Event.findById(req.params.id)
    .select("name date status createdBy coCoordinators report deletedAt")
    .populate("report.submittedBy", "name role")
    .lean();
  if (!event) {
    res.status(404);
    throw new Error("Event not found");
  }
  if (!canManageEvent(req.user, event)) {
    res.status(403);
    throw new Error("Not authorized");
  }
  const subevents = await Subevent.find({ event: event._id, deletedAt: null, status: "approved" })
    .select("name type winnerRegistration runnerRegistration")
    .lean();
  res.json({ event, results: (await attachResults(subevents)).filter((s) => s.results) });
});

/**
 * Event team: file or update the post-event report (multipart: text fields,
 * up to 8 photos as "photos", keepPhotos = JSON list of URLs to keep).
 * Only approved events whose date has passed.
 */
export const saveEventReport = asyncHandler(async (req, res) => {
  if (!isValidId(req.params.id)) {
    res.status(404);
    throw new Error("Event not found");
  }
  const event = await Event.findById(req.params.id);
  if (!event) {
    res.status(404);
    throw new Error("Event not found");
  }
  if (!canManageEvent(req.user, event)) {
    res.status(403);
    throw new Error("Only the event team can file its report");
  }
  assertNotDeleted(res, event);
  if (event.status !== "approved") {
    res.status(400);
    throw new Error("Reports can be filed for approved events only");
  }
  const lastSession = await Subevent.findOne({ event: event._id, deletedAt: null, status: "approved" }).sort({ endAt: -1 }).select("endAt").lean();
  const ended = lastSession?.endAt || event.date;
  if (new Date(ended) > new Date()) {
    res.status(400);
    throw new Error("You can file the report once the event is over");
  }

  const text = {};
  for (const [k, max] of Object.entries(REPORT_TEXT)) {
    const v = typeof req.body?.[k] === "string" ? req.body[k].trim() : "";
    if (v.length > max) {
      res.status(400);
      throw new Error(`${k[0].toUpperCase()}${k.slice(1)} must be at most ${max} characters`);
    }
    text[k] = v;
  }
  if (text.summary.length < 20) {
    res.status(400);
    throw new Error("Write a short summary of the event (at least 20 characters)");
  }

  let keep = [];
  try {
    keep = JSON.parse(req.body?.keepPhotos || "[]");
  } catch {
    keep = [];
  }
  const existing = event.report?.photos || [];
  const kept = existing.filter((p) => Array.isArray(keep) && keep.includes(p.url));
  const files = (req.files || []).filter((f) => f.fieldname === "photos");
  if (kept.length + files.length > MAX_REPORT_PHOTOS) {
    res.status(400);
    throw new Error(`At most ${MAX_REPORT_PHOTOS} photos`);
  }
  const added = [];
  for (const f of files) {
    const uploaded = await uploadToCloudinaryIfConfigured(f.path, "cse-events/reports");
    added.push({ url: uploaded.url || `/uploads/${f.filename}`, caption: "" });
  }

  const now = new Date();
  const first = !event.report?.submittedAt;
  event.report = {
    ...text,
    photos: [...kept, ...added],
    submittedAt: event.report?.submittedAt || now,
    submittedBy: event.report?.submittedBy || req.user._id,
    updatedAt: now,
  };
  await event.save();
  await recordChange(event._id, { user: req.user, action: first ? "report filed" : "report updated" });
  res.json({ message: first ? "Report filed — the event is marked completed" : "Report updated", report: event.report });
});
