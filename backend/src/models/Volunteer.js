import mongoose from "mongoose";

/**
 * VOLUNTEERING
 * ------------
 * The team running an event (creator, co-coordinators, head coordinators,
 * HOD) posts volunteer slots such as "Registration desk" or "Hall setup".
 * Students send a request; the team accepts or rejects each one (only
 * accepted volunteers take a place). The team can give an accepted
 * volunteer tasks - taking attendance and/or making certificates for that
 * event - which they then do from their Volunteer page. After the event the
 * team marks each volunteer as completed (with hours) or no-show. Completed
 * volunteers can download a volunteer certificate with a verification QR.
 */
export const SIGNUP_STATUSES = ["signed_up", "cancelled", "completed", "no_show"];
// the team's decision on a request (requests from before approvals existed
// are "approved": see migrateVolunteerIndexes)
export const APPROVAL_STATES = ["pending", "approved", "rejected"];
// what an accepted volunteer may do for the slot's event
export const VOLUNTEER_TASKS = ["attendance", "certificates"];

const slotSchema = new mongoose.Schema(
  {
    event: { type: mongoose.Schema.Types.ObjectId, ref: "Event", required: true, index: true },
    title: { type: String, required: true, trim: true, maxlength: 120 },
    description: { type: String, trim: true, maxlength: 1000, default: "" },
    location: { type: String, trim: true, maxlength: 150, default: "" },
    startAt: { type: Date, required: true },
    endAt: { type: Date, required: true },
    capacity: { type: Number, required: true, min: 1, max: 500 },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  },
  { timestamps: true }
);

const signupSchema = new mongoose.Schema(
  {
    slot: { type: mongoose.Schema.Types.ObjectId, ref: "VolunteerSlot", required: true, index: true },
    event: { type: mongoose.Schema.Types.ObjectId, ref: "Event", required: true, index: true },
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    status: { type: String, enum: SIGNUP_STATUSES, default: "signed_up" },
    approval: { type: String, enum: APPROVAL_STATES, default: "pending", index: true },
    reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    reviewedAt: { type: Date, default: null },
    tasks: { type: [{ type: String, enum: VOLUNTEER_TASKS }], default: [] },
    tasksBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    tasksAt: { type: Date, default: null },
    hours: { type: Number, min: 0, max: 24, default: null },
    markedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    markedAt: { type: Date, default: null },
    // public verification token for the volunteer certificate
    certificateToken: { type: String },
  },
  { timestamps: true }
);

signupSchema.index(
  { certificateToken: 1 },
  { unique: true, name: "certificate_token_unique", partialFilterExpression: { certificateToken: { $type: "string" } } }
);

// one record per student per slot (a cancelled one is reactivated)
signupSchema.index({ slot: 1, user: 1 }, { unique: true, name: "slot_user_unique" });

export const VolunteerSlot = mongoose.model("VolunteerSlot", slotSchema);
export const VolunteerSignup = mongoose.model("VolunteerSignup", signupSchema);

/** Startup repair (idempotent): see migrateUserIndexes. */
export const migrateVolunteerIndexes = async () => {
  let indexes = [];
  try {
    indexes = await VolunteerSignup.collection.indexes();
  } catch (err) {
    if (err?.codeName !== "NamespaceNotFound") throw err;
  }
  if (indexes.some((i) => i.name === "certificateToken_1")) await VolunteerSignup.collection.dropIndex("certificateToken_1");
  await VolunteerSignup.collection.updateMany({ certificateToken: null }, { $unset: { certificateToken: "" } });
  // sign-ups made before requests needed accepting were already confirmed
  await VolunteerSignup.collection.updateMany({ approval: { $exists: false } }, { $set: { approval: "approved", tasks: [] } });
  await VolunteerSignup.createIndexes();
};
