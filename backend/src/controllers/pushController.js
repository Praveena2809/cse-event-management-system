import { asyncHandler } from "../utils/asyncHandler.js";
import { HttpError } from "../utils/httpError.js";
import { PushSubscription } from "../models/PushSubscription.js";
import { pushEnabled, pushToUsers, vapidPublicKey } from "../utils/webPush.js";

/*
 *   GET    /api/push/key          { enabled, publicKey }   (public)
 *   POST   /api/push/subscribe    this browser's subscription
 *   POST   /api/push/unsubscribe  { endpoint }
 *   GET    /api/push/status       how many of my devices are subscribed
 *   POST   /api/push/test         sends a test notification to my devices
 */

export const getPushKey = (req, res) => res.json({ enabled: pushEnabled(), publicKey: pushEnabled() ? vapidPublicKey() : "" });

const validEndpoint = (s) => {
  try {
    const u = new URL(s);
    return u.protocol === "https:" || (process.env.NODE_ENV === "test" && u.protocol === "http:");
  } catch {
    return false;
  }
};

export const subscribe = asyncHandler(async (req, res) => {
  if (!pushEnabled()) throw new HttpError(503, "Push notifications are not configured on this server");
  const { endpoint, keys } = req.body?.subscription || req.body || {};
  if (typeof endpoint !== "string" || endpoint.length > 1000 || !validEndpoint(endpoint)) {
    throw new HttpError(400, "Invalid push subscription");
  }
  const p256dh = String(keys?.p256dh || "");
  const auth = String(keys?.auth || "");
  if (Buffer.from(p256dh, "base64url").length !== 65 || Buffer.from(auth, "base64url").length < 16) {
    throw new HttpError(400, "Invalid push subscription keys");
  }
  await PushSubscription.findOneAndUpdate(
    { endpoint },
    { $set: { user: req.user._id, keys: { p256dh, auth }, userAgent: String(req.headers["user-agent"] || "").slice(0, 300) } },
    { upsert: true }
  );
  res.status(201).json({ message: "Notifications turned on for this browser" });
});

export const unsubscribe = asyncHandler(async (req, res) => {
  const endpoint = String(req.body?.endpoint || "");
  await PushSubscription.deleteOne({ endpoint, user: req.user._id });
  res.json({ message: "Notifications turned off for this browser" });
});

export const pushStatus = asyncHandler(async (req, res) => {
  res.json({ enabled: pushEnabled(), devices: await PushSubscription.countDocuments({ user: req.user._id }) });
});

export const testPush = asyncHandler(async (req, res) => {
  if (!pushEnabled()) throw new HttpError(503, "Push notifications are not configured on this server");
  const delivered = await pushToUsers([req.user._id], {
    title: "CSE Events",
    body: "Notifications are working on this device.",
    url: "/",
    tag: "test",
  });
  res.json({ delivered });
});
