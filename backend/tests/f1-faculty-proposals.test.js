import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { setupSuite, subeventPayload, inDays, daysFor } from "./helpers.js";

let ctx, hod, faculty, otherFaculty, participant, coordinator;

before(async () => {
  ctx = await setupSuite("f1");
  hod = await ctx.makeUser("hod");
  faculty = await ctx.makeUser("faculty");
  otherFaculty = await ctx.makeUser("faculty");
  participant = await ctx.makeUser("participant");
  coordinator = await ctx.makeUser("coordinator");
});
after(() => ctx.close());

const proposal = (subs = [subeventPayload()]) => ({
  name: "AI Week",
  description: "Proposal",
  date: inDays(7),
  numberOfSubevents: subs.length,
  ...daysFor(subs),
  subevents: JSON.stringify(subs),
});

let eventId;

test("faculty can log in without any coordinator application", async () => {
  const res = await ctx.api("POST", "/auth/login", {
    body: { email: faculty.user.email, password: "Password123!" },
  });
  assert.equal(res.status, 200);
  assert.equal(res.data.user.role, "faculty");
});

test("faculty can submit an event proposal; it starts pending", async () => {
  const res = await ctx.api("POST", "/events", { token: faculty.token, body: proposal() });
  assert.equal(res.status, 201);
  assert.equal(res.data.event.status, "pending_review");
  eventId = res.data.event._id;

  const mine = await ctx.api("GET", "/events/me/list", { token: faculty.token });
  assert.equal(mine.status, 200);
  const ev = mine.data.events.find((e) => e._id === eventId);
  assert.ok(ev);
  assert.ok(ev.subevents.every((s) => s.status === "pending_review"));
  // isInitialProposal is now persisted (was silently dropped before)
  assert.ok(ev.subevents.every((s) => s.isInitialProposal === true));
});

test("student coordinators keep coordinator access; participants cannot propose", async () => {
  const p = await ctx.api("POST", "/events", { token: participant.token, body: proposal() });
  assert.equal(p.status, 403);
  const c = await ctx.api("POST", "/events", { token: coordinator.token, body: proposal() });
  assert.equal(c.status, 201);
});

test("faculty cannot use participant-only flows", async () => {
  const apply = await ctx.api("POST", "/coordinator-applications", { token: faculty.token, body: {} });
  assert.equal(apply.status, 403);
});

test("HOD sees the pending proposal; non-HOD cannot review", async () => {
  const res = await ctx.api("GET", "/events/hod/pending", { token: hod.token });
  assert.equal(res.status, 200);
  assert.ok(res.data.proposals.some((p) => p.event._id === eventId));

  const denied = await ctx.api("GET", "/events/hod/pending", { token: faculty.token });
  assert.equal(denied.status, 403);
  const deniedReview = await ctx.api("PUT", `/events/hod/events/${eventId}/review-proposal`, {
    token: faculty.token,
    body: { subevents: [] },
  });
  assert.equal(deniedReview.status, 403);
});

test("other faculty cannot view, edit or resubmit someone else's proposal", async () => {
  const view = await ctx.api("GET", `/events/${eventId}/edit`, { token: otherFaculty.token });
  assert.equal(view.status, 403);
  const edit = await ctx.api("PUT", `/events/${eventId}`, {
    token: otherFaculty.token,
    body: { description: "hijack" },
  });
  assert.equal(edit.status, 403);
  const resubmit = await ctx.api("PUT", `/events/${eventId}/resubmit`, { token: otherFaculty.token, body: {} });
  assert.equal(resubmit.status, 403);
});

test("HOD requests modifications; faculty edits and resubmits", async () => {
  const mine = await ctx.api("GET", "/events/me/list", { token: faculty.token });
  const sub = mine.data.events.find((e) => e._id === eventId).subevents[0];

  const review = await ctx.api("PUT", `/events/hod/events/${eventId}/review-proposal`, {
    token: hod.token,
    body: { subevents: [{ subeventId: sub._id, action: "revision_requested", reason: "Add budget" }] },
  });
  assert.equal(review.status, 200);
  assert.equal(review.data.event.status, "revision_requested");

  // owner can open it for editing
  const view = await ctx.api("GET", `/events/${eventId}/edit`, { token: faculty.token });
  assert.equal(view.status, 200);
  assert.equal(view.data.subevents[0].hodFeedback, "Add budget");

  const edit = await ctx.api("PUT", `/events/${eventId}`, {
    token: faculty.token,
    body: {
      description: "Updated with budget",
      budgetEstimate: 5000,
      subevents: JSON.stringify([{ ...sub, name: "Renamed workshop" }]),
    },
  });
  assert.equal(edit.status, 200);
  assert.equal(edit.data.event.status, "pending_review");

  const after = await ctx.api("GET", `/events/${eventId}/edit`, { token: faculty.token });
  assert.equal(after.data.subevents[0].status, "pending_review");
  assert.equal(after.data.subevents[0].name, "Renamed workshop");

  // resubmitting something not awaiting changes is rejected
  const resubmit = await ctx.api("PUT", `/events/${eventId}/resubmit`, { token: faculty.token, body: {} });
  assert.equal(resubmit.status, 400);
});

test("only HOD-approved events become public and open for registration", async () => {
  let pub = await ctx.api("GET", "/events/public");
  assert.ok(!pub.data.events.some((e) => e._id === eventId));

  const view = await ctx.api("GET", `/events/${eventId}/edit`, { token: faculty.token });
  const sub = view.data.subevents[0];

  const early = await ctx.api("POST", `/registrations/${sub._id}/register`, { token: participant.token });
  assert.equal(early.status, 400);

  const review = await ctx.api("PUT", `/events/hod/events/${eventId}/review-proposal`, {
    token: hod.token,
    body: { subevents: [{ subeventId: sub._id, action: "approved" }] },
  });
  assert.equal(review.data.event.status, "approved");

  pub = await ctx.api("GET", "/events/public");
  assert.ok(pub.data.events.some((e) => e._id === eventId));

  const reg = await ctx.api("POST", `/registrations/${sub._id}/register`, { token: participant.token });
  assert.equal(reg.status, 201);
});

test("faculty has coordinator tools: subevents, attendance, participant list", async () => {
  const sub = await ctx.api("POST", `/events/${eventId}/subevents`, {
    token: faculty.token,
    body: subeventPayload({ name: "Later subevent" }),
  });
  assert.equal(sub.status, 201);

  const open = await ctx.api("PATCH", `/events/${eventId}/open-attendance`, { token: faculty.token });
  assert.equal(open.status, 200);

  const view = await ctx.api("GET", `/events/${eventId}/edit`, { token: faculty.token });
  const first = view.data.subevents.find((s) => s.status === "approved");
  const list = await ctx.api("GET", `/registrations/subevent/${first._id}`, { token: faculty.token });
  assert.equal(list.status, 200);
  assert.equal(list.data.registrations.length, 1);

  // another faculty member cannot read the participant list
  const denied = await ctx.api("GET", `/registrations/subevent/${first._id}`, { token: otherFaculty.token });
  assert.equal(denied.status, 403);
});
