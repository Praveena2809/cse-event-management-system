import mongoose from "mongoose";

// Personal details of a temporary guest (student from another college).
// Guests never get a User account; these details are anonymised by the
// guest retention job (see utils/guestRetention.js).
const guestSchema = new mongoose.Schema(
  {
    name: { type: String, trim: true, maxlength: 100 },
    email: { type: String, trim: true, lowercase: true, maxlength: 254 },
    phone: { type: String, trim: true, maxlength: 20 },
    collegeName: { type: String, trim: true, maxlength: 150 },
    extraFields: [
      {
        _id: false,
        label: { type: String, maxlength: 100 },
        value: { type: String, maxlength: 500 },
      },
    ],
  },
  { _id: false }
);

const registrationSchema = new mongoose.Schema(
  {
    // Required for regular (logged-in) registrations, absent for guests.
    participant: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      index: true,
      required() {
        return !this.isGuest;
      },
    },
    subevent: { type: mongoose.Schema.Types.ObjectId, ref: "Subevent", required: true, index: true },

    status: {
      type: String,
      // waitlisted: the sub-event was full; promoted automatically when a seat frees up
      enum: ["registered", "payment_pending", "paid", "attended", "cancelled", "waitlisted"],
      default: "registered",
      index: true,
    },

    payment: { type: mongoose.Schema.Types.ObjectId, ref: "Payment" },

    qrToken: { type: String, required: true, unique: true, index: true },
    qrPngDataUrl: { type: String }, // convenient for quick rendering; optional

    attendedAt: { type: Date },
    checkedInBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" }, // coordinator

    certificate: { type: mongoose.Schema.Types.ObjectId, ref: "Certificate" },
    feedback: { type: mongoose.Schema.Types.ObjectId, ref: "Feedback" },

    isWinner: { type: Boolean, default: false },
    isRunner: { type: Boolean, default: false },

    // ---- Guest registration ----
    isGuest: { type: Boolean, default: false, index: true },
    guest: { type: guestSchema, default: undefined },
    // SHA-256 hash of the secret access token emailed to the guest.
    guestAccessTokenHash: { type: String, index: true, sparse: true },
    // Set when the retention job has anonymised the guest's personal data.
    guestPurgedAt: { type: Date, default: null },

    // ---- Team registration (see Subevent.team) ----
    team: {
      type: new mongoose.Schema(
        {
          name: { type: String, trim: true, maxlength: 80 },
          // the leader's registration; the leader's own record points to itself
          leaderRegistration: { type: mongoose.Schema.Types.ObjectId, ref: "Registration", index: true },
          isLeader: { type: Boolean, default: false },
        },
        { _id: false }
      ),
      default: undefined,
    },

    // ---- Waitlist / cancellation ----
    waitlistedAt: { type: Date, default: null },
    promotedAt: { type: Date, default: null },
    cancelledAt: { type: Date, default: null },

    // ---- Reminder emails already sent (see utils/reminders.js) ----
    remindersSent: {
      day: { type: Date, default: null },
      hour: { type: Date, default: null },
    },

    // ---- Workshop test result ----
    testResult: {
      marks: { type: Number, default: null, min: 0 },
      enteredBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
      enteredAt: { type: Date },
    },
  },
  { timestamps: true }
);

// One registration per user per subevent (regular participants only).
registrationSchema.index(
  { participant: 1, subevent: 1 },
  {
    unique: true,
    name: "participant_subevent_unique",
    partialFilterExpression: { participant: { $type: "objectId" } },
  }
);

// One registration per guest email per subevent.
registrationSchema.index(
  { "guest.email": 1, subevent: 1 },
  {
    unique: true,
    name: "guest_email_subevent_unique",
    partialFilterExpression: { isGuest: true, "guest.email": { $type: "string" } },
  }
);

export const Registration = mongoose.model("Registration", registrationSchema);

/**
 * Replaces the legacy non-partial unique index {participant, subevent}
 * (which would allow only one guest per subevent, since guests have no
 * participant) with the partial indexes declared above.
 * Idempotent and non-destructive: only an index is dropped, never data.
 */
export const ensureRegistrationIndexes = async () => {
  const collection = Registration.collection;
  let indexes = [];
  try {
    indexes = await collection.indexes();
  } catch (err) {
    // Collection does not exist yet: nothing to migrate.
    if (err?.codeName !== "NamespaceNotFound") throw err;
  }

  const legacy = indexes.find(
    (i) =>
      i.name === "participant_1_subevent_1" &&
      !i.partialFilterExpression
  );
  if (legacy) {
    await collection.dropIndex(legacy.name);
    console.log("Registration index migrated: dropped legacy participant_1_subevent_1");
  }

  await Registration.createIndexes();
};
