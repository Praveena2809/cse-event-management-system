import mongoose from "mongoose";

/**
 * An immutable version of an event's certificate template.
 * Saving a template always creates a new version; Event.certificateTemplate
 * points at the active one, and Certificate.template pins the version a
 * certificate was issued with.
 *
 * Coordinates are percentages of the page (0-100) so the layout is
 * independent of the page size.
 */
const elementSchema = new mongoose.Schema(
  {
    // Text with placeholders, e.g. "Awarded to {participantName}"
    text: { type: String, required: true, maxlength: 500 },
    x: { type: Number, min: 0, max: 100, required: true }, // left edge of text box
    y: { type: Number, min: 0, max: 100, required: true }, // top edge of text box
    width: { type: Number, min: 1, max: 100, default: 80 },
    fontSize: { type: Number, min: 6, max: 96, default: 18 },
    font: {
      type: String,
      enum: ["Helvetica", "Helvetica-Bold", "Times-Roman", "Times-Bold", "Courier"],
      default: "Helvetica",
    },
    color: { type: String, match: /^#[0-9a-fA-F]{6}$/, default: "#111827" },
    align: { type: String, enum: ["left", "center", "right"], default: "center" },
  },
  { _id: false }
);

const certificateTemplateSchema = new mongoose.Schema(
  {
    event: { type: mongoose.Schema.Types.ObjectId, ref: "Event", required: true, index: true },
    version: { type: Number, required: true },
    orientation: { type: String, enum: ["landscape", "portrait"], default: "landscape" },
    backgroundUrl: { type: String, default: "" },
    elements: { type: [elementSchema], default: [] },
    qr: {
      enabled: { type: Boolean, default: true },
      x: { type: Number, min: 0, max: 100, default: 85 },
      y: { type: Number, min: 0, max: 100, default: 75 },
      size: { type: Number, min: 5, max: 40, default: 12 }, // % of page width
    },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  },
  { timestamps: true }
);

certificateTemplateSchema.index({ event: 1, version: 1 }, { unique: true });

export const CertificateTemplate = mongoose.model(
  "CertificateTemplate",
  certificateTemplateSchema
);
