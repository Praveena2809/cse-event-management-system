import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import {
  setupSuite,
  subeventPayload,
  createApprovedEvent,
  registerUser,
  openAttendance,
  scan,
  enableGuests,
  registerGuest,
  isPdf,
} from "./helpers.js";
import { Certificate } from "../src/models/Certificate.js";
import { Registration } from "../src/models/Registration.js";
import { Event } from "../src/models/Event.js";

let ctx, hod, owner, otherFaculty, admin;
let eventId, workshop, contest, otherWorkshop;
const users = {};
const regs = {};
let guestToken, guestRegId;

const download = (key) =>
  ctx.api("GET", `/registrations/certificate/${regs[key]}`, { token: users[key].token });
const config = (token, body, id = workshop._id) =>
  ctx.api("PATCH", `/events/subevents/${id}/test-config`, { token, body });
const results = (token, list, id = workshop._id) =>
  ctx.api("PUT", `/events/subevents/${id}/test-results`, { token, body: { results: list } });
const resultFor = (data, key) => data.results.find((r) => r.registrationId === String(regs[key]));

before(async () => {
  ctx = await setupSuite("f4");
  hod = await ctx.makeUser("hod");
  admin = await ctx.makeUser("admin");
  owner = await ctx.makeUser("faculty");
  otherFaculty = await ctx.makeUser("faculty");
  for (const k of ["p1", "p2", "p3", "p4", "p5"]) users[k] = await ctx.makeUser("participant");

  const created = await createApprovedEvent(ctx.api, owner.token, hod.token, [
    subeventPayload({ name: "ML workshop" }),
    subeventPayload({ type: "competitive", name: "Hackathon" }),
  ]);
  eventId = created.eventId;
  [workshop, contest] = created.subevents;

  const other = await createApprovedEvent(ctx.api, otherFaculty.token, hod.token, [subeventPayload({ name: "Other workshop" })]);
  otherWorkshop = other.subevents[0];
  const outsider = await registerUser(ctx.api, users.p5.token, otherWorkshop._id);
  regs.outsider = outsider._id;

  await openAttendance(ctx.api, owner.token, eventId);
  for (const k of ["p1", "p2", "p3", "p4"]) {
    const reg = await registerUser(ctx.api, users[k].token, workshop._id);
    regs[k] = reg._id;
    if (k !== "p4") await scan(ctx.api, owner.token, reg.qrToken); // p4 never attends
  }

  // a guest in the same workshop
  await enableGuests(ctx.api, owner.token, workshop._id);
  const g = await registerGuest(ctx.api, workshop._id);
  guestToken = g.data.accessToken;
  guestRegId = g.data.registrationId;
  const gReg = await Registration.findById(guestRegId);
  await scan(ctx.api, owner.token, gReg.qrToken);
});
after(() => ctx.close());

test("test disabled: existing attendance rules decide eligibility", async () => {
  const ok = await download("p1");
  assert.equal(ok.status, 200);
  assert.ok(isPdf(ok.data));
  const noAttendance = await download("p4");
  assert.equal(noAttendance.status, 403);
  assert.match(noAttendance.data.message, /Attend at least one session/);
});

test("only the workshop's managers and HOD manage tests and results", async () => {
  assert.equal((await config(otherFaculty.token, { testRequired: true })).status, 403);
  assert.equal((await config(users.p1.token, { testRequired: true })).status, 403);
  assert.equal((await config(admin.token, { testRequired: true })).status, 403);
  assert.equal((await ctx.api("GET", `/events/subevents/${workshop._id}/test-results`, { token: otherFaculty.token })).status, 403);
  assert.equal((await ctx.api("GET", `/events/subevents/${workshop._id}/test-results`, { token: users.p1.token })).status, 403);
  assert.equal((await results(otherFaculty.token, [{ registrationId: regs.p2, marks: 50 }])).status, 403);
  assert.equal((await ctx.api("GET", `/events/subevents/${workshop._id}/test-results`, { token: hod.token })).status, 200);
});

test("tests are only for workshops and config is validated", async () => {
  assert.equal((await config(owner.token, { testRequired: true }, contest._id)).status, 400);
  assert.equal((await config(owner.token, { testRequired: true, maxMarks: 50, passMarks: 60 })).status, 400);
  assert.equal((await config(owner.token, { testRequired: true, maxMarks: 0, passMarks: 0 })).status, 400);
  assert.equal((await config(owner.token, { testRequired: "yes" })).status, 400);
  // entering results while the test is disabled is rejected
  assert.equal((await results(owner.token, [{ registrationId: regs.p2, marks: 10 }])).status, 400);
});

test("test enabled: pending results block new certificates", async () => {
  const res = await config(owner.token, { testRequired: true, maxMarks: 50, passMarks: 20 });
  assert.equal(res.status, 200);
  assert.equal(res.data.config.testRequired, true);

  const pending = await download("p2");
  assert.equal(pending.status, 403);
  assert.match(pending.data.message, /pending/i);

  const guestPending = await ctx.api("POST", "/guest/access/certificate", { body: { token: guestToken } });
  assert.equal(guestPending.status, 403);
});

test("already-issued certificates stay downloadable and verifiable", async () => {
  // p1's certificate was issued before the test was enabled
  const again = await download("p1");
  assert.equal(again.status, 200);
  const cert = await Certificate.findOne({ registration: regs.p1 });
  const verify = await ctx.api("GET", `/registrations/certificates/verify/${cert.verificationToken}`);
  assert.equal(verify.data.valid, true);
});

