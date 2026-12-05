import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { setupSuite, subeventPayload, createApprovedEvent, enableGuests, registerGuest, inDays } from "./helpers.js";
import { User, HOME_COLLEGE, migrateParticipantTypes } from "../src/models/User.js";
import { Event } from "../src/models/Event.js";
import { Subevent } from "../src/models/Subevent.js";

let ctx, hod, admin, head, owner;
let cse, other, guest, external;

const signUp = (body) =>
  ctx.api("POST", "/auth/register", {
    body: { name: "New Student", password: "Password123!", email: `s-${Math.random().toString(36).slice(2)}@test.local`, ...body },
  });

before(async () => {
  ctx = await setupSuite("participant_types");
  hod = await ctx.makeUser("hod");
  admin = await ctx.makeUser("admin");
  head = await ctx.makeUser("head_coordinator");
  owner = await ctx.makeUser("coordinator");
  cse = await ctx.makeUser("participant", { participantType: "ceg_cse" });
  other = await ctx.makeUser("participant", { participantType: "ceg_other", department: "ECE" });
  guest = await ctx.makeUser("participant", { participantType: "other_college", collegeName: "PSG Tech", department: "IT" });
  external = await ctx.makeUser("participant", { participantType: "external", year: undefined });
});

after(async () => {
  await ctx.close();
});

test("sign-up records who the student is, with the details each type needs", async () => {
  // CEG CSE: college and department are fixed
  const a = await signUp({ participantType: "ceg_cse", year: "2", registerNumber: "2024503001", collegeName: "Anything", department: "MECH" });
  assert.equal(a.status, 201, JSON.stringify(a.data));
  assert.equal(a.data.user.participantType, "ceg_cse");
  assert.equal(a.data.user.collegeName, HOME_COLLEGE);
  assert.equal(a.data.user.department, "CSE");
  assert.equal(a.data.user.isGuest, false);

  // other college: college, department, year and phone required
  assert.equal((await signUp({ participantType: "other_college", year: "3", department: "IT", phone: "9876543210" })).status, 400);
  assert.equal(
    (await signUp({ participantType: "other_college", year: "3", collegeName: "CEG Guindy", department: "IT", phone: "9876543210" })).status,
    400,
    "CEG students must pick a CEG option"
  );
  const g = await signUp({ participantType: "other_college", year: "3", collegeName: "PSG College of Technology", department: "IT", phone: "9876543210" });
  assert.equal(g.status, 201, JSON.stringify(g.data));
  assert.equal(g.data.user.isGuest, true);
  assert.equal(g.data.user.collegeName, "PSG College of Technology");

  // external guests: no year, phone required
  assert.equal((await signUp({ participantType: "external", phone: "9876543210", year: "2" })).status, 400);
  const x = await signUp({ participantType: "external", phone: "+91 98765 43210", collegeName: "Zoho" });
  assert.equal(x.status, 201, JSON.stringify(x.data));
  assert.equal(x.data.user.isGuest, true);

  // other CEG department must not claim CSE
  assert.equal((await signUp({ participantType: "ceg_other", year: "1", registerNumber: "R1", department: "CSE" })).status, 400);
  assert.equal((await signUp({ participantType: "alien" })).status, 400);
});

test("students cannot change their own type; the HOD and admin can", async () => {
  await ctx.api("PUT", "/auth/me", { token: guest.token, body: { participantType: "ceg_cse", collegeName: "PSG Tech, Coimbatore" } });
  const me = await User.findById(guest.id).lean();
  assert.equal(me.participantType, "other_college");
  assert.equal(me.collegeName, "PSG Tech, Coimbatore", "guests may edit their college");

  await ctx.api("PUT", "/auth/me", { token: cse.token, body: { department: "ECE", collegeName: "Elsewhere" } });
  const c = await User.findById(cse.id).lean();
  assert.equal(c.department, "CSE");

  assert.equal((await ctx.api("PATCH", `/admin/users/${other.id}/participant-type`, { token: head.token, body: { participantType: "ceg_cse" } })).status, 403);
  const r = await ctx.api("PATCH", `/admin/users/${other.id}/participant-type`, { token: hod.token, body: { participantType: "ceg_cse" } });
  assert.equal(r.status, 200);
  const o = await User.findById(other.id).lean();
  assert.equal(o.participantType, "ceg_cse");
  assert.equal(o.department, "CSE");
  // put it back for the other tests
  await ctx.api("PATCH", `/admin/users/${other.id}/participant-type`, { token: admin.token, body: { participantType: "ceg_other" } });
  assert.equal((await ctx.api("PATCH", `/admin/users/${owner.id}/participant-type`, { token: admin.token, body: { participantType: "external" } })).status, 409);
});

