import asyncHandler
from "express-async-handler";

import {
  Announcement,
  ANNOUNCEMENT_AUDIENCES,
  GROUP_ROLES,
  TARGET_GROUPS,
} from "../models/Announcement.js";
import { User } from "../models/User.js";
import { uploadToCloudinaryIfConfigured } from "../utils/upload.js";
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
import { pushToUsers } from "../utils/webPush.js";

/** Users who should get a browser notification for an announcement (null = everyone). */
const pushRecipients = async (announcement, recipients) => {
  switch (announcement.audience) {
    case "roles":
      return recipients || [];
    case "general":
      return null;
    case "faculty_coordinators":
      return (await User.find({ role: { $in: [...COORDINATOR_ROLES, "hod", "admin"] } }).select("_id").lean()).map((u) => u._id);
    case "faculty_only":
      return (await User.find({ role: { $in: ["faculty", "hod", "admin"] } }).select("_id").lean()).map((u) => u._id);
    case "event": {
      const subIds = announcement.subevent
        ? [announcement.subevent]
        : await Subevent.distinct("_id", { event: announcement.event });
      return Registration.distinct("participant", {
        subevent: { $in: subIds },
        status: { $in: ACTIVE_REGISTRATION_STATUSES },
        participant: { $ne: null },
      });
    }
    default:
      return [];
  }
};
import {
  departmentAnnouncementTemplate,
  guestAnnouncementTemplate,
} from "../templates/emailTemplates.js";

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
 *  head coordinators see every event announcement (they oversee all events).
 *  audience "roles": only the recipients resolved when it was sent.
 *  Senders always see what they sent.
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

  if (user.role === "head_coordinator") or.push(EVENT_AUDIENCE);
  if (isCoordinator) or.push({ audience: "faculty_coordinators" });
  if (user.role === "faculty") or.push({ audience: "faculty_only" });
  or.push({ audience: "roles", recipients: user._id });

  return {
    $or: [
      // not-yet-published announcements stay hidden from recipients
      { $and: [{ $or: or }, { state: { $ne: "scheduled" } }] },
      // senders always see what they sent (including scheduled ones)
      { createdBy: user._id },
    ],
  };
};

/**
 * The user's inbox: announcements addressed to them (not ones they sent).
 * For HOD/admin that is department-wide announcements and groups that
 * included them; event announcements stay in the full list.
 */
