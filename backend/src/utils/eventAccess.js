import mongoose from "mongoose";
import { Event } from "../models/Event.js";
import { Subevent } from "../models/Subevent.js";

/**
 * Central authorization helpers for "who manages which event".
 *
 *  - The creator of a main event manages the event and all its subevents,
 *    and so do its co-coordinators (assigned by a head coordinator / HOD).
 *  - The creator of a subevent manages that subevent.
 *  - HOD and head coordinators can manage everything; admin only where
 *    `allowAdmin` is set.
 */

const sameId = (a, b) => a != null && b != null && String(a?._id ?? a) === String(b?._id ?? b);

export const isValidId = (id) => mongoose.isValidObjectId(id) && String(new mongoose.Types.ObjectId(id)) === String(id);

export const canManageEvent = (
  user,
  event,
  { allowHod = true, allowAdmin = false, allowHeadCoordinator = true } = {}
) => {
  if (!user) return false;
  if (allowHod && user.role === "hod") return true;
  if (allowHeadCoordinator && user.role === "head_coordinator") return true;
  if (allowAdmin && user.role === "admin") return true;
  if (!event) return false;
  if (sameId(event.createdBy, user._id)) return true;
  return (event.coCoordinators || []).some((c) => sameId(c, user._id));
};

export const canManageSubevent = (user, subevent, event, opts = {}) => {
  if (!user || !subevent) return false;
  if (canManageEvent(user, event, opts)) return true;
  return sameId(subevent.createdBy, user._id);
};

/**
 * Loads a subevent (with its parent event) and checks the caller manages it.
 * Sets the response status and throws on failure, matching the controllers'
 * error-handling convention.
 */
export const loadManagedSubevent = async (req, res, subeventId, opts = {}) => {
  if (!isValidId(subeventId)) {
    res.status(400);
    throw new Error("Invalid subevent id");
  }
  const subevent = await Subevent.findById(subeventId);
  if (!subevent) {
    res.status(404);
    throw new Error("Subevent not found");
  }
  const event = await Event.findById(subevent.event);
  if (!canManageSubevent(req.user, subevent, event, opts)) {
    res.status(403);
    throw new Error("You are not authorized to manage this event");
  }
  return { subevent, event };
};

export const loadManagedEvent = async (req, res, eventId, opts = {}) => {
  if (!isValidId(eventId)) {
    res.status(400);
    throw new Error("Invalid event id");
  }
  const event = await Event.findById(eventId);
  if (!event) {
    res.status(404);
    throw new Error("Event not found");
  }
  if (!canManageEvent(req.user, event, opts)) {
    res.status(403);
    throw new Error("You are not authorized to manage this event");
  }
  return event;
};

/**
 * Everything a user manages:
 *  - eventIds:          events they created or co-coordinate
 *  - subeventIds:       subevents they created + all subevents of eventIds
 *  - relatedEventIds:   eventIds + parent events of subevents they created
 */
export const getManagedScope = async (userId) => {
  const events = await Event.find({ $or: [{ createdBy: userId }, { coCoordinators: userId }] })
    .select("_id")
    .lean();
  const eventIds = events.map((e) => e._id);

  const subevents = await Subevent.find({
    $or: [{ createdBy: userId }, { event: { $in: eventIds } }],
  })
    .select("_id event")
    .lean();

  const subeventIds = subevents.map((s) => s._id);
  const related = new Map();
  for (const id of eventIds) related.set(String(id), id);
  for (const s of subevents) related.set(String(s.event), s.event);

  return { eventIds, subeventIds, relatedEventIds: [...related.values()] };
};

/** Department-wide oversight: HOD and head coordinators. */
export const isDepartmentOverseer = (user) => ["hod", "head_coordinator"].includes(user?.role);

/** Rejects changes to a soft-deleted event. */
export const assertNotDeleted = (res, event) => {
  if (event?.deletedAt) {
    res.status(410);
    throw new Error("This event has been deleted. Restore it before making changes.");
  }
};

// Registration statuses that count as an active registration.
export const ACTIVE_REGISTRATION_STATUSES = ["registered", "payment_pending", "paid", "attended"];
