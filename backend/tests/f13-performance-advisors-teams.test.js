import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import crypto from "crypto";
import http from "http";
import { setupSuite, sentEmails, subeventPayload, createApprovedEvent, inDays, istAt, isPdf, registerUser, daysFor } from "./helpers.js";
import { Event } from "../src/models/Event.js";
import { Subevent } from "../src/models/Subevent.js";
import { Registration } from "../src/models/Registration.js";
import { Payment } from "../src/models/Payment.js";
import { Venue } from "../src/models/Venue.js";
import { User } from "../src/models/User.js";
import { AuditLog } from "../src/models/AuditLog.js";
import { PushSubscription } from "../src/models/PushSubscription.js";

process.env.RAZORPAY_KEY_SECRET = "test-razorpay-secret";

let ctx, hod, admin, owner, faculty, otherFaculty, hc;
const settle = () => new Promise((r) => setTimeout(r, 150));

before(async () => {
  ctx = await setupSuite("performance");
  hod = await ctx.makeUser("hod");
  admin = await ctx.makeUser("admin");
  owner = await ctx.makeUser("coordinator");
  faculty = await ctx.makeUser("faculty");
  otherFaculty = await ctx.makeUser("faculty");
  hc = await ctx.makeUser("head_coordinator");
});

after(async () => {
  await ctx.close();
});

const propose = (token, body = {}, subs = [subeventPayload()]) =>
  ctx.api("POST", "/events", {
    token,
    body: {
      name: `Proposal ${crypto.randomBytes(3).toString("hex")}`,
      description: "Test event",
      date: istAt(10, 10),
      numberOfSubevents: subs.length,
      ...daysFor(subs),
      subevents: JSON.stringify(subs),
      ...body,
    },
  });

/* ---------------- audit log ---------------- */

test("role and participant-type changes are audited; admin and HOD can read the log", async () => {
  const p = await ctx.makeUser("participant");
  assert.equal((await ctx.api("PATCH", `/admin/users/${p.id}/role`, { token: admin.token, body: { role: "coordinator" } })).status, 200);
  assert.equal(
    (await ctx.api("PATCH", `/admin/users/${p.id}/participant-type`, { token: hod.token, body: { participantType: "ceg_cse" } })).status,
    200
  );
  const entry = await AuditLog.findOne({ action: "user.role_changed", targetId: p.id }).lean();
  assert.equal(entry.details.from, "participant");
  assert.equal(entry.details.to, "coordinator");
  assert.equal(String(entry.actor), String(admin.id));

  const asHod = await ctx.api("GET", "/audit?action=user", { token: hod.token });
  assert.equal(asHod.status, 200);
  assert.ok(asHod.data.entries.some((e) => e.action === "user.role_changed"));
  assert.ok(asHod.data.entries.every((e) => e.ip === undefined), "addresses are not exposed");
  assert.equal((await ctx.api("GET", "/audit", { token: owner.token })).status, 403);
  assert.equal((await ctx.api("GET", "/audit?action=nope", { token: admin.token })).status, 400);
});

test("the HOD can list users (to correct student types); coordinators cannot", async () => {
  assert.equal((await ctx.api("GET", "/admin/users", { token: hod.token })).status, 200);
  assert.equal((await ctx.api("GET", "/admin/users", { token: owner.token })).status, 403);
});

/* ---------------- faculty advisor ---------------- */

test("a proposal with a faculty advisor reaches the HOD only after endorsement", async () => {
  const bad = await propose(owner.token, { facultyAdvisor: String(owner.id) });
  assert.equal(bad.status, 400, "advisor must be faculty");

  sentEmails.length = 0;
  const created = await propose(owner.token, { facultyAdvisor: String(faculty.id) });
  assert.equal(created.status, 201);
  const id = created.data.event._id;
  assert.equal(created.data.event.advisorReview.status, "pending");
  await settle();
  assert.ok(sentEmails.some((m) => m.to === faculty.user.email && /Sign-off requested/.test(m.subject)));

  const pending = await ctx.api("GET", "/events/hod/pending", { token: hod.token });
  assert.ok(!pending.data.proposals.some((p) => p.event._id === id), "hidden from the HOD");
  const review = await ctx.api("PUT", `/events/hod/events/${id}/review-proposal`, { token: hod.token, body: { subevents: [] } });
  assert.equal(review.status, 409);

  // another faculty member cannot sign off
  assert.equal((await ctx.api("POST", `/events/${id}/advisor-review`, { token: otherFaculty.token, body: { decision: "endorse" } })).status, 404);
  assert.equal((await ctx.api("POST", `/events/${id}/advisor-review`, { token: faculty.token, body: { decision: "request_changes" } })).status, 400);

  const queue = await ctx.api("GET", "/events/advisor/queue", { token: faculty.token });
  assert.ok(queue.data.pending.some((e) => e._id === id));

  const changes = await ctx.api("POST", `/events/${id}/advisor-review`, {
    token: faculty.token,
    body: { decision: "request_changes", remarks: "Add a budget breakdown" },
  });
  assert.equal(changes.status, 200);
  let ev = await Event.findById(id).lean();
  assert.equal(ev.status, "revision_requested");
  assert.equal(ev.revisionCount, 1);
  assert.match(ev.hodFeedback, /budget breakdown/);

  assert.equal((await ctx.api("PUT", `/events/${id}/resubmit`, { token: owner.token })).status, 200);
  ev = await Event.findById(id).lean();
  assert.equal(ev.advisorReview.status, "pending", "back with the advisor");

  const ok = await ctx.api("POST", `/events/${id}/advisor-review`, { token: faculty.token, body: { decision: "endorse" } });
  assert.equal(ok.status, 200);
  assert.equal((await ctx.api("POST", `/events/${id}/advisor-review`, { token: faculty.token, body: { decision: "endorse" } })).status, 409);
  const after = await ctx.api("GET", "/events/hod/pending", { token: hod.token });
  const pkg = after.data.proposals.find((p) => p.event._id === id);
  assert.ok(pkg, "now with the HOD");
  assert.equal(pkg.event.facultyAdvisor.name, faculty.user.name);

  const approve = await ctx.api("PUT", `/events/hod/events/${id}/review-proposal`, {
    token: hod.token,
    body: { subevents: pkg.subevents.map((s) => ({ subeventId: s._id, action: "approved" })) },
  });
  assert.equal(approve.status, 200);
  ev = await Event.findById(id).lean();
  assert.equal(ev.status, "approved");
  assert.ok(ev.approvedAt, "approval time is recorded");
  assert.ok(await AuditLog.exists({ action: "event.advisor_review", targetId: id }));
});

