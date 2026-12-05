import mongoose from "mongoose";

const certificateSchema = new mongoose.Schema(
  {
    registration: { type: mongoose.Schema.Types.ObjectId, ref: "Registration", required: true, unique: true },
    certificateType: {
      type: String,
      enum: ["attendee", "winner", "runner"],
      default: "attendee",
    },
    position: { type: String }, // winner/runner position text
    issuedAt: { type: Date, default: Date.now },
    pdfUrl: { type: String }, // could be Cloudinary URL or app URL
    verificationToken: { type: String, required: true, unique: true },

    // Template version pinned when the certificate was issued.
    // null => the built-in default layout. Editing an event's template later
    // creates a new version, so issued certificates never change.
    template: { type: mongoose.Schema.Types.ObjectId, ref: "CertificateTemplate", default: null },

    // Values printed on the certificate, frozen at issue time.
    snapshot: {
      participantName: { type: String },
      eventName: { type: String },
      subeventName: { type: String },
      dateText: { type: String },
    },
  },
  { timestamps: true }
);

export const Certificate = mongoose.model("Certificate", certificateSchema);
