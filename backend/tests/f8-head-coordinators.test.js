import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { setupSuite, sentEmails, subeventPayload, createApprovedEvent, registerUser, inDays } from "./helpers.js";
import { User } from "../src/models/User.js";
import { Registration } from "../src/models/Registration.js";
import { HeadCoordinatorAppointment } from "../src/models/HeadCoordinatorAppointment.js";
import { expireHeadCoordinatorTerms } from "../src/utils/headCoordinators.js";

let ctx;
let hod, admin, c1, c2, c3, participant, faculty;

const roleOf = async (u) => (await User.findById(u.id).lean()).role;
const waitForEmails = () => new Promise((r) => setTimeout(r, 150));

before(async () => {
  ctx = await setupSuite("head_coords");
  await HeadCoordinatorAppointment.syncIndexes();
  hod = await ctx.makeUser("hod");
  admin = await ctx.makeUser("admin");
  c1 = await ctx.makeUser("coordinator", { registerNumber: "C1" });
  c2 = await ctx.makeUser("coordinator", { registerNumber: "C2" });
  c3 = await ctx.makeUser("coordinator", { registerNumber: "C3" });
  participant = await ctx.makeUser("participant");
  faculty = await ctx.makeUser("faculty");
});

after(async () => {
  await ctx.close();
});

const appoint = (token, userId, extra = {}) =>
  ctx.api("POST", "/head-coordinators/appoint", { token, body: { userId, ...extra } });

test("only the HOD can appoint; only coordinators can be appointed", async () => {
  for (const who of [c1, participant, faculty, admin]) {
    const r = await appoint(who.token, c2.id);
    assert.equal(r.status, 403, `role ${who.user.role} must not appoint`);
  }
  // self-appointment by a coordinator
  assert.equal((await appoint(c1.token, c1.id)).status, 403);

  // non-coordinators are not eligible
  assert.equal((await appoint(hod.token, participant.id)).status, 400);
  assert.equal((await appoint(hod.token, faculty.id)).status, 400);
  assert.equal((await appoint(hod.token, hod.id)).status, 403);

  assert.equal(await roleOf(c2), "coordinator");
  assert.equal(await HeadCoordinatorAppointment.countDocuments(), 0);
});

test("HOD appoints several head coordinators at once; duplicates are refused", async () => {
  sentEmails.length = 0;
  const a1 = await appoint(hod.token, c1.id, { remarks: "Led the symposium" });
  assert.equal(a1.status, 201, JSON.stringify(a1.data));
  const a2 = await appoint(hod.token, c2.id);
  assert.equal(a2.status, 201);

  assert.equal(await roleOf(c1), "head_coordinator");
  assert.equal(await roleOf(c2), "head_coordinator");

  // appointing c2 did not touch c1
  const active = await ctx.api("GET", "/head-coordinators", { token: hod.token });
  assert.equal(active.status, 200);
  assert.equal(active.data.appointments.length, 2);
  assert.ok(active.data.appointments.every((a) => a.status === "active" && a.appointedBy.name));

  // already a head coordinator
  const dup = await appoint(hod.token, c1.id);
  assert.equal(dup.status, 409);

  await waitForEmails();
  assert.ok(sentEmails.some((m) => m.to === c1.user.email && /Head Coordinator/.test(m.subject)));
});

test("coordinator list shows roles, counts and the active appointment", async () => {
  const r = await ctx.api("GET", "/head-coordinators/eligible", { token: hod.token });
  assert.equal(r.status, 200);
  assert.equal(r.data.stats.totalCoordinators, 3);
  assert.equal(r.data.stats.totalHeadCoordinators, 2);
  const row = r.data.coordinators.find((c) => c._id === String(c1.id));
  assert.equal(row.isHeadCoordinator, true);
  assert.equal(row.appointment.remarks, "Led the symposium");
  assert.equal(row.registerNumber, "C1");

  // head coordinators may view coordinators, but not the HOD-only endpoints
  assert.equal((await ctx.api("GET", "/head-coordinators/coordinators", { token: c1.token })).status, 200);
  assert.equal((await ctx.api("GET", `/head-coordinators/coordinators/${c3.id}`, { token: c1.token })).status, 200);
  for (const path of ["/head-coordinators/eligible", "/head-coordinators/history", "/head-coordinators"]) {
    assert.equal((await ctx.api("GET", path, { token: c1.token })).status, 403, path);
  }
  // plain coordinators and participants cannot see the oversight endpoints
  assert.equal((await ctx.api("GET", "/head-coordinators/coordinators", { token: c3.token })).status, 403);
  assert.equal((await ctx.api("GET", "/head-coordinators/dashboard", { token: participant.token })).status, 403);
});

