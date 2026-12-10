import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import {
  setupSuite,
  sentEmails,
  subeventPayload,
  createApprovedEvent,
  registerUser,
  openAttendance,
  inDays,
  isPdf,
} from "./helpers.js";
import { migrateVolunteerIndexes, VolunteerSignup } from "../src/models/Volunteer.js";
import { Attendance } from "../src/models/Attendance.js";
import { Event } from "../src/models/Event.js";

let ctx, hod, owner, other, vol, vol2, stranger, attendee;
let eventId, sub, otherEventId, otherSub, slotId;
const settle = () => new Promise((r) => setTimeout(r, 150));

const template = {
  orientation: "landscape",
  backgroundUrl: "",
  elements: [{ text: "Certificate for {participantName}", x: 10, y: 40, width: 80, fontSize: 24 }],
  qr: { enabled: true, x: 85, y: 75, size: 12 },
};

before(async () => {
  ctx = await setupSuite("volunteer_tasks");
  await migrateVolunteerIndexes();
  hod = await ctx.makeUser("hod");
  owner = await ctx.makeUser("coordinator");
  other = await ctx.makeUser("faculty");
  vol = await ctx.makeUser("participant", { name: "Vani Volunteer", registerNumber: "21CS100", phone: "9000000100", section: "B" });
  vol2 = await ctx.makeUser("participant", { name: "Ravi Request" });
  stranger = await ctx.makeUser("participant");
  attendee = await ctx.makeUser("participant", { name: "Asha Attendee" });
  ({ eventId, subevents: [sub] } = await createApprovedEvent(ctx.api, owner.token, hod.token, [
    subeventPayload({ totalSessions: 2 }),
  ]));
  ({ eventId: otherEventId, subevents: [otherSub] } = await createApprovedEvent(ctx.api, other.token, hod.token, [
    subeventPayload({ startAt: inDays(9), endAt: inDays(9, 2) }),
  ]));
  const made = await ctx.api("POST", "/volunteers/slots", {
    token: owner.token,
    body: { eventId, title: "Front desk", startAt: inDays(6), endAt: inDays(6, 3), capacity: 1 },
  });
  slotId = made.data.slot._id;
});
after(async () => ctx.close());

const review = (token, id, decision) => ctx.api("PATCH", `/volunteers/signups/${id}/review`, { token, body: { decision } });
const setTasks = (token, id, tasks) => ctx.api("PUT", `/volunteers/signups/${id}/tasks`, { token, body: { tasks } });
const request = (token) => ctx.api("POST", `/volunteers/slots/${slotId}/signup`, { token });

let volSignup, vol2Signup;

