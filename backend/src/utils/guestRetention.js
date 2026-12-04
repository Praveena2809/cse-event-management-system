import { Registration } from "../models/Registration.js";
import { Subevent } from "../models/Subevent.js";

/**
 * GUEST DATA RETENTION POLICY
 * ---------------------------
 * Guests (students from other colleges) never get a User account. Their
 * registration keeps only what event operations need:
 *
 *  - While the subevent is upcoming/running and for GUEST_DATA_RETENTION_DAYS
 *    (default 180) days after it ends, the guest's details, QR code and
 *    private access link are kept so they can attend and download their
 *    certificate.
 *  - After that period the guest's email, phone, extra form answers, QR image
 *    and access-link hash are removed ("anonymised") and guestPurgedAt is set.
 *    The access link stops working.
 *  - Kept permanently: guest name and college name, attendance records,
 *    test marks and issued certificates (with their frozen name snapshot), so
 *    certificate verification keeps working and event statistics stay correct.
 *
 * Nothing is deleted outright. Configure via GUEST_DATA_RETENTION_DAYS.
 */

const DAY_MS = 24 * 60 * 60 * 1000;

export const getGuestRetentionDays = () => {
  const days = Number(process.env.GUEST_DATA_RETENTION_DAYS);
  return Number.isFinite(days) && days >= 1 ? Math.floor(days) : 180;
};

export const purgeExpiredGuestData = async (now = new Date()) => {
  const cutoff = new Date(now.getTime() - getGuestRetentionDays() * DAY_MS);

  const endedSubevents = await Subevent.find({ endAt: { $lt: cutoff } }).select("_id").lean();
  if (endedSubevents.length === 0) return { purged: 0 };

  const result = await Registration.updateMany(
    {
      isGuest: true,
      guestPurgedAt: null,
      subevent: { $in: endedSubevents.map((s) => s._id) },
    },
    {
      $set: { guestPurgedAt: now },
      $unset: {
        "guest.email": "",
        "guest.phone": "",
        "guest.extraFields": "",
        qrPngDataUrl: "",
        guestAccessTokenHash: "",
      },
    }
  );

  if (result.modifiedCount > 0) {
    console.log(`Guest retention: anonymised ${result.modifiedCount} guest registration(s)`);
  }
  return { purged: result.modifiedCount };
};

/** Runs the purge at startup and then once a day. */
export const startGuestRetentionJob = () => {
  const run = () =>
    purgeExpiredGuestData().catch((err) => console.error("Guest retention job failed:", err.message));
  run();
  const timer = setInterval(run, DAY_MS);
  timer.unref();
  return timer;
};
