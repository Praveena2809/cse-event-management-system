import { AcademicCalendar } from "../models/AcademicCalendar.js";
import { User, PASSED_OUT } from "../models/User.js";

/**
 * AUTOMATIC ACADEMIC YEAR PROMOTION
 * ---------------------------------
 * The admin sets the start and end date of the current academic year.
 * When the end date passes (checked hourly, and at startup):
 *   year 1 → 2, 2 → 3, 3 → 4, 4 → "passed_out" (passedOutAt is set)
 * for every student account (roles participant and coordinator) and the
 * calendar rolls forward by exactly one year. The admin can also close the
 * current year early from the dashboard ("manual" trigger).
 *
 * Each academic year is promoted at most once: the calendar document is
 * claimed atomically before users are updated.
 */

const HOUR_MS = 60 * 60 * 1000;
const STUDENT_ROLES = ["participant", "coordinator", "head_coordinator"];
const HISTORY_LIMIT = 20;

export const addYears = (date, n) => {
  const d = new Date(date);
  d.setFullYear(d.getFullYear() + n);
  return d;
};

export const academicYearLabel = (start, end) => {
  const a = new Date(start).getFullYear();
  const b = new Date(end).getFullYear();
  return a === b ? String(a) : `${a}-${String(b).slice(-2)}`;
};

export const yearDistribution = async () => {
  const rows = await User.aggregate([
    { $match: { role: { $in: STUDENT_ROLES } } },
    { $group: { _id: "$year", count: { $sum: 1 } } },
  ]);
  const out = { 1: 0, 2: 0, 3: 0, 4: 0, other: 0, [PASSED_OUT]: 0, unset: 0 };
  for (const r of rows) {
    if (r._id in out && r._id !== "unset") out[r._id] = r.count;
    else out.unset += r.count;
  }
  return out;
};

/** Moves every student up one year in a single update command. */
export const promoteStudents = async (now = new Date()) => {
  const before = await yearDistribution();
  await User.updateMany({ role: { $in: STUDENT_ROLES }, year: { $in: ["1", "2", "3", "4"] } }, [
    {
      $set: {
        passedOutAt: { $cond: [{ $eq: ["$year", "4"] }, now, "$passedOutAt"] },
        year: {
          $switch: {
            branches: [
              { case: { $eq: ["$year", "1"] }, then: "2" },
              { case: { $eq: ["$year", "2"] }, then: "3" },
              { case: { $eq: ["$year", "3"] }, then: "4" },
              { case: { $eq: ["$year", "4"] }, then: PASSED_OUT },
            ],
            default: "$year",
          },
        },
      },
    },
  ], { updatePipeline: true });
  return { toYear2: before[1], toYear3: before[2], toYear4: before[3], passedOut: before[4] };
};

/**
 * Closes the current academic year: claims it (so it only ever runs once),
 * rolls the calendar forward one year and promotes the students.
 * Returns null when there is nothing to do.
 */
export const closeAcademicYear = async ({ trigger, by, now = new Date() } = {}) => {
  const cal = await AcademicCalendar.findOne({ key: "current" });
  if (!cal) return null;
  if (trigger === "auto" && cal.endDate > now) return null;

  const closedLabel = academicYearLabel(cal.startDate, cal.endDate);
  const nextStart = addYears(cal.startDate, 1);
  const nextEnd = addYears(cal.endDate, 1);

  // atomic claim: only succeeds if this exact year has not been promoted yet
  const claimed = await AcademicCalendar.findOneAndUpdate(
    { _id: cal._id, endDate: cal.endDate, lastPromotedEndDate: { $ne: cal.endDate } },
    { $set: { lastPromotedEndDate: cal.endDate, startDate: nextStart, endDate: nextEnd } },
    { new: true }
  );
  if (!claimed) return null;

  let promoted;
  try {
    promoted = await promoteStudents(now);
  } catch (err) {
    // release the claim so the next check retries this year
    await AcademicCalendar.updateOne(
      { _id: cal._id, lastPromotedEndDate: cal.endDate },
      { $set: { startDate: cal.startDate, endDate: cal.endDate, lastPromotedEndDate: cal.lastPromotedEndDate ?? null } }
    );
    throw err;
  }
  await AcademicCalendar.updateOne(
    { _id: cal._id },
    {
      $push: {
        history: {
          $each: [{ ranAt: now, trigger, by, academicYear: closedLabel, promoted }],
          $position: 0,
          $slice: HISTORY_LIMIT,
        },
      },
    }
  );
  console.log(
    `Academic year ${closedLabel} closed (${trigger}): ` +
      `${promoted.toYear2}→2, ${promoted.toYear3}→3, ${promoted.toYear4}→4, ${promoted.passedOut} passed out`
  );
  return { closed: closedLabel, promoted };
};

/**
 * Catches up if the server was down across one or more year ends (each
 * pass closes one year and moves the calendar forward by one year).
 */
export const runAcademicYearCheck = async (now = new Date()) => {
  for (let i = 0; i < 6; i++) {
    const r = await closeAcademicYear({ trigger: "auto", now });
    if (!r) break;
  }
};

/** Runs the check at startup and then every hour. */
export const startAcademicYearJob = () => {
  const run = () => runAcademicYearCheck().catch((err) => console.error("Academic year job failed:", err.message));
  run();
  const timer = setInterval(run, HOUR_MS);
  timer.unref();
  return timer;
};