test("the team sees every request with the student's details and accepts or rejects each one", async () => {
  const a = await request(vol.token);
  assert.equal(a.status, 201);
  assert.equal(a.data.signup.approval, "pending");
  volSignup = a.data.signup._id;
  const b = await request(vol2.token);
  assert.equal(b.status, 201);
  vol2Signup = b.data.signup._id;

  const list = await ctx.api("GET", `/volunteers/slots/${slotId}/signups`, { token: owner.token });
  assert.equal(list.status, 200);
  assert.equal(list.data.signups.length, 2);
  const row = list.data.signups.find((s) => s._id === volSignup);
  assert.equal(row.user.name, "Vani Volunteer");
  assert.equal(row.user.registerNumber, "21CS100");
  assert.equal(row.user.phone, "9000000100");
  assert.equal(row.user.section, "B");
  assert.equal(row.user.department, "CSE");
  assert.equal(row.user.email, vol.user.email);
  assert.equal(row.approval, "pending");
  assert.ok(!("certificateToken" in row));
  assert.equal(list.data.taken, 0);

  // the slot count shows requests waiting
  const manage = await ctx.api("GET", "/volunteers/manage", { token: owner.token });
  const slot = manage.data.events.find((e) => e._id === eventId).slots[0];
  assert.equal(slot.pending, 2);
  assert.equal(slot.taken, 0);

  // only the event's team
  assert.equal((await ctx.api("GET", `/volunteers/slots/${slotId}/signups`, { token: other.token })).status, 403);
  assert.equal((await review(other.token, volSignup, "approved")).status, 403);
  assert.equal((await review(vol.token, volSignup, "approved")).status, 403);
  assert.equal((await review(owner.token, volSignup, "maybe")).status, 400);

  sentEmails.length = 0;
  const ok = await review(owner.token, volSignup, "approved");
  assert.equal(ok.status, 200);
  assert.equal(ok.data.signup.approval, "approved");
  assert.equal((await review(owner.token, volSignup, "approved")).data.changed, false);
  // one place: nobody else can be accepted
  const full = await review(owner.token, vol2Signup, "approved");
  assert.equal(full.status, 409);
  assert.match(full.data.message, /places are taken/);
  const no = await review(owner.token, vol2Signup, "rejected");
  assert.equal(no.status, 200);
  await settle();
  assert.ok(sentEmails.some((m) => m.to === vol.user.email && /volunteering at/.test(m.subject)));
  assert.ok(sentEmails.some((m) => m.to === vol2.user.email && /volunteer request/.test(m.subject)));

  // the student sees the outcome and can't ask again for the same slot
  const mine = await ctx.api("GET", "/volunteers/me", { token: vol2.token });
  assert.equal(mine.data.signups[0].approval, "rejected");
  const again = await request(vol2.token);
  assert.equal(again.status, 400);
  assert.match(again.data.message, /did not accept/);
  // a rejected request can't be withdrawn or marked
  assert.equal((await ctx.api("PATCH", `/volunteers/signups/${vol2Signup}/cancel`, { token: vol2.token })).status, 400);
  assert.equal((await ctx.api("PATCH", `/volunteers/signups/${vol2Signup}`, { token: owner.token, body: { status: "completed" } })).status, 400);
});

test("the team gives accepted volunteers tasks", async () => {
  assert.equal((await setTasks(owner.token, volSignup, ["attendance", "cooking"])).status, 400);
  assert.equal((await setTasks(owner.token, volSignup, "attendance")).status, 400);
  assert.equal((await setTasks(other.token, volSignup, ["attendance"])).status, 403);
  assert.equal((await setTasks(owner.token, vol2Signup, ["attendance"])).status, 400, "not accepted");

  sentEmails.length = 0;
  const r = await setTasks(owner.token, volSignup, ["certificates", "attendance", "attendance"]);
  assert.equal(r.status, 200);
  assert.deepEqual(r.data.signup.tasks, ["attendance", "certificates"]);
  await settle();
  assert.ok(sentEmails.some((m) => m.to === vol.user.email && /tasks/.test(m.subject)));

  const tasks = await ctx.api("GET", "/volunteers/tasks", { token: vol.token });
  assert.equal(tasks.status, 200);
  assert.equal(tasks.data.events.length, 1);
  assert.equal(tasks.data.events[0]._id, eventId);
  assert.deepEqual(tasks.data.events[0].tasks, ["attendance", "certificates"]);
  assert.equal(tasks.data.events[0].subevents[0]._id, sub._id);
  assert.deepEqual(tasks.data.events[0].roles, ["Front desk"]);
  assert.equal((await ctx.api("GET", "/volunteers/tasks", { token: stranger.token })).data.events.length, 0);
});

