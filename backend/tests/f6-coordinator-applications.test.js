import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { setupSuite, sentEmails } from "./helpers.js";
import { CoordinatorApplication, migrateCoordinatorApplications } from "../src/models/CoordinatorApplication.js";
import { User } from "../src/models/User.js";

let ctx;
let hod, p1, p2, p3, other;

const valid = (over = {}) => ({
  position: "Technical Coordinator",
  eventCategories: ["Workshops", "Hackathons"],
  motivation: "I want to help run hands-on technical workshops and make them accessible to juniors in the department.",
  previousExperience: "Volunteered at two symposiums and ran registrations for a hackathon.",
  skills: ["Leadership", "Event Planning"],
  additionalInfo: "",
  declarationAccepted: true,
  ...over,
});

before(async () => {
  ctx = await setupSuite("coord_apps");
  await migrateCoordinatorApplications();
  hod = await ctx.makeUser("hod");
  p1 = await ctx.makeUser("participant", { registerNumber: "R1", section: "A", phone: "9000000001" });
  p2 = await ctx.makeUser("participant", { registerNumber: "R2" });
  p3 = await ctx.makeUser("participant", { year: "passed_out" });
  other = await ctx.makeUser("coordinator");
});

after(async () => {
  await ctx.close();
});

test("options are served to authenticated users", async () => {
  const r = await ctx.api("GET", "/coordinator-applications/options", { token: p1.token });
  assert.equal(r.status, 200);
  assert.equal(r.data.positions.length, 7);
  assert.equal(r.data.skills.length, 9);
});

test("validation rejects incomplete applications", async () => {
  const cases = [
    [{ position: "CEO" }, /position/i],
    [{ eventCategories: [] }, /event category/i],
    [{ eventCategories: ["Parties"] }, /Invalid event category/],
    [{ motivation: "short" }, /at least 50/],
    [{ previousExperience: "" }, /required/],
    [{ skills: [] }, /skill/i],
    [{ declarationAccepted: false }, /declaration/i],
    [{ cgpa: 11 }, /CGPA/],
  ];
  for (const [over, msg] of cases) {
    const r = await ctx.api("POST", "/coordinator-applications", { token: p1.token, body: valid(over) });
    assert.equal(r.status, 400, JSON.stringify(over));
    assert.match(r.data.message, msg);
  }
});

test("participant submits; profile snapshot comes from the account, not the body", async () => {
  sentEmails.length = 0;
  const r = await ctx.api("POST", "/coordinator-applications", {
    token: p1.token,
    body: valid({ name: "Hacker", status: "approved", registerNumber: "FAKE", applicant: String(p2.id) }),
  });
  assert.equal(r.status, 201);
  const a = r.data.application;
  assert.equal(a.status, "pending");
  assert.equal(a.registerNumber, "R1");
  assert.equal(a.section, "A");
  assert.equal(a.name, p1.user.name);
  assert.equal(String(a.applicant), String(p1.id));
  await new Promise((res) => setTimeout(res, 50));
  assert.ok(sentEmails.some((m) => m.to === p1.user.email && /Received/.test(m.subject)));
});

test("duplicate pending application is refused", async () => {
  const r = await ctx.api("POST", "/coordinator-applications", { token: p1.token, body: valid() });
  assert.equal(r.status, 409);
  const mine = await ctx.api("GET", "/coordinator-applications/my-application", { token: p1.token });
  assert.equal(mine.data.canApply, false);
  assert.equal(mine.data.application.status, "pending");
});

test("passed-out students and non-participants cannot apply", async () => {
  const a = await ctx.api("POST", "/coordinator-applications", { token: p3.token, body: valid() });
  assert.equal(a.status, 403);
  const b = await ctx.api("POST", "/coordinator-applications", { token: other.token, body: valid() });
  assert.equal(b.status, 403);
});

test("only the HOD can list, approve or reject", async () => {
  const id = (await CoordinatorApplication.findOne({ applicant: p1.id }))._id;
  for (const t of [p1.token, other.token]) {
    assert.equal((await ctx.api("GET", "/coordinator-applications", { token: t })).status, 403);
    assert.equal((await ctx.api("PATCH", `/coordinator-applications/${id}/approve`, { token: t })).status, 403);
    assert.equal(
      (await ctx.api("PATCH", `/coordinator-applications/${id}/reject`, { token: t, body: { remarks: "no thanks" } })).status,
      403
    );
  }
  assert.equal((await ctx.api("GET", "/coordinator-applications")).status, 401);
});