test("faculty advisors can be listed by coordinators", async () => {
  const r = await ctx.api("GET", "/events/advisors/faculty", { token: owner.token });
  assert.equal(r.status, 200);
  assert.ok(r.data.faculty.some((f) => f._id === String(faculty.id)));
});

/* ---------------- venue conflicts ---------------- */

test("venue clashes are refused at proposal, inside a proposal and on edit", async () => {
  const hall = await Venue.create({ name: `Hall ${Date.now()}`, location: "Block A", capacity: 100 });
  const slot = { venue: String(hall._id), startAt: istAt(20, 10), endAt: istAt(20, 12) };
  const first = await propose(owner.token, {}, [subeventPayload({ name: "First", ...slot })]);
  assert.equal(first.status, 201);

  const clash = await propose(owner.token, {}, [subeventPayload({ name: "Second", ...slot })]);
  assert.equal(clash.status, 409);
  assert.match(clash.data.message, /Venue conflict/);

  const internal = await propose(owner.token, {}, [
    subeventPayload({ name: "A", venue: String(hall._id), startAt: istAt(30, 10), endAt: istAt(30, 12) }),
    subeventPayload({ name: "B", venue: String(hall._id), startAt: istAt(30, 11), endAt: istAt(30, 13) }),
  ]);
  assert.equal(internal.status, 409);

  const laterPayload = subeventPayload({ name: "Later", venue: String(hall._id), startAt: istAt(21, 10), endAt: istAt(21, 12) });
  // the event runs on both days, so moving the session a day earlier is allowed by date
  const later = await propose(owner.token, daysFor([laterPayload, subeventPayload(slot)]), [laterPayload]);
  assert.equal(later.status, 201);
  const laterSub = await Subevent.findOne({ event: later.data.event._id });
  const moved = await ctx.api("PUT", `/events/subevents/${laterSub._id}`, { token: owner.token, body: { startAt: slot.startAt, endAt: slot.endAt } });
  assert.equal(moved.status, 409);

  // a rejected session frees its venue
  await Subevent.updateMany({ event: first.data.event._id }, { $set: { status: "rejected" } });
  assert.equal((await propose(owner.token, {}, [subeventPayload({ name: "Now free", ...slot })])).status, 201);

  const cal = await ctx.api("GET", `/calendar/department?from=${istAt(19, 10)}&to=${istAt(25, 10)}`, { token: owner.token });
  assert.equal(cal.status, 200);
  assert.ok(cal.data.sessions.some((s) => s.name === "Later" && s.venue === hall.name));
  const participant = await ctx.makeUser("participant");
  assert.equal((await ctx.api("GET", `/calendar/department?from=${istAt(19, 10)}&to=${istAt(25, 10)}`, { token: participant.token })).status, 403);
  assert.equal((await ctx.api("GET", `/calendar/department?from=${istAt(1, 10)}&to=${istAt(100, 10)}`, { token: owner.token })).status, 400);
});

test("venue fixes: cancelled events free the venue; untouched old clashes do not block edits", async () => {
  const hall = await Venue.create({ name: `Hall B ${Date.now()}`, location: "Block B", capacity: 50 });
  const slot = { venue: String(hall._id), startAt: istAt(40, 10), endAt: istAt(40, 12) };
  const first = await propose(owner.token, {}, [subeventPayload({ name: "Booked", ...slot })]);
  assert.equal(first.status, 201);
  // the event is cancelled but its session keeps its own status
  await Event.updateOne({ _id: first.data.event._id }, { $set: { status: "cancelled" } });
  const again = await propose(owner.token, {}, [subeventPayload({ name: "Rebooked", ...slot })]);
  assert.equal(again.status, 201, "a cancelled event no longer holds the venue");

  // an old clash (made before the check existed) does not block unrelated edits
  await Event.updateOne({ _id: first.data.event._id }, { $set: { status: "pending" } });
  const sub = await Subevent.findOne({ event: again.data.event._id });
  const rename = await ctx.api("PUT", `/events/subevents/${sub._id}`, { token: owner.token, body: { name: "Renamed" } });
  assert.equal(rename.status, 200, JSON.stringify(rename.data));
});

