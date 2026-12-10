import { asyncHandler } from "../utils/asyncHandler.js";
import { Venue } from "../models/Venue.js";
import { Subevent } from "../models/Subevent.js";
import { audit } from "../utils/audit.js";
import { isValidId } from "../utils/eventAccess.js";

const isOverlapping = (aStart, aEnd, bStart, bEnd) => aStart < bEnd && bStart < aEnd;

export const listVenues = asyncHandler(async (req, res) => {
  const venues = await Venue.find({ isActive: true }).sort({ name: 1 });
  res.json({ venues });
});

const escapeRegex = (v) => v.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const sameName = (name) => new RegExp(`^${escapeRegex(name)}$`, "i");
const text = (v, max) => (typeof v === "string" ? v.trim().slice(0, max) : v == null ? "" : String(v).trim().slice(0, max));

/**
 * Reads and checks venue fields. With `partial`, only the fields sent are
 * returned (for edits). Sets 400 and throws on bad input.
 */
const venueFields = (req, res, { partial = false } = {}) => {
  const b = req.body || {};
  const out = {};
  if (!partial || b.name !== undefined) {
    const name = text(b.name, 100);
    if (!name) {
      res.status(400);
      throw new Error("Venue name is required");
    }
    out.name = name;
  }
  if (!partial || b.location !== undefined) out.location = text(b.location, 200);
  if (!partial || b.notes !== undefined) out.notes = text(b.notes, 1000);
  if (!partial || b.capacity !== undefined) {
    const raw = b.capacity === "" || b.capacity == null ? 0 : Number(b.capacity);
    if (!Number.isInteger(raw) || raw < 0 || raw > 100000) {
      res.status(400);
      throw new Error("Capacity must be a whole number (0 or more)");
    }
    out.capacity = raw;
  }
  return out;
};

const loadVenue = async (req, res) => {
  if (!isValidId(req.params.id)) {
    res.status(400);
    throw new Error("Invalid venue id");
  }
  const venue = await Venue.findById(req.params.id);
  if (!venue || !venue.isActive) {
    res.status(404);
    throw new Error("Venue not found");
  }
  return venue;
};

export const createVenue = asyncHandler(async (req, res) => {
  const fields = venueFields(req, res);
  const exists = await Venue.findOne({ name: sameName(fields.name) });
  if (exists?.isActive) {
    res.status(400);
    throw new Error("Venue name already exists");
  }
  let venue;
  if (exists) {
    // a removed venue with this name comes back with the new details
    Object.assign(exists, fields, { isActive: true });
    venue = await exists.save();
  } else {
    venue = await Venue.create(fields);
  }
  await audit(req, { action: "venue.created", targetType: "venue", targetId: venue._id, targetLabel: venue.name });
  res.status(201).json({ venue });
});

// Admin: edits a venue's name, location, capacity or notes.
export const updateVenue = asyncHandler(async (req, res) => {
  const venue = await loadVenue(req, res);
  const fields = venueFields(req, res, { partial: true });
  if (fields.name !== undefined) {
    const clash = await Venue.findOne({ _id: { $ne: venue._id }, name: sameName(fields.name) });
    if (clash) {
      res.status(400);
      throw new Error(
        clash.isActive
          ? "Another venue already has this name"
          : "A removed venue used this name before; choose a different name"
      );
    }
  }
  const before = { name: venue.name, location: venue.location, capacity: venue.capacity, notes: venue.notes };
  Object.assign(venue, fields);
  await venue.save();
  const changed = Object.keys(fields).filter((k) => String(before[k] ?? "") !== String(venue[k] ?? ""));
  await audit(req, {
    action: "venue.updated",
    targetType: "venue",
    targetId: venue._id,
    targetLabel: venue.name,
    details: Object.fromEntries(changed.map((k) => [k, { from: before[k] ?? "", to: venue[k] ?? "" }])),
  });
  res.json({ venue });
});

/**
 * Admin: deletes a venue.
 *  - refused while sub-events that have not finished are booked there
 *    (move them first, so no event is left without a venue);
 *  - a venue used by past events is retired (hidden from every list) so
 *    those events still show where they happened;
 *  - a venue never used is removed completely.
 */
export const deleteVenue = asyncHandler(async (req, res) => {
  const venue = await loadVenue(req, res);
  const upcoming = await Subevent.find({
    venue: venue._id,
    deletedAt: null,
    status: { $nin: ["rejected", "cancelled"] },
    endAt: { $gte: new Date() },
  })
    .select("name event startAt")
    .populate("event", "name deletedAt status")
    .sort({ startAt: 1 })
    .lean();
  const blocking = upcoming.filter((s) => s.event && !s.event.deletedAt && !["rejected", "cancelled"].includes(s.event.status));
  if (blocking.length) {
    res.status(409);
    const names = blocking.slice(0, 5).map((s) => `"${s.name}" (${s.event.name})`).join(", ");
    const more = blocking.length > 5 ? ` and ${blocking.length - 5} more` : "";
    throw new Error(`This venue is booked for ${names}${more}. Move them to another venue first.`);
  }

  const used = await Subevent.exists({ venue: venue._id });
  if (used) {
    venue.isActive = false;
    await venue.save();
  } else {
    await venue.deleteOne();
  }
  await audit(req, {
    action: "venue.deleted",
    targetType: "venue",
    targetId: venue._id,
    targetLabel: venue.name,
    details: { kept: !!used },
  });
  res.json({
    message: used
      ? "Venue removed. Past events that used it still show its name."
      : "Venue deleted",
    retired: !!used,
  });
});

/**
 * Availability checker used by the coordinator venue booking UI.
 * - returns conflicts for the selected venue
 * - suggests alternate venues that are free in the same time window
 */
export const checkAvailability = asyncHandler(async (req, res) => {
  const { venueId, startAt, endAt } = req.query;
  if (!venueId || !startAt || !endAt) {
    res.status(400);
    throw new Error("venueId, startAt, endAt are required");
  }

  const start = new Date(startAt);
  const end = new Date(endAt);

  const bookings = await Subevent.find({
    venue: venueId,
    status: { $ne: "rejected" },
    deletedAt: null,
  }).select("name startAt endAt");

  const conflicts = bookings.filter((b) => isOverlapping(start, end, b.startAt, b.endAt));

  const allVenues = await Venue.find({ isActive: true }).select("name location");
  const suggested = [];

  for (const v of allVenues) {
    if (String(v._id) === String(venueId)) continue;
    const otherBookings = await Subevent.find({ venue: v._id, status: { $ne: "rejected" }, deletedAt: null }).select(
      "startAt endAt"
    );
    const hasConflict = otherBookings.some((b) => isOverlapping(start, end, b.startAt, b.endAt));
    if (!hasConflict) suggested.push(v);
  }

  res.json({
    conflicts,
    suggestedAlternateVenues: suggested,
  });
});

