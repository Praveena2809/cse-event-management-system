import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import crypto from "crypto";
import { setupSuite, sentEmails, subeventPayload, createApprovedEvent, scan, openAttendance } from "./helpers.js";
import { Registration } from "../src/models/Registration.js";
import { Payment } from "../src/models/Payment.js";
import { Subevent } from "../src/models/Subevent.js";

process.env.RAZORPAY_KEY_SECRET = "test-razorpay-secret";

let ctx, hod, owner, eventId, sub;
const students = [];
const settle = () => new Promise((r) => setTimeout(r, 150));
const register = (s, body) => ctx.api("POST", `/registrations/${sub._id}/register`, { token: s.token, body });

before(async () => {
  ctx = await setupSuite("waitlist");
  hod = await ctx.makeUser("hod");
  owner = await ctx.makeUser("coordinator");
  ({ eventId, subevents: [sub] } = await createApprovedEvent(ctx.api, owner.token, hod.token, [subeventPayload({ maxParticipants: 2 })]));
  for (let i = 0; i < 5; i++) students.push(await ctx.makeUser("participant"));
});

after(async () => {
  await ctx.close();
});

test("a full session offers the waitlist and queues in order", async () => {
  assert.equal((await register(students[0])).status, 201);
  assert.equal((await register(students[1])).status, 201);

  const full = await register(students[2]);
  assert.equal(full.status, 409);
  assert.equal(full.data.code, "FULL");

  sentEmails.length = 0;
  const w1 = await register(students[2], { joinWaitlist: true });
  assert.equal(w1.status, 201);
  assert.equal(w1.data.waitlisted, true);
  assert.equal(w1.data.position, 1);
  const w2 = await register(students[3], { joinWaitlist: true });
  assert.equal(w2.data.position, 2);
  assert.equal((await register(students[3], { joinWaitlist: true })).status, 400, "no double waitlisting");

  await settle();
  assert.ok(sentEmails.some((m) => m.to === students[2].user.email && /Waitlisted/.test(m.subject)));

  const mine = await ctx.api("GET", "/registrations/me", { token: students[3].token });
  assert.equal(mine.data.registrations[0].status, "waitlisted");
  assert.equal(mine.data.registrations[0].waitlistPosition, 2);
});

test("waitlisted students cannot be checked in", async () => {
  await openAttendance(ctx.api, owner.token, eventId);
  const reg = await Registration.findOne({ participant: students[2].id });
  assert.equal((await scan(ctx.api, owner.token, reg.qrToken)).status, 400);
});

test("a cancellation promotes the first person on the waitlist", async () => {
  const reg0 = await Registration.findOne({ participant: students[0].id });
  sentEmails.length = 0;
  const r = await ctx.api("PATCH", `/registrations/${reg0._id}/cancel`, { token: students[0].token });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.equal(r.data.promoted, 1);

  assert.equal((await Registration.findById(reg0._id)).status, "cancelled");
  const promoted = await Registration.findOne({ participant: students[2].id });
  assert.equal(promoted.status, "registered");
  assert.ok(promoted.promotedAt);
  assert.equal((await Registration.findOne({ participant: students[3].id })).status, "waitlisted");

  await settle();
  assert.ok(sentEmails.some((m) => m.to === students[2].user.email && /spot opened up/.test(m.subject)));

  // the queue moved: student 3 is now first
  const mine = await ctx.api("GET", "/registrations/me", { token: students[3].token });
  assert.equal(mine.data.registrations[0].waitlistPosition, 1);
});

test("students can only cancel their own active registrations; re-registering reuses the record", async () => {
  const reg1 = await Registration.findOne({ participant: students[1].id });
  assert.equal((await ctx.api("PATCH", `/registrations/${reg1._id}/cancel`, { token: students[4].token })).status, 404);

  // leaving the waitlist frees no seat and promotes nobody
  const reg3 = await Registration.findOne({ participant: students[3].id });
  const left = await ctx.api("PATCH", `/registrations/${reg3._id}/cancel`, { token: students[3].token });
  assert.equal(left.status, 200);
  assert.equal(left.data.promoted, 0);

  // the cancelled student can register again (same record, new QR)
  const before = await Registration.findOne({ participant: students[0].id });
  const again = await register(students[0], { joinWaitlist: true });
  assert.equal(again.status, 201);
  assert.equal(again.data.waitlisted, true, "session is full again, so they are waitlisted");
  const after = await Registration.findOne({ participant: students[0].id });
  assert.equal(String(after._id), String(before._id));
  assert.notEqual(after.qrToken, before.qrToken);
});

test("raising the capacity lets waitlisted students in", async () => {
  await Subevent.updateOne({ _id: sub._id }, { $set: { maxParticipants: 3 } });
  const edit = await ctx.api("PUT", `/events/subevents/${sub._id}`, { token: owner.token, body: { maxParticipants: 3 } });
  assert.equal(edit.status, 200, JSON.stringify(edit.data));
  assert.equal((await Registration.findOne({ participant: students[0].id })).status, "registered");
});

test("payments are only accepted with a valid Razorpay signature from the payer", async () => {
  const payer = students[4];
  const reg = await Registration.create({ participant: payer.id, subevent: sub._id, qrToken: "qr-pay-test", status: "payment_pending" });
  await Payment.create({ registration: reg._id, participant: payer.id, amount: 100, status: "created", razorpayOrderId: "order_TEST1" });
  const sign = (o, p) => crypto.createHmac("sha256", process.env.RAZORPAY_KEY_SECRET).update(`${o}|${p}`).digest("hex");

  const forged = await ctx.api("POST", "/registrations/razorpay/verify", {
    token: payer.token,
    body: { razorpay_order_id: "order_TEST1", razorpay_payment_id: "pay_X", razorpay_signature: "deadbeef" },
  });
  assert.equal(forged.status, 400);
  assert.equal((await Registration.findById(reg._id)).status, "payment_pending");

  const someoneElse = await ctx.api("POST", "/registrations/razorpay/verify", {
    token: students[1].token,
    body: { razorpay_order_id: "order_TEST1", razorpay_payment_id: "pay_X", razorpay_signature: sign("order_TEST1", "pay_X") },
  });
  assert.equal(someoneElse.status, 404);

  const ok = await ctx.api("POST", "/registrations/razorpay/verify", {
    token: payer.token,
    body: { razorpay_order_id: "order_TEST1", razorpay_payment_id: "pay_X", razorpay_signature: sign("order_TEST1", "pay_X") },
  });
  assert.equal(ok.status, 200, JSON.stringify(ok.data));
  assert.equal((await Registration.findById(reg._id)).status, "paid");
  assert.equal((await Payment.findOne({ razorpayOrderId: "order_TEST1" })).status, "paid");

  // paid registrations are cancelled by the coordinator (refunds), not the student
  const c = await ctx.api("PATCH", `/registrations/${reg._id}/cancel`, { token: payer.token });
  assert.equal(c.status, 400);
  assert.match(c.data.message, /coordinator/);
});
