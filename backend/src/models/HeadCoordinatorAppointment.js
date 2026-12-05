import mongoose from "mongoose";

/**
 * HEAD COORDINATOR APPOINTMENTS
 * -----------------------------
 * The HOD appoints an existing coordinator as a head coordinator; there is
 * no application for this position. One document per appointment, kept
 * forever as the audit trail:
 *
 *   active     the user currently holds the head_coordinator role
 *   revoked    the HOD ended it early (user is back to "coordinator")
 *   completed  the term ended on termEnd (user is back to "coordinator")
 *
 * Any number of appointments may be active at once (one per user).
 */
export const APPOINTMENT_STATUSES = ["active", "completed", "revoked"];

const appointmentSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      alias: "userId",
    },
    appointedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    appointedAt: {
      type: Date,
      default: Date.now,
    },
    termStart: {
      type: Date,
      default: Date.now,
    },
    termEnd: {
      type: Date,
      default: null,
    },
    status: {
      type: String,
      enum: APPOINTMENT_STATUSES,
      default: "active",
      index: true,
    },
    remarks: {
      type: String,
      trim: true,
      maxlength: 1000,
      default: "",
    },

    // set when the appointment stops being active
    endedAt: {
      type: Date,
      default: null,
    },
    endedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    endRemarks: {
      type: String,
      trim: true,
      maxlength: 1000,
      default: "",
    },

    // written by the head coordinator for whoever comes next
    handoverNotes: {
      type: String,
      trim: true,
      maxlength: 5000,
      default: "",
    },
    handoverUpdatedAt: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true }
);

appointmentSchema.index({ user: 1, appointedAt: -1 });

// at most one active appointment per user (many users may be active)
appointmentSchema.index(
  { user: 1 },
  {
    unique: true,
    partialFilterExpression: { status: "active" },
    name: "one_active_appointment_per_user",
  }
);

export const HeadCoordinatorAppointment = mongoose.model(
  "HeadCoordinatorAppointment",
  appointmentSchema
);