test("who-can-register is enforced for accounts and guest links", async () => {
  const mk = async (audience) => {
    const { eventId, subevents: [sub] } = await createApprovedEvent(ctx.api, owner.token, hod.token, [subeventPayload()]);
    await Event.updateOne({ _id: eventId }, { $set: { audience } });
    return { eventId, sub };
  };
  const reg = (u, sub) => ctx.api("POST", `/registrations/${sub._id}/register`, { token: u.token });

  const cseOnly = await mk("cse_only");
  assert.equal((await reg(other, cseOnly.sub)).status, 403);
  assert.equal((await reg(guest, cseOnly.sub)).status, 403);
  assert.equal((await reg(cse, cseOnly.sub)).status, 201);

  const cegOnly = await mk("ceg_only");
  assert.equal((await reg(guest, cegOnly.sub)).status, 403);
  assert.equal((await reg(external, cegOnly.sub)).status, 403);
  assert.equal((await reg(other, cegOnly.sub)).status, 201);

  const open = await mk("open");
  assert.equal((await reg(guest, open.sub)).status, 201);
  assert.equal((await reg(external, open.sub)).status, 201);

  // guest links: only for open events
  const bad = await enableGuests(ctx.api, owner.token, cegOnly.sub._id);
  assert.equal(bad.status, 400);
  assert.match(bad.data.message, /open to other colleges/);
  assert.equal((await enableGuests(ctx.api, owner.token, open.sub._id)).status, 200);
  assert.equal((await registerGuest(ctx.api, open.sub._id)).status, 201);

  // narrowing an open event closes its guest links
  const edit = await ctx.api("PUT", `/events/${open.eventId}`, { token: head.token, body: { audience: "ceg_only" } });
  assert.equal(edit.status, 200, JSON.stringify(edit.data));
  assert.equal((await Subevent.findById(open.sub._id)).guestRegistration.enabled, false);
  assert.equal((await registerGuest(ctx.api, open.sub._id)).status, 404);
  const ev = await Event.findById(open.eventId).lean();
  assert.ok(ev.changeLog[0].changes.some((c) => c.field === "Who can register"));

  // invalid values
  assert.equal((await ctx.api("PUT", `/events/${open.eventId}`, { token: head.token, body: { audience: "everyone" } })).status, 400);
});

test("guests never appear on the leaderboard", async () => {
  await User.updateMany({ _id: { $in: [cse.id, other.id, guest.id, external.id] } }, { $set: { points: 50 } });
  const lb = await ctx.api("GET", "/leaderboard/participants", { token: cse.token });
  assert.equal(lb.status, 200);
  const names = lb.data.map((u) => u.name);
  assert.ok(names.includes(cse.user.name));
  assert.ok(names.includes(other.user.name));
  assert.ok(!names.includes(guest.user.name));
  assert.ok(!names.includes(external.user.name));
});

test("only CEG CSE students can apply to become coordinators", async () => {
  const status = async (u) => (await ctx.api("GET", "/coordinator-applications/my-application", { token: u.token })).data;
  assert.equal((await status(cse)).canApply, true);
  for (const [u, msg] of [
    [other, /CSE students of CEG only/],
    [guest, /other colleges cannot apply/],
    [external, /External guests cannot apply/],
    [owner, /already a coordinator/],
  ]) {
    const s = await status(u);
    assert.equal(s.canApply, false);
    assert.match(s.reason, msg);
  }
  const submit = await ctx.api("POST", "/coordinator-applications", {
    token: guest.token,
    body: {
      position: "Technical Coordinator",
      eventCategories: ["Workshops"],
      skills: ["Leadership"],
      motivation: "x".repeat(60),
      previousExperience: "y".repeat(30),
      declarationAccepted: true,
    },
  });
  assert.ok(submit.status >= 400);
});

test("legacy accounts are classified once", async () => {
  const ids = [];
  for (const [college, dept] of [
    ["", "CSE"],
    [HOME_COLLEGE, "ECE"],
    ["Some Other College", "IT"],
  ]) {
    const u = await ctx.makeUser("participant", { collegeName: college, department: dept });
    await User.collection.updateOne({ _id: u.id }, { $unset: { participantType: "" } });
    ids.push(u.id);
  }
  await migrateParticipantTypes();
  const types = await Promise.all(ids.map(async (id) => (await User.findById(id).lean()).participantType));
  assert.deepEqual(types, ["ceg_cse", "ceg_other", "other_college"]);
});

test("flagship: head coordinators, HOD and admin choose it; everyone sees it", async () => {
  const { eventId } = await createApprovedEvent(ctx.api, owner.token, hod.token, [subeventPayload({ startAt: inDays(20), endAt: inDays(20, 2) })]);
  const put = (token, body) => ctx.api("PUT", "/site/flagship", { token, body });

  assert.equal((await put(owner.token, { eventId })).status, 403);
  assert.equal((await put(cse.token, { eventId })).status, 403);

  const r = await put(head.token, { eventId, title: "Kurukshetra '27", blurb: "The flagship tech fest.", ctaLabel: "Register" });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  const pub = await ctx.api("GET", "/site/flagship");
  assert.equal(pub.data.flagship.mode, "manual");
  assert.equal(String(pub.data.flagship.eventId), String(eventId));
  assert.equal(pub.data.flagship.title, "Kurukshetra '27");

  // unapproved or deleted events cannot be featured; a deleted choice falls back to automatic
  const pending = await Event.create({ name: "Draft", description: "d", date: new Date(), createdBy: owner.id });
  assert.equal((await put(admin.token, { eventId: pending._id })).status, 400);
  await Event.updateOne({ _id: eventId }, { $set: { deletedAt: new Date() } });
  const after = await ctx.api("GET", "/site/flagship");
  assert.equal(after.data.flagship.mode, "auto");
  assert.equal(after.data.flagship.staleEvent, true);

  // back to automatic
  assert.equal((await put(hod.token, { eventId: null })).status, 200);
  assert.equal((await ctx.api("GET", "/site/flagship")).data.flagship.mode, "auto");
});