test("head coordinators cannot appoint, revoke or change roles", async () => {
  assert.equal((await appoint(c1.token, c3.id)).status, 403);
  const appt = await HeadCoordinatorAppointment.findOne({ user: c2.id, status: "active" });
  assert.equal((await ctx.api("PATCH", `/head-coordinators/${appt._id}/revoke`, { token: c1.token })).status, 403);
  assert.equal(
    (await ctx.api("PATCH", `/admin/users/${c3.id}/role`, { token: c1.token, body: { role: "hod" } })).status,
    403
  );
  // approving coordinator applications stays HOD-only
  assert.equal((await ctx.api("GET", "/coordinator-applications", { token: c1.token })).status, 403);
  assert.equal(await roleOf(c2), "head_coordinator");
});

test("admin cannot grant or remove the head coordinator role directly", async () => {
  const grant = await ctx.api("PATCH", `/admin/users/${c3.id}/role`, { token: admin.token, body: { role: "head_coordinator" } });
  assert.equal(grant.status, 403);
  const remove = await ctx.api("PATCH", `/admin/users/${c2.id}/role`, { token: admin.token, body: { role: "participant" } });
  assert.equal(remove.status, 409);
  const create = await ctx.api("POST", "/admin/users", {
    token: admin.token,
    body: { name: "X", email: "x-hc@test.local", role: "head_coordinator" },
  });
  assert.equal(create.status, 400);
});

test("head coordinator keeps coordinator privileges and manages every event", async () => {
  // c3 (a regular coordinator) owns an approved event
  const { eventId, subevents } = await createApprovedEvent(ctx.api, c3.token, hod.token, [subeventPayload()]);
  const sub = subevents[0];
  await registerUser(ctx.api, participant.token, sub._id);

  // head coordinator c1 still uses coordinator endpoints
  assert.equal((await ctx.api("GET", "/events/me/list", { token: c1.token })).status, 200);

  // sees every event with registration numbers
  const all = await ctx.api("GET", "/head-coordinators/events", { token: c1.token });
  assert.equal(all.status, 200);
  const row = all.data.events.find((e) => e._id === eventId);
  assert.equal(row.registrations, 1);
  assert.equal(row.phase, "upcoming");

  // management scope: registrations, attendance, editing someone else's event
  assert.equal((await ctx.api("GET", `/registrations/subevent/${sub._id}`, { token: c1.token })).status, 200);
  assert.equal((await ctx.api("PATCH", `/events/${eventId}/open-attendance`, { token: c1.token })).status, 200);
  assert.equal((await ctx.api("GET", `/events/${eventId}/edit`, { token: c1.token })).status, 200);
  const edit = await ctx.api("PUT", `/events/${eventId}`, {
    token: c1.token,
    body: { name: "Renamed by head coordinator" },
  });
  assert.equal(edit.status, 200, JSON.stringify(edit.data));
  assert.equal(edit.data.event.status, "approved", "direct edits keep the approval");

  // a regular coordinator still cannot touch someone else's event
  const { eventId: otherEvent } = await createApprovedEvent(ctx.api, c1.token, hod.token, [subeventPayload()]);
  assert.equal((await ctx.api("GET", `/events/${otherEvent}/edit`, { token: c3.token })).status, 403);
  assert.equal((await ctx.api("DELETE", `/events/${otherEvent}`, { token: c3.token })).status, 403);

  // dashboard overview
  const dash = await ctx.api("GET", "/head-coordinators/dashboard", { token: c1.token });
  assert.equal(dash.status, 200);
  assert.equal(dash.data.stats.totalEvents, 2);
  assert.equal(dash.data.stats.upcomingEvents, 2);
  assert.equal(dash.data.stats.totalRegistrations, 1);
  assert.equal(dash.data.stats.totalCoordinators, 3);
});

