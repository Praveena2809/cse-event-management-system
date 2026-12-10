// import mongoose from "mongoose";

// const subeventSchema = new mongoose.Schema(
//   {
//     event: { type: mongoose.Schema.Types.ObjectId, ref: "Event", required: true, index: true },
//     type: { type: String, enum: ["competitive", "workshop"], required: true },
//     name: { type: String, required: true, trim: true },
//     posterUrl: { type: String },
//     description: { type: String, required: true },

//     venue: { type: mongoose.Schema.Types.ObjectId, ref: "Venue" },
//     startAt: { type: Date, required: true, index: true },
//     endAt: { type: Date, required: true },

//     eligibility: { type: String },
//     maxParticipants: { type: Number, default: 0 },
//     entryFee: { type: Number, default: 0 },

//     eventManager: { type: String },
//     managerPhone: { type: String },
//     prizePool: { type: String },

//     winnerRegistration: { type: mongoose.Schema.Types.ObjectId, ref: "Registration" },
//     runnerRegistration: { type: mongoose.Schema.Types.ObjectId, ref: "Registration" },

//     status: { type: String, enum: ["pending", "approved", "rejected"], default: "pending" },
//     rejectionReason: { type: String },
//     approvedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
//     approvedAt: { type: Date },

//     createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
//   },
//   { timestamps: true }
// );

// subeventSchema.virtual("isLive").get(function isLive() {
//   const now = new Date();
//   return this.status === "approved" && now >= this.startAt && now <= this.endAt;
// });

// export const Subevent = mongoose.model("Subevent", subeventSchema);
import mongoose from "mongoose";

const subeventSchema =
  new mongoose.Schema(
    {
      event: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Event",
        required: true,
        index: true,
      },

      type: {
        type: String,
        enum: [
          "competitive",
          "workshop",
        ],
        required: true,
      },

      name: {
        type: String,
        required: true,
        trim: true,
      },

      posterUrl: {
        type: String,
      },

      description: {
        type: String,
        required: true,
      },

      venue: {
        type:
          mongoose.Schema.Types
            .ObjectId,
        ref: "Venue",
      },

      startAt: {
        type: Date,
        required: true,
        index: true,
      },

      endAt: {
        type: Date,
        required: true,
      },

      eligibility: {
        type: [String],
        default: ["1", "2", "3", "4", "other"],
      },

      maxParticipants: {
        type: Number,
        default: 0,
      },

      entryFee: {
        type: Number,
        default: 0,
      },
// Certificate eligibility settings
totalSessions: {
  type: Number,
  default: 1,
},

certificateSettings: {
  mode: {
    type: String,
    enum: [
      "attendance_once",
      "attendance_percentage",
    ],
    default: "attendance_once",
  },

  minimumPercentage: {
    type: Number,
    default: 80,
  },

  // Workshop test eligibility (workshops only).
  // When testRequired is false the attendance rules above apply unchanged.
  testRequired: {
    type: Boolean,
    default: false,
  },

  maxMarks: {
    type: Number,
    default: 100,
    min: 1,
    max: 1000,
  },

  passMarks: {
    type: Number,
    default: 40,
    min: 0,
    max: 1000,
  },
},

      // Temporary guest registration for students of other colleges
      guestRegistration: {
        enabled: {
          type: Boolean,
          default: false,
        },
        opensAt: {
          type: Date,
          default: null,
        },
        closesAt: {
          type: Date,
          default: null,
        },
        // Extra event-specific questions shown on the guest form
        extraFields: [
          {
            _id: false,
            label: {
              type: String,
              trim: true,
              maxlength: 100,
            },
            required: {
              type: Boolean,
              default: false,
            },
          },
        ],
      },

      // Initial subevents are created with the main event proposal;
      // later ones are reviewed individually by the HOD.
      isInitialProposal: {
        type: Boolean,
        default: false,
      },

      rejectionReason: {
        type: String,
        default: "",
      },

      eventManager: {
        type: String,
      },

      managerPhone: {
        type: String,
      },

      prizePool: {
        type: String,
      },

      // NEW: coordinator can close registrations
      registrationsClosed: {
        type: Boolean,
        default: false,
      },

      // Winner / Runner
      winnerRegistration: {
        type:
          mongoose.Schema.Types
            .ObjectId,
        ref: "Registration",
      },

      runnerRegistration: {
        type:
          mongoose.Schema.Types
            .ObjectId,
        ref: "Registration",
      },

      // status: {
      //   type: String,
      //   enum: [
      //     "pending",
      //     "approved",
      //     "rejected",
      //   ],
      //   default: "pending",
      // },
      status: {
        type: String,
        enum: [
          "draft",
          "pending_review",
          "approved",
          "revision_requested",
          "rejected",
          "cancel_requested",
          "cancelled",
        ],
        default: "pending_review",
      },
      
      hodFeedback: {
        type: String,
        default: "",
      },
      
      revisionReason: {
        type: String,
        default: "",
      },
      
      reviewedBy: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
      },
      
      reviewedAt: {
        type: Date,
      },

      

      approvedBy: {
        type:
          mongoose.Schema.Types
            .ObjectId,
        ref: "User",
      },

      approvedAt: {
        type: Date,
      },

      createdBy: {
        type:
          mongoose.Schema.Types
            .ObjectId,
        ref: "User",
        required: true,
      },

      // Team competitions: one leader registers the whole team (and pays
      // one entry fee); every member gets their own registration, QR,
      // attendance and certificate. Capacity counts people.
      team: {
        enabled: { type: Boolean, default: false },
        minSize: { type: Number, default: 2, min: 1, max: 20 },
        maxSize: { type: Number, default: 4, min: 1, max: 20 },
      },

      // mirrors the parent event's soft deletion (frees the venue slot)
      deletedAt: {
        type: Date,
        default: null,
      },
    },
    {
      timestamps: true,
    }
  );

subeventSchema.virtual(
  "isLive"
).get(function isLive() {
  const now = new Date();

  return (
    this.status ===
      "approved" &&
    now >= this.startAt &&
    now <= this.endAt
  );
});

export const Subevent =
  mongoose.model(
    "Subevent",
    subeventSchema
  );