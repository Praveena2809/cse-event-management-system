// Student year helpers. `year` is "1".."4" while studying, "other" for
// PG / M.Sc students and research scholars, and "passed_out" after the 4th
// year ends (1st-4th years are promoted automatically each academic year;
// "other" is never promoted).
export const PASSED_OUT = "passed_out";
export const YEAR_OTHER = "other";
export const STUDENT_YEARS = ["1", "2", "3", "4", YEAR_OTHER];

const ORD = { 1: "1st", 2: "2nd", 3: "3rd", 4: "4th" };

export const isPassedOut = (year) => year === PASSED_OUT;

export const yearLabel = (year, { short = false } = {}) => {
  if (!year) return "—";
  if (year === PASSED_OUT) return "Passed out";
  if (year === YEAR_OTHER) return short ? "PG / Research" : "Others (PG / M.Sc / Research scholar)";
  const o = ORD[year];
  if (!o) return String(year);
  return short ? `${o} yr` : `${o} year`;
};

/** Label for a sub-event eligibility checkbox. */
export const eligibilityLabel = (year) =>
  year === YEAR_OTHER ? "Others (PG / M.Sc / Research scholars)" : `Year ${year}`;

/** A sub-event's eligibility list as text, e.g. "Year 1, Year 2, PG / M.Sc / Research". */
export const eligibilityText = (list) => {
  if (!Array.isArray(list)) return list || "—";
  if (!list.length) return "—";
  return [...list]
    .sort((a, b) => STUDENT_YEARS.indexOf(a) - STUDENT_YEARS.indexOf(b))
    .map((y) => (y === YEAR_OTHER ? "PG / M.Sc / Research" : `Year ${y}`))
    .join(", ");
};