test("soft delete hides an event, keeps its records and can be restored", async () => {
  const { eventId, subevents } = await createApprovedEvent(ctx.api, c3.token, hod.token, [subeventPayload()]);
  const sub = subevents[0];
  const reg = await registerUser(ctx.api, participant.token, sub._id);

  const del = await ctx.api("DELETE", `/events/${eventId}`, { token: c2.token, body: { reason: "Duplicate" } });
  assert.equal(del.status, 200, JSON.stringify(del.data));

  // gone from public listings, single view and the owner's list
  const pub = await ctx.api("GET", "/events/public");
  assert.ok(!pub.data.events.some((e) => e._id === eventId));
  assert.equal((await ctx.api("GET", `/events/${eventId}`)).status, 404);
  const mine = await ctx.api("GET", "/events/me/list", { token: c3.token });
  assert.ok(!mine.data.events.some((e) => e._id === eventId));

  // records are preserved; new registrations and edits are refused
  assert.ok(await Registration.exists({ _id: reg._id }));
  const p2 = await ctx.makeUser("participant");
  assert.equal((await ctx.api("POST", `/registrations/${sub._id}/register`, { token: p2.token })).status, 400);
  assert.equal((await ctx.api("GET", `/events/${eventId}/edit`, { token: c3.token })).status, 410);

  // archived list, then restore
  const archived = await ctx.api("GET", "/head-coordinators/events?deleted=1", { token: c1.token });
  const row = archived.data.events.find((e) => e._id === eventId);
  assert.equal(row.deleteReason, "Duplicate");
  assert.equal(row.registrations, 1);
  assert.equal((await ctx.api("DELETE", `/events/${eventId}`, { token: c1.token })).status, 409);

  assert.equal((await ctx.api("PATCH", `/events/${eventId}/restore`, { token: c1.token })).status, 200);
  const pub2 = await ctx.api("GET", "/events/public");
  assert.ok(pub2.data.events.some((e) => e._id === eventId));
});

test("revoking returns the user to coordinator and keeps their history", async () => {
  sentEmails.length = 0;
  const appt = await HeadCoordinatorAppointment.findOne({ user: c1.id, status: "active" });
  const r = await ctx.api("PATCH", `/head-coordinators/${appt._id}/revoke`, {
    token: hod.token,
    body: { remarks: "Term handed over" },
  });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.equal(r.data.appointment.status, "revoked");
  assert.equal(r.data.appointment.endedBy.name, hod.user.name);
  assert.equal(await roleOf(c1), "coordinator");

  // other head coordinators are unaffected
  assert.equal(await roleOf(c2), "head_coordinator");

  // revoking twice is refused
  assert.equal((await ctx.api("PATCH", `/head-coordinators/${appt._id}/revoke`, { token: hod.token })).status, 409);

  // back to regular coordinator access: own events still listed, oversight gone
  const mine = await ctx.api("GET", "/events/me/list", { token: c1.token });
  assert.equal(mine.status, 200);
  assert.ok(mine.data.events.length >= 1, "their own events are kept");
  assert.equal((await ctx.api("GET", "/head-coordinators/dashboard", { token: c1.token })).status, 403);

  await waitForEmails();
  assert.ok(sentEmails.some((m) => m.to === c1.user.email && /revoked/i.test(m.subject)));

  // reappointment creates a new record; history keeps both
  assert.equal((await appoint(hod.token, c1.id)).status, 201);
  await waitForEmails();
  const hist = await ctx.api("GET", `/head-coordinators/history?userId=${c1.id}`, { token: hod.token });
  assert.deepEqual(
    hist.data.appointments.map((a) => a.status),
    ["active", "revoked"]
  );
});

test("a term that ends is completed automatically", async () => {
  const r = await appoint(hod.token, c3.id, { termEnd: inDays(1) });
  assert.equal(r.status, 201);
  await waitForEmails();
  assert.equal(await roleOf(c3), "head_coordinator");
  assert.equal((await appoint(hod.token, c3.id)).status, 409);

  // nothing yet
  assert.equal(await expireHeadCoordinatorTerms(new Date()), 0);
  // after the end date
  assert.equal(await expireHeadCoordinatorTerms(new Date(Date.now() + 2 * 86400000)), 1);
  assert.equal(await roleOf(c3), "coordinator");
  const a = await HeadCoordinatorAppointment.findById(r.data.appointment._id);
  assert.equal(a.status, "completed");
  assert.ok(a.endedAt);
  await waitForEmails();
});

