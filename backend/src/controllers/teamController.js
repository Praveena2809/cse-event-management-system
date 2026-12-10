import mongoose from "mongoose";
import { asyncHandler } from "../utils/asyncHandler.js";
import { HttpError } from "../utils/httpError.js";
import { Subevent } from "../models/Subevent.js";
import { Event } from "../models/Event.js";
import { Registration } from "../models/Registration.js";
import { Payment } from "../models/Payment.js";
import { User } from "../models/User.js";
import { razorpay } from "../config/razorpay.js";
import { sendEmail } from "../utils/email.js";
import { isValidId } from "../utils/eventAccess.js";
import { audienceBlocker } from "../utils/eligibility.js";
import { newQr, promoteFromWaitlist, seatsTaken } from "../utils/waitlist.js";
import { teamRegistrationTemplate } from "../templates/emailTemplates.js";

/*
 * TEAM REGISTRATION (sub-events with team.enabled)
 *
 *   POST  /api/registrations/:subeventId/team    leader registers the team
 *         { teamName, members: ["email or register number", ...] }  (leader excluded)
 *   PATCH /api/registrations/team/:id/cancel     leader cancels the whole team
 *
 * Every member gets their own registration (QR, attendance, certificate);
 * registration.team links them to the leader's record. Paid events: one
 * entry fee, paid by the leader; members are confirmed with that payment.
 * Teams never join the waitlist (there must be room for the whole team).
 */

const STUDENT_ROLES = ["participant", "coordinator", "head_coordinator"];
const myRegistrationsUrl = () =>
  `${(process.env.CLIENT_URL || "http://localhost:5173").replace(/\/+$/, "")}/dashboard/participant/registrations`;

/** Why `user` may not take part in `subevent` (null when they may). */
const memberBlocker = (user, subevent, event) => {
  if (!STUDENT_ROLES.includes(user.role)) return "is not a student account";
  if (String(subevent.createdBy) === String(user._id) || String(event.createdBy) === String(user._id)) {
    return "organises this event";
  }
  if ((event.coCoordinators || []).some((id) => String(id) === String(user._id))) return "organises this event";
  if (
    subevent.eligibility?.length &&
    user.participantType !== "external" &&
    !subevent.eligibility.includes(String(user.year))
  ) {
    return "is not in an eligible year of study";
  }
  const audience = audienceBlocker(user, event);
  if (audience) return "is not eligible for this event";
  return null;
};

