import mongoose from "mongoose";

export const POSITIONS = [
  "Technical Coordinator",
  "Non-Technical Coordinator",
  "Design Coordinator",
  "Marketing Coordinator",
  "Sponsorship Coordinator",
  "Event Management Coordinator",
  "General Coordinator",
];

export const EVENT_CATEGORIES = [
  "Technical Events",
  "Workshops",
  "Hackathons",
  "Cultural Events",
  "Seminars",
  "Department Events",
];

export const SKILLS = [
  "Leadership",
  "Communication",
  "Team Management",
  "Problem Solving",
  "Technical Skills",
  "Designing",
  "Marketing",
  "Public Speaking",
  "Event Planning",
];

export const APPLICATION_STATUSES = ["pending", "approved", "rejected"];

export const DECLARATION_TEXT =
  "I confirm that the information provided is accurate and understand that coordinator responsibilities must be fulfilled if my application is approved.";

// New documents must carry the full application; legacy documents (created
// before these fields existed) stay valid.
const requiredOnCreate = function () {
  return this.isNew;
};

// a proof document (PDF/PNG/JPG) kept in private-uploads/applications
const proofSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, maxlength: 200 }, // the applicant's file name
    storedName: { type: String, required: true, select: false },
    mimeType: { type: String, enum: ["application/pdf", "image/png", "image/jpeg"], required: true },
    size: { type: Number, required: true },
    uploadedAt: { type: Date, default: Date.now },
  },
  { _id: true }
);
export const MAX_PROOFS_PER_KIND = 5;

const coordinatorApplicationSchema = new mongoose.Schema(
  {
    // Applicant's user id (readable as `userId` too)
    applicant: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, alias: "userId" },

    // Snapshot of the student's profile at the time of applying
    name: { type: String, required: true },
    registerNumber: { type: String },
    year: { type: String },
    department: { type: String },
    section: { type: String },
    phone: { type: String },
    email: { type: String, required: true },

    position: { type: String, enum: POSITIONS, required: requiredOnCreate },
    eventCategories: {
      type: [{ type: String, enum: EVENT_CATEGORIES }],
      default: undefined,
      validate: { validator: (v) => !v || v.length > 0, message: "Select at least one event category" },
    },
    motivation: { type: String, trim: true, maxlength: 2000, required: requiredOnCreate },
    previousExperience: { type: String, trim: true, maxlength: 2000, required: requiredOnCreate },
    skills: {
      type: [{ type: String, enum: SKILLS }],
      default: undefined,
      validate: { validator: (v) => !v || v.length > 0, message: "Select at least one skill" },
    },
    additionalInfo: { type: String, trim: true, maxlength: 1000 },
    // supporting documents (optional; certificates, letters, screenshots)
    achievementProofs: { type: [proofSchema], default: [] },
    experienceProofs: { type: [proofSchema], default: [] },
    cgpa: { type: Number, min: 0, max: 10 },
    declarationAccepted: { type: Boolean, default: false },

    status: { type: String, enum: APPLICATION_STATUSES, default: "pending", index: true },
    hodRemarks: { type: String, trim: true, maxlength: 1000 },
    reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    reviewedAt: { type: Date },
    appliedAt: { type: Date, default: Date.now },
  },
  { timestamps: true, toJSON: { virtuals: true }, toObject: { virtuals: true } }
);

// A student can re-apply after a rejection (history is kept), but can never
// have two pending applications at once.
coordinatorApplicationSchema.index({ applicant: 1, createdAt: -1 });
coordinatorApplicationSchema.index(
  { applicant: 1 },
  { unique: true, partialFilterExpression: { status: "pending" }, name: "one_pending_per_applicant" }
);

export const CoordinatorApplication = mongoose.model("CoordinatorApplication", coordinatorApplicationSchema);

/**
 * Idempotent migration of applications created by the earlier version:
 *  - drops the old unique index on `applicant` (one application per student,
 *    forever) so rejected students can apply again
 *  - status "pending_review" → "pending"
 *  - rejectionReason → hodRemarks, visionForEvent → motivation,
 *    achievements → previousExperience, appliedAt ← createdAt
 */
export const migrateCoordinatorApplications = async () => {
  const collection = CoordinatorApplication.collection;
  let indexes = [];
  try {
    indexes = await collection.indexes();
  } catch (err) {
    if (err?.codeName !== "NamespaceNotFound") throw err;
  }
  const legacy = indexes.find((i) => i.name === "applicant_1" && i.unique && !i.partialFilterExpression);
  if (legacy) {
    await collection.dropIndex(legacy.name);
    console.log("Coordinator applications: dropped legacy unique index applicant_1");
  }

  if (indexes.length) {
    const s = await collection.updateMany({ status: "pending_review" }, { $set: { status: "pending" } });
    const renames = [
      ["rejectionReason", "hodRemarks"],
      ["visionForEvent", "motivation"],
      ["achievements", "previousExperience"],
    ];
    let renamed = 0;
    for (const [from, to] of renames) {
      const r = await collection.updateMany(
        { [from]: { $exists: true }, [to]: { $exists: false } },
        { $rename: { [from]: to } }
      );
      renamed += r.modifiedCount;
    }
    const d = await collection.updateMany({ appliedAt: { $exists: false } }, [
      { $set: { appliedAt: { $ifNull: ["$createdAt", "$$NOW"] } } },
    ]);
    if (s.modifiedCount || renamed || d.modifiedCount) {
      console.log(
        `Coordinator applications migrated: ${s.modifiedCount} status, ${renamed} field renames, ${d.modifiedCount} appliedAt`
      );
    }
  }

  await CoordinatorApplication.createIndexes();
};
