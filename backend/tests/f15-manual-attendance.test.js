import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import {
  setupSuite,
  createApprovedEvent,
  subeventPayload,
  registerUser,
  enableGuests,
  registerGuest,
  openAttendance,
  scan,
} from "./helpers.js";
import { User } from "../src/models/User.js";
import { Attendance } from "../src/models/Attendance.js";
import { Registration } from "../src/models/Registration.js";
import { Certificate } from "../src/models/Certificate.js";

let ctx, hod, owner, other, admin;
before(async () => {
  ctx = await setupSuite("manual_attendance");
  hod = await ctx.makeUser("hod");
  owner = await ctx.makeUser("coordinator");
  other = await ctx.makeUser("coordinator");
  admin = await ctx.makeUser("admin");
});
after(async () => ctx.close());

const sheet = (token, subeventId) =>
  ctx.api("GET", `/registrations/subevent/${subeventId}/attendance`, { token });
const tick = (token, regId, sessionNumber, present) =>
  ctx.api("PUT", `/registrations/${regId}/attendance`, { token, body: { sessionNumber, present } });

test("coordinator sees registered participants with their details and ticks them present", async () => {
  const { subevents } = await createApprovedEvent(ctx.api, owner.token, hod.token, [
    subeventPayload({ totalSessions: 2 }),
  ]);
  const sub = subevents[0];

  const amy = await ctx.makeUser("participant", {
    name: "Amy Student",
    registerNumber: "21CS001",
    phone: "9000000001",
    section: "A",
  });
  const bob = await ctx.makeUser("participant", { name: "Bob Student", registerNumber: "21CS002" });
  const amyReg = await registerUser(ctx.api, amy.token, sub._id);
  await registerUser(ctx.api, bob.token, sub._id);

  assert.equal((await enableGuests(ctx.api, owner.token, sub._id)).status, 200);
  const guest = await registerGuest(ctx.api, sub._id, { name: "Cara Guest", email: "cara@other.edu" });
  assert.equal(guest.status, 201);

  const list = await sheet(owner.token, sub._id);
  assert.equal(list.status, 200);
  assert.equal(list.data.canMark, true);
  assert.equal(list.data.subevent.totalSessions, 2);
  assert.deepEqual(
    list.data.participants.map((p) => p.name),
    ["Amy Student", "Bob Student", "Cara Guest"]
  );
  const amyRow = list.data.participants[0];
  assert.equal(amyRow.registerNumber, "21CS001");
  assert.equal(amyRow.phone, "9000000001");
  assert.equal(amyRow.email, amy.user.email);
  assert.equal(amyRow.department, "CSE");
  assert.equal(amyRow.section, "A");
  assert.deepEqual(amyRow.sessions, {});
  const caraRow = list.data.participants[2];
  assert.equal(caraRow.isGuest, true);
  assert.equal(caraRow.collegeName, "Other College");
  assert.equal(caraRow.registerNumber, null);
  // no secrets in the list
  assert.ok(!JSON.stringify(list.data).includes("qrToken"));
  assert.ok(!JSON.stringify(list.data).includes("guestAccessTokenHash"));

  // tick Amy for session 1 (attendance window not needed for a manual tick)
  const pointsBefore = (await User.findById(amy.id)).points || 0;
  const r1 = await tick(owner.token, amyRow._id, 1, true);
  assert.equal(r1.status, 200, JSON.stringify(r1.data));
  assert.equal(r1.data.changed, true);
  assert.equal(r1.data.status, "attended");
  assert.ok(r1.data.mark.markedAt);
  assert.equal(r1.data.mark.markedBy, owner.user.name);

  // ticking again changes nothing (no double points)
  const again = await tick(owner.token, amyRow._id, 1, true);
  assert.equal(again.status, 200);
  assert.equal(again.data.changed, false);
  assert.equal((await User.findById(amy.id)).points, pointsBefore + 5);
  assert.equal(await Attendance.countDocuments({ registration: amyReg._id }), 1);

  // the guest can be ticked too, and the list shows both
  assert.equal((await tick(owner.token, caraRow._id, 2, true)).status, 200);
  const after1 = await sheet(owner.token, sub._id);
  const rows = Object.fromEntries(after1.data.participants.map((p) => [p.name, p]));
  assert.ok(rows["Amy Student"].sessions["1"].markedAt);
  assert.equal(rows["Amy Student"].sessions["1"].markedBy, owner.user.name);
  assert.ok(rows["Cara Guest"].sessions["2"]);
  assert.deepEqual(rows["Bob Student"].sessions, {});

  // untick a mistaken mark: points back, status back to registered
  const un = await tick(owner.token, amyRow._id, 1, false);
  assert.equal(un.status, 200);
  assert.equal(un.data.changed, true);
  assert.equal(un.data.status, "registered");
  assert.equal((await User.findById(amy.id)).points, pointsBefore);
  const amyAfter = await Registration.findById(amyReg._id);
  assert.equal(amyAfter.status, "registered");
  assert.equal(amyAfter.attendedAt, undefined);
  // unticking again is harmless
  assert.equal((await tick(owner.token, amyRow._id, 1, false)).data.changed, false);
});

