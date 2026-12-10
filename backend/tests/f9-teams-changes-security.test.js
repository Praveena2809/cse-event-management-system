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
  daysFor,
} from "./helpers.js";
import { Event } from "../src/models/Event.js";
import { Registration } from "../src/models/Registration.js";

let ctx;
let hod, head, owner, helper, outsider, student;
let eventId, sub, reg;

const settle = () => new Promise((r) => setTimeout(r, 150));

before(async () => {
  ctx = await setupSuite("teams_changes");
  hod = await ctx.makeUser("hod");
  head = await ctx.makeUser("head_coordinator");
  owner = await ctx.makeUser("coordinator");
  helper = await ctx.makeUser("coordinator");
  outsider = await ctx.makeUser("coordinator");
  student = await ctx.makeUser("participant");
  ({ eventId, subevents: [sub] } = await createApprovedEvent(ctx.api, owner.token, hod.token, [subeventPayload()]));
  reg = await registerUser(ctx.api, student.token, sub._id);
});

after(async () => {
  await ctx.close();
});

const setTeam = (token, ids) => ctx.api("PUT", `/events/${eventId}/coordinators`, { token, body: { coordinatorIds: ids.map(String) } });

test("only head coordinators and the HOD assign co-coordinators", async () => {
  for (const who of [owner, helper, student]) {
    assert.equal((await setTeam(who.token, [helper.id])).status, 403);
  }
  assert.equal((await setTeam(head.token, [student.id])).status, 400, "participants cannot join a team");
  assert.equal((await setTeam(head.token, [owner.id])).status, 400, "creator is already on the team");

  sentEmails.length = 0;
  const r = await setTeam(head.token, [helper.id]);
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.equal(r.data.coCoordinators[0].name, helper.user.name);
  await settle();
  assert.ok(sentEmails.some((m) => m.to === helper.user.email && /co-coordinator/i.test(m.subject)));

  const ev = await Event.findById(eventId).lean();
  assert.equal(ev.changeLog[0].action, "coordinators");
  assert.match(ev.changeLog[0].changes[0].field, /added/);
});

test("co-coordinators manage the event like its creator", async () => {
  const mine = await ctx.api("GET", "/events/me/list", { token: helper.token });
  assert.ok(mine.data.events.some((e) => e._id === eventId), "listed in My Events");
  assert.equal((await ctx.api("GET", `/events/${eventId}/edit`, { token: helper.token })).status, 200);
  assert.equal((await ctx.api("GET", `/registrations/subevent/${sub._id}`, { token: helper.token })).status, 200);
  assert.equal((await openAttendance(ctx.api, helper.token, eventId)).status, 200);

  // someone not on the team still cannot
  assert.equal((await ctx.api("GET", `/events/${eventId}/edit`, { token: outsider.token })).status, 403);
  assert.equal((await ctx.api("GET", `/registrations/subevent/${sub._id}`, { token: outsider.token })).status, 403);
});

test("QR attendance: only the event's team may scan; inactive registrations are refused", async () => {
  const denied = await scan(ctx.api, outsider.token, reg.qrToken);
  assert.equal(denied.status, 403, JSON.stringify(denied.data));
  assert.equal(denied.data.message, "You can only mark attendance for events you manage");

  const ok = await scan(ctx.api, helper.token, reg.qrToken);
  assert.equal(ok.status, 200, JSON.stringify(ok.data));
  assert.equal(await Registration.countDocuments({ _id: reg._id, status: "attended" }), 1);

  // a cancelled registration is not checked in (and earns no points)
  const s2 = await ctx.makeUser("participant");
  const reg2 = await registerUser(ctx.api, s2.token, sub._id);
  await Registration.updateOne({ _id: reg2._id }, { $set: { status: "cancelled" } });
  const r = await scan(ctx.api, owner.token, reg2.qrToken);
  assert.equal(r.status, 400);
  assert.match(r.data.message, /not active/);

  // head coordinators may scan any event
  const s3 = await ctx.makeUser("participant");
  const reg3 = await registerUser(ctx.api, s3.token, sub._id);
  assert.equal((await scan(ctx.api, head.token, reg3.qrToken)).status, 200);
});

test("removing a co-coordinator takes their access away", async () => {
  assert.equal((await setTeam(head.token, [])).status, 200);
  assert.equal((await ctx.api("GET", `/events/${eventId}/edit`, { token: helper.token })).status, 403);
  const ev = await Event.findById(eventId).lean();
  assert.match(ev.changeLog[0].changes[0].field, /removed/);
});

test("editing an approved event logs the change and tells registrants", async () => {
  sentEmails.length = 0;
  const edit = await ctx.api("GET", `/events/${eventId}/edit`, { token: head.token });
  const subs = edit.data.subevents.map((s) =>
    s._id === sub._id ? { ...s, startAt: inDays(9), endAt: inDays(9, 2) } : s
  );
  const r = await ctx.api("PUT", `/events/${eventId}`, {
    token: head.token,
    // the session moves to another day, so the event's days follow
    body: { name: "Renamed Fest", ...daysFor(subs), subevents: JSON.stringify(subs) },
  });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.equal(r.data.event.status, "approved");
  assert.ok(r.data.changes >= 2);
  assert.ok(r.data.notified >= 1, "registrants emailed");

  const ev = await Event.findById(eventId).lean();
  const entry = ev.changeLog[0];
  assert.equal(entry.action, "edited");
  assert.equal(entry.afterApproval, true);
  assert.equal(entry.byRole, "head_coordinator");
  assert.ok(entry.changes.some((c) => c.field === "Name" && c.to === "Renamed Fest"));
  assert.ok(entry.changes.some((c) => c.field === "Starts"));

  await settle();
  const mail = sentEmails.find((m) => /Event update: Renamed Fest/.test(m.subject));
  assert.ok(mail, "update email sent");
  assert.ok([].concat(mail.bcc).includes(student.user.email));

  // in-app: the registrant's inbox has the update
  const inbox = await ctx.api("GET", "/announcements/my", { token: student.token });
  assert.ok(inbox.data.announcements.some((a) => a.title === "Update: Renamed Fest" && !a.isRead));
});

test("soft delete and restore are logged too", async () => {
  await ctx.api("DELETE", `/events/${eventId}`, { token: head.token, body: { reason: "Duplicate" } });
  await ctx.api("PATCH", `/events/${eventId}/restore`, { token: head.token });
  const ev = await Event.findById(eventId).lean();
  assert.deepEqual(ev.changeLog.slice(0, 2).map((c) => c.action), ["restored", "deleted"]);
});

test("failed logins are rate limited per account; correct logins are not counted", async () => {
  const victim = await ctx.makeUser("participant");
  const login = (email, password) => ctx.api("POST", "/auth/login", { body: { email, password } });

  // successful logins never count
  for (let i = 0; i < 12; i++) assert.equal((await login(victim.user.email, "Password123!")).status, 200);

  for (let i = 0; i < 10; i++) assert.equal((await login(victim.user.email, "wrong-password")).status, 401);
  const blocked = await login(victim.user.email, "Password123!");
  assert.equal(blocked.status, 429);
  assert.match(blocked.data.message, /Too many failed login attempts/);
  assert.ok(Number(blocked.headers.get("retry-after")) > 0);

  // other accounts from the same address are unaffected
  const other = await ctx.makeUser("participant");
  assert.equal((await login(other.user.email, "Password123!")).status, 200);
});
