import crypto from "crypto";
import { asyncHandler } from "../utils/asyncHandler.js";
import { HttpError } from "../utils/httpError.js";
import { User, PASSED_OUT } from "../models/User.js";
import { Registration } from "../models/Registration.js";
import { Certificate } from "../models/Certificate.js";
import { Subevent } from "../models/Subevent.js";
import { Event } from "../models/Event.js";
import { VolunteerSignup } from "../models/Volunteer.js";
import { HeadCoordinatorAppointment } from "../models/HeadCoordinatorAppointment.js";

/*
 * STUDENT PORTFOLIO
 * A public, opt-in page (/p/<slug>) listing a student's events, wins,
 * certificates, volunteering and coordinator roles. Never shows email,
 * phone or register number. Off by default; the student turns it on.
 */

const apiUrl = (path) => `${(process.env.API_URL || "http://localhost:8000").replace(/\/+$/, "")}${path}`;
const ATTENDED = ["attended"];

const slugify = (name) =>
  String(name || "student")
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 30) || "student";

export const buildPortfolio = async (user) => {
  const regs = await Registration.find({ participant: user._id, status: { $in: ["attended", "paid", "registered"] } })
    .populate({ path: "subevent", select: "name type startAt event deletedAt", populate: { path: "event", select: "name deletedAt" } })
    .lean();
  const live = regs.filter((r) => r.subevent && !r.subevent.deletedAt && !r.subevent.event?.deletedAt);
  const certs = await Certificate.find({ registration: { $in: live.map((r) => r._id) } })
    .select("registration certificateType position verificationToken issuedAt")
    .lean();
  const certByReg = new Map(certs.map((c) => [String(c.registration), c]));

  const participated = live
    .filter((r) => ATTENDED.includes(r.status) || r.isWinner || r.isRunner || certByReg.has(String(r._id)))
    .map((r) => {
      const c = certByReg.get(String(r._id));
      return {
        session: r.subevent.name,
        event: r.subevent.event?.name,
        type: r.subevent.type,
        date: r.subevent.startAt,
        award: r.isWinner ? "Winner" : r.isRunner ? "Runner-up" : null,
        certificate: c ? { type: c.certificateType, verifyUrl: apiUrl(`/api/registrations/certificates/verify/${c.verificationToken}`) } : null,
      };
    })
    .sort((a, b) => new Date(b.date) - new Date(a.date));

  const vols = await VolunteerSignup.find({ user: user._id, status: "completed" })
    .populate("slot", "title startAt")
    .populate("event", "name deletedAt")
    .lean();
  const volunteering = vols
    .filter((v) => !v.event?.deletedAt)
    .map((v) => ({
      role: v.slot?.title,
      event: v.event?.name,
      date: v.slot?.startAt,
      hours: v.hours,
      verifyUrl: v.certificateToken ? apiUrl(`/api/volunteers/verify/${v.certificateToken}`) : null,
    }));

  const organised = await Event.countDocuments({
    $or: [{ createdBy: user._id }, { coCoordinators: user._id }],
    status: "approved",
    deletedAt: null,
  });
  const headTerms = await HeadCoordinatorAppointment.find({ user: user._id }).select("termStart appointedAt endedAt status").lean();

  return {
    name: user.name,
    department: user.department || "CSE",
    collegeName: user.collegeName || "",
    yearLabel:
      user.year === PASSED_OUT
        ? "Alumni"
        : user.year === "other"
          ? "PG / M.Sc / Research scholar"
          : user.year
            ? `Year ${user.year}`
            : "",
    headline: user.portfolio?.headline || "",
    roles: [
      ...(["coordinator", "head_coordinator"].includes(user.role) || organised ? ["Event coordinator"] : []),
      ...(headTerms.length ? ["Head coordinator"] : []),
    ],
    stats: {
      eventsAttended: participated.length,
      awards: participated.filter((p) => p.award).length,
      certificates: participated.filter((p) => p.certificate).length,
      volunteerHours: volunteering.reduce((t, v) => t + (v.hours || 0), 0),
      eventsOrganised: organised,
    },
    participated,
    volunteering,
    headCoordinatorTerms: headTerms.map((t) => ({ from: t.termStart || t.appointedAt, to: t.endedAt, active: t.status === "active" })),
  };
};

/** Owner: settings + preview. */
export const getMyPortfolio = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user._id).lean();
  res.json({
    settings: { enabled: !!user.portfolio?.enabled, slug: user.portfolio?.slug || null, headline: user.portfolio?.headline || "" },
    portfolio: await buildPortfolio(user),
  });
});

/** Owner: turn on/off, set the headline. A slug is created on first enable. */
export const updateMyPortfolio = asyncHandler(async (req, res) => {
  const { enabled, headline } = req.body || {};
  const user = await User.findById(req.user._id);
  if (typeof headline === "string") {
    if (headline.trim().length > 140) throw new HttpError(400, "Headline must be at most 140 characters");
    user.set("portfolio.headline", headline.trim());
  }
  if (typeof enabled === "boolean") user.set("portfolio.enabled", enabled);
  if (user.portfolio?.enabled && !user.portfolio?.slug) {
    for (let i = 0; i < 5; i++) {
      const slug = `${slugify(user.name)}-${crypto.randomBytes(3).toString("hex")}`;
      if (!(await User.exists({ "portfolio.slug": slug }))) {
        user.set("portfolio.slug", slug);
        break;
      }
    }
  }
  await user.save();
  res.json({ settings: { enabled: !!user.portfolio.enabled, slug: user.portfolio.slug || null, headline: user.portfolio.headline || "" } });
});

/** Public. Disabled and unknown portfolios look the same. */
export const getPublicPortfolio = asyncHandler(async (req, res) => {
  const slug = String(req.params.slug || "");
  if (!/^[a-z0-9-]{3,60}$/.test(slug)) throw new HttpError(404, "Portfolio not found");
  const user = await User.findOne({ "portfolio.slug": slug, "portfolio.enabled": true }).lean();
  if (!user) throw new HttpError(404, "Portfolio not found");
  res.json({ portfolio: await buildPortfolio(user) });
});
