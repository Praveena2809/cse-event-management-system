import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import QRCode from "qrcode";
import {
  setupSuite,
  subeventPayload,
  createApprovedEvent,
  registerUser,
  openAttendance,
  scan,
  isPdf,
} from "./helpers.js";
import { Certificate } from "../src/models/Certificate.js";
import { Event } from "../src/models/Event.js";
import fs from "fs";
import path from "path";

const imageCount = (pdf) => (pdf.toString("latin1").match(/\/Subtype \/Image/g) || []).length;

let ctx, hod, owner, otherFaculty, p1, p2, p3;
let eventId, comp, regs = {};
let backgroundUrl, v1, v2;

const template = (overrides = {}) => ({
  orientation: "landscape",
  backgroundUrl,
  elements: [
    { text: "Certificate of {certificateType}", x: 10, y: 15, width: 80, fontSize: 28, font: "Helvetica-Bold", color: "#112233", align: "center" },
    { text: "{participantName}", x: 10, y: 40, width: 80, fontSize: 30, align: "center" },
    { text: "{subeventName} - {eventName} {position}", x: 10, y: 55, width: 80, fontSize: 14 },
    { text: "{date} | {certificateId}", x: 5, y: 90, width: 50, fontSize: 10, align: "left" },
  ],
  qr: { enabled: true, x: 85, y: 75, size: 10 },
  ...overrides,
});

const download = (user, regId) =>
  ctx.api("GET", `/registrations/certificate/${regId}`, { token: user.token });

before(async () => {
  ctx = await setupSuite("f3");
  hod = await ctx.makeUser("hod");
  owner = await ctx.makeUser("faculty");
  otherFaculty = await ctx.makeUser("faculty");
  p1 = await ctx.makeUser("participant");
  p2 = await ctx.makeUser("participant");
  p3 = await ctx.makeUser("participant");

  const created = await createApprovedEvent(ctx.api, owner.token, hod.token, [
    subeventPayload({ type: "competitive", name: "Coding contest" }),
  ]);
  eventId = created.eventId;
  [comp] = created.subevents;

  await openAttendance(ctx.api, owner.token, eventId);
  for (const [key, user] of Object.entries({ p1, p2, p3 })) {
    const reg = await registerUser(ctx.api, user.token, comp._id);
    await scan(ctx.api, owner.token, reg.qrToken);
    regs[key] = reg._id;
  }
});
after(async () => {
  if (backgroundUrl) fs.rmSync(path.resolve("uploads", path.basename(backgroundUrl)), { force: true });
  await ctx.close();
});

test("only the event's creator and HOD can manage its template", async () => {
  const own = await ctx.api("GET", `/events/${eventId}/certificate-template`, { token: owner.token });
  assert.equal(own.status, 200);
  assert.equal(own.data.usingDefault, true);
  assert.ok(own.data.placeholders.includes("participantName"));
  assert.ok(own.data.defaults.elements.length > 0);

  assert.equal((await ctx.api("GET", `/events/${eventId}/certificate-template`, { token: hod.token })).status, 200);
  assert.equal((await ctx.api("GET", `/events/${eventId}/certificate-template`, { token: otherFaculty.token })).status, 403);
  assert.equal((await ctx.api("GET", `/events/${eventId}/certificate-template`, { token: p1.token })).status, 403);
  assert.equal((await ctx.api("PUT", `/events/${eventId}/certificate-template`, { token: otherFaculty.token, body: template() })).status, 403);
});

test("background upload accepts PNG/JPG only", async () => {
  const png = await QRCode.toBuffer("background", { width: 400 });
  const fd = new FormData();
  fd.append("background", new Blob([png], { type: "image/png" }), "bg.png");
  const ok = await ctx.api("POST", `/events/${eventId}/certificate-template/background`, { token: owner.token, body: fd });
  assert.equal(ok.status, 201);
  assert.match(ok.data.url, /^\/uploads\/.+\.png$/);
  backgroundUrl = ok.data.url;

  const txt = new FormData();
  txt.append("background", new Blob(["hello"], { type: "text/plain" }), "x.txt");
  const bad = await ctx.api("POST", `/events/${eventId}/certificate-template/background`, { token: owner.token, body: txt });
  assert.equal(bad.status, 400);
});

test("preview renders a PDF without saving; invalid templates are rejected", async () => {
  const preview = await ctx.api("POST", `/events/${eventId}/certificate-template/preview`, { token: owner.token, body: template() });
  assert.equal(preview.status, 200);
  assert.ok(isPdf(preview.data));
  const qrOnly = await ctx.api("POST", `/events/${eventId}/certificate-template/preview`, {
    token: owner.token,
    body: template({ backgroundUrl: "" }),
  });
  assert.ok(imageCount(qrOnly.data) > 0, "verification QR embedded");
  assert.ok(imageCount(preview.data) > imageCount(qrOnly.data), "background image embedded");
  assert.equal((await Event.findById(eventId)).certificateTemplate, null, "preview saves nothing");

  const noQr = await ctx.api("POST", `/events/${eventId}/certificate-template/preview`, {
    token: owner.token,
    body: template({ backgroundUrl: "", qr: { enabled: false } }),
  });
  assert.equal(imageCount(noQr.data), 0);

  const noName = template({ elements: [{ text: "Hello", x: 1, y: 1 }] });
  assert.equal((await ctx.api("POST", `/events/${eventId}/certificate-template/preview`, { token: owner.token, body: noName })).status, 400);

  const ssrf = template({ backgroundUrl: "http://169.254.169.254/latest/meta-data" });
  assert.equal((await ctx.api("PUT", `/events/${eventId}/certificate-template`, { token: owner.token, body: ssrf })).status, 400);
});