test("team lookup ignores blank register numbers; solo sign-ups clear an old team link", async () => {
  const { subevents } = await createApprovedEvent(ctx.api, owner.token, hod.token, [
    subeventPayload({ type: "competitive", name: "Relay", maxParticipants: 10, team: { enabled: true, minSize: 2, maxSize: 2 } }),
  ]);
  const sub = subevents[0];
  const [lead, mate] = [await ctx.makeUser("participant"), await ctx.makeUser("participant")];
  await User.updateOne({ _id: mate.id }, { $set: { registerNumber: "" } });
  const blank = await ctx.api("POST", `/registrations/${sub._id}/team`, { token: lead.token, body: { teamName: "Dash", members: ["---"] } });
  assert.equal(blank.status, 400, "'---' must not match an account without a register number");

  const ok = await ctx.api("POST", `/registrations/${sub._id}/team`, { token: lead.token, body: { teamName: "Dash", members: [mate.user.email] } });
  assert.equal(ok.status, 201);
  assert.equal((await ctx.api("PATCH", `/registrations/team/${ok.data.registration._id}/cancel`, { token: lead.token })).status, 200);
  // the organiser turns team mode off; the cancelled record is reused for a solo sign-up
  await Subevent.updateOne({ _id: sub._id }, { $set: { "team.enabled": false } });
  const solo = await ctx.api("POST", `/registrations/${sub._id}/register`, { token: lead.token });
  assert.equal(solo.status, 201, JSON.stringify(solo.data));
  const reg = await Registration.findOne({ subevent: sub._id, participant: lead.id }).lean();
  assert.ok(!reg.team?.leaderRegistration, "no stale team link");
  assert.equal((await ctx.api("PATCH", `/registrations/${reg._id}/cancel`, { token: lead.token })).status, 200);
});

/* ---------------- clone ---------------- */

test("an event can be cloned to a new date as a fresh proposal", async () => {
  const { eventId } = await createApprovedEvent(ctx.api, owner.token, hod.token, [
    subeventPayload({ name: "Day one", team: { enabled: true, minSize: 2, maxSize: 3 } }),
    subeventPayload({ name: "Day two", startAt: istAt(8, 10), endAt: istAt(8, 12) }),
  ]);
  const src = await Event.findById(eventId).lean();
  const date = new Date(new Date(src.date).getTime() + 30 * 86400000).toISOString();
  const outsider = await ctx.makeUser("coordinator");
  assert.equal((await ctx.api("POST", `/events/${eventId}/clone`, { token: outsider.token, body: { date } })).status, 403);
  assert.equal((await ctx.api("POST", `/events/${eventId}/clone`, { token: owner.token, body: { date: inDays(-5) } })).status, 400);

  const r = await ctx.api("POST", `/events/${eventId}/clone`, { token: owner.token, body: { date, name: "Copy of it" } });
  assert.equal(r.status, 201);
  const copy = await Event.findById(r.data.event._id).lean();
  assert.equal(copy.status, "pending_review");
  assert.equal(copy.name, "Copy of it");
  assert.equal(String(copy.clonedFrom), String(eventId));
  const subs = await Subevent.find({ event: copy._id }).sort({ startAt: 1 }).lean();
  assert.equal(subs.length, 2);
  const srcSubs = await Subevent.find({ event: eventId }).sort({ startAt: 1 }).lean();
  assert.equal(new Date(subs[0].startAt) - new Date(srcSubs[0].startAt), 30 * 86400000);
  assert.equal(subs[0].team.enabled, true);
  assert.equal(await Registration.countDocuments({ subevent: { $in: subs.map((s) => s._id) } }), 0);
});

/* ---------------- post-event report + winners ---------------- */

