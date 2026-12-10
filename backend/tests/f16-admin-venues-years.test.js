import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { setupSuite, createApprovedEvent, subeventPayload, registerUser, daysFor, inDays } from "./helpers.js";
import { User } from "../src/models/User.js";
import { Venue } from "../src/models/Venue.js";
import { Event } from "../src/models/Event.js";
import { Subevent } from "../src/models/Subevent.js";
import { promoteStudents } from "../src/utils/academicYear.js";

let ctx, hod, admin, owner, hc;
before(async () => {
  ctx = await setupSuite("admin_venues_years");
  hod = await ctx.makeUser("hod");
  admin = await ctx.makeUser("admin");
  owner = await ctx.makeUser("coordinator");
  hc = await ctx.makeUser("head_coordinator");
});
after(async () => ctx.close());

/* ---------------- venues ---------------- */

test("admin creates, edits and deletes venues; others cannot", async () => {
  const made = await ctx.api("POST", "/venues", {
    token: admin.token,
    body: { name: "  Seminar Hall A ", location: "Block 1", capacity: "120", notes: "Projector" },
  });
  assert.equal(made.status, 201);
  assert.equal(made.data.venue.name, "Seminar Hall A");
  assert.equal(made.data.venue.capacity, 120);
  const id = made.data.venue._id;

  // duplicate names (any case) are refused
  assert.equal((await ctx.api("POST", "/venues", { token: admin.token, body: { name: "seminar hall a" } })).status, 400);
  assert.equal((await ctx.api("POST", "/venues", { token: admin.token, body: { name: "   " } })).status, 400);
  assert.equal((await ctx.api("POST", "/venues", { token: admin.token, body: { name: "X", capacity: -1 } })).status, 400);
  assert.equal((await ctx.api("POST", "/venues", { token: admin.token, body: { name: "X", capacity: 2.5 } })).status, 400);

  // edit
  const upd = await ctx.api("PATCH", `/venues/${id}`, {
    token: admin.token,
    body: { name: "Seminar Hall 1", capacity: 150, notes: "" },
  });
  assert.equal(upd.status, 200, JSON.stringify(upd.data));
  assert.equal(upd.data.venue.name, "Seminar Hall 1");
  assert.equal(upd.data.venue.capacity, 150);
  assert.equal(upd.data.venue.location, "Block 1"); // untouched
  assert.equal(upd.data.venue.notes, "");
  const other = await ctx.api("POST", "/venues", { token: admin.token, body: { name: "Lab 2" } });
  assert.equal((await ctx.api("PATCH", `/venues/${id}`, { token: admin.token, body: { name: "LAB 2" } })).status, 400);
  assert.equal((await ctx.api("PATCH", `/venues/${id}`, { token: admin.token, body: { name: "" } })).status, 400);
  assert.equal((await ctx.api("PATCH", `/venues/nope`, { token: admin.token, body: { name: "Y" } })).status, 400);
  assert.equal((await ctx.api("PATCH", `/venues/64b000000000000000000000`, { token: admin.token, body: { name: "Y" } })).status, 404);

  // only the admin
  for (const u of [hod, owner, hc]) {
    assert.equal((await ctx.api("PATCH", `/venues/${id}`, { token: u.token, body: { name: "Z" } })).status, 403);
    assert.equal((await ctx.api("DELETE", `/venues/${id}`, { token: u.token })).status, 403);
    assert.equal((await ctx.api("POST", "/venues", { token: u.token, body: { name: "Z" } })).status, 403);
  }
  assert.equal((await ctx.api("DELETE", `/venues/${id}`)).status, 401);

  // an unused venue is removed completely
  const del = await ctx.api("DELETE", `/venues/${other.data.venue._id}`, { token: admin.token });
  assert.equal(del.status, 200);
  assert.equal(del.data.retired, false);
  assert.equal(await Venue.countDocuments({ _id: other.data.venue._id }), 0);
  assert.equal((await ctx.api("DELETE", `/venues/${other.data.venue._id}`, { token: admin.token })).status, 404);
});