export const registerTeam = asyncHandler(async (req, res) => {
  const { subeventId } = req.params;
  if (!isValidId(subeventId)) throw new HttpError(404, "Subevent not found");
  const subevent = await Subevent.findById(subeventId);
  if (!subevent) throw new HttpError(404, "Subevent not found");
  if (!subevent.team?.enabled) throw new HttpError(400, "This is not a team event");
  const event = await Event.findById(subevent.event);
  if (
    !event ||
    event.deletedAt ||
    subevent.deletedAt ||
    event.status !== "approved" ||
    subevent.status !== "approved"
  ) {
    throw new HttpError(400, "Registrations unavailable for this event");
  }
  if (subevent.registrationsClosed) throw new HttpError(400, "Registrations closed by coordinator");
  if (new Date(subevent.endAt) < new Date()) throw new HttpError(400, "Event ended. Registrations closed.");

  const teamName = typeof req.body?.teamName === "string" ? req.body.teamName.trim() : "";
  if (teamName.length < 2 || teamName.length > 80) throw new HttpError(400, "Give your team a name (2–80 characters)");
  const nameTaken = await Registration.exists({
    subevent: subevent._id,
    "team.isLeader": true,
    "team.name": { $regex: `^${teamName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, $options: "i" },
    status: { $ne: "cancelled" },
  });
  if (nameTaken) throw new HttpError(409, "Another team already uses that name");

  const raw = Array.isArray(req.body?.members) ? req.body.members : [];
  const keys = [...new Set(raw.map((m) => String(m || "").trim().toLowerCase()).filter(Boolean))];
  const size = keys.length + 1;
  const { minSize, maxSize } = subevent.team;
  if (size < minSize || size > maxSize) {
    throw new HttpError(400, `Teams have ${minSize === maxSize ? minSize : `${minSize}–${maxSize}`} members including you`);
  }

  const leader = await User.findById(req.user._id);
  const leaderIssue = memberBlocker(leader, subevent, event);
  if (leaderIssue) throw new HttpError(403, `You cannot register: your account ${leaderIssue}`);

  // members by email or register number
  const members = [];
  for (const key of keys) {
    // an email matches by email only; anything else is a register number
    // (an empty pattern would match accounts with no register number)
    const regNo = key.replace(/[^a-z0-9]/gi, "");
    const user = key.includes("@")
      ? await User.findOne({ email: key })
      : regNo
        ? await User.findOne({ registerNumber: { $regex: `^${regNo}$`, $options: "i" } })
        : null;
    if (!user) throw new HttpError(400, `No student account found for "${key}". Members must sign up first.`);
    if (String(user._id) === String(leader._id)) throw new HttpError(400, "Do not list yourself — you are added as the leader");
    if (members.some((m) => String(m._id) === String(user._id))) continue;
    const issue = memberBlocker(user, subevent, event);
    if (issue) throw new HttpError(400, `${user.name} ${issue}`);
    members.push(user);
  }
  if (members.length + 1 < minSize) throw new HttpError(400, `Teams need at least ${minSize} members including you`);

  const everyone = [leader, ...members];
  const already = await Registration.find({
    subevent: subevent._id,
    participant: { $in: everyone.map((u) => u._id) },
    status: { $ne: "cancelled" },
  })
    .populate("participant", "name")
    .lean();
  if (already.length) {
    const who = already.map((r) => (String(r.participant?._id) === String(leader._id) ? "You are" : `${r.participant?.name} is`))[0];
    throw new HttpError(409, `${who} already registered for this event`);
  }

  if (subevent.maxParticipants) {
    const left = subevent.maxParticipants - (await seatsTaken(subevent._id));
    if (left < everyone.length) {
      throw new HttpError(409, left > 0 ? `Only ${left} place${left === 1 ? "" : "s"} left — not enough for your team` : "This event is full");
    }
  }

  const paid = Number(subevent.entryFee) > 0;
  const status = paid ? "payment_pending" : "registered";
  const leaderRegId = new mongoose.Types.ObjectId();
  const created = [];
  try {
    for (const u of everyone) {
      const isLeader = String(u._id) === String(leader._id);
      const { qrToken, qrPngDataUrl } = await newQr();
      const fields = {
        participant: u._id,
        subevent: subevent._id,
        qrToken,
        qrPngDataUrl,
        status,
        team: { name: teamName, leaderRegistration: leaderRegId, isLeader },
        waitlistedAt: null,
        promotedAt: null,
        cancelledAt: null,
        attendedAt: null,
        payment: undefined,
        isWinner: false,
        isRunner: false,
      };
      // a cancelled earlier registration is reused (one record per student per session)
      const old = await Registration.findOne({ participant: u._id, subevent: subevent._id, status: "cancelled" });
      let reg;
      if (old) {
        if (isLeader) {
          // the leader's record id is the team id, so a reused one renames the team link
          fields.team.leaderRegistration = old._id;
        }
        old.set(fields);
        reg = await old.save();
      } else {
        reg = await Registration.create({ ...(isLeader ? { _id: leaderRegId } : {}), ...fields });
      }
      created.push(reg);
    }
    // the team id is the leader's registration id
    const leaderReg = created[0];
    if (String(leaderReg._id) !== String(leaderRegId)) {
      await Registration.updateMany(
        { _id: { $in: created.map((r) => r._id) } },
        { $set: { "team.leaderRegistration": leaderReg._id } }
      );
    }
  } catch (err) {
    // undo a half-created team
    await Registration.updateMany(
      { _id: { $in: created.map((r) => r._id) } },
      { $set: { status: "cancelled", cancelledAt: new Date() } }
    );
    if (err?.code === 11000) throw new HttpError(409, "A team member registered at the same time. Try again.");
    throw err;
  }
  const leaderReg = await Registration.findById(created[0]._id);

  if (!paid) await User.updateMany({ _id: { $in: everyone.map((u) => u._id) } }, { $inc: { points: 2 } });

  let order = null;
  if (paid) {
    try {
      const amount = Math.round(Number(subevent.entryFee) * 100);
      order = await razorpay().orders.create({
        amount,
        currency: "INR",
        receipt: `team_${leaderReg._id}`.slice(0, 40),
        notes: { subeventId: String(subevent._id), participantId: String(leader._id), team: teamName },
      });
      const payment = await Payment.create({
        registration: leaderReg._id,
        participant: leader._id,
        amount: Number(subevent.entryFee),
        currency: "INR",
        status: "created",
        razorpayOrderId: order.id,
      });
      leaderReg.payment = payment._id;
      await leaderReg.save();
    } catch (err) {
      // no order, no team: otherwise the places stay held by an unpayable team
      await Registration.updateMany(
        { _id: { $in: created.map((r) => r._id) } },
        { $set: { status: "cancelled", cancelledAt: new Date() } }
      );
      console.error("Team payment order failed:", err?.message);
      throw new HttpError(502, "Could not start the payment. Please try again.");
    }
  }

  for (const m of members) {
    if (!m.email) continue;
    sendEmail({
      to: m.email,
      subject: `Team ${teamName}: ${subevent.name}`,
      html: teamRegistrationTemplate({
        name: m.name,
        leaderName: leader.name,
        teamName,
        subeventName: subevent.name,
        eventName: event.name,
        needsPayment: paid,
        url: myRegistrationsUrl(),
      }),
    }).catch(() => {});
  }

  res.status(201).json({
    message: paid ? "Team registered — pay the entry fee to confirm" : `Team ${teamName} registered`,
    registration: leaderReg,
    members: members.map((m) => ({ _id: m._id, name: m.name })),
    razorpay: order
      ? { keyId: process.env.RAZORPAY_KEY_ID, orderId: order.id, amount: order.amount, currency: order.currency }
      : null,
  });
});

/** Leader: cancel the whole team before the session starts (unpaid teams). */
export const cancelTeam = asyncHandler(async (req, res) => {
  if (!isValidId(req.params.id)) throw new HttpError(404, "Registration not found");
  const leaderReg = await Registration.findOne({ _id: req.params.id, participant: req.user._id, "team.isLeader": true }).populate(
    "subevent",
    "name startAt"
  );
  if (!leaderReg) throw new HttpError(404, "Team registration not found");
  if (!["registered", "payment_pending"].includes(leaderReg.status)) {
    throw new HttpError(
      400,
      leaderReg.status === "paid"
        ? "Paid team registrations can only be cancelled by the event coordinator (for the refund)"
        : `A ${leaderReg.status.replace(/_/g, " ")} registration cannot be cancelled`
    );
  }
  if (leaderReg.subevent?.startAt && new Date(leaderReg.subevent.startAt) <= new Date()) {
    throw new HttpError(400, "This session has already started");
  }
  const team = await Registration.find({
    "team.leaderRegistration": leaderReg.team.leaderRegistration,
    status: { $in: ["registered", "payment_pending"] },
  });
  await Registration.updateMany(
    { _id: { $in: team.map((r) => r._id) } },
    { $set: { status: "cancelled", cancelledAt: new Date() } }
  );
  const refundPoints = team.filter((r) => r.status === "registered" && r.participant).map((r) => r.participant);
  await User.updateMany({ _id: { $in: refundPoints }, points: { $gte: 2 } }, { $inc: { points: -2 } });
  const promoted = await promoteFromWaitlist(leaderReg.subevent._id);
  res.json({ message: `Team ${leaderReg.team.name} cancelled`, cancelled: team.length, promoted: promoted.length });
});

/** Team members of one of my registrations (any member may look). */
export const myTeam = asyncHandler(async (req, res) => {
  if (!isValidId(req.params.id)) throw new HttpError(404, "Registration not found");
  const mine = await Registration.findOne({ _id: req.params.id, participant: req.user._id }).select("team status").lean();
  if (!mine?.team?.leaderRegistration) throw new HttpError(404, "Not a team registration");
  // a reused leader record keeps its id, so an earlier cancelled team shares it
  const members = await Registration.find({
    "team.leaderRegistration": mine.team.leaderRegistration,
    ...(mine.status === "cancelled" ? {} : { status: { $ne: "cancelled" } }),
  })
    .select("participant status team.isLeader")
    .populate("participant", "name registerNumber")
    .lean();
  res.json({
    name: mine.team.name,
    members: members.map((m) => ({
      name: m.participant?.name,
      registerNumber: m.participant?.registerNumber || "",
      leader: !!m.team?.isLeader,
      status: m.status,
    })),
  });
});