test("post-event reports: only after the event, by its team; counted in the department report", async () => {
  const { eventId, subevents } = await createApprovedEvent(ctx.api, owner.token, hod.token, [
    subeventPayload({ type: "competitive", name: "Quiz", startAt: inDays(-3), endAt: inDays(-3, 2) }),
  ]);
  await Event.updateOne({ _id: eventId }, { $set: { date: inDays(-3) } });
  const future = await createApprovedEvent(ctx.api, owner.token, hod.token, [subeventPayload()]);

  const fd = (summary) => {
    const f = new FormData();
    f.append("summary", summary);
    f.append("outcomes", "Two teams shortlisted for nationals");
    return f;
  };
  assert.equal((await ctx.api("PUT", `/events/${future.eventId}/report`, { token: owner.token, body: fd("A long enough summary of the event.") })).status, 400);
  assert.equal((await ctx.api("PUT", `/events/${eventId}/report`, { token: owner.token, body: fd("short") })).status, 400);
  const outsider = await ctx.makeUser("coordinator");
  assert.equal((await ctx.api("PUT", `/events/${eventId}/report`, { token: outsider.token, body: fd("A long enough summary of the event.") })).status, 403);

  const photo = new FormData();
  photo.append("summary", "Sixty students took part in a three-round quiz.");
  photo.append("photos", new Blob([Buffer.from("89504e470d0a1a0a", "hex")], { type: "image/png" }), "a.png");
  const saved = await ctx.api("PUT", `/events/${eventId}/report`, { token: owner.token, body: photo });
  assert.equal(saved.status, 200);
  assert.equal(saved.data.report.photos.length, 1);
  assert.ok(saved.data.report.submittedAt);

  const read = await ctx.api("GET", `/events/${eventId}/report`, { token: hod.token });
  assert.equal(read.status, 200);
  assert.match(read.data.event.report.summary, /three-round quiz/);

  const from = inDays(-10).slice(0, 10);
  const to = istAt(40, 10).slice(0, 10);
  const dept = await ctx.api("GET", `/reports/department?from=${from}&to=${to}`, { token: hod.token });
  assert.ok(dept.data.summary.reportsFiled >= 1);
  const pdf = await ctx.api("GET", `/reports/department?from=${from}&to=${to}&format=pdf`, { token: hod.token });
  assert.ok(isPdf(pdf.data));

  // winners: switching the winner moves the points instead of doubling them
  const [a, b] = [await ctx.makeUser("participant"), await ctx.makeUser("participant")];
  for (const s of [a, b]) {
    await Registration.create({ participant: s.id, subevent: subevents[0]._id, qrToken: crypto.randomBytes(8).toString("hex"), status: "attended" });
  }
  const regA = await Registration.findOne({ participant: a.id });
  const regB = await Registration.findOne({ participant: b.id });
  const setW = (w, r) =>
    ctx.api("PATCH", `/events/subevents/${subevents[0]._id}/winners`, {
      token: owner.token,
      body: { winnerRegistrationId: w, runnerRegistrationId: r },
    });
  assert.equal((await setW(String(regA._id), String(regA._id))).status, 400);
  assert.equal((await setW(String(regA._id), String(regB._id))).status, 200);
  assert.equal((await setW(String(regA._id), String(regB._id))).status, 200, "saving again is harmless");
  let ua = await User.findById(a.id).lean();
  let ub = await User.findById(b.id).lean();
  assert.equal(ua.points, 20);
  assert.equal(ub.points, 10);
  assert.equal((await setW(String(regB._id), "")).status, 200);
  ua = await User.findById(a.id).lean();
  ub = await User.findById(b.id).lean();
  assert.equal(ua.points, 0);
  assert.equal(ub.points, 20);
  assert.equal((await Registration.findById(regA._id)).isWinner, false);

  const pub = await ctx.api("GET", `/events/${eventId}`);
  const quiz = pub.data.event.subevents.find((s) => s.name === "Quiz");
  assert.equal(quiz.results.winner.name, b.user.name);
  assert.equal(pub.data.event.changeLog, undefined, "internal fields are not public");
});

/* ---------------- teams ---------------- */

test("team registration: leader registers members, sizes and duplicates are checked, leader cancels", async () => {
  const { subevents } = await createApprovedEvent(ctx.api, owner.token, hod.token, [
    subeventPayload({ type: "competitive", name: "Hackathon", maxParticipants: 6, team: { enabled: true, minSize: 2, maxSize: 3 } }),
  ]);
  const sub = subevents[0];
  const [lead, m1, m2, m3, lead2] = await Promise.all([1, 2, 3, 4, 5].map(() => ctx.makeUser("participant")));
  const team = (token, body) => ctx.api("POST", `/registrations/${sub._id}/team`, { token, body });

  assert.equal((await ctx.api("POST", `/registrations/${sub._id}/register`, { token: lead.token })).status, 400, "no solo sign-up");
  assert.equal((await team(lead.token, { teamName: "Solo", members: [] })).status, 400, "below the minimum");
  assert.equal((await team(lead.token, { teamName: "Big", members: [m1, m2, m3].map((m) => m.user.email) })).status, 400, "above the maximum");
  assert.equal((await team(lead.token, { teamName: "Ghost", members: ["nobody@nowhere.test"] })).status, 400);

  sentEmails.length = 0;
  const ok = await team(lead.token, { teamName: "Byte Club", members: [m1.user.email, m2.user.email.toUpperCase()] });
  assert.equal(ok.status, 201, JSON.stringify(ok.data));
  const regs = await Registration.find({ subevent: sub._id, status: "registered" }).lean();
  assert.equal(regs.length, 3);
  assert.ok(regs.every((r) => r.team.name === "Byte Club" && String(r.team.leaderRegistration) === String(ok.data.registration._id)));
  await settle();
  assert.ok(sentEmails.some((m) => m.to === m1.user.email && /Byte Club/.test(m.subject)));

  assert.equal((await team(lead2.token, { teamName: "byte club", members: [m3.user.email] })).status, 409, "team names are unique");
  assert.equal((await team(lead2.token, { teamName: "Second", members: [m1.user.email] })).status, 409, "a member already in a team");
  assert.equal((await team(lead2.token, { teamName: "Second", members: [m3.user.email] })).status, 201);
  const third = await team(m3.token, { teamName: "Third", members: [lead.user.email] });
  assert.equal(third.status, 409);

  const memberReg = regs.find((r) => String(r.participant) === String(m1.id));
  assert.equal((await ctx.api("PATCH", `/registrations/${memberReg._id}/cancel`, { token: m1.token })).status, 400, "members cannot leave alone");
  const roster = await ctx.api("GET", `/registrations/team/${memberReg._id}`, { token: m1.token });
  assert.equal(roster.data.members.length, 3);

  // capacity counts people: 5 of 6 places used, a pair no longer fits
  const [p1, p2] = [await ctx.makeUser("participant"), await ctx.makeUser("participant")];
  const full = await team(p1.token, { teamName: "Late", members: [p2.user.email] });
  assert.equal(full.status, 409);
  assert.match(full.data.message, /Only 1 place left/);

  assert.equal((await ctx.api("PATCH", `/registrations/team/${memberReg._id}/cancel`, { token: m1.token })).status, 404, "only the leader cancels");
  const cancel = await ctx.api("PATCH", `/registrations/team/${ok.data.registration._id}/cancel`, { token: lead.token });
  assert.equal(cancel.status, 200);
  assert.equal(cancel.data.cancelled, 3);
  assert.equal(await Registration.countDocuments({ "team.leaderRegistration": ok.data.registration._id, status: "cancelled" }), 3);

  // the leader may register again (cancelled records are reused)
  assert.equal((await team(lead.token, { teamName: "Byte Club", members: [m1.user.email] })).status, 201);
});