test("events without a custom template keep using the default certificate", async () => {
  const res = await download(p3, regs.p3);
  assert.equal(res.status, 200);
  assert.ok(isPdf(res.data));
  const cert = await Certificate.findOne({ registration: regs.p3 });
  assert.equal(cert.template, null);
});

test("saving creates versions; certificates are pinned to the version used at issue", async () => {
  const s1 = await ctx.api("PUT", `/events/${eventId}/certificate-template`, { token: owner.token, body: template() });
  assert.equal(s1.status, 200);
  v1 = s1.data.template._id;
  assert.equal(s1.data.template.version, 1);

  const d1 = await download(p1, regs.p1);
  assert.equal(d1.status, 200);
  assert.ok(isPdf(d1.data));
  let c1 = await Certificate.findOne({ registration: regs.p1 });
  assert.equal(String(c1.template), v1);
  assert.equal(c1.snapshot.eventName, (await Event.findById(eventId)).name);

  // Template edited later -> version 2
  const s2 = await ctx.api("PUT", `/events/${eventId}/certificate-template`, {
    token: owner.token,
    body: template({ orientation: "portrait" }),
  });
  v2 = s2.data.template._id;
  assert.equal(s2.data.template.version, 2);

  // Rename the event after issue: frozen snapshot must not change
  await Event.updateOne({ _id: eventId }, { $set: { name: "Renamed Event" } });

  const again = await download(p1, regs.p1);
  assert.equal(again.status, 200);
  c1 = await Certificate.findOne({ registration: regs.p1 });
  assert.equal(String(c1.template), v1, "existing certificate keeps v1");
  assert.notEqual(c1.snapshot.eventName, "Renamed Event");

  // a newly issued certificate uses the current version
  assert.equal((await download(p2, regs.p2)).status, 200);
  const c2 = await Certificate.findOne({ registration: regs.p2 });
  assert.equal(String(c2.template), v2);
  assert.equal(c2.snapshot.eventName, "Renamed Event");

  // default-template certificate issued earlier is untouched
  assert.equal((await Certificate.findOne({ registration: regs.p3 })).template, null);
});

test("resetting to default keeps old versions for issued certificates", async () => {
  const reset = await ctx.api("DELETE", `/events/${eventId}/certificate-template`, { token: owner.token });
  assert.equal(reset.status, 200);
  assert.equal(reset.data.usingDefault, true);

  const again = await download(p1, regs.p1);
  assert.equal(again.status, 200);
  assert.equal(String((await Certificate.findOne({ registration: regs.p1 })).template), v1);
});

test("winner certificates work in attendance_once mode (previous bug)", async () => {
  const win = await ctx.api("PATCH", `/events/subevents/${comp._id}/winners`, {
    token: owner.token,
    body: { winnerRegistrationId: regs.p2, runnerRegistrationId: regs.p3 },
  });
  assert.equal(win.status, 200);

  assert.equal((await download(p2, regs.p2)).status, 200);
  const c2 = await Certificate.findOne({ registration: regs.p2 });
  assert.equal(c2.certificateType, "winner");
  assert.equal(c2.position, "1st");

  assert.equal((await download(p3, regs.p3)).status, 200);
  assert.equal((await Certificate.findOne({ registration: regs.p3 })).certificateType, "runner");
});

test("winners can only be set by the event's managers, from its own registrations", async () => {
  const denied = await ctx.api("PATCH", `/events/subevents/${comp._id}/winners`, {
    token: otherFaculty.token,
    body: { winnerRegistrationId: regs.p1 },
  });
  assert.equal(denied.status, 403);

  const foreign = await ctx.api("PATCH", `/events/subevents/${comp._id}/winners`, {
    token: owner.token,
    body: { winnerRegistrationId: comp._id },
  });
  assert.equal(foreign.status, 400);
});

test("participants cannot download someone else's certificate", async () => {
  const res = await download(p2, regs.p1);
  assert.equal(res.status, 403);
  assert.equal((await download(p2, "not-an-id")).status, 400);
});

test("issued certificates remain verifiable", async () => {
  const cert = await Certificate.findOne({ registration: regs.p1 });
  const res = await ctx.api("GET", `/registrations/certificates/verify/${cert.verificationToken}`);
  assert.equal(res.data.valid, true);
});
