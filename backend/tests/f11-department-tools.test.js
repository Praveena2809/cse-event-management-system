import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import {
  setupSuite,
  sentEmails,
  subeventPayload,
  createApprovedEvent,
  registerUser,
  openAttendance,
  scan,
  inDays,
  isPdf,
} from "./helpers.js";
import { Registration } from "../src/models/Registration.js";
import { Announcement } from "../src/models/Announcement.js";
import { HeadCoordinatorAppointment } from "../src/models/HeadCoordinatorAppointment.js";
import { sendSessionReminders } from "../src/utils/reminders.js";
import { publishDueAnnouncements } from "../src/utils/scheduledAnnouncements.js";
import { migrateUserIndexes } from "../src/models/User.js";
import { migrateVolunteerIndexes } from "../src/models/Volunteer.js";

let ctx, hod, head, owner, outsider, s1, s2, s3;
let eventId, sub;
const settle = () => new Promise((r) => setTimeout(r, 150));

before(async () => {
  ctx = await setupSuite("dept_tools");
  await migrateUserIndexes();
  await migrateVolunteerIndexes();
  hod = await ctx.makeUser("hod");
  head = await ctx.makeUser("head_coordinator");
  await HeadCoordinatorAppointment.create({ user: head.id, appointedBy: hod.id });
  owner = await ctx.makeUser("coordinator");
  outsider = await ctx.makeUser("coordinator");
  s1 = await ctx.makeUser("participant", { year: "1" });
  s2 = await ctx.makeUser("participant", { year: "3" });
  s3 = await ctx.makeUser("participant", { year: "3" });
  ({ eventId, subevents: [sub] } = await createApprovedEvent(ctx.api, owner.token, hod.token, [
    subeventPayload({ startAt: inDays(0, 12), endAt: inDays(0, 14) }),
  ]));
});

after(async () => {
  await ctx.close();
});

test("users without tokens never collide on the unique indexes", async () => {
  // regression: unique tokens must allow many users without one
  for (let i = 0; i < 3; i++) await ctx.makeUser("participant");
});

test("volunteers: team posts slots, students sign up, team marks hours, certificate verifies", async () => {
  const create = (token, body) => ctx.api("POST", "/volunteers/slots", { token, body });
  const slotBody = { eventId, title: "Registration desk", startAt: inDays(1), endAt: inDays(1, 3), capacity: 1, location: "CSE foyer" };
  assert.equal((await create(outsider.token, slotBody)).status, 403, "only the event's team");
  assert.equal((await create(owner.token, { ...slotBody, capacity: 0 })).status, 400);
  const made = await create(owner.token, slotBody);
  assert.equal(made.status, 201, JSON.stringify(made.data));
  const slotId = made.data.slot._id;

  const open = await ctx.api("GET", "/volunteers/slots", { token: s1.token });
  assert.ok(open.data.slots.some((s) => s._id === slotId));

  // a request waits for the team; only accepted volunteers take a place
  const signup = await ctx.api("POST", `/volunteers/slots/${slotId}/signup`, { token: s1.token });
  assert.equal(signup.status, 201);
  assert.equal(signup.data.signup.approval, "pending");
  const second = await ctx.api("POST", `/volunteers/slots/${slotId}/signup`, { token: s2.token });
  assert.equal(second.status, 201, "more requests than places are allowed");
  assert.equal(
    (await ctx.api("PATCH", `/volunteers/signups/${signup.data.signup._id}/review`, { token: owner.token, body: { decision: "approved" } })).status,
    200
  );
  const over = await ctx.api("PATCH", `/volunteers/signups/${second.data.signup._id}/review`, { token: owner.token, body: { decision: "approved" } });
  assert.equal(over.status, 409, "no place left to accept into");
  assert.equal((await ctx.api("POST", `/volunteers/slots/${slotId}/signup`, { token: s3.token })).status, 409, "full");
  assert.equal((await ctx.api("POST", `/volunteers/slots/${slotId}/signup`, { token: s1.token })).status, 400, "no double sign-up");
  assert.equal(
    (await ctx.api("PATCH", `/volunteers/signups/${second.data.signup._id}/review`, { token: owner.token, body: { decision: "rejected" } })).status,
    200
  );
});