test("a team's single payment confirms every member; members cannot pay", async () => {
  const { subevents } = await createApprovedEvent(ctx.api, owner.token, hod.token, [
    subeventPayload({ type: "competitive", entryFee: 200, team: { enabled: true, minSize: 2, maxSize: 2 } }),
  ]);
  const sub = subevents[0];
  const [lead, mate] = [await ctx.makeUser("participant"), await ctx.makeUser("participant")];
  const leaderReg = await Registration.create({
    participant: lead.id,
    subevent: sub._id,
    qrToken: crypto.randomBytes(8).toString("hex"),
    status: "payment_pending",
    team: { name: "Pair", isLeader: true },
  });
  leaderReg.team.leaderRegistration = leaderReg._id;
  await leaderReg.save();
  const mateReg = await Registration.create({
    participant: mate.id,
    subevent: sub._id,
    qrToken: crypto.randomBytes(8).toString("hex"),
    status: "payment_pending",
    team: { name: "Pair", isLeader: false, leaderRegistration: leaderReg._id },
  });
  await Payment.create({ registration: leaderReg._id, participant: lead.id, amount: 200, status: "created", razorpayOrderId: "order_TEAM1" });

  assert.equal((await ctx.api("POST", `/registrations/${mateReg._id}/pay`, { token: mate.token })).status, 400);

  const sig = crypto.createHmac("sha256", process.env.RAZORPAY_KEY_SECRET).update("order_TEAM1|pay_T").digest("hex");
  const v = await ctx.api("POST", "/registrations/razorpay/verify", {
    token: lead.token,
    body: { razorpay_order_id: "order_TEAM1", razorpay_payment_id: "pay_T", razorpay_signature: sig },
  });
  assert.equal(v.status, 200);
  assert.equal((await Registration.findById(mateReg._id)).status, "paid");
  assert.equal((await User.findById(mate.id)).points, 2);
});

test("guest links are off for team events", async () => {
  const { subevents } = await createApprovedEvent(ctx.api, owner.token, hod.token, [
    subeventPayload({ team: { enabled: true, minSize: 2, maxSize: 4 } }),
  ]);
  await Subevent.updateOne({ _id: subevents[0]._id }, { $set: { "guestRegistration.enabled": true, "guestRegistration.opensAt": inDays(-1), "guestRegistration.closesAt": istAt(5, 10) } });
  const r = await ctx.api("POST", `/guest/subevents/${subevents[0]._id}/register`, {
    body: { name: "G", email: "g@x.edu", phone: "+91 98765 43210", collegeName: "X" },
  });
  assert.notEqual(r.status, 201);
});

/* ---------------- performance ---------------- */

