import mongoose from "mongoose";

/**
 * Single settings document (key "current") describing the running academic
 * year. The admin enters when it starts and ends; when the end date passes
 * every student moves up a year (4th years become "passed_out") and the
 * calendar rolls forward by one year. See utils/academicYear.js.
 */
const promotionLogSchema = new mongoose.Schema(
  {
    ranAt: { type: Date, required: true },
    trigger: { type: String, enum: ["auto", "manual"], required: true },
    by: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    academicYear: { type: String }, // label of the year that closed, e.g. "2025-26"
    promoted: {
      toYear2: { type: Number, default: 0 },
      toYear3: { type: Number, default: 0 },
      toYear4: { type: Number, default: 0 },
      passedOut: { type: Number, default: 0 },
    },
  },
  { _id: false }
);

const academicCalendarSchema = new mongoose.Schema(
  {
    key: { type: String, default: "current", unique: true },
    startDate: { type: Date, required: true },
    endDate: { type: Date, required: true },
    // End date of the last academic year whose promotion already ran
    // (makes the promotion idempotent across restarts / instances).
    lastPromotedEndDate: { type: Date },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    history: { type: [promotionLogSchema], default: [] },
  },
  { timestamps: true }
);

export const AcademicCalendar = mongoose.model("AcademicCalendar", academicCalendarSchema);
