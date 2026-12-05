/**
 * Single source of truth for certificate eligibility.
 * Used by participant downloads, guest downloads, results views and exports,
 * so the backend always enforces the same rules regardless of the client.
 */

/**
 * Workshop test status for a registration.
 * status: "not_required" | "pending" | "passed" | "failed"
 */
export const getTestStatus = (registration, subevent) => {
  const cs = subevent?.certificateSettings || {};
  const marks = registration?.testResult?.marks;
  const hasMarks = marks !== null && marks !== undefined;
  const required = subevent?.type === "workshop" && !!cs.testRequired;

  if (!required) {
    return { required: false, status: "not_required", marks: hasMarks ? marks : null };
  }

  const maxMarks = cs.maxMarks ?? 100;
  const passMarks = cs.passMarks ?? 40;

  if (!hasMarks) {
    return { required: true, status: "pending", marks: null, maxMarks, passMarks };
  }

  return {
    required: true,
    status: marks >= passMarks ? "passed" : "failed",
    marks,
    maxMarks,
    passMarks,
  };
};

/**
 * Evaluates whether a registration may be issued a (new) certificate.
 * Returns { eligible, reason, certificateType, position, attendanceCount,
 *           attendancePercentage, test }.
 */
export const evaluateCertificateEligibility = ({ registration, subevent, attendanceCount }) => {
  const test = getTestStatus(registration, subevent);
  const totalSessions = subevent?.totalSessions || 1;
  const attendancePercentage = Math.round((attendanceCount / totalSessions) * 100);

  const result = {
    eligible: false,
    reason: "",
    certificateType: "attendee",
    position: undefined,
    attendanceCount,
    attendancePercentage,
    test,
  };

  if (registration.status === "cancelled") {
    result.reason = "Registration was cancelled";
    return result;
  }

  // 1. Existing attendance rules (unchanged)
  const mode = subevent?.certificateSettings?.mode || "attendance_once";
  const minimumPercentage = subevent?.certificateSettings?.minimumPercentage || 80;

  if (mode === "attendance_percentage") {
    if (attendancePercentage < minimumPercentage) {
      result.reason = `Certificate requires ${minimumPercentage}% attendance. Current attendance: ${attendancePercentage}%`;
      return result;
    }
  } else if (attendanceCount < 1) {
    result.reason = "Attend at least one session to download certificate";
    return result;
  }

  // 2. Workshop test (only when enabled for this workshop)
  if (test.status === "pending") {
    result.reason = "Test result pending. Certificate will be available once your result is published.";
    return result;
  }
  if (test.status === "failed") {
    result.reason = `Test not passed (${test.marks}/${test.maxMarks}, pass mark ${test.passMarks})`;
    return result;
  }

  // 3. Certificate type for competitive subevents
  if (subevent?.type === "competitive") {
    const regId = String(registration._id);
    if (String(subevent.winnerRegistration || "") === regId) {
      result.certificateType = "winner";
      result.position = "1st";
    } else if (String(subevent.runnerRegistration || "") === regId) {
      result.certificateType = "runner";
      result.position = "2nd";
    }
  }

  result.eligible = true;
  return result;
};
