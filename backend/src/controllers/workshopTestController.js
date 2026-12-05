import { asyncHandler } from "../utils/asyncHandler.js";
import { Registration } from "../models/Registration.js";
import { Subevent } from "../models/Subevent.js";
import { Attendance } from "../models/Attendance.js";
import { evaluateCertificateEligibility } from "../utils/certificateEligibility.js";
import {
  ACTIVE_REGISTRATION_STATUSES,
  isValidId,
  loadManagedSubevent,
} from "../utils/eventAccess.js";

/*
 * Workshop test eligibility.
 * Access: the workshop's managers (event creator / subevent creator) and HOD.
 */

const isNumber = (v) => typeof v === "number" && Number.isFinite(v);

const buildResults = async (subevent) => {
  const registrations = await Registration.find({
    subevent: subevent._id,
    status: { $in: ACTIVE_REGISTRATION_STATUSES },
  })
    .select("-guestAccessTokenHash -qrPngDataUrl")
    .populate("participant", "name email registerNumber")
    .sort({ createdAt: 1 })
    .lean();

  const counts = await Attendance.aggregate([
    { $match: { registration: { $in: registrations.map((r) => r._id) } } },
    { $group: { _id: "$registration", count: { $sum: 1 } } },
  ]);
  const countMap = new Map(counts.map((c) => [String(c._id), c.count]));

  return registrations.map((r) => {
    const attendanceCount = countMap.get(String(r._id)) || 0;
    const eligibility = evaluateCertificateEligibility({ registration: r, subevent, attendanceCount });
    return {
      registrationId: r._id,
      isGuest: !!r.isGuest,
      name: r.isGuest ? r.guest?.name : r.participant?.name,
      email: r.isGuest ? r.guest?.email : r.participant?.email,
      registerNumber: r.isGuest ? "" : r.participant?.registerNumber || "",
      collegeName: r.isGuest ? r.guest?.collegeName : "",
      status: r.status,
      attendanceCount,
      attendancePercentage: eligibility.attendancePercentage,
      marks: r.testResult?.marks ?? null,
      testStatus: eligibility.test.status,
      eligible: eligibility.eligible,
      reason: eligibility.reason,
      certificateIssued: !!r.certificate,
    };
  });
};

const configOf = (subevent) => ({
  subeventId: subevent._id,
  name: subevent.name,
  type: subevent.type,
  testRequired: subevent.type === "workshop" && !!subevent.certificateSettings?.testRequired,
  maxMarks: subevent.certificateSettings?.maxMarks ?? 100,
  passMarks: subevent.certificateSettings?.passMarks ?? 40,
  certificateMode: subevent.certificateSettings?.mode || "attendance_once",
  minimumPercentage: subevent.certificateSettings?.minimumPercentage ?? 80,
  totalSessions: subevent.totalSessions || 1,
});

// GET /api/events/subevents/:id/test-results
export const getTestResults = asyncHandler(async (req, res) => {
  const { subevent } = await loadManagedSubevent(req, res, req.params.id);
  res.json({ config: configOf(subevent), results: await buildResults(subevent) });
});

// PATCH /api/events/subevents/:id/test-config  { testRequired, maxMarks, passMarks }
export const updateTestConfig = asyncHandler(async (req, res) => {
  const { subevent } = await loadManagedSubevent(req, res, req.params.id);
  const { testRequired, maxMarks, passMarks } = req.body || {};

  if (typeof testRequired !== "boolean") {
    res.status(400);
    throw new Error("testRequired must be true or false");
  }

  if (testRequired && subevent.type !== "workshop") {
    res.status(400);
    throw new Error("Test eligibility is only available for workshops");
  }

  const cs = subevent.certificateSettings;
  const newMax = maxMarks === undefined ? cs.maxMarks ?? 100 : Number(maxMarks);
  const newPass = passMarks === undefined ? cs.passMarks ?? 40 : Number(passMarks);

  if (testRequired) {
    if (!isNumber(newMax) || newMax < 1 || newMax > 1000) {
      res.status(400);
      throw new Error("Maximum marks must be between 1 and 1000");
    }
    if (!isNumber(newPass) || newPass < 0 || newPass > newMax) {
      res.status(400);
      throw new Error("Pass marks must be between 0 and the maximum marks");
    }

    const overMax = await Registration.exists({
      subevent: subevent._id,
      "testResult.marks": { $gt: newMax },
    });
    if (overMax) {
      res.status(400);
      throw new Error("Some participants already have marks above the new maximum. Update their marks first.");
    }

    cs.maxMarks = newMax;
    cs.passMarks = newPass;
  }

  // When disabled, entered marks are kept but ignored, so the existing
  // attendance rules apply unchanged.
  cs.testRequired = testRequired;
  // Targeted update: avoids re-validating unrelated (possibly legacy) fields
  await Subevent.updateOne(
    { _id: subevent._id },
    {
      $set: {
        "certificateSettings.testRequired": cs.testRequired,
        "certificateSettings.maxMarks": cs.maxMarks ?? 100,
        "certificateSettings.passMarks": cs.passMarks ?? 40,
      },
    }
  );

  res.json({
    message: testRequired ? "Test eligibility enabled" : "Test eligibility disabled",
    config: configOf(subevent),
  });
});

// PUT /api/events/subevents/:id/test-results  { results: [{ registrationId, marks|null }] }
export const saveTestResults = asyncHandler(async (req, res) => {
  const { subevent } = await loadManagedSubevent(req, res, req.params.id);
  const { results } = req.body || {};

  if (!(subevent.type === "workshop" && subevent.certificateSettings?.testRequired)) {
    res.status(400);
    throw new Error("Enable test eligibility for this workshop before entering results");
  }

  if (!Array.isArray(results) || results.length === 0 || results.length > 2000) {
    res.status(400);
    throw new Error("results must be a non-empty array");
  }

  const maxMarks = subevent.certificateSettings.maxMarks ?? 100;
  const seen = new Set();

  // Validate everything before writing anything
  for (const item of results) {
    if (!item || !isValidId(item.registrationId)) {
      res.status(400);
      throw new Error("Each result needs a valid registrationId");
    }
    if (seen.has(String(item.registrationId))) {
      res.status(400);
      throw new Error("Duplicate registration in results");
    }
    seen.add(String(item.registrationId));

    if (item.marks !== null && (!isNumber(item.marks) || item.marks < 0 || item.marks > maxMarks)) {
      res.status(400);
      throw new Error(`Marks must be a number between 0 and ${maxMarks} (or empty for pending)`);
    }
  }

  const ids = [...seen];
  const belonging = await Registration.countDocuments({
    _id: { $in: ids },
    subevent: subevent._id,
    status: { $in: ACTIVE_REGISTRATION_STATUSES },
  });
  if (belonging !== ids.length) {
    res.status(400);
    throw new Error("Some registrations do not belong to this workshop");
  }

  const now = new Date();
  await Registration.bulkWrite(
    results.map((item) => ({
      updateOne: {
        filter: { _id: item.registrationId, subevent: subevent._id },
        update: {
          $set: {
            "testResult.marks": item.marks,
            "testResult.enteredBy": req.user._id,
            "testResult.enteredAt": now,
          },
        },
      },
    }))
  );

  res.json({
    message: "Results saved",
    config: configOf(subevent),
    results: await buildResults(subevent),
  });
});
