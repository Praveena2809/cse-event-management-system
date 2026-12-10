import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "fs";
import { setupSuite, sentEmails } from "./helpers.js";
import { User } from "../src/models/User.js";
import { CoordinatorApplication, migrateCoordinatorApplications } from "../src/models/CoordinatorApplication.js";
import { privatePath } from "../src/utils/privateUpload.js";

let ctx, hod;
before(async () => {
  ctx = await setupSuite("otp_proofs");
  await migrateCoordinatorApplications();
  hod = await ctx.makeUser("hod");
});
after(async () => {
  // remove the proof files this suite stored
  const apps = await CoordinatorApplication.find({}).select("+achievementProofs.storedName +experienceProofs.storedName").lean();
  for (const a of apps) {
    for (const f of [...(a.achievementProofs || []), ...(a.experienceProofs || [])]) {
      const file = privatePath("applications", f.storedName);
      if (file) fs.rmSync(file, { force: true });
    }
  }
  await ctx.close();
});

/* ---------------- sign-up with an emailed code ---------------- */

const signUp = (email) =>
  ctx.api("POST", "/auth/register", {
    body: { name: "New Student", email, password: "Password123!", participantType: "ceg_cse", year: "2", registerNumber: `R${Date.now()}` },
  });
const lastCode = (email) => {
  const mail = [...sentEmails].reverse().find((m) => m.to === email && /verification code/.test(m.subject));
  return mail?.subject.match(/^(\d{6})/)?.[1];
};

test("sign-up emails a 6-digit code (no link) and signs in only after it is entered", async () => {
  sentEmails.length = 0;
  const email = `otp-${Date.now()}@test.local`;
  const r = await signUp(email);
  assert.equal(r.status, 201, JSON.stringify(r.data));
  assert.equal(r.data.needsVerification, true);
  assert.equal(r.data.token, undefined, "no session before verification");
  const mail = sentEmails.find((m) => m.to === email);
  assert.ok(mail, "code emailed");
  assert.doesNotMatch(String(mail.html), /verify-email\?token=|href=/, "no verification link");
  const code = lastCode(email);
  assert.match(code, /^\d{6}$/);
  assert.match(String(mail.html), new RegExp(code));

  const stored = await User.findOne({ email }).select("+emailOtpHash").lean();
  assert.ok(stored.emailOtpHash && !stored.emailOtpHash.includes(code), "only a hash is stored");

  // login before verifying points to the code screen
  const early = await ctx.api("POST", "/auth/login", { body: { email, password: "Password123!" } });
  assert.equal(early.status, 403);
  assert.equal(early.data.code, "EMAIL_NOT_VERIFIED");

  const wrong = await ctx.api("POST", "/auth/verify-otp", { body: { email, otp: code === "000000" ? "111111" : "000000" } });
  assert.equal(wrong.status, 400);
  assert.match(wrong.data.message, /4 tries left/);
  assert.equal((await ctx.api("POST", "/auth/verify-otp", { body: { email, otp: "12" } })).status, 400);

  const ok = await ctx.api("POST", "/auth/verify-otp", { body: { email, otp: code } });
  assert.equal(ok.status, 200, JSON.stringify(ok.data));
  assert.ok(ok.data.token, "signed in");
  assert.equal(ok.data.user.isEmailVerified, true);
  assert.equal((await ctx.api("GET", "/auth/me", { token: ok.data.token })).status, 200);
  assert.equal((await ctx.api("POST", "/auth/verify-otp", { body: { email, otp: code } })).status, 400, "a code works once");
  assert.equal((await ctx.api("POST", "/auth/login", { body: { email, password: "Password123!" } })).status, 200);
});

test("codes expire, allow 5 wrong tries, and resending waits a minute", async () => {
  sentEmails.length = 0;
  const email = `otp2-${Date.now()}@test.local`;
  assert.equal((await signUp(email)).status, 201);
  const first = lastCode(email);

  const tooSoon = await ctx.api("POST", "/auth/resend-otp", { body: { email } });
  assert.equal(tooSoon.status, 429);

  // five wrong codes lock this code
  const bad = first === "999999" ? "888888" : "999999";
  for (let i = 0; i < 5; i++) await ctx.api("POST", "/auth/verify-otp", { body: { email, otp: bad } });
  const locked = await ctx.api("POST", "/auth/verify-otp", { body: { email, otp: first } });
  assert.equal(locked.status, 400);
  assert.match(locked.data.message, /Too many wrong codes/);

  // a new code after the wait replaces the old one
  await User.updateOne({ email }, { $set: { emailOtpSentAt: new Date(Date.now() - 61000) } });
  const resend = await ctx.api("POST", "/auth/resend-otp", { body: { email } });
  assert.equal(resend.status, 200);
  const second = lastCode(email);
  assert.notEqual(second, undefined);

  // expired
  await User.updateOne({ email }, { $set: { emailOtpExpires: new Date(Date.now() - 1000) } });
  const expired = await ctx.api("POST", "/auth/verify-otp", { body: { email, otp: second } });
  assert.equal(expired.status, 400);
  assert.match(expired.data.message, /expired/);

  // unknown emails get the same answer as real ones
  const unknown = await ctx.api("POST", "/auth/resend-otp", { body: { email: "nobody@test.local" } });
  assert.equal(unknown.status, 200);
  assert.equal(unknown.data.message, resend.data.message);
});

/* ---------------- coordinator application proofs ---------------- */