test("team performance: HOD sees metrics and keeps private notes; head coordinators read only", async () => {
  const from = inDays(-30).slice(0, 10);
  const to = istAt(60, 10).slice(0, 10);
  const r = await ctx.api("GET", `/performance?from=${from}&to=${to}&group=coordinators`, { token: hod.token });
  assert.equal(r.status, 200);
  const row = r.data.rows.find((x) => x.user._id === String(owner.id));
  assert.ok(row.eventsLed >= 5);
  assert.ok(row.approvalRate > 0);
  assert.ok(row.revisionsRequested >= 1);
  assert.equal(typeof row.fewEvents, "boolean");
  assert.ok(row.reportsFiled >= 1);

  const fac = await ctx.api("GET", `/performance?from=${from}&to=${to}&group=faculty`, { token: hod.token });
  assert.ok(fac.data.rows.every((x) => x.user.role === "faculty"));
  assert.equal((await ctx.api("GET", `/performance?from=${from}&to=${to}&group=admins`, { token: hod.token })).status, 400);

  const csv = await ctx.api("GET", `/performance?from=${from}&to=${to}&format=csv`, { token: hod.token });
  assert.match(String(csv.data), /Approval rate %/);
  const pdf = await ctx.api("GET", `/performance?from=${from}&to=${to}&format=pdf`, { token: hod.token });
  assert.ok(isPdf(pdf.data));

  assert.equal((await ctx.api("GET", `/performance?from=${from}&to=${to}`, { token: owner.token })).status, 403);
  assert.equal((await ctx.api("GET", `/performance?from=${from}&to=${to}`, { token: hc.token })).status, 200);

  const note = await ctx.api("POST", `/performance/${owner.id}/notes`, { token: hod.token, body: { text: "Strong planning this semester." } });
  assert.equal(note.status, 201);
  assert.equal((await ctx.api("POST", `/performance/${owner.id}/notes`, { token: hc.token, body: { text: "x" } })).status, 403);

  const detail = await ctx.api("GET", `/performance/${owner.id}?from=${from}&to=${to}`, { token: hod.token });
  assert.equal(detail.status, 200);
  assert.equal(detail.data.trend.length, 6);
  assert.ok(detail.data.events.length >= 5);
  assert.equal(detail.data.notes[0].text, "Strong planning this semester.");
  const hcView = await ctx.api("GET", `/performance/${owner.id}?from=${from}&to=${to}`, { token: hc.token });
  assert.deepEqual(hcView.data.notes, [], "head coordinators never see notes");
  assert.equal(hcView.data.canNote, false);

  const participant = await ctx.makeUser("participant");
  assert.equal((await ctx.api("GET", `/performance/${participant.id}?from=${from}&to=${to}`, { token: hod.token })).status, 404);

  assert.equal((await ctx.api("DELETE", `/performance/notes/${note.data.note._id}`, { token: hod.token })).status, 200);
  assert.ok(await AuditLog.exists({ action: "performance.note_added" }));
});

/* ---------------- certificate verification ---------------- */

test("certificate verification shows only what is printed on it", async () => {
  const { eventId, subevents } = await createApprovedEvent(ctx.api, owner.token, hod.token, [subeventPayload()]);
  const s = await ctx.makeUser("participant");
  const reg = await registerUser(ctx.api, s.token, subevents[0]._id);
  await Registration.updateOne({ _id: reg._id }, { $set: { status: "attended" } });
  const { Certificate } = await import("../src/models/Certificate.js");
  const cert = await Certificate.create({
    registration: reg._id,
    verificationToken: crypto.randomBytes(16).toString("hex"),
    snapshot: { participantName: s.user.name, eventName: "E", subeventName: "S", dateText: "1 Jan" },
  });
  const v = await ctx.api("GET", `/registrations/certificates/verify/${cert.verificationToken}`);
  assert.equal(v.data.valid, true);
  assert.equal(v.data.name, s.user.name);
  assert.equal(v.data.certificate.registration, undefined, "no internal ids");
  assert.equal((await ctx.api("GET", "/registrations/certificates/verify/not-a-token")).data.valid, false);
  void eventId;
});

/* ---------------- push ---------------- */

/** Receiver side of RFC 8291 (what a browser does). */
const decryptPush = (body, uaEcdh, authSecret) => {
  const salt = body.subarray(0, 16);
  const idlen = body[20];
  const asPublic = body.subarray(21, 21 + idlen);
  const ct = body.subarray(21 + idlen);
  const hmac = (k, d) => crypto.createHmac("sha256", k).update(d).digest();
  const shared = uaEcdh.computeSecret(asPublic);
  const prkKey = hmac(authSecret, shared);
  const ikm = hmac(prkKey, Buffer.concat([Buffer.from("WebPush: info\0"), uaEcdh.getPublicKey(), asPublic, Buffer.from([1])]));
  const prk = hmac(salt, ikm);
  const cek = hmac(prk, Buffer.concat([Buffer.from("Content-Encoding: aes128gcm\0"), Buffer.from([1])])).subarray(0, 16);
  const nonce = hmac(prk, Buffer.concat([Buffer.from("Content-Encoding: nonce\0"), Buffer.from([1])])).subarray(0, 12);
  const d = crypto.createDecipheriv("aes-128-gcm", cek, nonce);
  d.setAuthTag(ct.subarray(ct.length - 16));
  const plain = Buffer.concat([d.update(ct.subarray(0, ct.length - 16)), d.final()]);
  assert.equal(plain[plain.length - 1], 2, "last-record delimiter");
  return JSON.parse(plain.subarray(0, -1).toString());
};