test("volunteer capacity, marking and certificates", async () => {
  const made = await ctx.api("POST", "/volunteers/slots", {
    token: owner.token,
    body: { eventId, title: "Hall setup", startAt: inDays(2), endAt: inDays(2, 2), capacity: 1 },
  });
  const slotId = made.data.slot._id;
  const a = await ctx.api("POST", `/volunteers/slots/${slotId}/signup`, { token: s2.token });
  assert.equal(a.status, 201);
  // a waiting request can't be marked yet
  assert.equal(
    (await ctx.api("PATCH", `/volunteers/signups/${a.data.signup._id}`, { token: owner.token, body: { status: "completed" } })).status,
    400
  );
  assert.equal(
    (await ctx.api("PATCH", `/volunteers/signups/${a.data.signup._id}/review`, { token: owner.token, body: { decision: "approved" } })).status,
    200
  );
  const full = await ctx.api("POST", `/volunteers/slots/${slotId}/signup`, { token: s3.token });
  assert.equal(full.status, 409);
  assert.match(full.data.message, /full/);

  // only the team marks
  const signupId = a.data.signup._id;
  assert.equal((await ctx.api("PATCH", `/volunteers/signups/${signupId}`, { token: outsider.token, body: { status: "completed" } })).status, 403);
  const before = await ctx.api("GET", `/volunteers/signups/${signupId}/certificate`, { token: s2.token });
  assert.equal(before.status, 400, "no certificate before completion");

  const marked = await ctx.api("PATCH", `/volunteers/signups/${signupId}`, { token: owner.token, body: { status: "completed" } });
  assert.equal(marked.status, 200, JSON.stringify(marked.data));
  assert.equal(marked.data.signup.hours, 2, "defaults to the slot length");

  const pdf = await ctx.api("GET", `/volunteers/signups/${signupId}/certificate`, { token: s2.token });
  assert.equal(pdf.status, 200);
  assert.ok(isPdf(pdf.data));
  // someone else cannot download it
  assert.equal((await ctx.api("GET", `/volunteers/signups/${signupId}/certificate`, { token: s3.token })).status, 404);

  const verify = await ctx.api("GET", `/volunteers/verify/${marked.data.signup.certificateToken}`);
  assert.equal(verify.status, 200);
  assert.equal(verify.data.role, "Hall setup");
  assert.equal(verify.data.hours, 2);

  const mine = await ctx.api("GET", "/volunteers/me", { token: s2.token });
  assert.equal(mine.data.totalHours, 2);
  assert.equal((await ctx.api("DELETE", `/volunteers/slots/${slotId}`, { token: owner.token })).status, 409, "kept for certificates");
});

test("budgets: team logs expenses, HOD sees planned vs spent", async () => {
  const add = (token, body) => ctx.api("POST", `/budgets/events/${eventId}/expenses`, { token, body });
  assert.equal((await add(outsider.token, { title: "Snacks", amount: 100 })).status, 403);
  assert.equal((await add(owner.token, { title: "Snacks", amount: -5 })).status, 400);
  assert.equal((await add(owner.token, { title: "Snacks", amount: 1500, category: "Food & refreshments" })).status, 201);
  const prize = await add(owner.token, { title: "Prize money", amount: 3000, category: "Prizes" });
  assert.equal(prize.status, 201);

  const list = await ctx.api("GET", `/budgets/events/${eventId}/expenses`, { token: owner.token });
  assert.equal(list.data.spent, 4500);
  assert.equal(list.data.byCategory.Prizes, 3000);

  const hodView = await ctx.api("GET", "/budgets", { token: hod.token });
  const row = hodView.data.events.find((e) => e._id === eventId);
  assert.equal(row.spent, 4500);
  assert.equal(hodView.data.totals.spent, 4500);

  // the outsider's own budget list does not include this event
  const theirs = await ctx.api("GET", "/budgets", { token: outsider.token });
  assert.ok(!theirs.data.events.some((e) => e._id === eventId));

  assert.equal((await ctx.api("DELETE", `/budgets/expenses/${prize.data.expense._id}`, { token: outsider.token })).status, 403);
  assert.equal((await ctx.api("DELETE", `/budgets/expenses/${prize.data.expense._id}`, { token: head.token })).status, 200);
});

