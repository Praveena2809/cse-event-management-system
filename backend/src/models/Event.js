// import mongoose from "mongoose";

// const eventSchema = new mongoose.Schema(
//   {
//     name: { type: String, required: true, trim: true },
//     posterUrl: { type: String },
//     description: { type: String, required: true },
//     date: { type: Date, required: true },
//     budgetEstimate: { type: Number, default: 0 },
//     numberOfSubevents: { type: Number, default: 0 },
//     miscNotesForHod: { type: String },

//     createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true }, // coordinator

//     status: {
//       type: String,
//       enum: ["pending", "approved", "rejected"],
//       default: "pending",
//       index: true,
//     },
//     rejectionReason: { type: String },
//     approvedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" }, // HOD
//     approvedAt: { type: Date },
//   },
//   { timestamps: true }
// );

// export const Event = mongoose.model("Event", eventSchema);

// import mongoose from "mongoose";

// const eventSchema = new mongoose.Schema(
//   {
//     name: {
//       type: String,
//       required: true,
//       trim: true,
//     },

//     posterUrl: {
//       type: String,
//     },

//     description: {
//       type: String,
//       required: true,
//     },

//     // NEW: workshop or competitive
//     eventType: {
//       type: String,
//       enum: ["competitive", "workshop"],
//       default: "workshop",
//     },

//     // NEW: winner of event
//     winner: {
//       type: mongoose.Schema.Types.ObjectId,
//       ref: "User",
//       default: null,
//     },

//     // NEW: runner of event
//     runner: {
//       type: mongoose.Schema.Types.ObjectId,
//       ref: "User",
//       default: null,
//     },

//     date: {
//       type: Date,
//       required: true,
//     },

//     budgetEstimate: {
//       type: Number,
//       default: 0,
//     },

//     numberOfSubevents: {
//       type: Number,
//       default: 0,
//     },

//     miscNotesForHod: {
//       type: String,
//     },

//     createdBy: {
//       type: mongoose.Schema.Types.ObjectId,
//       ref: "User",
//       required: true,
//     }, // coordinator

//     status: {
//       type: String,
//       enum: ["pending", "approved", "rejected"],
//       default: "pending",
//       index: true,
//     },

//     rejectionReason: {
//       type: String,
//     },

//     approvedBy: {
//       type: mongoose.Schema.Types.ObjectId,
//       ref: "User",
//     }, // HOD

//     approvedAt: {
//       type: Date,
//     },
//   },
//   { timestamps: true }
// );

// export const Event = mongoose.model(
//   "Event",
//   eventSchema
// );
// 
import mongoose from "mongoose";

const eventSchema = new mongoose.Schema(
  {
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

    // workshop or competitive
    eventType: {
      type: String,
      enum: ["competitive", "workshop"],
      default: "workshop",
    },

    // winner
    winner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },

    // runner
    runner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },

    date: {
      type: Date,
      required: true,
    },

    // NEW: time field for rescheduling
    time: {
      type: String,
      default: "",
    },

    // NEW: venue field for rescheduling + emails
    venue: {
      type: String,
      default: "",
    },

    // attendance control
    attendanceEnabled: {
      type: Boolean,
      default: false,
    },

    // attendance opening time
    attendanceStart: {
      type: Date,
      default: null,
    },

    // attendance closing time
    attendanceEnd: {
      type: Date,
      default: null,
    },

    // who opened attendance
    attendanceOpenedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },

    // when attendance was opened
    attendanceOpenedAt: {
      type: Date,
      default: null,
    },

    budgetEstimate: {
      type: Number,
      default: 0,
    },

    numberOfSubevents: {
      type: Number,
      default: 0,
    },
   // Number of sessions/days for attendance tracking


    miscNotesForHod: {
      type: String,
    },

    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    }, // coordinator

    // Who may register (enforced for accounts and guest links):
    //   cse_only   CSE students of CEG
    //   ceg_only   any CEG student
    //   open       other colleges and external guests too
    audience: {
      type: String,
      enum: ["cse_only", "ceg_only", "open"],
      default: "open",
    },

    // Co-coordinators assigned by a head coordinator or the HOD. They manage
    // the event exactly like its creator (sub-events, registrations,
    // attendance, winners, certificates, announcements).
    coCoordinators: {
      type: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
      default: [],
      index: true,
    },

    // Who changed what after creation (newest first, capped).
    changeLog: {
      type: [
        {
          at: { type: Date, default: Date.now },
          by: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
          byName: String,
          byRole: String,
          action: String, // edited | coordinators | deleted | restored
          afterApproval: { type: Boolean, default: false },
          notified: { type: Number, default: 0 },
          changes: [
            {
              _id: false,
              scope: String, // "event" or the sub-event name
              field: String,
              from: String,
              to: String,
            },
          ],
        },
      ],
      default: [],
    },

    // UPDATED STATUS
    // status: {
    //   type: String,
    //   enum: [
    //     "pending",
    //     "approved",
    //     "rejected",
    //     "cancel_requested",
    //     "cancelled",
    //     "reschedule_requested",
    //   ],
    //   default: "pending",
    //   index: true,
    // },
    status: {
      type: String,
      enum: [
        "draft",
        "pending_review",
        "revision_requested",
        "approved",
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

    // rejectionReason: {
    //   type: String,
    // },

    // NEW: cancellation reason
    cancelReason: {
      type: String,
      default: "",
    },

    // NEW: reschedule request data
    rescheduleRequest: {
      requested: {
        type: Boolean,
        default: false,
      },

      oldDate: {
        type: Date,
        default: null,
      },

      newDate: {
        type: Date,
        default: null,
      },

      oldVenue: {
        type: String,
        default: "",
      },

      newVenue: {
        type: String,
        default: "",
      },

      oldTime: {
        type: String,
        default: "",
      },

      newTime: {
        type: String,
        default: "",
      },

      reason: {
        type: String,
        default: "",
      },

      requestedAt: {
        type: Date,
        default: null,
      },
    },

    approvedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
    },

    approvedAt: {
      type: Date,
    },
    reviewedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
    },
    
    reviewedAt: {
      type: Date,
    },

    // Active custom certificate template version (null => default layout)
    certificateTemplate: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "CertificateTemplate",
      default: null,
    },

    // Soft deletion (head coordinator / HOD / admin). The event and its
    // sub-events disappear from public listings and stop taking
    // registrations; registrations, payments, attendance and certificates
    // are kept untouched. Restorable.
    deletedAt: {
      type: Date,
      default: null,
      index: true,
    },
    deletedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    deleteReason: {
      type: String,
      trim: true,
      maxlength: 500,
      default: "",
    },
  },
  { timestamps: true }
);

export const Event = mongoose.model(
  "Event",
  eventSchema
);