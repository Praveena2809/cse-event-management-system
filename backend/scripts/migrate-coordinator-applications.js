// One-off: bring coordinator applications created by the earlier version up
// to date (status "pending_review" → "pending", renamed fields, appliedAt,
// and the one-pending-per-student index). The API server also runs this
// automatically at startup; it is idempotent and never deletes data.
import dotenv from "dotenv";
dotenv.config();

import mongoose from "mongoose";
import { migrateCoordinatorApplications } from "../src/models/CoordinatorApplication.js";

if (!process.env.MONGO_URI) throw new Error("MONGO_URI missing in environment");
await mongoose.connect(process.env.MONGO_URI);
await migrateCoordinatorApplications();
console.log("✅ Coordinator applications are up to date");
await mongoose.disconnect();