const valid = {
  position: "Technical Coordinator",
  eventCategories: ["Workshops"],
  motivation: "I want to help run hands-on technical workshops and make them accessible to juniors in the department.",
  previousExperience: "Volunteered at two symposiums and ran registrations for a hackathon.",
  skills: ["Leadership"],
  additionalInfo: "",
  declarationAccepted: true,
};
const PDF = Buffer.from("%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n");
const PNG = Buffer.from("89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000a49444154789c63000100000500010d0a2db40000000049454e44ae426082", "hex");
const form = (files, data = valid) => {
  const fd = new FormData();
  fd.append("data", JSON.stringify(data));
  for (const [field, name, bytes, type] of files) fd.append(field, new Blob([bytes], { type }), name);
  return fd;
};

test("applicants can attach achievement and experience proofs; only they and the HOD can open them", async () => {
  const p = await ctx.makeUser("participant", { registerNumber: "RP1", participantType: "ceg_cse" });
  const other = await ctx.makeUser("participant", { registerNumber: "RP2", participantType: "ceg_cse" });

  // a renamed text file is refused, and nothing is kept
  const before = fs.existsSync(privatePath("applications", "0".repeat(32) + ".pdf").replace(/[^/]+$/, ""))
    ? fs.readdirSync(privatePath("applications", "0".repeat(32) + ".pdf").replace(/[^/]+$/, "")).length
    : 0;
  const fake = await ctx.api("POST", "/coordinator-applications", {
    token: p.token,
    body: form([["achievementProofs", "cert.pdf", Buffer.from("not a pdf"), "application/pdf"]]),
  });
  assert.equal(fake.status, 400);
  assert.match(fake.data.message, /not a real PDF/);
  const dir = privatePath("applications", "0".repeat(32) + ".pdf").replace(/[^/]+$/, "");
  assert.equal(fs.readdirSync(dir).length, before, "refused uploads are deleted");

  const wrongType = await ctx.api("POST", "/coordinator-applications", {
    token: p.token,
    body: form([["experienceProofs", "notes.txt", Buffer.from("hello"), "text/plain"]]),
  });
  assert.equal(wrongType.status, 400);

  const tooMany = await ctx.api("POST", "/coordinator-applications", {
    token: p.token,
    body: form(Array.from({ length: 6 }, (_, i) => ["achievementProofs", `c${i}.pdf`, PDF, "application/pdf"])),
  });
  assert.equal(tooMany.status, 400);

  const ok = await ctx.api("POST", "/coordinator-applications", {
    token: p.token,
    body: form([
      ["achievementProofs", "hackathon-winner.pdf", PDF, "application/pdf"],
      ["achievementProofs", "medal.png", PNG, "image/png"],
      ["experienceProofs", "volunteer-letter.pdf", PDF, "application/pdf"],
    ]),
  });
  assert.equal(ok.status, 201, JSON.stringify(ok.data));
  const app = ok.data.application;
  assert.equal(app.achievementProofs.length, 2);
  assert.equal(app.experienceProofs.length, 1);
  assert.equal(app.achievementProofs[0].name, "hackathon-winner.pdf");

  // the stored file name is not exposed
  const mine = await ctx.api("GET", "/coordinator-applications/my-application", { token: p.token });
  assert.equal(mine.data.application.achievementProofs.length, 2);
  assert.equal(mine.data.application.achievementProofs[0].storedName, undefined);
  const list = await ctx.api("GET", "/coordinator-applications?status=all", { token: hod.token });
  const listed = list.data.applications.find((a) => a._id === app._id);
  assert.equal(listed.experienceProofs.length, 1);
  assert.equal(listed.experienceProofs[0].storedName, undefined);
  const detail = await ctx.api("GET", `/coordinator-applications/${app._id}`, { token: hod.token });
  assert.equal(detail.data.application.achievementProofs.length, 2);
  assert.equal(detail.data.application.achievementProofs[0].storedName, undefined);

  // downloads
  const fileUrl = (f) => `/coordinator-applications/${app._id}/files/${f._id}`;
  const own = await ctx.api("GET", fileUrl(app.achievementProofs[0]), { token: p.token });
  assert.equal(own.status, 200);
  assert.equal(own.headers.get("content-type"), "application/pdf");
  assert.equal(own.headers.get("x-content-type-options"), "nosniff");
  assert.ok(Buffer.compare(Buffer.from(own.data), PDF) === 0);
  assert.equal((await ctx.api("GET", fileUrl(app.achievementProofs[1]), { token: hod.token })).status, 200);
  assert.equal((await ctx.api("GET", fileUrl(app.experienceProofs[0]), { token: other.token })).status, 404, "other students cannot open it");
  const coord = await ctx.makeUser("coordinator");
  assert.equal((await ctx.api("GET", fileUrl(app.experienceProofs[0]), { token: coord.token })).status, 404);
  assert.equal((await ctx.api("GET", fileUrl(app.experienceProofs[0]))).status, 401);

  // not reachable through the public uploads folder
  const stored = await CoordinatorApplication.findById(app._id).select("+achievementProofs.storedName").lean();
  const name = stored.achievementProofs[0].storedName;
  const pub = await fetch(ctx.baseUrl.replace(/\/api$/, "") + `/uploads/${name}`);
  assert.equal(pub.status, 404);
});

test("applications without proofs (plain JSON) still work", async () => {
  const p = await ctx.makeUser("participant", { registerNumber: "RP3", participantType: "ceg_cse" });
  const r = await ctx.api("POST", "/coordinator-applications", { token: p.token, body: valid });
  assert.equal(r.status, 201, JSON.stringify(r.data));
  assert.deepEqual(r.data.application.achievementProofs, []);
});
