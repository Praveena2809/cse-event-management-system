import mongoose from "mongoose";
import { Subevent } from "../models/Subevent.js";

// sessions in these states do not hold their venue
const FREE_STATUSES = ["rejected", "cancelled"];

const overlaps = (aStart, aEnd, bStart, bEnd) => aStart < bEnd && bStart < aEnd;

/**
 * Sessions already booked in `venue` that overlap [start, end).
 * `excludeIds` are left out (the session being edited).
 */
export const findVenueConflicts = async ({ venue, start, end, excludeIds = [] }) => {
  if (!venue || !mongoose.isValidObjectId(venue)) return [];
  const s = new Date(start);
  const e = new Date(end);
  if (Number.isNaN(+s) || Number.isNaN(+e)) return [];
  const booked = await Subevent.find({
    venue,
    status: { $nin: FREE_STATUSES },
    deletedAt: null,
    _id: { $nin: excludeIds.filter(Boolean) },
    startAt: { $lt: e },
    endAt: { $gt: s },
  })
    .select("name startAt endAt event")
    .populate("event", "name status deletedAt")
    .lean();
  // a session of a rejected, cancelled or deleted event no longer holds the venue
  return booked.filter(
    (b) =>
      overlaps(s, e, b.startAt, b.endAt) &&
      b.event &&
      !b.event.deletedAt &&
      !["rejected", "cancelled"].includes(b.event.status)
  );
};

/** Overlapping sessions inside one proposal that share a venue. */
export const findInternalConflicts = (sessions) => {
  const clashes = [];
  for (let i = 0; i < sessions.length; i++) {
    for (let j = i + 1; j < sessions.length; j++) {
      const a = sessions[i];
      const b = sessions[j];
      if (!a.venue || String(a.venue) !== String(b.venue)) continue;
      if (overlaps(new Date(a.startAt), new Date(a.endAt), new Date(b.startAt), new Date(b.endAt))) clashes.push([a, b]);
    }
  }
  return clashes;
};

export const conflictMessage = (name, conflicts) => {
  const c = conflicts[0];
  const other = c.event?.name ? `${c.event.name} · ${c.name}` : c.name;
  return `Venue conflict${name ? ` for "${name}"` : ""}: the venue is already booked for ${other} at that time`;
};

export { FREE_STATUSES as VENUE_FREE_STATUSES };
