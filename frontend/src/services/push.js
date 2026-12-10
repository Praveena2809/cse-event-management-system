import { api } from "./api";

// Browser push notifications (Web Push). Works only where the browser supports
// it and the server has VAPID keys configured.

export const pushSupported = () =>
  typeof window !== "undefined" && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;

const keyBytes = (base64url) => {
  const pad = "=".repeat((4 - (base64url.length % 4)) % 4);
  const raw = atob((base64url + pad).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
};

const registration = () => navigator.serviceWorker.register("/sw.js");

/** { available, enabled } for this browser. */
export const pushState = async () => {
  if (!pushSupported()) return { available: false, enabled: false, reason: "This browser does not support notifications" };
  const { data } = await api.get("/push/key");
  if (!data.enabled) return { available: false, enabled: false, reason: "Notifications are not set up on the server yet" };
  if (Notification.permission === "denied") return { available: false, enabled: false, reason: "Notifications are blocked in your browser settings" };
  const reg = await navigator.serviceWorker.getRegistration("/sw.js");
  const sub = reg ? await reg.pushManager.getSubscription() : null;
  return { available: true, enabled: !!sub && Notification.permission === "granted", publicKey: data.publicKey };
};

export const enablePush = async (publicKey) => {
  const permission = await Notification.requestPermission();
  if (permission !== "granted") throw new Error("Permission was not granted");
  const reg = await registration();
  await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();
  if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(publicKey) });
  await api.post("/push/subscribe", { subscription: sub.toJSON() });
};

export const disablePush = async () => {
  const reg = await navigator.serviceWorker.getRegistration("/sw.js");
  const sub = reg ? await reg.pushManager.getSubscription() : null;
  if (!sub) return;
  await api.post("/push/unsubscribe", { endpoint: sub.endpoint }).catch(() => {});
  await sub.unsubscribe();
};
