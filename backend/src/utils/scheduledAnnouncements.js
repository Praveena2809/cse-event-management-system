import { Announcement } from "../models/Announcement.js";
import { User } from "../models/User.js";
import { deliverAnnouncement } from "../controllers/announcementController.js";

/**
 * Publishes scheduled announcements when their time comes (checked every
 * minute). Each one is claimed atomically, so it is delivered exactly once.
 */
export const publishDueAnnouncements = async (now = new Date()) => {
  let published = 0;
  for (let i = 0; i < 100; i++) {
    const a = await Announcement.findOneAndUpdate(
      { state: "scheduled", scheduledFor: { $lte: now } },
      { $set: { state: "published", publishedAt: now } },
      { sort: { scheduledFor: 1 }, returnDocument: "after" }
    );
    if (!a) break;
    const sender = (await User.findById(a.createdBy).select("name role").lean()) || { name: "CSE Department", role: "" };
    await deliverAnnouncement(a, sender);
    published += 1;
  }
  return published;
};

export const startScheduledAnnouncementJob = () => {
  const run = () =>
    publishDueAnnouncements()
      .then((n) => n && console.log(`Scheduled announcements published: ${n}`))
      .catch((err) => console.error("Scheduled announcement job failed:", err.message));
  run();
  const timer = setInterval(run, 60 * 1000);
  timer.unref();
  return timer;
};