test("a venue with upcoming bookings can't be deleted; a venue used in the past is retired", async () => {
  const v = (await ctx.api("POST", "/venues", { token: admin.token, body: { name: "Main Auditorium" } })).data.venue;
  const { subevents } = await createApprovedEvent(ctx.api, owner.token, hod.token, [
    subeventPayload({ name: "Keynote", venue: v._id }),
  ]);

  const blocked = await ctx.api("DELETE", `/venues/${v._id}`, { token: admin.token });
  assert.equal(blocked.status, 409);
  assert.match(blocked.data.message, /Keynote/);
  assert.match(blocked.data.message, /Move them to another venue first/);
  assert.equal((await Venue.findById(v._id)).isActive, true);

  // once the session is over, the venue can go, but past events keep its name
  await Subevent.updateOne(
    { _id: subevents[0]._id },
    { startAt: new Date(Date.now() - 3 * 86400000), endAt: new Date(Date.now() - 3 * 86400000 + 3600000) }
  );
  const gone = await ctx.api("DELETE", `/venues/${v._id}`, { token: admin.token });
  assert.equal(gone.status, 200);
  assert.equal(gone.data.retired, true);
  const kept = await Venue.findById(v._id);
  assert.equal(kept.isActive, false);
  const list = await ctx.api("GET", "/venues");
  assert.ok(!list.data.venues.some((x) => x._id === String(v._id)));
  const pub = await ctx.api("GET", `/events/${subevents[0].event}`);
  assert.equal(pub.status, 200);

  // a retired venue can't be edited; creating the same name brings it back
  assert.equal((await ctx.api("PATCH", `/venues/${v._id}`, { token: admin.token, body: { capacity: 5 } })).status, 404);
  const back = await ctx.api("POST", "/venues", { token: admin.token, body: { name: "main auditorium", capacity: 900 } });
  assert.equal(back.status, 201);
  assert.equal(back.data.venue._id, String(v._id));
  assert.equal(back.data.venue.capacity, 900);
  assert.equal(back.data.venue.isActive, true);
});

/* ---------------- admin edits events ---------------- */

test("admin lists every event and edits any of them without changing its status", async () => {
  const { eventId, subevents } = await createApprovedEvent(ctx.api, owner.token, hod.token, [subeventPayload()]);
  const s = await ctx.makeUser("participant");
  await registerUser(ctx.api, s.token, subevents[0]._id);

  // a pending proposal and a rejected one
  const p = subeventPayload({ startAt: inDays(20), endAt: inDays(20, 2) });
  const pending = await ctx.api("POST", "/events", {
    token: owner.token,
    body: { name: "Pending one", description: "d", numberOfSubevents: 1, ...daysFor([p]), subevents: JSON.stringify([p]) },
  });
  assert.equal(pending.status, 201);
  const pendingId = pending.data.event._id;

  const all = await ctx.api("GET", "/events/admin/all", { token: admin.token });
  assert.equal(all.status, 200);
  const ids = all.data.events.map((e) => e._id);
  assert.ok(ids.includes(eventId) && ids.includes(pendingId));
  assert.ok(all.data.events.find((e) => e._id === eventId).subevents.length === 1);
  for (const u of [owner, hod, hc, s]) {
    assert.equal((await ctx.api("GET", "/events/admin/all", { token: u.token })).status, 403);
  }

  // edit the approved event (stays approved, registrants told)
  const form = await ctx.api("GET", `/events/${eventId}/edit`, { token: admin.token });
  assert.equal(form.status, 200);
  const sub = form.data.subevents[0];
  const before = (await Event.findById(eventId)).status;
  const edited = await ctx.api("PUT", `/events/${eventId}`, {
    token: admin.token,
    body: {
      name: "Renamed by admin",
      description: "New description",
      subevents: JSON.stringify([{ ...sub, name: "Renamed session", maxParticipants: 40 }]),
    },
  });
  assert.equal(edited.status, 200, JSON.stringify(edited.data));
  assert.equal(before, "approved");
  const ev = await Event.findById(eventId);
  assert.equal(ev.status, "approved");
  assert.equal(ev.name, "Renamed by admin");
  const savedSub = await Subevent.findById(sub._id);
  assert.equal(savedSub.name, "Renamed session");
  assert.equal(savedSub.maxParticipants, 40);
  assert.equal(savedSub.status, "approved");
  assert.ok(edited.data.notified >= 1);

  // a pending proposal stays pending; a rejected one is not resubmitted
  assert.equal((await ctx.api("PUT", `/events/${pendingId}`, { token: admin.token, body: { name: "Fixed typo" } })).status, 200);
  assert.equal((await Event.findById(pendingId)).status, "pending_review");
  await Event.updateOne({ _id: pendingId }, { status: "rejected", hodFeedback: "No" });
  assert.equal((await ctx.api("PUT", `/events/${pendingId}`, { token: admin.token, body: { description: "x" } })).status, 200);
  const rej = await Event.findById(pendingId);
  assert.equal(rej.status, "rejected");
  assert.equal(rej.hodFeedback, "No");

  // the usual checks still apply to the admin
  const bad = await ctx.api("PUT", `/events/${eventId}`, {
    token: admin.token,
    body: { subevents: JSON.stringify([{ ...sub, endAt: sub.startAt }]) },
  });
  assert.equal(bad.status, 400);

  // delete and restore
  assert.equal((await ctx.api("DELETE", `/events/${eventId}`, { token: admin.token })).status, 200);
  assert.equal((await ctx.api("GET", `/events/${eventId}/edit`, { token: admin.token })).status, 410);
  assert.ok((await ctx.api("GET", "/events/admin/all", { token: admin.token })).data.events.find((e) => e._id === eventId).deletedAt);
  assert.equal((await ctx.api("PATCH", `/events/${eventId}/restore`, { token: admin.token })).status, 200);
  assert.equal((await ctx.api("GET", `/events/${eventId}/edit`, { token: admin.token })).status, 200);
});