const buildInboxFilter = async (user) => {
  const visible = ["hod", "admin"].includes(user.role)
    ? {
        $or: [
          GENERAL_AUDIENCE,
          { audience: { $in: ["faculty_coordinators", "faculty_only"] } },
          { audience: "roles", recipients: user._id },
        ],
      }
    : await buildVisibilityFilter(user);
  return { $and: [visible, { createdBy: { $ne: user._id } }, { state: { $ne: "scheduled" } }] };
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
    .then((list) => list.map((a) => normalize(a)));

const normalize = (a, user) => {
  const { readBy, recipients, ...rest } = a;
  const out = {
    ...rest,
    audience: a.audience || (a.type === "event" ? "event" : "general"),
    readCount: readBy?.length || 0,
  };
  if (user) out.isRead = (readBy || []).some((id) => String(id) === String(user._id));
  return out;
};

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

const GROUP_LABELS = {
  participant: "Participants",
  coordinator: "Coordinators",
  head_coordinator: "Head Coordinators",
  hod: "HOD",
};

// groups each sender may target with audience "roles"
const ALLOWED_GROUPS = {
  hod: TARGET_GROUPS,
  admin: TARGET_GROUPS,
  head_coordinator: ["participant", "coordinator", "head_coordinator"],
};

/** targetRoles may arrive as an array, a JSON string (multipart) or "a,b". */
const parseGroups = (value) => {
  if (Array.isArray(value)) return value;
  if (typeof value !== "string" || !value.trim()) return [];
  try {
    const parsed = JSON.parse(value);
    if (Array.isArray(parsed)) return parsed;
  } catch {
    /* comma separated */
  }
  return value.split(",").map((v) => v.trim()).filter(Boolean);
};

const truthy = (v) => v === true || v === "true" || v === "1" || v === 1;

/** Emails a department announcement (BCC, batches of 50) in the background. */
const emailAnnouncement = ({ announcement, userFilter, sender, audienceLabel }) => {
  Promise.resolve()
    .then(async () => {
      // $and so the sender exclusion can never replace the recipient filter
      const users = await User.find({
        $and: [userFilter, { _id: { $ne: sender._id } }, { email: { $type: "string" } }],
      })
        .select("email")
        .lean();
      const emails = [...new Set(users.map((u) => u.email))];
      const html = departmentAnnouncementTemplate({
        title: announcement.title,
        message: announcement.message,
        senderName: sender.name,
        senderRole: sender.role === "hod" ? "HOD" : sender.role === "head_coordinator" ? "Head Coordinator" : "",
        audienceLabel,
        url: `${(process.env.CLIENT_URL || "http://localhost:5173").replace(/\/+$/, "")}/login`,
      });
      for (let i = 0; i < emails.length; i += 50) {
        await sendEmail({ bcc: emails.slice(i, i + 50), subject: `📢 ${announcement.title}`, html });
      }
      await Announcement.updateOne({ _id: announcement._id }, { $set: { emailedCount: emails.length } });
    })
    .catch((err) => console.log("Announcement emails failed:", err.message));
};

/**
 * Delivers a published announcement: resolves "roles" recipients from users'
 * actual roles right now (never from the client), emails guests of event
 * announcements, and emails recipients when requested. Used on create and
 * by the scheduler.
 */
export const deliverAnnouncement = async (announcement, sender) => {
  let recipientCount = 0;
  let userFilter = null;
  const set = {};
  if (announcement.audience === "roles") {
    const roles = [...new Set((announcement.targetRoles || []).flatMap((g) => GROUP_ROLES[g] || []))];
    userFilter = { role: { $in: roles } };
    set.recipients = (await User.find(userFilter).select("_id").lean()).map((u) => u._id);
    recipientCount = set.recipients.length;
  } else if (announcement.audience === "general") {
    userFilter = {};
    recipientCount = await User.countDocuments({});
  }
  set.recipientCount = recipientCount;
  await Announcement.updateOne({ _id: announcement._id }, { $set: set });

  let guestsNotified = 0;
  if (announcement.audience === "event") {
    try {
      const event = await Event.findById(announcement.event);
      const subevent = announcement.subevent ? await Subevent.findById(announcement.subevent) : null;
      if (event) {
        guestsNotified = await notifyGuests({ announcement, event, subevent, senderName: sender.name });
      }
    } catch (err) {
      console.log("Guest announcement emails failed:", err.message);
    }
  }

  // browser notifications (when configured); never blocks the response
  pushRecipients(announcement, set.recipients)
    .then((ids) => {
      const targets = ids === null ? null : ids.filter((id) => String(id) !== String(sender?._id));
      return pushToUsers(targets, {
        title: String(announcement.title || "Announcement").slice(0, 120),
        body: String(announcement.message || "").slice(0, 180),
        url: "/",
        tag: `announcement-${announcement._id}`,
      });
    })
    .catch(() => {});

  if (announcement.emailRequested && userFilter) {
    emailAnnouncement({
      announcement,
      userFilter: announcement.audience === "roles" ? { _id: { $in: set.recipients } } : userFilter,
      sender,
      audienceLabel:
        announcement.audience === "general"
          ? "Everyone"
          : (announcement.targetRoles || []).map((g) => GROUP_LABELS[g]).join(", "),
    });
  }
  return { guestsNotified, recipientCount };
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

      const role = req.user.role;
      const isHod = role === "hod";
      const isHeadCoordinator = role === "head_coordinator";
      const isCoordinator = COORDINATOR_ROLES.includes(role);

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

      // Who may post what:
      //   HOD                 everything
      //   head coordinator    event, everyone (general) and user groups
      //                       (participants, coordinators, head coordinators)
      //   coordinator/faculty event announcements only
      const allowed = isHod
        ? ANNOUNCEMENT_AUDIENCES
        : isHeadCoordinator
          ? ["event", "general", "roles"]
          : ["event"];
      if (!allowed.includes(audience)) {
        res.status(403);
        throw new Error(
          isHeadCoordinator
            ? "Head coordinators cannot post this type of announcement"
            : "Only the HOD can post this type of announcement"
        );
      }

      let targetRoles;
      if (audience === "roles") {
        targetRoles = [...new Set(parseGroups(req.body.targetRoles))];
        if (targetRoles.length === 0) {
          res.status(400);
          throw new Error("Choose at least one group to send the announcement to");
        }
        if (targetRoles.some((g) => !TARGET_GROUPS.includes(g))) {
          res.status(400);
          throw new Error("Invalid target group");
        }
        const mayTarget = ALLOWED_GROUPS[role] || [];
        const blocked = targetRoles.filter((g) => !mayTarget.includes(g));
        if (blocked.length) {
          res.status(403);
          throw new Error(`You cannot send announcements to: ${blocked.map((g) => GROUP_LABELS[g]).join(", ")}`);
        }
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

      // optional: publish later (recipients are resolved at that moment)
      let scheduledFor = null;
      if (req.body.scheduledFor) {
        scheduledFor = new Date(req.body.scheduledFor);
        const ahead = scheduledFor - Date.now();
        if (Number.isNaN(+scheduledFor)) {
          res.status(400);
          throw new Error("Invalid schedule time");
        }
        if (ahead < 60 * 1000) scheduledFor = null; // "now"
        else if (ahead > 60 * 86400000) {
          res.status(400);
          throw new Error("Announcements can be scheduled at most 60 days ahead");
        }
      }

      let attachment;
      if (req.file?.path) {
        let url = `/uploads/${req.file.filename}`;
        if (req.file.mimetype?.startsWith("image/")) {
          const uploaded = await uploadToCloudinaryIfConfigured(req.file.path, "cse-events/announcements");
          url = uploaded.url || url;
        }
        attachment = {
          url,
          name: String(req.file.originalname || "attachment").slice(0, 200),
          mimeType: req.file.mimetype,
        };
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
        targetRoles,
        attachment,
        emailRequested: truthy(req.body.sendEmail) && ["roles", "general"].includes(audience),
        state: scheduledFor ? "scheduled" : "published",
        scheduledFor,
        publishedAt: scheduledFor ? null : new Date(),
        createdBy: req.user._id,
      });

      const { guestsNotified } = scheduledFor
        ? { guestsNotified: 0 }
        : await deliverAnnouncement(created, req.user);

      const announcement = await populateAnnouncement(
        Announcement.findById(created._id)
      ).lean();

      return res
        .status(201)
        .json({ ...normalize(announcement, req.user), guestsNotified });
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
        .sort({ publishedAt: -1, createdAt: -1 })
        .lean();

      res.json(announcements.map((a) => normalize(a, req.user)));
    }
  );

