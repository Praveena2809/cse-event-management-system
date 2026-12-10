import { asyncHandler } from "../utils/asyncHandler.js";
import { HttpError } from "../utils/httpError.js";
import { SiteSetting } from "../models/SiteSetting.js";
import { Event } from "../models/Event.js";
import { isValidId } from "../utils/eventAccess.js";
import { audit } from "../utils/audit.js";

/*
 * Homepage flagship section.
 *   GET /api/site/flagship   public: the chosen event (if still live) + text overrides
 *   PUT /api/site/flagship   head coordinators, HOD, admin
 */

const load = () => SiteSetting.findOne({ key: "home" }).populate("flagship.updatedBy", "name role").lean();

export const getFlagship = asyncHandler(async (req, res) => {
  const doc = await load();
  const f = doc?.flagship || {};
  let event = null;
  if (f.event) {
    event = await Event.findOne({ _id: f.event, status: "approved", deletedAt: null }).select("_id name").lean();
  }
  res.json({
    flagship: {
      eventId: event?._id || null,
      // a chosen event that is no longer live falls back to automatic
      mode: event ? "manual" : "auto",
      title: f.title || "",
      blurb: f.blurb || "",
      ctaLabel: f.ctaLabel || "",
      updatedBy: f.updatedBy ? { name: f.updatedBy.name, role: f.updatedBy.role } : null,
      updatedAt: f.updatedAt || null,
      staleEvent: !!f.event && !event,
    },
  });
});

export const updateFlagship = asyncHandler(async (req, res) => {
  const { eventId = null, title = "", blurb = "", ctaLabel = "" } = req.body || {};
  if (eventId !== null && eventId !== "") {
    if (!isValidId(eventId)) throw new HttpError(400, "Invalid event");
    const ok = await Event.exists({ _id: eventId, status: "approved", deletedAt: null });
    if (!ok) throw new HttpError(400, "Only approved events can be featured");
  }
  const clean = (v, max) => String(v || "").trim().slice(0, max);
  await SiteSetting.updateOne(
    { key: "home" },
    {
      $set: {
        "flagship.event": eventId || null,
        "flagship.title": clean(title, 120),
        "flagship.blurb": clean(blurb, 600),
        "flagship.ctaLabel": clean(ctaLabel, 40),
        "flagship.updatedBy": req.user._id,
        "flagship.updatedAt": new Date(),
      },
    },
    { upsert: true }
  );
  await audit(req, { action: "site.flagship_updated", targetType: "site", targetLabel: "Homepage flagship", details: { eventId: eventId || null, title: clean(title, 120) } });
  return getFlagship(req, res);
});
