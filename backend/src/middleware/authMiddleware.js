import { verifyToken } from "../utils/token.js";
import { User } from "../models/User.js";

export const protect = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization || "";
    const token = authHeader.startsWith("Bearer ") ? authHeader.split(" ")[1] : null;

    if (!token) {
      res.status(401);
      throw new Error("Not authorized, token missing");
    }

    const decoded = verifyToken(token);
    const user = await User.findById(decoded.id).select("-password");
    if (!user) {
      res.status(401);
      throw new Error("Not authorized, user not found");
    }
    req.user = user;
    next();
  } catch (err) {
    res.status(401);
    next(err);
  }
};

export const requireRole = (...roles) => {
  return (req, res, next) => {
    if (!req.user) {
      res.status(401);
      throw new Error("Not authorized");
    }
    if (!roles.includes(req.user.role)) {
      res.status(403);
      throw new Error("Forbidden: insufficient permissions");
    }
    next();
  };
};


// Roles that have coordinator privileges. Faculty members are coordinators
// by default (no coordinator application needed).
// Head coordinators keep every coordinator privilege.
export const COORDINATOR_ROLES = ["coordinator", "head_coordinator", "faculty"];

// Student accounts (year of study, participant dashboard, registrations).
export const STUDENT_ROLES = ["participant", "coordinator", "head_coordinator"];

/**
 * Small in-memory rate limiter (per process), no dependency.
 *
 *   windowMs, max   at most `max` counted requests per key per window
 *   key(req)        what to count by (default: client IP). Use IP + account
 *                   for logins so a shared campus IP never locks everyone out
 *   countIf(status) only count responses whose status matches (e.g. failed
 *                   logins); the limit is still checked before the handler runs
 */
export const rateLimit = ({
  windowMs,
  max,
  message = "Too many requests, please try again later",
  key = (req) => req.ip || "unknown",
  countIf = null,
}) => {
  const hits = new Map();
  const bump = (k, now) => {
    const entry = hits.get(k);
    if (!entry || entry.resetAt <= now) hits.set(k, { count: 1, resetAt: now + windowMs });
    else entry.count += 1;
  };
  return (req, res, next) => {
    const now = Date.now();
    const k = key(req);
    const entry = hits.get(k);
    if (entry && entry.resetAt > now && entry.count >= max) {
      res.set("Retry-After", String(Math.ceil((entry.resetAt - now) / 1000)));
      res.status(429);
      return next(new Error(message));
    }
    if (countIf) res.on("finish", () => countIf(res.statusCode) && bump(k, Date.now()));
    else bump(k, now);
    if (hits.size > 10000) {
      for (const [hk, v] of hits) if (v.resetAt <= now) hits.delete(hk);
    }
    next();
  };
};
