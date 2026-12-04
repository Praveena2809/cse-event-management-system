// One-off: replace the legacy unique {participant, subevent} index with the
// partial indexes needed for guest registrations. The API server also runs
// this automatically at startup; it is idempotent and never deletes data.
import dotenv from "dotenv";
dotenv.config();

import mongoose from "mongoose";
import { ensureRegistrationIndexes } from "../src/models/Registration.js";

if (!process.env.MONGO_URI) throw new Error("MONGO_URI missing in environment");
await mongoose.connect(process.env.MONGO_URI);
await ensureRegistrationIndexes();
console.log("✅ Registration indexes are up to date");
await mongoose.disconnect();