/* ---------------- "Others" year (PG / M.Sc / research scholars) ---------------- */

test("sign-up, profile and event eligibility accept Others; Others are never promoted", async () => {
  const signUp = await ctx.api("POST", "/auth/register", {
    body: {
      name: "Pg Scholar",
      email: `pg-${Date.now()}@example.com`,
      password: "Password123!",
      participantType: "ceg_cse",
      year: "other",
      registerNumber: "2025PG001",
    },
  });
  assert.equal(signUp.status, 201, JSON.stringify(signUp.data));
  assert.equal((await User.findById(signUp.data.user.id)).year, "other");

  const bad = await ctx.api("POST", "/auth/register", {
    body: {
      name: "Bad Year",
      email: `bad-${Date.now()}@example.com`,
      password: "Password123!",
      participantType: "ceg_cse",
      year: "5",
      registerNumber: "2025X",
    },
  });
  assert.equal(bad.status, 400);
  assert.match(bad.data.message, /Others/);

  // profile: a 3rd year can switch to Others and back
  const st = await ctx.makeUser("participant", { year: "3" });
  assert.equal((await ctx.api("PUT", "/auth/me", { token: st.token, body: { year: "other" } })).status, 200);
  assert.equal((await User.findById(st.id)).year, "other");

  // eligibility: a PG-only session admits Others and refuses 1st-4th years
  const pg = await ctx.makeUser("participant", { year: "other" });
  const ug = await ctx.makeUser("participant", { year: "2" });
  const { subevents } = await createApprovedEvent(ctx.api, owner.token, hod.token, [
    subeventPayload({ eligibility: ["other"] }),
    subeventPayload({ eligibility: ["1", "2"] }),
  ]);
  assert.equal((await ctx.api("POST", `/registrations/${subevents[0]._id}/register`, { token: pg.token })).status, 201);
  assert.equal((await ctx.api("POST", `/registrations/${subevents[0]._id}/register`, { token: ug.token })).status, 400);
  assert.equal((await ctx.api("POST", `/registrations/${subevents[1]._id}/register`, { token: pg.token })).status, 400);

  // new sub-events default to every year, Others included
  assert.deepEqual([...new Subevent({}).eligibility], ["1", "2", "3", "4", "other"]);

  // the year rollover leaves Others as they are
  const y4 = await ctx.makeUser("participant", { year: "4" });
  await promoteStudents();
  assert.equal((await User.findById(pg.id)).year, "other");
  assert.equal((await User.findById(y4.id)).year, "passed_out");
});
