/**
 * Integration-test helpers (node:test + fetch, no extra dependencies).
 *
 * Tests run the real Express app against a throwaway MongoDB database named
 * `cse_events_test_<suite>` on TEST_MONGO_URI (default mongodb://127.0.0.1:27017).
 * The database is dropped at the start of each suite. Emails are rendered
 * with nodemailer's JSON transport and captured instead of being sent.
 *
 * Run:  TEST_MONGO_URI=mongodb://127.0.0.1:27017 npm test
 */
import mongoose from "mongoose";

process.env.NODE_ENV = "test";
process.env.JWT_SECRET = "test-jwt-secret";
process.env.EMAIL_TRANSPORT = "json";
process.env.CLIENT_URL = "http://client.test";
process.env.API_URL = "http://api.test";

const { app } = await import("../src/app.js");
const { User } = await import("../src/models/User.js");
const { ensureRegistrationIndexes } = await import("../src/models/Registration.js");
const { signToken } = await import("../src/utils/token.js");
const { getTransporter } = await import("../src/config/mailer.js");

export const sentEmails = [];

let counter = 0;
const uid = () => `${Date.now().toString(36)}${(counter++).toString(36)}`;

export const setupSuite = async (suiteName) => {
  const base = (process.env.TEST_MONGO_URI || "mongodb://127.0.0.1:27017").replace(/\/+$/, "");
  const uri = `${base}/cse_events_test_${suiteName}`;

  await mongoose.connect(uri);
  if (!mongoose.connection.name.startsWith("cse_events_test_")) {
    throw new Error("Refusing to run tests against a non-test database");
  }
  await mongoose.connection.dropDatabase();
  await ensureRegistrationIndexes();

  // Capture outgoing emails
  const transporter = getTransporter();
  if (!transporter.__captured) {
    const original = transporter.sendMail.bind(transporter);
    transporter.sendMail = async (mail) => {
      sentEmails.push(mail);
      return original(mail);
    };
    transporter.__captured = true;
  }

  const server = await new Promise((resolve) => {
    const s = app.listen(0, "127.0.0.1", () => resolve(s));
  });
  const baseUrl = `http://127.0.0.1:${server.address().port}/api`;

  const api = async (method, path, { token, body } = {}) => {
    const headers = {};
    if (token) headers.Authorization = `Bearer ${token}`;
    let payload;
    if (body instanceof FormData) payload = body;
    else if (body !== undefined) {
      headers["Content-Type"] = "application/json";
      payload = JSON.stringify(body);
    }
    const res = await fetch(baseUrl + path, { method, headers, body: payload });
    const type = res.headers.get("content-type") || "";
    const data = type.includes("json")
      ? await res.json()
      : type.includes("text/")
        ? await res.text()
        : Buffer.from(await res.arrayBuffer());
    return { status: res.status, data, headers: res.headers };
  };

  const makeUser = async (role, extra = {}) => {
    const id = uid();
    const user = await User.create({
      name: `${role} ${id}`,
      email: `${role}-${id}@test.local`,
      password: "Password123!",
      role,
      isEmailVerified: true,
      year: "3",
      department: "CSE",
      collegeName: "Home College",
      ...extra,
    });
    return { user, token: signToken({ id: user._id, role }), id: user._id };
  };

  const close = async () => {
    await new Promise((resolve) => server.close(resolve));
    await mongoose.disconnect();
  };

  return { api, makeUser, close, baseUrl };
};

const inDays = (d, hours = 0) => new Date(Date.now() + d * 86400000 + hours * 3600000).toISOString();
export { inDays };

/**
 * A fixed time of day (India time) `d` days from today, so sessions never
 * spill into the next day however late the tests run.
 * istAt(7, 10) is 10:00 IST a week from today; istAt(7, 12.5) is 12:30.
 */
export const istAt = (d, hour = 10) => {
  const day = new Date(Date.now() + d * 86400000).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
  const h = Math.floor(hour);
  const m = Math.round((hour - h) * 60);
  return new Date(`${day}T${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:00+05:30`).toISOString();
};

/** The event days a proposal needs for these sessions (India calendar days). */
export const daysFor = (subevents) => {
  const key = (d) => new Date(d).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
  const days = [...new Set(subevents.flatMap((s) => [key(s.startAt), key(s.endAt)]))].sort();
  return { eventDays: JSON.stringify(days), numberOfDays: days.length };
};

export const subeventPayload = (overrides = {}) => ({
  type: "workshop",
  name: `Sub ${uid()}`,
  description: "Test subevent",
  startAt: inDays(7),
  endAt: inDays(7, 3),
  eligibility: ["1", "2", "3", "4"],
  maxParticipants: 0,
  entryFee: 0,
  eventManager: "Manager",
  managerPhone: "9000000000",
  prizePool: "",
  totalSessions: 1,
  certificateSettings: { mode: "attendance_once", minimumPercentage: 80 },
  ...overrides,
});

/** Creates an event proposal (as owner) and has the HOD approve it. */
export const createApprovedEvent = async (api, ownerToken, hodToken, subevents) => {
  const created = await api("POST", "/events", {
    token: ownerToken,
    body: {
      name: `Event ${uid()}`,
      description: "Test event",
      date: inDays(7),
      budgetEstimate: 0,
      numberOfSubevents: subevents.length,
      ...daysFor(subevents),
      subevents: JSON.stringify(subevents),
    },
  });
  if (created.status !== 201) throw new Error(`create event failed: ${JSON.stringify(created.data)}`);
  const eventId = created.data.event._id;

  const mine = await api("GET", "/events/me/list", { token: ownerToken });
  const event = mine.data.events.find((e) => e._id === eventId);

  const review = await api("PUT", `/events/hod/events/${eventId}/review-proposal`, {
    token: hodToken,
    body: { subevents: event.subevents.map((s) => ({ subeventId: s._id, action: "approved" })) },
  });
  if (review.status !== 200) throw new Error(`approve failed: ${JSON.stringify(review.data)}`);

  // keep the order of the payload
  const ordered = subevents.map((p) => event.subevents.find((s) => s.name === p.name));
  return { eventId, event, subevents: ordered };
};

/** Registers a logged-in participant and returns the registration. */
export const registerUser = async (api, token, subeventId) => {
  const r = await api("POST", `/registrations/${subeventId}/register`, { token });
  if (r.status !== 201) throw new Error(`register failed: ${JSON.stringify(r.data)}`);
  return r.data.registration;
};

export const openAttendance = (api, ownerToken, eventId) =>
  api("PATCH", `/events/${eventId}/open-attendance`, { token: ownerToken });

export const scan = (api, scannerToken, qrToken, sessionNumber = 1) =>
  api("POST", "/registrations/attendance/scan", { token: scannerToken, body: { qrToken, sessionNumber } });

export const enableGuests = (api, token, subeventId, overrides = {}) =>
  api("PATCH", `/events/subevents/${subeventId}/guest-registration`, {
    token,
    body: {
      enabled: true,
      opensAt: inDays(-1),
      closesAt: inDays(6),
      extraFields: [],
      ...overrides,
    },
  });

export const registerGuest = (api, subeventId, overrides = {}) =>
  api("POST", `/guest/subevents/${subeventId}/register`, {
    body: {
      name: "Guest Student",
      email: `guest-${uid()}@other.edu`,
      phone: "+91 98765 43210",
      collegeName: "Other College",
      ...overrides,
    },
  });

export const isPdf = (buf) => Buffer.isBuffer(buf) && buf.subarray(0, 4).toString() === "%PDF";