test("a volunteer with the attendance task takes attendance for that event only", async () => {
  const reg = await registerUser(ctx.api, attendee.token, sub._id);
  const ownReg = await registerUser(ctx.api, vol.token, sub._id);
  const sheetUrl = (id) => `/volunteers/tasks/subevents/${id}/attendance`;
  const tickUrl = (id) => `/volunteers/tasks/registrations/${id}/attendance`;

  const sheet = await ctx.api("GET", sheetUrl(sub._id), { token: vol.token });
  assert.equal(sheet.status, 200, JSON.stringify(sheet.data));
  assert.equal(sheet.data.canMark, true);
  assert.ok(sheet.data.participants.some((p) => p.name === "Asha Attendee"));

  const tick = await ctx.api("PUT", tickUrl(reg._id), { token: vol.token, body: { sessionNumber: 2, present: true } });
  assert.equal(tick.status, 200, JSON.stringify(tick.data));
  assert.equal(tick.data.mark.markedBy, "Vani Volunteer");
  assert.equal(await Attendance.countDocuments({ registration: reg._id, sessionNumber: 2 }), 1);

  // not their own attendance
  const own = await ctx.api("PUT", tickUrl(ownReg._id), { token: vol.token, body: { sessionNumber: 1, present: true } });
  assert.equal(own.status, 403);
  assert.match(own.data.message, /own attendance/);

  // QR scanning works for them too, once attendance is open
  assert.equal((await openAttendance(ctx.api, owner.token, eventId)).status, 200);
  const scanned = await ctx.api("POST", "/volunteers/tasks/attendance/scan", { token: vol.token, body: { qrToken: reg.qrToken, sessionNumber: 1 } });
  assert.equal(scanned.status, 200, JSON.stringify(scanned.data));
  assert.equal(
    (await ctx.api("POST", "/volunteers/tasks/attendance/scan", { token: vol.token, body: { qrToken: ownReg.qrToken, sessionNumber: 1 } })).status,
    403
  );
  assert.equal((await ctx.api("POST", "/volunteers/tasks/attendance/scan", { token: vol.token, body: { qrToken: "nope", sessionNumber: 1 } })).status, 404);

  // another event: no access
  const otherReg = await registerUser(ctx.api, stranger.token, otherSub._id);
  assert.equal((await ctx.api("GET", sheetUrl(otherSub._id), { token: vol.token })).status, 403);
  assert.equal((await ctx.api("PUT", tickUrl(otherReg._id), { token: vol.token, body: { sessionNumber: 1, present: true } })).status, 403);
  assert.equal(
    (await ctx.api("POST", "/volunteers/tasks/attendance/scan", { token: vol.token, body: { qrToken: otherReg.qrToken, sessionNumber: 1 } })).status,
    403
  );

  // people without the task, and the coordinator routes stay closed to volunteers
  assert.equal((await ctx.api("GET", sheetUrl(sub._id), { token: stranger.token })).status, 403);
  assert.equal((await ctx.api("GET", sheetUrl(sub._id), { token: vol2.token })).status, 403, "rejected");
  assert.equal((await ctx.api("GET", `/registrations/subevent/${sub._id}/attendance`, { token: vol.token })).status, 403);
  assert.equal((await ctx.api("PUT", `/registrations/${reg._id}/attendance`, { token: vol.token, body: { sessionNumber: 1, present: false } })).status, 403);
  assert.equal((await ctx.api("POST", "/registrations/attendance/scan", { token: vol.token, body: { qrToken: reg.qrToken, sessionNumber: 2 } })).status, 403);
  assert.equal((await ctx.api("GET", `/events/${eventId}/certificate-template`, { token: vol.token })).status, 403);
});

test("a volunteer with the certificate task designs that event's certificate", async () => {
  const base = `/volunteers/tasks/events/${eventId}/certificate-template`;
  const got = await ctx.api("GET", base, { token: vol.token });
  assert.equal(got.status, 200);
  assert.equal(got.data.usingDefault, true);
  const preview = await ctx.api("POST", `${base}/preview`, { token: vol.token, body: template });
  assert.equal(preview.status, 200);
  assert.ok(isPdf(preview.data));
  const saved = await ctx.api("PUT", base, { token: vol.token, body: template });
  assert.equal(saved.status, 200, JSON.stringify(saved.data));
  assert.ok((await Event.findById(eventId)).certificateTemplate);
  // the coordinator sees the volunteer's template
  const ownerView = await ctx.api("GET", `/events/${eventId}/certificate-template`, { token: owner.token });
  assert.equal(ownerView.data.usingDefault, false);
  assert.equal((await ctx.api("DELETE", base, { token: vol.token })).status, 200);

  // other events / people without the task
  assert.equal((await ctx.api("GET", `/volunteers/tasks/events/${otherEventId}/certificate-template`, { token: vol.token })).status, 403);
  assert.equal((await ctx.api("PUT", base, { token: stranger.token, body: template })).status, 403);
  assert.equal((await ctx.api("GET", `/volunteers/tasks/events/nope/certificate-template`, { token: vol.token })).status, 400);
});