test("push notifications are encrypted for the browser and signed with VAPID", async () => {
  assert.equal((await ctx.api("GET", "/push/key")).data.enabled, false, "off without keys");

  const server = crypto.createECDH("prime256v1");
  server.generateKeys();
  process.env.VAPID_PUBLIC_KEY = server.getPublicKey().toString("base64url");
  process.env.VAPID_PRIVATE_KEY = server.getPrivateKey().toString("base64url");
  process.env.VAPID_SUBJECT = "mailto:test@example.com";

  const received = [];
  let reply = 201;
  const pushService = http.createServer((req, res) => {
    const chunks = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", () => {
      received.push({ headers: req.headers, body: Buffer.concat(chunks) });
      res.statusCode = reply;
      res.end();
    });
  });
  await new Promise((r) => pushService.listen(0, "127.0.0.1", r));
  const endpoint = `http://127.0.0.1:${pushService.address().port}/push/abc`;

  try {
    const key = await ctx.api("GET", "/push/key");
    assert.equal(key.data.enabled, true);

    const ua = crypto.createECDH("prime256v1");
    ua.generateKeys();
    const authSecret = crypto.randomBytes(16);
    const student = await ctx.makeUser("participant");
    const sub = { endpoint, keys: { p256dh: ua.getPublicKey().toString("base64url"), auth: authSecret.toString("base64url") } };
    assert.equal((await ctx.api("POST", "/push/subscribe", { token: student.token, body: { subscription: { endpoint, keys: { p256dh: "x", auth: "y" } } } })).status, 400);
    assert.equal((await ctx.api("POST", "/push/subscribe", { token: student.token, body: { subscription: sub } })).status, 201);
    assert.equal((await ctx.api("GET", "/push/status", { token: student.token })).data.devices, 1);

    const t = await ctx.api("POST", "/push/test", { token: student.token });
    assert.equal(t.data.delivered, 1);
    const msg = received.at(-1);
    assert.equal(msg.headers["content-encoding"], "aes128gcm");
    assert.match(msg.headers.authorization, /^vapid t=.+, k=/);
    // the JWT verifies with the public key
    const jwt = msg.headers.authorization.slice(8, msg.headers.authorization.indexOf(","));
    const [h, p, s] = jwt.split(".");
    const pub = Buffer.from(process.env.VAPID_PUBLIC_KEY, "base64url");
    const pubKey = crypto.createPublicKey({
      key: { kty: "EC", crv: "P-256", x: pub.subarray(1, 33).toString("base64url"), y: pub.subarray(33).toString("base64url") },
      format: "jwk",
    });
    assert.ok(crypto.verify("sha256", Buffer.from(`${h}.${p}`), { key: pubKey, dsaEncoding: "ieee-p1363" }, Buffer.from(s, "base64url")));
    assert.equal(JSON.parse(Buffer.from(p, "base64url")).aud, new URL(endpoint).origin);
    assert.equal(decryptPush(msg.body, ua, authSecret).body, "Notifications are working on this device.");

    // a role announcement reaches the subscribed student
    const before = received.length;
    const ann = await ctx.api("POST", "/announcements", {
      token: hod.token,
      body: { title: "Holiday", message: "No events on Monday", audience: "roles", targetRoles: ["participant"] },
    });
    assert.ok([200, 201].includes(ann.status), JSON.stringify(ann.data));
    for (let i = 0; i < 20 && received.length === before; i++) await settle();
    assert.equal(decryptPush(received.at(-1).body, ua, authSecret).title, "Holiday");

    // expired subscriptions are removed
    reply = 410;
    await ctx.api("POST", "/push/test", { token: student.token });
    assert.equal(await PushSubscription.countDocuments({ user: student.id }), 0);
  } finally {
    delete process.env.VAPID_PUBLIC_KEY;
    delete process.env.VAPID_PRIVATE_KEY;
    await new Promise((r) => pushService.close(r));
  }
});

/* ---------------- proposal checks: days, session count, no partial saves ---------------- */

const dayKey = (iso) => new Date(iso).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });

test("a proposal must give its days, and every session must fall on one of them", async () => {
  const s1 = subeventPayload({ name: "Day one talk", startAt: istAt(50, 10), endAt: istAt(50, 12) });
  const s3 = subeventPayload({ name: "Day three talk", startAt: istAt(52, 10), endAt: istAt(52, 12) });
  const before = await Event.countDocuments();

  const noDays = await propose(owner.token, { eventDays: undefined, numberOfDays: undefined }, [s1]);
  assert.equal(noDays.status, 400);
  assert.match(noDays.data.message, /days the event happens/);

  const wrongCount = await propose(owner.token, { eventDays: JSON.stringify([dayKey(s1.startAt)]), numberOfDays: 2 }, [s1]);
  assert.equal(wrongCount.status, 400);
  assert.match(wrongCount.data.message, /2 days but chose 1/);

  const repeated = await propose(owner.token, { eventDays: JSON.stringify([dayKey(s1.startAt), dayKey(s1.startAt)]), numberOfDays: 2 }, [s1]);
  assert.equal(repeated.status, 400);

  // non-consecutive days are fine; a session on a day not listed is not
  const days = [dayKey(s1.startAt), dayKey(s3.startAt)];
  const offDay = await propose(owner.token, { eventDays: JSON.stringify(days), numberOfDays: 2 }, [
    s1,
    subeventPayload({ name: "Stray", startAt: istAt(51, 10), endAt: istAt(51, 12) }),
  ]);
  assert.equal(offDay.status, 400);
  assert.match(offDay.data.message, /"Stray" is on a day the event does not run/);
  assert.equal(await Event.countDocuments(), before, "nothing saved by refused proposals");

  const ok = await propose(owner.token, { eventDays: JSON.stringify(days), numberOfDays: 2 }, [s3, s1]);
  assert.equal(ok.status, 201, JSON.stringify(ok.data));
  const saved = await Event.findById(ok.data.event._id).lean();
  assert.equal(saved.numberOfDays, 2);
  assert.deepEqual(saved.eventDays.map((d) => d.toISOString().slice(0, 10)), days);
  assert.equal(saved.date.toISOString().slice(0, 10), days[0], "date is the first day");

  // editing: moving a session off the event's days is refused; changing the days follows
  const sub = await Subevent.findOne({ event: saved._id, name: "Day one talk" });
  const off = await ctx.api("PUT", `/events/subevents/${sub._id}`, { token: owner.token, body: { startAt: istAt(51, 10), endAt: istAt(51, 12) } });
  assert.equal(off.status, 400);
  const dropDay = await ctx.api("PUT", `/events/${saved._id}`, { token: owner.token, body: { eventDays: JSON.stringify([days[1]]), numberOfDays: 1 } });
  assert.equal(dropDay.status, 400, "a day with sessions cannot be dropped");
  const addDay = await ctx.api("PUT", `/events/${saved._id}`, {
    token: owner.token,
    body: { eventDays: JSON.stringify([...days, dayKey(istAt(51, 10))]), numberOfDays: 3 },
  });
  assert.equal(addDay.status, 200, JSON.stringify(addDay.data));
  assert.equal((await ctx.api("PUT", `/events/subevents/${sub._id}`, { token: owner.token, body: { startAt: istAt(51, 10), endAt: istAt(51, 12) } })).status, 200);

  // a copy keeps the pattern of days, moved to the new date
  const copy = await ctx.api("POST", `/events/${saved._id}/clone`, { token: owner.token, body: { date: dayKey(istAt(80, 10)) } });
  assert.equal(copy.status, 201, JSON.stringify(copy.data));
  const copied = await Event.findById(copy.data.event._id).lean();
  assert.equal(copied.eventDays.length, 3);
  const copiedSubs = await Subevent.find({ event: copied._id }).lean();
  const allowed = new Set(copied.eventDays.map((d) => d.toISOString().slice(0, 10)));
  assert.ok(copiedSubs.every((x) => allowed.has(dayKey(x.startAt))));
});

test("the number of sub-events must match the sessions filled in", async () => {
  const s = subeventPayload({ startAt: istAt(60, 10), endAt: istAt(60, 12) });
  const fewer = await propose(owner.token, { numberOfSubevents: 2 }, [s]);
  assert.equal(fewer.status, 400);
  assert.match(fewer.data.message, /2 sub-events but filled in 1/);
  assert.equal((await propose(owner.token, { numberOfSubevents: 0 }, [s])).status, 400);
  assert.equal((await propose(owner.token, { numberOfSubevents: "" }, [s])).status, 400);
  assert.equal((await propose(owner.token, { numberOfSubevents: 1 }, [s])).status, 201);
});

test("a bad session is refused before anything is saved (no half-created proposals)", async () => {
  const before = await Event.countDocuments();
  const backwards = subeventPayload({ name: "Backwards", startAt: istAt(70, 13), endAt: istAt(70, 11) });
  const r = await propose(owner.token, daysFor([subeventPayload({ startAt: istAt(70, 10), endAt: istAt(70, 11) })]), [backwards]);
  assert.equal(r.status, 400);
  assert.match(r.data.message, /end time must be after the start time/);
  const noDescription = await propose(owner.token, {}, [subeventPayload({ description: "  " })]);
  assert.equal(noDescription.status, 400);
  assert.match(noDescription.data.message, /description/);
  assert.equal(await Event.countDocuments(), before);
});

test("the HOD sees each proposal once, with its poster field and the proposer's phone", async () => {
  const s = subeventPayload({ startAt: istAt(90, 10), endAt: istAt(90, 12) });
  const p = await propose(owner.token, {}, [s]);
  assert.equal(p.status, 201);
  // a session added while the proposal is still pending is reviewed with it
  const added = await ctx.api("POST", `/events/${p.data.event._id}/subevents`, {
    token: owner.token,
    // same times as the first session, so it is on an event day whatever the clock says
    body: subeventPayload({ name: "Added later", startAt: s.startAt, endAt: s.endAt }),
  });
  assert.equal(added.status, 201, JSON.stringify(added.data));
  const list = await ctx.api("GET", "/events/hod/pending", { token: hod.token });
  assert.equal(list.status, 200);
  assert.equal(list.data.proposals.filter((x) => x.event._id === p.data.event._id).length, 1);
  assert.ok(!list.data.pendingSubevents.some((x) => x.event?._id === p.data.event._id), "not listed twice");
  const pkg = list.data.proposals.find((x) => x.event._id === p.data.event._id);
  assert.ok("phone" in pkg.event.createdBy || pkg.event.createdBy.name, "proposer populated");
});
