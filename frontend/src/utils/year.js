// Student year helpers. `year` is "1".."4" while studying and "passed_out"
// after the 4th year ends (promoted automatically each academic year).
export const PASSED_OUT = "passed_out";
export const STUDENT_YEARS = ["1", "2", "3", "4"];

const ORD = { 1: "1st", 2: "2nd", 3: "3rd", 4: "4th" };

export const isPassedOut = (year) => year === PASSED_OUT;

export const yearLabel = (year, { short = false } = {}) => {
  if (!year) return "—";
  if (year === PASSED_OUT) return "Passed out";
  const o = ORD[year];
  if (!o) return String(year);
  return short ? `${o} yr` : `${o} year`;
};
