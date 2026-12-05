import { Registration } from "../models/Registration.js";
import { Subevent } from "../models/Subevent.js";
import { sendEmail } from "./email.js";
import { sessionReminderTemplate } from "../templates/emailTemplates.js";

/**
 * SESSION REMINDERS
 * -----------------
 * Every 10 minutes: registrants (students and guests) of sessions starting
 * within 24 hours get a "tomorrow" reminder, and within 1 hour a "starting
 * soon" reminder. Each reminder is claimed atomically on the registration
 * (remindersSent.day / .hour), so it is sent at most once, even across
 * restarts or several server processes.
 */

const MIN = 60 * 1000;
const HOUR = 60 * MIN;
const EVERY = 10 * MIN;
const REMIND_STATUSES = ["registered", "paid"];

const clientUrl = (path) => `${(process.env.CLIENT_URL || "http://localhost:5173").replace(/\/+$/, "")}${path}`;

export const sendSessionReminders = async (now = new Date()) => {
  const subevents = await Subevent.find({
    status: "approved",
    deletedAt: null,
    startAt: { $gt: now, $lte: new Date(+now + 24 * HOUR) },
  })
    .populate("event", "name status deletedAt")
    .populate("venue", "name location")
    .lean();

  let sent = 0;
  for (const s of subevents) {
    if (!s.event || s.event.deletedAt || s.event.status !== "approved") continue;
    const soon = new Date(s.startAt) - now <= HOUR;
    const field = soon ? "remindersSent.hour" : "remindersSent.day";

    const regs = await Registration.find({ subevent: s._id, status: { $in: REMIND_STATUSES }, [field]: null })
      .select("participant guest isGuest")
      .populate("participant", "name email")
      .lean();

    for (const r of regs) {
      // claim first: never send the same reminder twice
      const claimed = await Registration.updateOne({ _id: r._id, [field]: null }, { $set: { [field]: now } });
      if (claimed.modifiedCount !== 1) continue;
      // a "starting soon" reminder makes the "tomorrow" one redundant
      if (soon) await Registration.updateOne({ _id: r._id, "remindersSent.day": null }, { $set: { "remindersSent.day": now } });

      const email = r.isGuest ? r.guest?.email : r.participant?.email;
      const name = r.isGuest ? r.guest?.name : r.participant?.name;
      if (!email) continue;
      await sendEmail({
        to: email,
        subject: soon ? `Starting soon: ${s.name}` : `Reminder: ${s.name} is tomorrow`,
        html: sessionReminderTemplate({
          name,
          subeventName: s.name,
          eventName: s.event.name,
          startAt: s.startAt,
          venue: [s.venue?.name, s.venue?.location].filter(Boolean).join(", "),
          soon,
          url: r.isGuest ? clientUrl("/guest/access") : clientUrl("/dashboard/participant/registrations"),
        }),
      });
      sent += 1;
    }
  }
  return sent;
};

export const startReminderJob = () => {
  const run = () =>
    sendSessionReminders()
      .then((n) => n && console.log(`Session reminders sent: ${n}`))
      .catch((err) => console.error("Reminder job failed:", err.message));
  run();
  const timer = setInterval(run, EVERY);
  timer.unref();
  return timer;
};
