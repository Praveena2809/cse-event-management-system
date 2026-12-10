import mongoose from "mongoose";

/** Private HOD remarks about a coordinator or faculty member. */
const performanceNoteSchema = new mongoose.Schema(
  {
    subject: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    author: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    text: { type: String, required: true, trim: true, maxlength: 1000 },
  },
  { timestamps: true }
);

export const PerformanceNote = mongoose.model("PerformanceNote", performanceNoteSchema);
