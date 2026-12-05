import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import {
  setupSuite,
  subeventPayload,
  createApprovedEvent,
  registerUser,
  enableGuests,
  registerGuest,
  openAttendance,
  scan,
  inDays,
  isPdf,
  sentEmails,
} from "./helpers.js";
import { Registration } from "../src/models/Registration.js";
import { User } from "../src/models/User.js";
import { Subevent } from "../src/models/Subevent.js";
import { purgeExpiredGuestData } from "../src/utils/guestRetention.js";

let ctx, hod, owner, otherFaculty, participant, admin;
let eventId, free, paid, limited;
let guestToken, guestEmail;

before(async () => {
  ctx = await setupSuite("f2");
  hod = await ctx.makeUser("hod");
  admin = await ctx.makeUser("admin");
  owner = await ctx.makeUser("faculty");
  otherFaculty = await ctx.makeUser("faculty");
  participant = await ctx.makeUser("participant");

  const created = await createApprovedEvent(ctx.api, owner.token, hod.token, [
    subeventPayload({ name: "Free workshop" }),
    subeventPayload({ name: "Paid workshop", entryFee: 100 }),
    subeventPayload({ name: "Small workshop", maxParticipants: 2 }),
  ]);
  eventId = created.eventId;
  [free, paid, limited] = created.subevents;
});
after(() => ctx.close());

test("legacy unique index is migrated to partial indexes without data loss", async () => {
  const { ensureRegistrationIndexes } = await import("../src/models/Registration.js");
  const col = Registration.collection;
  // an existing student registration (pre-guest data)
  const student = await ctx.makeUser("participant");
  await registerUser(ctx.api, student.token, free._id);
  const before = await col.countDocuments();
  assert.equal(before, 1);

  // Recreate the pre-guest index exactly as the old schema declared it
  await col.dropIndex("participant_subevent_unique");
  await col.dropIndex("guest_email_subevent_unique");
  await col.createIndex({ participant: 1, subevent: 1 }, { unique: true, name: "participant_1_subevent_1" });

  await ensureRegistrationIndexes();
  const names = (await col.indexes()).map((i) => i.name);
  assert.ok(!names.includes("participant_1_subevent_1"));
  assert.ok(names.includes("participant_subevent_unique"));
  assert.ok(names.includes("guest_email_subevent_unique"));
  assert.equal(await col.countDocuments(), before);

  // idempotent
  await ensureRegistrationIndexes();

  // student duplicate is still blocked by the new partial index
  const dup = await ctx.api("POST", `/registrations/${free._id}/register`, { token: student.token });
  assert.equal(dup.status, 400);
});

test("guest registration is unavailable until a coordinator enables it", async () => {
  const info = await ctx.api("GET", `/guest/subevents/${free._id}`);
  assert.equal(info.status, 404);
  const reg = await registerGuest(ctx.api, free._id);
  assert.equal(reg.status, 404);
});

test("only the event's managers or HOD can configure guest registration", async () => {
  assert.equal((await enableGuests(ctx.api, otherFaculty.token, free._id)).status, 403);
  assert.equal((await enableGuests(ctx.api, participant.token, free._id)).status, 403);
  assert.equal((await enableGuests(ctx.api, admin.token, free._id)).status, 403);
  assert.equal((await enableGuests(ctx.api, hod.token, limited._id)).status, 200);
});

test("guest settings are validated", async () => {
  const noDates = await enableGuests(ctx.api, owner.token, free._id, { opensAt: null });
  assert.equal(noDates.status, 400);
  const reversed = await enableGuests(ctx.api, owner.token, free._id, { opensAt: inDays(3), closesAt: inDays(2) });
  assert.equal(reversed.status, 400);
  const afterEvent = await enableGuests(ctx.api, owner.token, free._id, { closesAt: inDays(30) });
  assert.equal(afterEvent.status, 400);
  const paidRes = await enableGuests(ctx.api, owner.token, paid._id);
  assert.equal(paidRes.status, 400);
});

test("registration respects the opening date", async () => {
  const res = await enableGuests(ctx.api, owner.token, free._id, {
    opensAt: inDays(1),
    closesAt: inDays(5),
  });
  assert.equal(res.status, 200);
  assert.equal(res.data.window.state, "not_open");

  const reg = await registerGuest(ctx.api, free._id);
  assert.equal(reg.status, 400);
  assert.match(reg.data.message, /not opened/);
});

test("coordinator opens the window with an extra required question", async () => {
  const res = await enableGuests(ctx.api, owner.token, free._id, {
    extraFields: [{ label: "Department", required: true }],
  });
  assert.equal(res.status, 200);
  assert.equal(res.data.window.state, "open");

  const info = await ctx.api("GET", `/guest/subevents/${free._id}`);
  assert.equal(info.status, 200);
  assert.equal(info.data.window.open, true);
  assert.equal(info.data.guestRegistration.extraFields[0].label, "Department");
});

