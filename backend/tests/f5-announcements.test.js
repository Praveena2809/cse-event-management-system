import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import {
  setupSuite,
  subeventPayload,
  createApprovedEvent,
  registerUser,
  enableGuests,
  registerGuest,
  sentEmails,
} from "./helpers.js";
import { Announcement } from "../src/models/Announcement.js";
import { Registration } from "../src/models/Registration.js";
import { Subevent } from "../src/models/Subevent.js";

/*
 * Fixture
 *  E1 (created by faculty F1): S1, S2, plus S3 (created by student coordinator C2)
 *  E2 (created by student coordinator C1): T1
 *  P1 -> S1, P2 -> S2, P3 -> S1 (cancelled), P4 -> nothing, C1 -> S1 (as participant)
 *  Guest G1 -> S1, Guest G2 -> S2
 */
let ctx;
const u = {};
let E1, E2, S1, S2, S3, T1;
let g1Token, g2Token;
const a = {}; // announcement ids by key

const post = (key, token, body) =>
  ctx.api("POST", "/announcements", { token, body: { title: key, message: `msg ${key}`, ...body } });

const visible = async (token) => {
  const res = await ctx.api("GET", "/announcements", { token });
  assert.equal(res.status, 200);
  const keys = new Set();
  for (const ann of res.data) {
    const key = Object.keys(a).find((k) => a[k] === ann._id);
    if (key) keys.add(key);
  }
  return [...keys].sort();
};

const guestVisible = async (token) => {
  const res = await ctx.api("POST", "/guest/access", { body: { token } });
  assert.equal(res.status, 200);
  return res.data.announcements
    .map((ann) => Object.keys(a).find((k) => a[k] === ann._id))
    .filter(Boolean)
    .sort();
};

before(async () => {
  ctx = await setupSuite("f5");
  for (const [k, role] of Object.entries({
    hod: "hod",
    admin: "admin",
    F1: "faculty",
    F2: "faculty",
    C1: "coordinator",
    C2: "coordinator",
    P1: "participant",
    P2: "participant",
    P3: "participant",
    P4: "participant",
  })) {
    u[k] = await ctx.makeUser(role);
  }

  const e1 = await createApprovedEvent(ctx.api, u.F1.token, u.hod.token, [
    subeventPayload({ name: "S1" }),
    subeventPayload({ name: "S2" }),
  ]);
  E1 = e1.eventId;
  [S1, S2] = e1.subevents.map((s) => s._id);

  // A subevent of E1 managed by student coordinator C2
  const s3 = await Subevent.create({
    ...subeventPayload({ name: "S3" }),
    event: E1,
    createdBy: u.C2.id,
    status: "approved",
  });
  S3 = String(s3._id);

  const e2 = await createApprovedEvent(ctx.api, u.C1.token, u.hod.token, [subeventPayload({ name: "T1" })]);
  E2 = e2.eventId;
  T1 = e2.subevents[0]._id;

  await registerUser(ctx.api, u.P1.token, S1);
  await registerUser(ctx.api, u.P2.token, S2);
  const p3 = await registerUser(ctx.api, u.P3.token, S1);
  await Registration.updateOne({ _id: p3._id }, { $set: { status: "cancelled" } });
  await registerUser(ctx.api, u.C1.token, S1);

  await enableGuests(ctx.api, u.F1.token, S1);
  await enableGuests(ctx.api, u.F1.token, S2);
  const g1 = await registerGuest(ctx.api, S1, { email: "g1@other.edu" });
  const g2 = await registerGuest(ctx.api, S2, { email: "g2@other.edu" });
  g1Token = g1.data.accessToken;
  g2Token = g2.data.accessToken;
});
after(() => ctx.close());