test("students can only view their own application", async () => {
  const id = (await CoordinatorApplication.findOne({ applicant: p1.id }))._id;
  assert.equal((await ctx.api("GET", `/coordinator-applications/${id}`, { token: p1.token })).status, 200);
  assert.equal((await ctx.api("GET", `/coordinator-applications/${id}`, { token: p2.token })).status, 404);
  assert.equal((await ctx.api("GET", `/coordinator-applications/${id}`, { token: hod.token })).status, 200);
});

test("rejection requires remarks, keeps the role, and allows re-applying", async () => {
  const r0 = await ctx.api("POST", "/coordinator-applications", { token: p2.token, body: valid() });
  const id = r0.data.application._id;

  const noRemarks = await ctx.api("PATCH", `/coordinator-applications/${id}/reject`, { token: hod.token, body: {} });
  assert.equal(noRemarks.status, 400);

  sentEmails.length = 0;
  const rej = await ctx.api("PATCH", `/coordinator-applications/${id}/reject`, {
    token: hod.token,
    body: { remarks: "Please gain some event experience first." },
  });
  assert.equal(rej.status, 200);
  assert.equal(rej.data.application.status, "rejected");
  assert.equal(rej.data.application.hodRemarks, "Please gain some event experience first.");
  assert.equal((await User.findById(p2.id)).role, "participant");
  await new Promise((res) => setTimeout(res, 50));
  assert.ok(sentEmails.some((m) => m.to === p2.user.email && /experience first/.test(m.html)));

  const again = await ctx.api("POST", "/coordinator-applications", { token: p2.token, body: valid() });
  assert.equal(again.status, 201);
  const mine = await ctx.api("GET", "/coordinator-applications/my-application", { token: p2.token });
  assert.equal(mine.data.previousCount, 1);
});

test("approval promotes the student, records the reviewer and cannot run twice", async () => {
  const app = await CoordinatorApplication.findOne({ applicant: p1.id });
  sentEmails.length = 0;
  const r = await ctx.api("PATCH", `/coordinator-applications/${app._id}/approve`, { token: hod.token });
  assert.equal(r.status, 200);
  assert.equal(r.data.application.status, "approved");
  assert.equal(String(r.data.application.reviewedBy), String(hod.id));
  assert.ok(r.data.application.reviewedAt);
  assert.equal((await User.findById(p1.id)).role, "coordinator");
  await new Promise((res) => setTimeout(res, 50));
  assert.ok(sentEmails.some((m) => m.to === p1.user.email && /Approved/.test(m.subject)));

  const twice = await ctx.api("PATCH", `/coordinator-applications/${app._id}/approve`, { token: hod.token });
  assert.equal(twice.status, 409);
  const rejectAfter = await ctx.api("PATCH", `/coordinator-applications/${app._id}/reject`, {
    token: hod.token,
    body: { remarks: "changed my mind" },
  });
  assert.equal(rejectAfter.status, 409);
});

test("HOD list returns stats and honours the status filter", async () => {
  const all = await ctx.api("GET", "/coordinator-applications", { token: hod.token });
  assert.equal(all.status, 200);
  assert.deepEqual(all.data.stats, { total: 3, pending: 1, approved: 1, rejected: 1 });
  const pending = await ctx.api("GET", "/coordinator-applications?status=pending", { token: hod.token });
  assert.equal(pending.data.applications.length, 1);
  assert.equal((await ctx.api("GET", "/coordinator-applications?status=bogus", { token: hod.token })).status, 400);
});

test("legacy documents are migrated", async () => {
  const legacy = await ctx.makeUser("participant");
  await CoordinatorApplication.collection.insertOne({
    applicant: legacy.id,
    name: "Old",
    email: "old@test.local",
    cgpa: 8.1,
    achievements: "Old achievements",
    visionForEvent: "Old vision",
    status: "pending_review",
    rejectionReason: undefined,
    createdAt: new Date("2025-01-01"),
  });
  await migrateCoordinatorApplications();
  const doc = await CoordinatorApplication.collection.findOne({ applicant: legacy.id });
  assert.equal(doc.status, "pending");
  assert.equal(doc.motivation, "Old vision");
  assert.equal(doc.previousExperience, "Old achievements");
  assert.equal(doc.appliedAt.toISOString(), "2025-01-01T00:00:00.000Z");

  // and the HOD can still approve it
  const r = await ctx.api("PATCH", `/coordinator-applications/${doc._id}/approve`, { token: hod.token });
  assert.equal(r.status, 200);
});