test("reminders: tomorrow / starting-soon emails are sent once", async () => {
  const reg = await registerUser(ctx.api, s1.token, sub._id);
  sentEmails.length = 0;
  // the session starts in ~12h: a "tomorrow" reminder
  assert.ok((await sendSessionReminders(new Date())) >= 1);
  assert.equal(await sendSessionReminders(new Date()), 0, "not twice");
  await settle();
  assert.ok(sentEmails.some((m) => m.to === s1.user.email && /Reminder/.test(m.subject)));

  // 30 minutes before: the "starting soon" one
  const soon = new Date(new Date(sub.startAt) - 30 * 60 * 1000);
  assert.ok((await sendSessionReminders(soon)) >= 1);
  assert.equal(await sendSessionReminders(soon), 0);
  const r = await Registration.findById(reg._id);
  assert.ok(r.remindersSent.day && r.remindersSent.hour);
});

test("report: totals, participation by year, CSV and PDF", async () => {
  // s1 (1st year) registered above; s2 (3rd year) registers and attends
  const reg2 = await registerUser(ctx.api, s2.token, sub._id);
  await openAttendance(ctx.api, owner.token, eventId);
  assert.equal((await scan(ctx.api, owner.token, reg2.qrToken)).status, 200);

  const q = `/reports/department?from=${inDays(-30).slice(0, 10)}&to=${inDays(30).slice(0, 10)}`;
  assert.equal((await ctx.api("GET", q, { token: owner.token })).status, 403, "HOD / head coordinators only");
  const r = await ctx.api("GET", q, { token: hod.token });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.equal(r.data.summary.events, 1);
  assert.equal(r.data.summary.registrations, 2);
  assert.equal(r.data.summary.attended, 1);
  assert.equal(r.data.summary.attendanceRate, 50);
  assert.equal(r.data.participationByYear[1], 1);
  assert.equal(r.data.participationByYear[3], 1);
  assert.equal(r.data.summary.volunteerHours, 2);
  assert.equal(r.data.summary.budgetSpent, 1500);

  const csv = await ctx.api("GET", `${q}&format=csv`, { token: head.token });
  assert.equal(csv.status, 200);
  assert.match(String(csv.data), /Attendance %/);
  const pdf = await ctx.api("GET", `${q}&format=pdf`, { token: head.token });
  assert.ok(isPdf(pdf.data));
  assert.equal((await ctx.api("GET", "/reports/department?from=2026-05-01&to=2026-01-01", { token: hod.token })).status, 400);
});

test("calendar: a private feed with registrations and volunteering, plus per-session files", async () => {
  const feed = await ctx.api("GET", "/calendar/feed", { token: s1.token });
  assert.equal(feed.status, 200);
  const path = new URL(feed.data.url).pathname.replace(/^\/api/, "");
  const ics = await ctx.api("GET", path);
  assert.equal(ics.status, 200);
  const text = String(ics.data);
  assert.match(text, /BEGIN:VCALENDAR/);
  assert.match(text, new RegExp(`SUMMARY:${sub.name}`));
  assert.match(text, /Volunteering: Registration desk/, "volunteer slot included");
  assert.match(text, /\r\n/);

  // reset invalidates the old link
  const reset = await ctx.api("POST", "/calendar/feed/reset", { token: s1.token });
  assert.notEqual(reset.data.url, feed.data.url);
  assert.equal((await ctx.api("GET", path)).status, 404);

  const one = await ctx.api("GET", `/calendar/subevents/${sub._id}.ics`);
  assert.equal(one.status, 200);
  assert.match(String(one.data), /BEGIN:VEVENT/);
});