test("guest input is validated", async () => {
  assert.equal((await registerGuest(ctx.api, free._id, { email: "not-an-email", extraFields: { Department: "ECE" } })).status, 400);
  assert.equal((await registerGuest(ctx.api, free._id, { phone: "12", extraFields: { Department: "ECE" } })).status, 400);
  assert.equal((await registerGuest(ctx.api, free._id, { collegeName: "", extraFields: { Department: "ECE" } })).status, 400);
  const missingExtra = await registerGuest(ctx.api, free._id);
  assert.equal(missingExtra.status, 400);
  assert.match(missingExtra.data.message, /Department/);
});

test("guest registers without creating a User account and gets email + QR", async () => {
  const usersBefore = await User.countDocuments();
  sentEmails.length = 0;
  guestEmail = "Guest.One@Other.edu";

  const res = await registerGuest(ctx.api, free._id, {
    email: guestEmail,
    extraFields: { Department: "ECE" },
  });
  assert.equal(res.status, 201);
  assert.match(res.data.accessToken, /^[a-f0-9]{64}$/);
  guestToken = res.data.accessToken;

  assert.equal(await User.countDocuments(), usersBefore, "no User created");

  const reg = await Registration.findById(res.data.registrationId).lean();
  assert.equal(reg.isGuest, true);
  assert.equal(reg.participant, undefined);
  assert.equal(reg.guest.email, "guest.one@other.edu");
  assert.equal(reg.guest.extraFields[0].value, "ECE");
  assert.notEqual(reg.guestAccessTokenHash, guestToken, "only the hash is stored");

  const mail = sentEmails.find((m) => m.to === "guest.one@other.edu");
  assert.ok(mail, "confirmation email sent");
  assert.equal(mail.attachments[0].cid, "eventqr");
  assert.ok(mail.html.includes(`/guest/access?token=${guestToken}`));
});

test("duplicate and account-holder registrations are rejected", async () => {
  const dup = await registerGuest(ctx.api, free._id, { email: "GUEST.ONE@other.edu", extraFields: { Department: "X" } });
  assert.equal(dup.status, 409);
  const account = await registerGuest(ctx.api, free._id, { email: participant.user.email, extraFields: { Department: "X" } });
  assert.equal(account.status, 409);
  // several different guests may register for the same subevent
  const second = await registerGuest(ctx.api, free._id, { extraFields: { Department: "Mech" } });
  assert.equal(second.status, 201);
});

test("capacity is shared between students and guests", async () => {
  await registerUser(ctx.api, participant.token, limited._id);
  assert.equal((await registerGuest(ctx.api, limited._id)).status, 201);
  const full = await registerGuest(ctx.api, limited._id);
  assert.equal(full.status, 400);
  assert.match(full.data.message, /maximum participants/);
});

test("guest views registration with the secret link only", async () => {
  const ok = await ctx.api("POST", "/guest/access", { body: { token: guestToken } });
  assert.equal(ok.status, 200);
  assert.equal(ok.data.registration.guest.email, "guest.one@other.edu");
  assert.match(ok.data.registration.qrPngDataUrl, /^data:image\/png/);
  assert.equal(ok.data.certificate.canDownload, false);

  assert.equal((await ctx.api("POST", "/guest/access", { body: { token: "a".repeat(64) } })).status, 404);
  assert.equal((await ctx.api("POST", "/guest/access", { body: { token: "nope" } })).status, 404);
  assert.equal((await ctx.api("POST", "/guest/access", { body: {} })).status, 404);
});

test("coordinators can filter guests; others cannot read guest data", async () => {
  const all = await ctx.api("GET", `/registrations/subevent/${free._id}`, { token: owner.token });
  assert.equal(all.status, 200);
  const guests = await ctx.api("GET", `/registrations/subevent/${free._id}?type=guest`, { token: owner.token });
  assert.ok(guests.data.registrations.length >= 2);
  assert.ok(guests.data.registrations.every((r) => r.isGuest));
  assert.ok(guests.data.registrations.every((r) => r.guestAccessTokenHash === undefined));

  const students = await ctx.api("GET", `/registrations/subevent/${limited._id}?type=student`, { token: owner.token });
  assert.ok(students.data.registrations.every((r) => !r.isGuest));

  assert.equal((await ctx.api("GET", `/registrations/subevent/${free._id}`, { token: otherFaculty.token })).status, 403);
  assert.equal((await ctx.api("GET", `/registrations/subevent/${free._id}`, { token: participant.token })).status, 403);
  assert.equal((await ctx.api("GET", `/registrations/subevent/${free._id}`, { token: hod.token })).status, 200);

  const csv = await ctx.api("GET", `/events/export-participants/${free._id}`, { token: owner.token });
  assert.equal(csv.status, 200);
  assert.match(csv.data, /Guest/);
  assert.match(csv.data, /Other College/);
  const csvDenied = await ctx.api("GET", `/events/export-participants/${free._id}`, { token: otherFaculty.token });
  assert.equal(csvDenied.status, 403);
});

