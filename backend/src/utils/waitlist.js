import crypto from "crypto";
import QRCode from "qrcode";
import { Registration } from "../models/Registration.js";
import { Subevent } from "../models/Subevent.js";
import { User } from "../models/User.js";
import { sendEmail } from "./email.js";
import { waitlistPromotedTemplate } from "../templates/emailTemplates.js";
import { pushToUsers } from "./webPush.js";

/**
 * WAITLISTS
 * ---------
 * When a sub-event with a capacity is full, students can join its waitlist
 * (status "waitlisted", ordered by waitlistedAt). Whenever a seat frees up
 * (a cancellation, or the capacity is raised) the earliest waitlisted
 * student is promoted: free sub-events → "registered", paid ones →
 * "payment_pending" (they pay from My Registrations). They are emailed.
 *
 * Waitlisted registrations do not hold a seat, cannot be scanned and earn
 * no points until promoted.
 */

// statuses that occupy a seat
export const SEAT_STATUSES = ["registered", "payment_pending", "paid", "attended"];

export const seatsTaken = (subeventId) =>
  Registration.countDocuments({ subevent: subeventId, status: { $in: SEAT_STATUSES } });

export const waitlistPosition = async (registration) =>
  1 +
  (await Registration.countDocuments({
    subevent: registration.subevent,
    status: "waitlisted",
    waitlistedAt: { $lt: registration.waitlistedAt },
  }));

/** Fresh QR for a (re)activated registration. */
export const newQr = async () => {
  const qrToken = crypto.randomBytes(16).toString("hex");
  const qrPngDataUrl = await QRCode.toDataURL(JSON.stringify({ qrToken }), { width: 240, margin: 1 });
  return { qrToken, qrPngDataUrl };
};

/**
 * Promotes waitlisted students while seats are free. Each promotion is an
 * atomic status change, so concurrent calls never promote the same person
 * twice. Returns the promoted registrations.
 */
export const promoteFromWaitlist = async (subeventId) => {
  const subevent = await Subevent.findById(subeventId).populate("event", "name date deletedAt status").lean();
  if (!subevent || !subevent.maxParticipants || subevent.deletedAt || subevent.event?.deletedAt) return [];
  if (subevent.startAt && new Date(subevent.startAt) <= new Date()) return [];

  const promoted = [];
  // bounded loop: never more than the capacity
  for (let i = 0; i < subevent.maxParticipants; i++) {
    if ((await seatsTaken(subeventId)) >= subevent.maxParticipants) break;
    const next = await Registration.findOneAndUpdate(
      { subevent: subeventId, status: "waitlisted" },
      {
        $set: {
          status: subevent.entryFee > 0 ? "payment_pending" : "registered",
          promotedAt: new Date(),
        },
      },
      { sort: { waitlistedAt: 1, createdAt: 1 }, returnDocument: "after" }
    );
    if (!next) break;
    promoted.push(next);

    if (next.participant) {
      pushToUsers([next.participant], {
        title: `A spot opened up: ${subevent.name}`.slice(0, 120),
        body: subevent.entryFee > 0 ? "Pay the entry fee from My Registrations to confirm your place." : "You're in — your registration is confirmed.",
        url: "/dashboard/participant/registrations",
        tag: `waitlist-${next._id}`,
      }).catch(() => {});
      if (!(subevent.entryFee > 0)) await User.updateOne({ _id: next.participant }, { $inc: { points: 2 } });
      const user = await User.findById(next.participant).select("name email").lean();
      if (user?.email) {
        const qrBase64 = (next.qrPngDataUrl || "").replace(/^data:image\/png;base64,/, "");
        sendEmail({
          to: user.email,
          subject: `A spot opened up: ${subevent.name}`,
          html: waitlistPromotedTemplate({
            name: user.name,
            subeventName: subevent.name,
            eventName: subevent.event?.name,
            startAt: subevent.startAt,
            needsPayment: subevent.entryFee > 0,
            entryFee: subevent.entryFee,
            url: `${(process.env.CLIENT_URL || "http://localhost:5173").replace(/\/+$/, "")}/dashboard/participant/registrations`,
          }),
          attachments:
            !(subevent.entryFee > 0) && qrBase64
              ? [{ filename: "event-qr.png", content: qrBase64, encoding: "base64", cid: "eventqr" }]
              : [],
        }).catch(() => {});
      }
    }
  }
  return promoted;
};
