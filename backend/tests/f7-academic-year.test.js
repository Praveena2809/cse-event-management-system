import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { setupSuite } from "./helpers.js";
import { User } from "../src/models/User.js";
import { AcademicCalendar } from "../src/models/AcademicCalendar.js";
import { runAcademicYearCheck } from "../src/utils/academicYear.js";

let ctx;
let admin, hod, s1, s2, s3, s4, done, coord, faculty;
const DAY = 86400000;

before(async () => {
  ctx = await setupSuite("academic_year");
  admin = await ctx.makeUser("admin", { year: undefined });
  hod = await ctx.makeUser("hod", { year: undefined });
  faculty = await ctx.makeUser("faculty", { year: undefined });
  s1 = await ctx.makeUser("participant", { year: "1" });
  s2 = await ctx.makeUser("participant", { year: "2" });
  s3 = await ctx.makeUser("participant", { year: "3" });
  s4 = await ctx.makeUser("participant", { year: "4" });
  coord = await ctx.makeUser("coordinator", { year: "2" });
  done = await ctx.makeUser("participant", { year: "passed_out" });
});

after(async () => {
  await ctx.close();
});

const yearOf = async (u) => (await User.findById(u.id)).year;

test("only admins can read or change the academic calendar", async () => {
  assert.equal((await ctx.api("GET", "/admin/academic-calendar", { token: hod.token })).status, 403);
  assert.equal((await ctx.api("PUT", "/admin/academic-calendar", { token: s1.token, body: {} })).status, 403);
  const r = await ctx.api("GET", "/admin/academic-calendar", { token: admin.token });
  assert.equal(r.status, 200);
  assert.equal(r.data.calendar, null);
  assert.equal(r.data.distribution["1"], 1);
  assert.equal(r.data.distribution["2"], 2);
});

test("calendar validation", async () => {
  const now = Date.now();
  const put = (startDate, endDate) =>
    ctx.api("PUT", "/admin/academic-calendar", { token: admin.token, body: { startDate, endDate } });
  assert.equal((await put("nope", "nope")).status, 400);
  assert.equal((await put(new Date(now).toISOString(), new Date(now - DAY).toISOString())).status, 400);
  assert.equal((await put(new Date(now - 400 * DAY).toISOString(), new Date(now - DAY).toISOString())).status, 400);
  assert.equal((await put(new Date(now - DAY).toISOString(), new Date(now + 10 * DAY).toISOString())).status, 400);
  const ok = await put(new Date(now - 200 * DAY).toISOString(), new Date(now + 100 * DAY).toISOString());
  assert.equal(ok.status, 200);
  assert.ok(ok.data.calendar.label);
});

test("nothing happens before the end date", async () => {
  await runAcademicYearCheck();
  assert.equal(await yearOf(s1), "1");
});

test("when the year ends students move up, 4th years pass out, staff untouched, runs once", async () => {
  const cal = await AcademicCalendar.findOne({ key: "current" });
  const oldEnd = new Date(Date.now() - 60 * 1000);
  cal.startDate = new Date(oldEnd.getTime() - 300 * DAY);
  cal.endDate = oldEnd;
  await cal.save();

  await runAcademicYearCheck();
  assert.equal(await yearOf(s1), "2");
  assert.equal(await yearOf(s2), "3");
  assert.equal(await yearOf(s3), "4");
  assert.equal(await yearOf(s4), "passed_out");
  assert.ok((await User.findById(s4.id)).passedOutAt);
  assert.equal(await yearOf(coord), "3");
  assert.equal(await yearOf(done), "passed_out");
  assert.equal(await yearOf(faculty), undefined);

  const after = await AcademicCalendar.findOne({ key: "current" });
  assert.equal(after.endDate.getFullYear(), oldEnd.getFullYear() + 1);
  assert.equal(after.history.length, 1);
  assert.equal(after.history[0].trigger, "auto");
  assert.equal(after.history[0].promoted.passedOut, 1);

  // idempotent: a second check (or a restart) does nothing
  await runAcademicYearCheck();
  assert.equal(await yearOf(s1), "2");
});

test("admin can close the year early", async () => {
  const r = await ctx.api("POST", "/admin/academic-calendar/close-year", { token: admin.token });
  assert.equal(r.status, 200);
  assert.equal(await yearOf(s1), "3");
  assert.equal(await yearOf(s3), "passed_out");
  assert.equal(r.data.calendar.history[0].trigger, "manual");
});

test("passed-out students cannot change their year back", async () => {
  const r = await ctx.api("PUT", "/auth/me", { token: s4.token, body: { year: "1" } });
  assert.equal(r.status, 400);
  assert.equal(await yearOf(s4), "passed_out");
  const ok = await ctx.api("PUT", "/auth/me", { token: s1.token, body: { section: " b " } });
  assert.equal(ok.status, 200);
  assert.equal(ok.data.user.section, "B");
  const bad = await ctx.api("PUT", "/auth/me", { token: s1.token, body: { year: "7" } });
  assert.equal(bad.status, 400);
});