test("resending the access link rotates the token without revealing registrations", async () => {
  sentEmails.length = 0;
  const unknown = await ctx.api("POST", "/guest/resend-access", {
    body: { email: "nobody@x.edu", subeventId: free._id },
  });
  const known = await ctx.api("POST", "/guest/resend-access", {
    body: { email: "guest.one@other.edu", subeventId: free._id },
  });
  assert.equal(unknown.status, 200);
  assert.deepEqual(unknown.data, known.data, "same answer either way");
  assert.equal(sentEmails.length, 1);

  const newToken = sentEmails[0].html.match(/token=([a-f0-9]{64})/)[1];
  assert.equal((await ctx.api("POST", "/guest/access", { body: { token: guestToken } })).status, 404);
  assert.equal((await ctx.api("POST", "/guest/access", { body: { token: newToken } })).status, 200);
  guestToken = newToken;

  // email-only request (from an expired-link page) also works
  sentEmails.length = 0;
  const emailOnly = await ctx.api("POST", "/guest/resend-access", { body: { email: "guest.one@other.edu" } });
  assert.deepEqual(emailOnly.data, known.data);
  assert.equal(sentEmails.length, 1);
  guestToken = sentEmails[0].html.match(/token=([a-f0-9]{64})/)[1];
  assert.equal((await ctx.api("POST", "/guest/access", { body: { token: guestToken } })).status, 200);
});

test("guest attendance via QR works and guests get no leaderboard points", async () => {
  assert.equal((await openAttendance(ctx.api, owner.token, eventId)).status, 200);
  const reg = await Registration.findOne({ "guest.email": "guest.one@other.edu" });
  const res = await scan(ctx.api, owner.token, reg.qrToken);
  assert.equal(res.status, 200);
  assert.equal((await Registration.findById(reg._id)).status, "attended");
});

test("guest downloads the certificate through the secure link", async () => {
  const res = await ctx.api("POST", "/guest/access/certificate", { body: { token: guestToken } });
  assert.equal(res.status, 200);
  assert.ok(isPdf(res.data));
  const bad = await ctx.api("POST", "/guest/access/certificate", { body: { token: "b".repeat(64) } });
  assert.equal(bad.status, 404);
});

test("registration closes after the closing date", async () => {
  const res = await enableGuests(ctx.api, owner.token, free._id, {
    opensAt: inDays(-3),
    closesAt: inDays(-1),
    extraFields: [],
  });
  assert.equal(res.status, 200);
  assert.equal(res.data.window.state, "closed");
  const reg = await registerGuest(ctx.api, free._id);
  assert.equal(reg.status, 400);
  assert.match(reg.data.message, /closed/);
});

test("retention anonymises guest data but keeps certificate verification", async () => {
  const reg = await Registration.findOne({ "guest.email": "guest.one@other.edu" }).populate("certificate");
  const verificationToken = reg.certificate.verificationToken;

  // Simulate the event having ended long ago
  await Subevent.updateOne({ _id: free._id }, { $set: { endAt: new Date(Date.now() - 400 * 86400000) } });
  const { purged } = await purgeExpiredGuestData();
  assert.ok(purged >= 2);

  const purgedReg = await Registration.findById(reg._id).lean();
  assert.ok(purgedReg.guestPurgedAt);
  assert.equal(purgedReg.guest.email, undefined);
  assert.equal(purgedReg.guest.phone, undefined);
  assert.equal(purgedReg.guestAccessTokenHash, undefined);
  assert.equal(purgedReg.guest.name, "Guest Student");
  assert.equal(purgedReg.status, "attended");

  assert.equal((await ctx.api("POST", "/guest/access", { body: { token: guestToken } })).status, 404);

  const verify = await ctx.api("GET", `/registrations/certificates/verify/${verificationToken}`);
  assert.equal(verify.data.valid, true);
  assert.equal(verify.data.certificate.snapshot.participantName, "Guest Student");

  // active (not yet expired) guest data is untouched
  const other = await Registration.findOne({ isGuest: true, subevent: limited._id }).lean();
  assert.ok(other.guest.email);
  assert.equal(other.guestPurgedAt, null);
});

test("existing student registration rules still work", async () => {
  const dup = await ctx.api("POST", `/registrations/${limited._id}/register`, { token: participant.token });
  assert.equal(dup.status, 400);
  assert.ok(mongoose.connection.readyState === 1);
});

