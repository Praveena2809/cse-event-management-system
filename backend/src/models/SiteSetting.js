import mongoose from "mongoose";

/**
 * Site-wide settings (one document per key). "home" holds the homepage
 * flagship section, managed by head coordinators, the HOD and the admin.
 * With no event chosen the homepage picks one automatically.
 */
const siteSettingSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, unique: true },
    flagship: {
      event: { type: mongoose.Schema.Types.ObjectId, ref: "Event", default: null },
      title: { type: String, trim: true, maxlength: 120, default: "" },
      blurb: { type: String, trim: true, maxlength: 600, default: "" },
      ctaLabel: { type: String, trim: true, maxlength: 40, default: "" },
      updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
      updatedAt: { type: Date, default: null },
    },
  },
  { timestamps: true }
);

export const SiteSetting = mongoose.model("SiteSetting", siteSettingSchema);