test("taking a task away, or removing the volunteer, ends the access", async () => {
  assert.equal((await setTasks(owner.token, volSignup, ["certificates"])).status, 200);
  assert.equal((await ctx.api("GET", `/volunteers/tasks/subevents/${sub._id}/attendance`, { token: vol.token })).status, 403);
  assert.equal((await ctx.api("GET", `/volunteers/tasks/events/${eventId}/certificate-template`, { token: vol.token })).status, 200);

  // rejecting an accepted volunteer clears their tasks
  assert.equal((await review(owner.token, volSignup, "rejected")).status, 200);
  assert.deepEqual([...(await VolunteerSignup.findById(volSignup)).tasks], []);
  assert.equal((await ctx.api("GET", `/volunteers/tasks/events/${eventId}/certificate-template`, { token: vol.token })).status, 403);
  // and the place is free again
  assert.equal((await review(owner.token, vol2Signup, "approved")).status, 200);

  // the team removes a volunteer completely
  assert.equal((await setTasks(owner.token, vol2Signup, ["attendance"])).status, 200);
  assert.equal((await ctx.api("DELETE", `/volunteers/signups/${vol2Signup}`, { token: other.token })).status, 403);
  assert.equal((await ctx.api("DELETE", `/volunteers/signups/${vol2Signup}`, { token: vol2.token })).status, 403);
  assert.equal((await ctx.api("DELETE", `/volunteers/signups/${vol2Signup}`, { token: owner.token })).status, 200);
  assert.equal(await VolunteerSignup.countDocuments({ _id: vol2Signup }), 0);
  assert.equal((await ctx.api("GET", `/volunteers/tasks/subevents/${sub._id}/attendance`, { token: vol2.token })).status, 403);
  assert.equal((await ctx.api("DELETE", `/volunteers/signups/${vol2Signup}`, { token: owner.token })).status, 404);
  // once removed, they may ask again
  assert.equal((await request(vol2.token)).status, 201);

  // a volunteer who withdraws loses their tasks
  const third = await ctx.makeUser("participant");
  const slot2 = await ctx.api("POST", "/volunteers/slots", {
    token: owner.token,
    body: { eventId, title: "Stage", startAt: inDays(6, 4), endAt: inDays(6, 6), capacity: 2 },
  });
  const r = await ctx.api("POST", `/volunteers/slots/${slot2.data.slot._id}/signup`, { token: third.token });
  assert.equal((await review(owner.token, r.data.signup._id, "approved")).status, 200);
  assert.equal((await setTasks(owner.token, r.data.signup._id, ["attendance"])).status, 200);
  assert.equal((await ctx.api("GET", `/volunteers/tasks/subevents/${sub._id}/attendance`, { token: third.token })).status, 200);
  assert.equal((await ctx.api("PATCH", `/volunteers/signups/${r.data.signup._id}/cancel`, { token: third.token })).status, 200);
  assert.equal((await ctx.api("GET", `/volunteers/tasks/subevents/${sub._id}/attendance`, { token: third.token })).status, 403);
});

test("sign-ups from before requests needed accepting count as accepted", async () => {
  const s = await ctx.makeUser("participant");
  const legacy = await VolunteerSignup.collection.insertOne({
    slot: new (await import("mongoose")).default.Types.ObjectId(slotId),
    event: new (await import("mongoose")).default.Types.ObjectId(eventId),
    user: s.id,
    status: "signed_up",
    createdAt: new Date(),
    updatedAt: new Date(),
  });
  await migrateVolunteerIndexes();
  const doc = await VolunteerSignup.findById(legacy.insertedId);
  assert.equal(doc.approval, "approved");
  assert.deepEqual([...doc.tasks], []);
});