test("authorised users can create each audience", async () => {
  sentEmails.length = 0;
  const create = async (key, token, body) => {
    const res = await post(key, token, body);
    assert.equal(res.status, 201, `${key}: ${JSON.stringify(res.data)}`);
    a[key] = res.data._id;
    return res;
  };

  const whole = await create("a1_E1_whole", u.F1.token, { audience: "event", eventId: E1 });
  assert.equal(whole.data.guestsNotified, 2);
  // legacy coordinator payload (no audience) => event announcement for a subevent
  const s1 = await create("a2_S1", u.F1.token, { subeventId: S1 });
  assert.equal(s1.data.audience, "event");
  assert.equal(s1.data.guestsNotified, 1);
  await create("a3_S2", u.F1.token, { audience: "event", subeventId: S2 });
  // legacy HOD payload (no audience) => general
  const general = await create("a4_general", u.hod.token, {});
  assert.equal(general.data.audience, "general");
  await create("a5_fac_coord", u.hod.token, { audience: "faculty_coordinators" });
  await create("a6_faculty_only", u.hod.token, { audience: "faculty_only" });
  await create("a7_E2_whole", u.C1.token, { audience: "event", eventId: E2 });
  await create("a10_S3", u.C2.token, { audience: "event", subeventId: S3 });
  await create("a11_hod_E2", u.hod.token, { audience: "event", eventId: E2 });

  // records created before `audience` existed
  a.a8_legacy_general = String(
    (await Announcement.create({ title: "legacy general", message: "m", type: "general", createdBy: u.hod.id }))._id
  );
  a.a9_legacy_S2 = String(
    (await Announcement.create({ title: "legacy S2", message: "m", type: "event", subevent: S2, createdBy: u.F1.id }))._id
  );
});

test("guests are emailed event announcements by BCC", async () => {
  const wholeMail = sentEmails.find((m) => m.subject.includes("a1_E1_whole"));
  assert.deepEqual([...wholeMail.bcc].sort(), ["g1@other.edu", "g2@other.edu"]);
  assert.equal(wholeMail.to, undefined, "guest addresses are never in To");
  const s1Mail = sentEmails.find((m) => m.subject.includes("a2_S1"));
  assert.deepEqual(s1Mail.bcc, ["g1@other.edu"]);
  assert.ok(!sentEmails.some((m) => m.subject.includes("a6_faculty_only")));
  assert.ok(!sentEmails.some((m) => m.subject.includes("a4_general")));
});

test("unauthorised announcement creation is rejected", async () => {
  // faculty who does not manage E1
  assert.equal((await post("x", u.F2.token, { audience: "event", eventId: E1 })).status, 403);
  assert.equal((await post("x", u.F2.token, { audience: "event", subeventId: S1 })).status, 403);
  // subevent manager cannot announce to the whole parent event
  assert.equal((await post("x", u.C2.token, { audience: "event", eventId: E1 })).status, 403);
  // coordinators/faculty cannot post HOD audiences
  for (const audience of ["general", "faculty_coordinators", "faculty_only"]) {
    assert.equal((await post("x", u.F1.token, { audience })).status, 403);
    assert.equal((await post("x", u.C1.token, { audience })).status, 403);
  }
  // participants and admin cannot post
  assert.equal((await post("x", u.P1.token, { audience: "general" })).status, 403);
  assert.equal((await post("x", u.P1.token, { audience: "event", subeventId: S1 })).status, 403);
  assert.equal((await post("x", u.admin.token, { audience: "general" })).status, 403);
  // validation
  assert.equal((await post("x", u.hod.token, { audience: "everyone" })).status, 400);
  assert.equal((await post("x", u.hod.token, { audience: "event" })).status, 400);
  assert.equal((await ctx.api("POST", "/announcements", { token: u.hod.token, body: { title: "", message: "m" } })).status, 400);
  assert.equal((await post("x", u.hod.token, { audience: "event", subeventId: "bad" })).status, 400);
  // unauthenticated
  assert.equal((await ctx.api("POST", "/announcements", { body: { title: "x", message: "y" } })).status, 401);
  assert.equal(await Announcement.countDocuments({ title: "x" }), 0);
});

const ALL = [
  "a10_S3", "a11_hod_E2", "a1_E1_whole", "a2_S1", "a3_S2", "a4_general",
  "a5_fac_coord", "a6_faculty_only", "a7_E2_whole", "a8_legacy_general", "a9_legacy_S2",
].sort();

test("visibility matrix: HOD and admin see everything", async () => {
  assert.deepEqual(await visible(u.hod.token), ALL);
  assert.deepEqual(await visible(u.admin.token), ALL);
});

test("visibility matrix: faculty", async () => {
  // F1 manages E1 (incl. S3 under it)
  assert.deepEqual(await visible(u.F1.token), [
    "a10_S3", "a1_E1_whole", "a2_S1", "a3_S2", "a4_general",
    "a5_fac_coord", "a6_faculty_only", "a8_legacy_general", "a9_legacy_S2",
  ].sort());
  // F2 manages nothing and has no registrations
  assert.deepEqual(await visible(u.F2.token), ["a4_general", "a5_fac_coord", "a6_faculty_only", "a8_legacy_general"].sort());
});