/** Inbox: announcements addressed to the user, with unread state. */
export const getMyAnnouncements = asyncHandler(async (req, res) => {
  const filter = await buildInboxFilter(req.user);
  const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 100, 1), 200);
  const [announcements, unread] = await Promise.all([
    populateAnnouncement(Announcement.find(filter)).sort({ publishedAt: -1, createdAt: -1 }).limit(limit).lean(),
    Announcement.countDocuments({ $and: [filter, { readBy: { $ne: req.user._id } }] }),
  ]);
  res.json({ announcements: announcements.map((a) => normalize(a, req.user)), unread });
});

/** Sent history: what the user posted, with reach and read counts. */
export const getSentAnnouncements = asyncHandler(async (req, res) => {
  const announcements = await populateAnnouncement(Announcement.find({ createdBy: req.user._id }))
    .sort({ scheduledFor: -1, createdAt: -1 })
    .limit(200)
    .lean();
  res.json({ announcements: announcements.map((a) => normalize(a, req.user)) });
});

/** Marks one announcement read (only if the user can see it). */
export const markAnnouncementRead = asyncHandler(async (req, res) => {
  if (!isValidId(req.params.id)) {
    res.status(404);
    throw new Error("Announcement not found");
  }
  const filter = await buildVisibilityFilter(req.user);
  const r = await Announcement.updateOne(
    { $and: [{ _id: req.params.id }, filter] },
    { $addToSet: { readBy: req.user._id } }
  );
  if (r.matchedCount === 0) {
    res.status(404);
    throw new Error("Announcement not found");
  }
  res.json({ ok: true });
});

/** Marks the whole inbox read. */
export const markAllAnnouncementsRead = asyncHandler(async (req, res) => {
  const filter = await buildInboxFilter(req.user);
  const r = await Announcement.updateMany(
    { $and: [filter, { readBy: { $ne: req.user._id } }] },
    { $addToSet: { readBy: req.user._id } }
  );
  res.json({ ok: true, updated: r.modifiedCount });
});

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

    res.json(normalize(announcement, req.user));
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
