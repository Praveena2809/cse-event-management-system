import mongoose from "mongoose";

/**
 * Who did what to whom: role changes, participant-type changes, account
 * creation/deletion, head coordinator appointments, event deletion/restore,
 * event teams, homepage edits, HOD notes. Append-only (no update/delete API).
 */
export const AUDIT_ACTIONS = [
  "user.created",
  "user.deleted",
  "user.role_changed",
  "user.participant_type_changed",
  "head_coordinator.appointed",
  "head_coordinator.revoked",
  "event.deleted",
  "event.restored",
  "event.team_changed",
  "event.cloned",
  "event.advisor_review",
  "site.flagship_updated",
  "performance.note_added",
  "performance.note_deleted",
];

const auditLogSchema = new mongoose.Schema(
  {
    action: { type: String, enum: AUDIT_ACTIONS, required: true, index: true },
    actor: { type: mongoose.Schema.Types.ObjectId, ref: "User", index: true },
    actorName: String,
    actorRole: String,
    // the record acted on
    targetType: { type: String, enum: ["user", "event", "site", "appointment", "venue"], required: true },
    targetId: { type: mongoose.Schema.Types.ObjectId, index: true },
    targetLabel: String,
    // small, human-readable details (from/to values, reasons)
    details: { type: mongoose.Schema.Types.Mixed, default: {} },
    ip: String,
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

auditLogSchema.index({ createdAt: -1 });

export const AuditLog = mongoose.model("AuditLog", auditLogSchema);
