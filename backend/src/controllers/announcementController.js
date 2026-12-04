import asyncHandler
from "express-async-handler";

import {
  Announcement,
  ANNOUNCEMENT_AUDIENCES,
} from "../models/Announcement.js";
import {
  Registration,
} from "../models/Registration.js";
import { Event } from "../models/Event.js";
import { Subevent } from "../models/Subevent.js";
import { COORDINATOR_ROLES } from "../middleware/authMiddleware.js";
import {
  ACTIVE_REGISTRATION_STATUSES,
  canManageEvent,
  canManageSubevent,
  getManagedScope,
  isValidId,
} from "../utils/eventAccess.js";
import { sendEmail } from "../utils/email.js";
import { guestAnnouncementTemplate } from "../templates/emailTemplates.js";

/*
 * VISIBILITY MATRIX (enforced here, never in the client)
 *
 *                      event(A)                     general(B) fac+coord(C) faculty(D)
 *  hod / admin         all                          yes        yes          yes
 *  faculty             events they manage           yes        yes          yes
 *  coordinator         managed or registered        yes        yes          no
 *  participant         active registration only     yes        no           no
 *  guest (token)       active registration only     no         no           no
 *
 * "event" announcements are for a whole event (subevent unset) or for one
 * subevent. Legacy records without `audience` are read via their `type`.
 */

const EVENT_AUDIENCE = {
  $or: [
    { audience: "event" },
    { audience: { $exists: false }, type: "event" },
  ],
};

const GENERAL_AUDIENCE = {
  $or: [
    { audience: "general" },
    { audience: { $exists: false }, type: "general" },
  ],
};

/** Mongo filter of announcements a logged-in user may see. */
export const buildVisibilityFilter = async (user) => {
  if (["hod", "admin"].includes(user.role)) return {};

  const isCoordinator = COORDINATOR_ROLES.includes(user.role);

  // Active registrations (participants and student coordinators)
  const regs = await Registration.find({
    participant: user._id,
    status: { $in: ACTIVE_REGISTRATION_STATUSES },
  })
    .select("subevent")
    .lean();
  const subeventIds = regs.map((r) => r.subevent);
  const regSubevents = await Subevent.find({ _id: { $in: subeventIds } })
    .select("event")
    .lean();
  const eventIds = regSubevents.map((s) => s.event);

  // Events/subevents the user manages
  if (isCoordinator) {
    const scope = await getManagedScope(user._id);
    subeventIds.push(...scope.subeventIds);
    eventIds.push(...scope.relatedEventIds);
  }

  const or = [
    GENERAL_AUDIENCE,
    {
      $and: [
        EVENT_AUDIENCE,
        {
          $or: [
            { subevent: { $in: subeventIds } },
            // whole-event announcement (no subevent)
            { subevent: null, event: { $in: eventIds } },
          ],
        },
      ],
    },
  ];

  if (isCoordinator) or.push({ audience: "faculty_coordinators" });
  if (user.role === "faculty") or.push({ audience: "faculty_only" });

  return { $or: or };
};

/** Event announcements a guest registration may see (token-authenticated). */
export const findGuestAnnouncements = (subevent) =>
  Announcement.find({
    $and: [
      EVENT_AUDIENCE,
      {
        $or: [
          { subevent: subevent._id },
          { subevent: null, event: subevent.event?._id ?? subevent.event },
        ],
      },
    ],
  })
    .populate("createdBy", "name role")
    .populate("event", "name")
    .populate("subevent", "name")
    .sort({ createdAt: -1 })
    .lean()
    .then((list) => list.map(normalize));

const normalize = (a) => ({
  ...a,
  audience: a.audience || (a.type === "event" ? "event" : "general"),
});

const populateAnnouncement = (query) =>
  query
    .populate("createdBy", "name email role")
    .populate("event", "name")
    .populate("subevent", "name");

/** Emails an event announcement to the active guest registrants in scope. */
const notifyGuests = async ({ announcement, event, subevent, senderName }) => {
  const subeventIds = subevent
    ? [subevent._id]
    : (await Subevent.find({ event: event._id }).select("_id").lean()).map((s) => s._id);

  const guests = await Registration.find({
    isGuest: true,
    guestPurgedAt: null,
    subevent: { $in: subeventIds },
    status: { $in: ACTIVE_REGISTRATION_STATUSES },
    "guest.email": { $type: "string" },
  })
    .select("guest.email")
    .lean();

  const emails = [...new Set(guests.map((g) => g.guest.email))];
  const html = guestAnnouncementTemplate({
    title: announcement.title,
    message: announcement.message,
    scopeName: subevent ? `${subevent.name} (${event.name})` : event.name,
    senderName,
  });

  // BCC in batches so guests never see each other's addresses
  for (let i = 0; i < emails.length; i += 50) {
    await sendEmail({
      bcc: emails.slice(i, i + 50),
      subject: `📢 ${announcement.title}`,
      html,
    });
  }
  return emails.length;
};