test("announcements: groups, permissions, recipients and read state", async () => {
  sentEmails.length = 0;
  // c2 is a head coordinator
  const post = (token, body) => ctx.api("POST", "/announcements", { token, body });

  // head coordinator: may target participants/coordinators/head coordinators, not the HOD
  const toHod = await post(c2.token, { title: "Hi", message: "To the HOD", audience: "roles", targetRoles: ["hod"] });
  assert.equal(toHod.status, 403);
  assert.equal(
    (await post(c2.token, { title: "x", message: "y", audience: "faculty_only" })).status,
    403
  );
  // plain coordinator: only event announcements
  assert.equal(
    (await post(c3.token, { title: "x", message: "y", audience: "roles", targetRoles: ["participant"] })).status,
    403
  );
  assert.equal((await post(c3.token, { title: "x", message: "y", audience: "general" })).status, 403);
  // participants cannot post at all
  assert.equal((await post(participant.token, { title: "x", message: "y", audience: "general" })).status, 403);
  // empty or unknown groups
  assert.equal((await post(c2.token, { title: "x", message: "y", audience: "roles", targetRoles: [] })).status, 400);
  assert.equal((await post(c2.token, { title: "x", message: "y", audience: "roles", targetRoles: ["alumni"] })).status, 400);

  const sent = await post(c2.token, {
    title: "Volunteer meeting",
    message: "All coordinators meet at 4pm.",
    audience: "roles",
    targetRoles: ["coordinator"],
    sendEmail: true,
  });
  assert.equal(sent.status, 201, JSON.stringify(sent.data));
  const id = sent.data._id;
  // coordinator group = coordinator + faculty accounts (c3, faculty; c1 is head again)
  assert.equal(sent.data.recipientCount, 2);
  assert.equal(sent.data.recipients, undefined, "recipient ids are not exposed");

  // recipients see it in their inbox as unread; others do not see it
  const inbox = await ctx.api("GET", "/announcements/my", { token: c3.token });
  assert.equal(inbox.status, 200);
  const item = inbox.data.announcements.find((a) => a._id === id);
  assert.equal(item.isRead, false);
  assert.ok(inbox.data.unread >= 1);
  const pInbox = await ctx.api("GET", "/announcements/my", { token: participant.token });
  assert.ok(!pInbox.data.announcements.some((a) => a._id === id));
  assert.equal((await ctx.api("GET", `/announcements/${id}`, { token: participant.token })).status, 404);
  assert.equal((await ctx.api("PATCH", `/announcements/${id}/read`, { token: participant.token })).status, 404);

  // a coordinator appointed later is not added to an already-sent announcement
  const late = await ctx.makeUser("coordinator");
  assert.equal((await ctx.api("GET", `/announcements/${id}`, { token: late.token })).status, 404);

  // read state
  assert.equal((await ctx.api("PATCH", `/announcements/${id}/read`, { token: c3.token })).status, 200);
  const inbox2 = await ctx.api("GET", "/announcements/my", { token: c3.token });
  assert.equal(inbox2.data.announcements.find((a) => a._id === id).isRead, true);

  // sender history with read count
  const history = await ctx.api("GET", "/announcements/sent", { token: c2.token });
  const mine = history.data.announcements.find((a) => a._id === id);
  assert.equal(mine.readCount, 1);

  // emails went to the recipients only (BCC), never the sender
  await waitForEmails();
  const mail = sentEmails.find((m) => /Volunteer meeting/.test(m.subject));
  assert.ok(mail, "announcement email sent");
  assert.deepEqual([...mail.bcc].sort(), [c3.user.email, faculty.user.email].sort());

  // HOD may target the HOD group and sees everything
  const hodPost = await post(hod.token, { title: "Staff", message: "HOD note", audience: "roles", targetRoles: ["hod", "head_coordinator"] });
  assert.equal(hodPost.status, 201);
  const hodAll = await ctx.api("GET", "/announcements", { token: hod.token });
  assert.ok(hodAll.data.some((a) => a._id === id));

  // everyone (general) from a head coordinator reaches participants
  const everyone = await post(c2.token, { title: "Holiday", message: "Department closed Friday", audience: "general" });
  assert.equal(everyone.status, 201);
  const pInbox2 = await ctx.api("GET", "/announcements/my", { token: participant.token });
  assert.ok(pInbox2.data.announcements.some((a) => a._id === everyone.data._id));
  const readAll = await ctx.api("PATCH", "/announcements/read-all", { token: participant.token });
  assert.equal(readAll.status, 200);
  assert.equal((await ctx.api("GET", "/announcements/my", { token: participant.token })).data.unread, 0);

  // a head coordinator can delete their own announcement, not the HOD's
  assert.equal((await ctx.api("DELETE", `/announcements/${hodPost.data._id}`, { token: c2.token })).status, 403);
  assert.equal((await ctx.api("DELETE", `/announcements/${everyone.data._id}`, { token: c2.token })).status, 200);
  await waitForEmails();
});
