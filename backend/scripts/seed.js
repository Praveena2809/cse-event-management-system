import dotenv from "dotenv";
dotenv.config();

import mongoose from "mongoose";
import { User } from "../src/models/User.js";
import { Venue } from "../src/models/Venue.js";
import { HeadCoordinatorAppointment } from "../src/models/HeadCoordinatorAppointment.js";

const connect = async () => {
  if (!process.env.MONGO_URI) throw new Error("MONGO_URI missing in environment");
  await mongoose.connect(process.env.MONGO_URI);
};

const upsertUser = async ({ name, email, role, password, extra = {} }) => {
  const existing = await User.findOne({ email }).select("+password");
  if (existing) {
    existing.name = name;
    existing.role = role;
    existing.isEmailVerified = true;
    // reset password to keep sample credentials consistent
    existing.password = password;
    Object.assign(existing, extra);
    await existing.save();
    // re-seeding resets roles: end any appointment the role no longer matches
    if (role !== "head_coordinator") {
      await HeadCoordinatorAppointment.updateMany(
        { user: existing._id, status: "active" },
        { $set: { status: "revoked", endedAt: new Date(), endRemarks: "Reset by seed script" } }
      );
    }
    return existing;
  }

  const user = await User.create({
    name,
    email,
    password,
    role,
    isEmailVerified: true,
    ...extra,
  });
  return user;
};

const upsertVenue = async ({ name, location, capacity }) => {
  const existing = await Venue.findOne({ name });
  if (existing) return existing;
  return Venue.create({ name, location, capacity, isActive: true });
};

const run = async () => {
  await connect();

  const password = "Password123!";
  await upsertUser({
    name: "Sample Participant",
    email: "participant@example.com",
    role: "participant",
    password,
    extra: { registerNumber: "CSE001", year: "3", section: "A", department: "CSE", phone: "9000000001" },
  });
  await upsertUser({
    name: "Sample Coordinator",
    email: "coordinator@example.com",
    role: "coordinator",
    password,
    extra: { phone: "9000000002" },
  });
  await upsertUser({
    name: "Sample Faculty",
    email: "faculty@example.com",
    role: "faculty",
    password,
    extra: { phone: "9000000005", department: "CSE" },
  });
  const hod = await upsertUser({
    name: "Sample HOD",
    email: "hod@example.com",
    role: "hod",
    password,
    extra: { phone: "9000000003" },
  });
  // a head coordinator is a coordinator appointed by the HOD
  const head = await upsertUser({
    name: "Sample Head Coordinator",
    email: "headcoordinator@example.com",
    role: "head_coordinator",
    password,
    extra: { registerNumber: "CSE002", year: "4", section: "B", department: "CSE", phone: "9000000006" },
  });
  if (!(await HeadCoordinatorAppointment.exists({ user: head._id, status: "active" }))) {
    await HeadCoordinatorAppointment.create({
      user: head._id,
      appointedBy: hod._id,
      remarks: "Seeded sample appointment",
    });
  }
  await upsertUser({
    name: "Sample Admin",
    email: "admin@example.com",
    role: "admin",
    password,
    extra: { phone: "9000000004" },
  });

  await upsertVenue({ name: "Main Auditorium", location: "Block A", capacity: 400 });
  await upsertVenue({ name: "CSE Seminar Hall", location: "CSE Department", capacity: 120 });
  await upsertVenue({ name: "Lab 1", location: "CSE Lab", capacity: 60 });

  console.log("✅ Seed complete");
  console.log("Sample logins (password for all): Password123!");
  console.log("- participant@example.com (participant)");
  console.log("- coordinator@example.com (coordinator)");
  console.log("- headcoordinator@example.com (head coordinator)");
  console.log("- faculty@example.com (faculty)");
  console.log("- hod@example.com (hod)");
  console.log("- admin@example.com (admin)");

  await mongoose.disconnect();
};

run().catch(async (e) => {
  console.error("Seed failed:", e);
  try {
    await mongoose.disconnect();
  } catch {
    // ignore
  }
  process.exit(1);
});