export const createAnnouncement =
  asyncHandler(
    async (
      req,
      res
    ) => {
      const {
        title,
        message,
        eventId,
        subeventId,
      } = req.body || {};
      let { audience } = req.body || {};

      const isHod = req.user.role === "hod";
      const isCoordinator = COORDINATOR_ROLES.includes(req.user.role);

      if (!isHod && !isCoordinator) {
        res.status(403);
        throw new Error("Not authorized to post announcements");
      }

      if (typeof title !== "string" || !title.trim() || title.trim().length > 150) {
        res.status(400);
        throw new Error("Title is required (max 150 characters)");
      }
      if (typeof message !== "string" || !message.trim() || message.trim().length > 5000) {
        res.status(400);
        throw new Error("Message is required (max 5000 characters)");
      }

      // Backward compatibility with clients that do not send `audience`
      if (!audience) {
        audience = isHod && !eventId && !subeventId ? "general" : "event";
      }

      if (!ANNOUNCEMENT_AUDIENCES.includes(audience)) {
        res.status(400);
        throw new Error("Invalid announcement audience");
      }

      // Coordinators and faculty may only post event announcements
      if (!isHod && audience !== "event") {
        res.status(403);
        throw new Error("Only the HOD can post this type of announcement");
      }

      let event = null;
      let subevent = null;

      if (audience === "event") {
        if (subeventId) {
          if (!isValidId(subeventId)) {
            res.status(400);
            throw new Error("Invalid subevent");
          }
          subevent = await Subevent.findById(subeventId);
          if (!subevent) {
            res.status(404);
            throw new Error("Subevent not found");
          }
          event = await Event.findById(subevent.event);
          if (!canManageSubevent(req.user, subevent, event)) {
            res.status(403);
            throw new Error("You can only announce for events you manage");
          }
        } else if (eventId) {
          if (!isValidId(eventId)) {
            res.status(400);
            throw new Error("Invalid event");
          }
          event = await Event.findById(eventId);
          if (!event) {
            res.status(404);
            throw new Error("Event not found");
          }
          if (!canManageEvent(req.user, event)) {
            res.status(403);
            throw new Error("Only the event's creator or the HOD can announce to the whole event");
          }
        } else {
          res.status(400);
          throw new Error("Select an event or subevent for this announcement");
        }

        if (!event) {
          res.status(404);
          throw new Error("Event not found");
        }
      }

      const created = await Announcement.create({
        title: title.trim(),
        message: message.trim(),
        audience,
        type:
          audience === "event"
            ? "event"
            : audience === "general"
              ? "general"
              : undefined,
        event: event?._id,
        subevent: subevent?._id,
        createdBy: req.user._id,
      });

      let guestsNotified = 0;
      if (audience === "event") {
        try {
          guestsNotified = await notifyGuests({
            announcement: created,
            event,
            subevent,
            senderName: req.user.name,
          });
        } catch (err) {
          console.log("Guest announcement emails failed:", err.message);
        }
      }

      const announcement = await populateAnnouncement(
        Announcement.findById(created._id)
      ).lean();

      return res
        .status(201)
        .json({ ...normalize(announcement), guestsNotified });
    }
  );

export const getAnnouncements =
  asyncHandler(
    async (
      req,
      res
    ) => {
      const filter = await buildVisibilityFilter(req.user);

      const announcements = await populateAnnouncement(
        Announcement.find(filter)
      )
        .sort({ createdAt: -1 })
        .lean();

      res.json(announcements.map(normalize));
    }
  );

export const getAnnouncementById =
  asyncHandler(async (req, res) => {
    // Unknown and not-visible announcements both return 404
    if (!isValidId(req.params.id)) {
      res.status(404);
      throw new Error("Announcement not found");
    }

    const filter = await buildVisibilityFilter(req.user);
    const announcement = await populateAnnouncement(
      Announcement.findOne({ $and: [{ _id: req.params.id }, filter] })
    ).lean();

    if (!announcement) {
      res.status(404);
      throw new Error("Announcement not found");
    }

    res.json(normalize(announcement));
  });

export const deleteAnnouncement =
  asyncHandler(
    async (
      req,
      res
    ) => {
      if (!isValidId(req.params.id)) {
        res.status(404);
        throw new Error("Announcement not found");
      }

      const announcement =
        await Announcement.findById(
          req.params.id
        );

      if (
        !announcement
      ) {
        res.status(404);
        throw new Error(
          "Announcement not found"
        );
      }

      // creator, HOD or admin
      if (
        announcement.createdBy.toString() !==
          req.user._id.toString() &&
        req.user.role !==
          "hod" &&
        req.user.role !==
          "admin"
      ) {
        res.status(403);
        throw new Error(
          "Not authorized"
        );
      }

      await announcement.deleteOne();

      res.json({
        message:
          "Announcement deleted",
      });
    }
  );
