// Must be the first import: ES module imports are hoisted, so a later
// dotenv.config() call would run after app.js has already read process.env
// (e.g. the CORS origin would ignore CLIENT_URL).
import "dotenv/config";

import { connectDB } from "./config/db.js";
import { app } from "./app.js";
import { ensureRegistrationIndexes } from "./models/Registration.js";
import { startGuestRetentionJob } from "./utils/guestRetention.js";

const PORT = process.env.PORT || 5000;

await connectDB();

// Registration index migration for guest registrations (idempotent)
await ensureRegistrationIndexes().catch((err) =>
  console.error("Registration index migration failed:", err.message)
);

// Anonymise expired guest data daily (see utils/guestRetention.js)
startGuestRetentionJob();

app.listen(PORT, () => {
  console.log(`API running on http://localhost:${PORT}`);
});

