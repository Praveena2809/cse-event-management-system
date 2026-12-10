import crypto from "crypto";
import { PushSubscription } from "../models/PushSubscription.js";

/*
 * WEB PUSH without a dependency (Node crypto + fetch):
 *   RFC 8292  VAPID: an ES256-signed JWT identifies this server
 *   RFC 8291  message encryption for the subscription's keys
 *   RFC 8188  "aes128gcm" content encoding (one record)
 *
 * Configure with environment variables (generate them once with
 * `npm run push:keys`):
 *   VAPID_PUBLIC_KEY   base64url, 65-byte uncompressed P-256 point
 *   VAPID_PRIVATE_KEY  base64url, 32-byte private scalar
 *   VAPID_SUBJECT      mailto: or https: contact for push services
 * Without them push is simply off; nothing else changes.
 */

const b64u = (buf) => Buffer.from(buf).toString("base64url");
const fromB64u = (s) => Buffer.from(String(s || ""), "base64url");
const hmac = (key, data) => crypto.createHmac("sha256", key).update(data).digest();

export const vapidPublicKey = () => process.env.VAPID_PUBLIC_KEY || "";
export const pushEnabled = () =>
  !!(process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY && fromB64u(process.env.VAPID_PUBLIC_KEY).length === 65);

let cachedKey = null;
const vapidPrivateKey = () => {
  const pub = fromB64u(process.env.VAPID_PUBLIC_KEY);
  const sig = `${process.env.VAPID_PUBLIC_KEY}|${process.env.VAPID_PRIVATE_KEY}`;
  if (cachedKey?.sig === sig) return cachedKey.key;
  const key = crypto.createPrivateKey({
    key: {
      kty: "EC",
      crv: "P-256",
      d: process.env.VAPID_PRIVATE_KEY,
      x: b64u(pub.subarray(1, 33)),
      y: b64u(pub.subarray(33, 65)),
    },
    format: "jwk",
  });
  cachedKey = { sig, key };
  return key;
};

/** VAPID Authorization header for a push service origin. */
export const vapidHeader = (endpoint) => {
  const { origin } = new URL(endpoint);
  const header = b64u(JSON.stringify({ typ: "JWT", alg: "ES256" }));
  const payload = b64u(
    JSON.stringify({
      aud: origin,
      exp: Math.floor(Date.now() / 1000) + 12 * 3600,
      sub: process.env.VAPID_SUBJECT || "mailto:admin@localhost",
    })
  );
  const data = `${header}.${payload}`;
  const signature = crypto.sign("sha256", Buffer.from(data), { key: vapidPrivateKey(), dsaEncoding: "ieee-p1363" });
  return `vapid t=${data}.${b64u(signature)}, k=${process.env.VAPID_PUBLIC_KEY}`;
};

/** Encrypts `payload` for a subscription (RFC 8291 / aes128gcm). */
export const encryptPayload = (payload, { p256dh, auth }) => {
  const uaPublic = fromB64u(p256dh);
  const authSecret = fromB64u(auth);
  if (uaPublic.length !== 65 || authSecret.length < 16) throw new Error("Invalid subscription keys");

  const ecdh = crypto.createECDH("prime256v1");
  ecdh.generateKeys();
  const asPublic = ecdh.getPublicKey();
  const shared = ecdh.computeSecret(uaPublic);

  const prkKey = hmac(authSecret, shared);
  const keyInfo = Buffer.concat([Buffer.from("WebPush: info\0"), uaPublic, asPublic, Buffer.from([1])]);
  const ikm = hmac(prkKey, keyInfo);

  const salt = crypto.randomBytes(16);
  const prk = hmac(salt, ikm);
  const cek = hmac(prk, Buffer.concat([Buffer.from("Content-Encoding: aes128gcm\0"), Buffer.from([1])])).subarray(0, 16);
  const nonce = hmac(prk, Buffer.concat([Buffer.from("Content-Encoding: nonce\0"), Buffer.from([1])])).subarray(0, 12);

  const cipher = crypto.createCipheriv("aes-128-gcm", cek, nonce);
  const plain = Buffer.concat([Buffer.from(payload), Buffer.from([2])]); // 0x02: last record
  const body = Buffer.concat([cipher.update(plain), cipher.final(), cipher.getAuthTag()]);

  const rs = Buffer.alloc(4);
  rs.writeUInt32BE(4096);
  return Buffer.concat([salt, rs, Buffer.from([asPublic.length]), asPublic, body]);
};

/** Sends one message. Returns "ok", "gone" (subscription expired) or "error". */
export const sendPush = async (subscription, message) => {
  const body = encryptPayload(JSON.stringify(message), subscription.keys);
  try {
    const res = await fetch(subscription.endpoint, {
      method: "POST",
      headers: {
        Authorization: vapidHeader(subscription.endpoint),
        "Content-Encoding": "aes128gcm",
        "Content-Type": "application/octet-stream",
        TTL: "86400",
        Urgency: "normal",
      },
      body,
      signal: AbortSignal.timeout(10000),
    });
    if (res.status === 404 || res.status === 410) return "gone";
    return res.ok ? "ok" : "error";
  } catch {
    return "error";
  }
};

/**
 * Pushes `message` ({ title, body, url, tag }) to the given users' devices
 * (all subscribed users when userIds is null). Fire-and-forget: never
 * throws; expired subscriptions are removed.
 */
export const pushToUsers = async (userIds, message) => {
  if (!pushEnabled()) return 0;
  try {
    const filter = userIds === null ? {} : { user: { $in: userIds } };
    const subs = await PushSubscription.find(filter).limit(5000).lean();
    let delivered = 0;
    for (let i = 0; i < subs.length; i += 20) {
      const batch = subs.slice(i, i + 20);
      const results = await Promise.all(batch.map((s) => sendPush(s, message)));
      const gone = batch.filter((_, j) => results[j] === "gone").map((s) => s._id);
      const ok = batch.filter((_, j) => results[j] === "ok").map((s) => s._id);
      delivered += ok.length;
      if (gone.length) await PushSubscription.deleteMany({ _id: { $in: gone } });
      if (ok.length) await PushSubscription.updateMany({ _id: { $in: ok } }, { $set: { lastSuccessAt: new Date() } });
    }
    return delivered;
  } catch (err) {
    console.error("Push failed:", err.message);
    return 0;
  }
};