test("scheduled announcements stay hidden until published", async () => {
  const when = new Date(Date.now() + 2 * 3600000).toISOString();
  const r = await ctx.api("POST", "/announcements", {
    token: head.token,
    body: { title: "Later", message: "Published later", audience: "roles", targetRoles: ["participant"], scheduledFor: when },
  });
  assert.equal(r.status, 201, JSON.stringify(r.data));
  assert.equal(r.data.state, "scheduled");

  const before = await ctx.api("GET", "/announcements/my", { token: s1.token });
  assert.ok(!before.data.announcements.some((a) => a._id === r.data._id));
  assert.equal((await ctx.api("GET", `/announcements/${r.data._id}`, { token: s1.token })).status, 404);
  const sent = await ctx.api("GET", "/announcements/sent", { token: head.token });
  assert.ok(sent.data.announcements.some((a) => a._id === r.data._id && a.state === "scheduled"));

  // a participant created after scheduling is still included (resolved at publish time)
  const late = await ctx.makeUser("participant");
  assert.equal(await publishDueAnnouncements(new Date()), 0, "not due yet");
  assert.equal(await publishDueAnnouncements(new Date(Date.now() + 3 * 3600000)), 1);
  assert.equal(await publishDueAnnouncements(new Date(Date.now() + 3 * 3600000)), 0, "exactly once");

  const a = await Announcement.findById(r.data._id).lean();
  assert.equal(a.state, "published");
  assert.ok(a.recipients.some((id) => String(id) === String(late.id)));
  const inbox = await ctx.api("GET", "/announcements/my", { token: late.token });
  assert.ok(inbox.data.announcements.some((x) => x._id === r.data._id));

  assert.equal(
    (await ctx.api("POST", "/announcements", {
      token: head.token,
      body: { title: "x", message: "y", audience: "general", scheduledFor: new Date(Date.now() + 90 * 86400000).toISOString() },
    })).status,
    400
  );
});

test("portfolio: opt-in public page without contact details", async () => {
  const mine = await ctx.api("GET", "/portfolio/me", { token: s2.token });
  assert.equal(mine.data.settings.enabled, false);
  assert.equal(mine.data.portfolio.stats.eventsAttended, 1);
  assert.equal(mine.data.portfolio.stats.volunteerHours, 2);

  const on = await ctx.api("PUT", "/portfolio/me", { token: s2.token, body: { enabled: true, headline: "Full-stack dev, hackathon regular" } });
  const slug = on.data.settings.slug;
  assert.match(slug, /^participant-/);

  const pub = await ctx.api("GET", `/portfolio/${slug}`);
  assert.equal(pub.status, 200);
  assert.equal(pub.data.portfolio.headline, "Full-stack dev, hackathon regular");
  const json = JSON.stringify(pub.data);
  assert.ok(!json.includes(s2.user.email), "no email");
  assert.ok(!json.includes("phone"), "no phone");

  await ctx.api("PUT", "/portfolio/me", { token: s2.token, body: { enabled: false } });
  assert.equal((await ctx.api("GET", `/portfolio/${slug}`)).status, 404);
});

test("handover notes: written by the current head coordinator, read by the next", async () => {
  assert.equal((await ctx.api("PUT", "/head-coordinators/handover", { token: owner.token, body: { notes: "x" } })).status, 403);
  const save = await ctx.api("PUT", "/head-coordinators/handover", {
    token: head.token,
    body: { notes: "Venue bookings go through Mr. Kumar. Sponsor contacts are in the shared drive." },
  });
  assert.equal(save.status, 200);

  // revoke, appoint someone else: they can read it
  const appt = await HeadCoordinatorAppointment.findOne({ user: head.id, status: "active" });
  await ctx.api("PATCH", `/head-coordinators/${appt._id}/revoke`, { token: hod.token });
  const next = await ctx.makeUser("coordinator");
  assert.equal((await ctx.api("POST", "/head-coordinators/appoint", { token: hod.token, body: { userId: next.id } })).status, 201);
  const read = await ctx.api("GET", "/head-coordinators/handover", { token: next.token });
  assert.equal(read.status, 200);
  assert.match(read.data.notes[0].notes, /Mr\. Kumar/);
  assert.equal(read.data.notes[0].author, head.user.name);
  assert.equal(read.data.mine.notes, "");
});