test("manual ticks and QR scans share the same records", async () => {
  const { eventId, subevents } = await createApprovedEvent(ctx.api, owner.token, hod.token, [subeventPayload()]);
  const sub = subevents[0];
  const s = await ctx.makeUser("participant");
  const reg = await registerUser(ctx.api, s.token, sub._id);

  assert.equal((await tick(owner.token, reg._id, 1, true)).status, 200);
  assert.equal((await openAttendance(ctx.api, owner.token, eventId)).status, 200);
  const scanned = await scan(ctx.api, owner.token, reg.qrToken, 1);
  assert.equal(scanned.status, 400);
  assert.match(scanned.data.message, /already marked/i);
});

test("checks: who may view and mark, valid sessions, certificates, live sub-events", async () => {
  const { subevents } = await createApprovedEvent(ctx.api, owner.token, hod.token, [subeventPayload()]);
  const sub = subevents[0];
  const s = await ctx.makeUser("participant");
  const reg = await registerUser(ctx.api, s.token, sub._id);

  // another coordinator can neither view nor mark
  assert.equal((await sheet(other.token, sub._id)).status, 403);
  assert.equal((await tick(other.token, reg._id, 1, true)).status, 403);
  // participants can't
  assert.equal((await sheet(s.token, sub._id)).status, 403);
  assert.equal((await tick(s.token, reg._id, 1, true)).status, 403);
  // not logged in
  assert.equal((await sheet(undefined, sub._id)).status, 401);

  // HOD and admin can view, read-only
  const hodView = await sheet(hod.token, sub._id);
  assert.equal(hodView.status, 200);
  assert.equal(hodView.data.canMark, false);
  assert.equal((await sheet(admin.token, sub._id)).status, 200);
  assert.equal((await tick(hod.token, reg._id, 1, true)).status, 403);
  assert.equal((await tick(admin.token, reg._id, 1, true)).status, 403);

  // bad input
  assert.equal((await tick(owner.token, reg._id, 2, true)).status, 400); // only 1 session
  assert.equal((await tick(owner.token, reg._id, 0, true)).status, 400);
  assert.equal((await tick(owner.token, reg._id, 1.5, true)).status, 400);
  assert.equal((await tick(owner.token, reg._id, 1, "yes")).status, 400);
  assert.equal((await tick(owner.token, "nope", 1, true)).status, 400);
  assert.equal((await tick(owner.token, "64b000000000000000000000", 1, true)).status, 404);
  assert.equal((await sheet(owner.token, "nope")).status, 400);

  // once a certificate exists the mark can't be removed
  assert.equal((await tick(owner.token, reg._id, 1, true)).status, 200);
  await Certificate.create({ registration: reg._id, verificationToken: `t-${reg._id}` });
  const blocked = await tick(owner.token, reg._id, 1, false);
  assert.equal(blocked.status, 400);
  assert.match(blocked.data.message, /certificate/i);
  assert.equal(await Attendance.countDocuments({ registration: reg._id }), 1);

  // cancelled registrations are not on the list and can't be ticked
  const s2 = await ctx.makeUser("participant");
  const reg2 = await registerUser(ctx.api, s2.token, sub._id);
  await Registration.updateOne({ _id: reg2._id }, { status: "cancelled" });
  const list = await sheet(owner.token, sub._id);
  assert.ok(!list.data.participants.some((p) => p._id === String(reg2._id)));
  assert.equal((await tick(owner.token, reg2._id, 1, true)).status, 400);
});
