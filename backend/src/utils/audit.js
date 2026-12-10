import { AuditLog } from "../models/AuditLog.js";

/**
 * Records an audit entry. Never throws: the action being audited has
 * already happened and must not fail because logging did.
 */
export const audit = async (req, { action, targetType, targetId, targetLabel, details = {} }) => {
  try {
    await AuditLog.create({
      action,
      actor: req?.user?._id,
      actorName: req?.user?.name,
      actorRole: req?.user?.role,
      targetType,
      targetId,
      targetLabel: targetLabel ? String(targetLabel).slice(0, 200) : undefined,
      details,
      ip: req?.ip,
    });
  } catch (err) {
    console.error("Audit log failed:", err.message);
  }
};
