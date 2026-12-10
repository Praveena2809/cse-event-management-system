import { asyncHandler } from "../utils/asyncHandler.js";
import { HttpError } from "../utils/httpError.js";
import { AuditLog, AUDIT_ACTIONS } from "../models/AuditLog.js";
import { isValidId } from "../utils/eventAccess.js";

/**
 * GET /api/audit?action=&actor=&target=&from=&to=&page=&limit=
 * Admin and HOD. Newest first, paginated.
 */
export const listAuditLog = asyncHandler(async (req, res) => {
  const { action, actor, target, from, to } = req.query;
  const filter = {};
  if (action) {
    const prefix = String(action);
    const matching = AUDIT_ACTIONS.filter((a) => a === prefix || a.startsWith(`${prefix}.`));
    if (!matching.length) throw new HttpError(400, "Unknown action");
    filter.action = { $in: matching };
  }
  if (actor) {
    if (!isValidId(actor)) throw new HttpError(400, "Invalid actor");
    filter.actor = actor;
  }
  if (target) {
    if (!isValidId(target)) throw new HttpError(400, "Invalid target");
    filter.targetId = target;
  }
  if (from || to) {
    filter.createdAt = {};
    if (from) filter.createdAt.$gte = new Date(from);
    if (to) filter.createdAt.$lte = new Date(`${to}T23:59:59.999+05:30`);
    if (Object.values(filter.createdAt).some((d) => Number.isNaN(d.getTime()))) throw new HttpError(400, "Invalid date");
  }
  const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 25));
  const page = Math.max(1, Number(req.query.page) || 1);
  const [entries, total] = await Promise.all([
    AuditLog.find(filter)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .select("-ip")
      .lean(),
    AuditLog.countDocuments(filter),
  ]);
  res.json({ entries, total, page, pages: Math.max(1, Math.ceil(total / limit)), actions: AUDIT_ACTIONS });
});