test("visibility matrix: student coordinators (never faculty-only)", async () => {
  // C1 manages E2 and is registered in S1
  assert.deepEqual(await visible(u.C1.token), [
    "a11_hod_E2", "a1_E1_whole", "a2_S1", "a4_general", "a5_fac_coord", "a7_E2_whole", "a8_legacy_general",
  ].sort());
  // C2 manages only subevent S3 of E1
  assert.deepEqual(await visible(u.C2.token), [
    "a10_S3", "a1_E1_whole", "a4_general", "a5_fac_coord", "a8_legacy_general",
  ].sort());
});

test("visibility matrix: participants see general + their registrations only", async () => {
  assert.deepEqual(await visible(u.P1.token), ["a1_E1_whole", "a2_S1", "a4_general", "a8_legacy_general"].sort());
  assert.deepEqual(await visible(u.P2.token), ["a1_E1_whole", "a3_S2", "a4_general", "a8_legacy_general", "a9_legacy_S2"].sort());
  // cancelled registration => no event announcements
  assert.deepEqual(await visible(u.P3.token), ["a4_general", "a8_legacy_general"].sort());
  assert.deepEqual(await visible(u.P4.token), ["a4_general", "a8_legacy_general"].sort());
});

test("visibility matrix: guests see only their own event announcements", async () => {
  assert.deepEqual(await guestVisible(g1Token), ["a1_E1_whole", "a2_S1"].sort());
  assert.deepEqual(await guestVisible(g2Token), ["a1_E1_whole", "a3_S2", "a9_legacy_S2"].sort());
});

test("direct requests for a single announcement obey the same rules", async () => {
  const get = (key, token) => ctx.api("GET", `/announcements/${a[key]}`, { token });

  assert.equal((await get("a2_S1", u.P1.token)).status, 200);
  assert.equal((await get("a6_faculty_only", u.P1.token)).status, 404);
  assert.equal((await get("a5_fac_coord", u.P1.token)).status, 404);
  assert.equal((await get("a3_S2", u.P1.token)).status, 404);
  assert.equal((await get("a1_E1_whole", u.P4.token)).status, 404);
  assert.equal((await get("a1_E1_whole", u.P3.token)).status, 404);
  assert.equal((await get("a6_faculty_only", u.C1.token)).status, 404);
  assert.equal((await get("a6_faculty_only", u.F2.token)).status, 200);
  assert.equal((await get("a1_E1_whole", u.F2.token)).status, 404);
  assert.equal((await get("a7_E2_whole", u.F1.token)).status, 404);
  assert.equal((await get("a6_faculty_only", u.admin.token)).status, 200);
  assert.equal((await ctx.api("GET", `/announcements/${a.a4_general}`)).status, 401);
  assert.equal((await ctx.api("GET", "/announcements")).status, 401);
  assert.equal((await ctx.api("GET", "/announcements/not-an-id", { token: u.P1.token })).status, 404);
});

test("responses include audience, sender and date", async () => {
  const res = await ctx.api("GET", `/announcements/${a.a2_S1}`, { token: u.P1.token });
  assert.equal(res.data.audience, "event");
  assert.equal(res.data.createdBy.name, u.F1.user.name);
  assert.ok(res.data.createdAt);
  assert.equal(res.data.subevent.name, "S1");
  const legacy = await ctx.api("GET", `/announcements/${a.a8_legacy_general}`, { token: u.P1.token });
  assert.equal(legacy.data.audience, "general");
});

test("delete: own announcements, or HOD/admin", async () => {
  const del = (key, token) => ctx.api("DELETE", `/announcements/${a[key]}`, { token });
  assert.equal((await del("a1_E1_whole", u.F2.token)).status, 403);
  assert.equal((await del("a5_fac_coord", u.F1.token)).status, 403, "cannot delete HOD's");
  assert.equal((await del("a2_S1", u.P1.token)).status, 403);
  assert.equal((await del("a3_S2", u.F1.token)).status, 200);
  assert.equal((await del("a9_legacy_S2", u.admin.token)).status, 200);
  assert.equal((await del("a10_S3", u.hod.token)).status, 200);
});