test("results are validated", async () => {
  assert.equal((await results(owner.token, [{ registrationId: regs.p2, marks: 51 }])).status, 400);
  assert.equal((await results(owner.token, [{ registrationId: regs.p2, marks: -1 }])).status, 400);
  assert.equal((await results(owner.token, [{ registrationId: regs.p2, marks: "40" }])).status, 400);
  assert.equal((await results(owner.token, [{ registrationId: regs.outsider, marks: 30 }])).status, 400, "other workshop's registration");
  assert.equal((await results(owner.token, [{ registrationId: regs.p2, marks: 30 }, { registrationId: regs.p2, marks: 31 }])).status, 400);
  assert.equal((await results(owner.token, [])).status, 400);
  // nothing was written by the failed attempts
  assert.equal((await Registration.findById(regs.p2)).testResult?.marks ?? null, null);
});

test("participant-wise results show marks and eligibility", async () => {
  const res = await results(owner.token, [
    { registrationId: regs.p2, marks: 35 },
    { registrationId: regs.p3, marks: 10 },
    { registrationId: regs.p4, marks: 45 },
    { registrationId: guestRegId, marks: 20 },
  ]);
  assert.equal(res.status, 200);

  const p2 = resultFor(res.data, "p2");
  assert.equal(p2.testStatus, "passed");
  assert.equal(p2.eligible, true);

  const p3 = resultFor(res.data, "p3");
  assert.equal(p3.testStatus, "failed");
  assert.equal(p3.eligible, false);

  const p4 = resultFor(res.data, "p4");
  assert.equal(p4.testStatus, "passed");
  assert.equal(p4.eligible, false, "passing the test does not replace attendance");

  const guest = res.data.results.find((r) => r.registrationId === String(guestRegId));
  assert.equal(guest.isGuest, true);
  assert.equal(guest.eligible, true, "pass mark is inclusive");

  // HOD may also enter results
  const byHod = await results(hod.token, [{ registrationId: regs.p4, marks: 44 }]);
  assert.equal(byHod.status, 200);
});

test("backend enforces pass/fail on downloads", async () => {
  assert.equal((await download("p2")).status, 200);

  const failed = await download("p3");
  assert.equal(failed.status, 403);
  assert.match(failed.data.message, /Test not passed \(10\/50, pass mark 20\)/);

  const guest = await ctx.api("POST", "/guest/access/certificate", { body: { token: guestToken } });
  assert.equal(guest.status, 200);
  assert.ok(isPdf(guest.data));
});

test("participants see their own result status", async () => {
  const mine = await ctx.api("GET", "/registrations/me", { token: users.p3.token });
  const reg = mine.data.registrations.find((r) => r._id === String(regs.p3));
  assert.equal(reg.certificateStatus.canDownload, false);
  assert.equal(reg.certificateStatus.test.status, "failed");
  assert.equal(reg.certificateStatus.test.marks, 10);

  const access = await ctx.api("POST", "/guest/access", { body: { token: guestToken } });
  assert.equal(access.data.certificate.test.status, "passed");
});

test("lowering max marks below existing marks is rejected", async () => {
  const res = await config(owner.token, { testRequired: true, maxMarks: 40, passMarks: 20 });
  assert.equal(res.status, 400);
});

test("clearing a result makes it pending again, but issued certificates stay valid", async () => {
  await results(owner.token, [{ registrationId: regs.p2, marks: null }]);
  const r = await ctx.api("GET", `/events/subevents/${workshop._id}/test-results`, { token: owner.token });
  assert.equal(resultFor(r.data, "p2").testStatus, "pending");
  assert.equal((await download("p2")).status, 200, "certificate already issued");
});

test("disabling the test restores the existing rules (marks ignored)", async () => {
  const res = await config(owner.token, { testRequired: false });
  assert.equal(res.status, 200);
  assert.equal((await download("p3")).status, 200, "attended, test no longer required");
  assert.equal((await download("p4")).status, 403, "still needs attendance");
  // marks are kept for later
  assert.equal((await Registration.findById(regs.p3)).testResult.marks, 10);
});

test("editing the subevent elsewhere does not wipe the test settings", async () => {
  await config(owner.token, { testRequired: true, maxMarks: 50, passMarks: 25 });
  const view = await ctx.api("GET", `/events/${eventId}/edit`, { token: owner.token });
  const sub = view.data.subevents.find((s) => s._id === workshop._id);
  // HOD requested changes; owner resubmits with old-style certificateSettings
  await Event.updateOne({ _id: eventId }, { $set: { status: "revision_requested" } });
  const edit = await ctx.api("PUT", `/events/${eventId}`, {
    token: owner.token,
    body: {
      subevents: JSON.stringify([{ ...sub, certificateSettings: { mode: "attendance_percentage", minimumPercentage: 60 } }]),
    },
  });
  assert.equal(edit.status, 200);
  const r = await ctx.api("GET", `/events/subevents/${workshop._id}/test-results`, { token: owner.token });
  assert.equal(r.data.config.testRequired, true);
  assert.equal(r.data.config.passMarks, 25);
  // the fields that were sent are still applied
  assert.equal(r.data.config.certificateMode, "attendance_percentage");
  assert.equal(r.data.config.minimumPercentage, 60);
});
