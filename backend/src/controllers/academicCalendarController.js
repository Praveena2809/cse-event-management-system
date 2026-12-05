import { asyncHandler } from "../utils/asyncHandler.js";
import { HttpError } from "../utils/httpError.js";
import { AcademicCalendar } from "../models/AcademicCalendar.js";
import { academicYearLabel, closeAcademicYear, yearDistribution } from "../utils/academicYear.js";

const DAY_MS = 24 * 60 * 60 * 1000;

const present = async () => {
  const cal = await AcademicCalendar.findOne({ key: "current" }).populate("history.by", "name").lean();
  const distribution = await yearDistribution();
  return {
    calendar: cal
      ? {
          startDate: cal.startDate,
          endDate: cal.endDate,
          label: academicYearLabel(cal.startDate, cal.endDate),
          lastPromotedEndDate: cal.lastPromotedEndDate || null,
          updatedAt: cal.updatedAt,
          history: (cal.history || []).map((h) => ({ ...h, by: h.by ? { name: h.by.name } : null })),
        }
      : null,
    distribution,
  };
};

// GET /api/admin/academic-calendar
export const getAcademicCalendar = asyncHandler(async (req, res) => {
  res.json(await present());
});

// PUT /api/admin/academic-calendar  { startDate, endDate }
export const updateAcademicCalendar = asyncHandler(async (req, res) => {
  const start = new Date(req.body.startDate);
  const end = new Date(req.body.endDate);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
    throw new HttpError(400, "Valid start and end dates are required");
  }
  if (end <= start) throw new HttpError(400, "The academic year must end after it starts");
  const span = (end - start) / DAY_MS;
  if (span < 120 || span > 550) {
    throw new HttpError(400, "An academic year should last between 4 and 18 months");
  }
  if (end <= new Date()) {
    throw new HttpError(
      400,
      "The end date has already passed. Set the current academic year, or use “Close academic year now” to promote students."
    );
  }

  await AcademicCalendar.findOneAndUpdate(
    { key: "current" },
    { $set: { startDate: start, endDate: end, updatedBy: req.user._id }, $setOnInsert: { key: "current" } },
    { upsert: true, new: true, runValidators: true }
  );
  res.json(await present());
});

// POST /api/admin/academic-calendar/close-year
export const closeAcademicYearNow = asyncHandler(async (req, res) => {
  const cal = await AcademicCalendar.findOne({ key: "current" });
  if (!cal) throw new HttpError(400, "Set the academic year dates first");
  const result = await closeAcademicYear({ trigger: "manual", by: req.user._id });
  if (!result) throw new HttpError(409, "This academic year has already been closed");
  res.json({ ...(await present()), result });
});
