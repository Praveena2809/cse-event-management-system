// Must be the first import: ES module imports are hoisted, so a later
// dotenv.config() call would run after app.js has already read process.env
// (e.g. the CORS origin would ignore CLIENT_URL).
import "dotenv/config";

import { connectDB } from "./config/db.js";
import { app } from "./app.js";
import { ensureRegistrationIndexes } from "./models/Registration.js";
import { startGuestRetentionJob } from "./utils/guestRetention.js";
import { migrateCoordinatorApplications } from "./models/CoordinatorApplication.js";
import { startAcademicYearJob } from "./utils/academicYear.js";
import { startHeadCoordinatorJob } from "./utils/headCoordinators.js";
import { startReminderJob } from "./utils/reminders.js";
import { migrateParticipantTypes, migrateUserIndexes } from "./models/User.js";
import { migrateVolunteerIndexes } from "./models/Volunteer.js";
import { startScheduledAnnouncementJob } from "./utils/scheduledAnnouncements.js";

const PORT = process.env.PORT || 5000;

await connectDB();

// Registration index migration for guest registrations (idempotent)
await ensureRegistrationIndexes().catch((err) =>
  console.error("Registration index migration failed:", err.message)
);

// Users / volunteers: token index repair (idempotent)
await migrateUserIndexes().catch((err) => console.error("User index migration failed:", err.message));
await migrateParticipantTypes().catch((err) => console.error("Participant type migration failed:", err.message));
await migrateVolunteerIndexes().catch((err) => console.error("Volunteer index migration failed:", err.message));

// Coordinator applications: legacy status/field/index migration (idempotent)
await migrateCoordinatorApplications().catch((err) =>
  console.error("Coordinator application migration failed:", err.message)
);

// Anonymise expired guest data daily (see utils/guestRetention.js)
startGuestRetentionJob();

// Promote students when the academic year ends (see utils/academicYear.js)
startAcademicYearJob();
startHeadCoordinatorJob();

// Session reminders 24 h and 1 h before (see utils/reminders.js)
startReminderJob();

// Send announcements scheduled for later (see utils/scheduledAnnouncements.js)
startScheduledAnnouncementJob();

app.listen(PORT, () => {
  console.log(`API running on http://localhost:${PORT}`);
});

