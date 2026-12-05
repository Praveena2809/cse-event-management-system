// Who a student is (chosen at sign-up; only the HOD / admin can change it).
export const HOME_COLLEGE = "College of Engineering, Guindy, Anna University";

export const PARTICIPANT_TYPES = [
  { value: "ceg_cse", label: "CEG — CSE student", short: "CEG CSE", help: "Computer Science & Engineering, College of Engineering Guindy" },
  { value: "ceg_other", label: "CEG — other department", short: "CEG other dept", help: "Another department of College of Engineering Guindy" },
  { value: "other_college", label: "Student of another college", short: "Guest · other college", help: "Join open events as a guest participant" },
  { value: "external", label: "External guest", short: "External guest", help: "Not a student — professionals, alumni of other colleges, visitors" },
];

export const TYPE_LABEL = Object.fromEntries(PARTICIPANT_TYPES.map((t) => [t.value, t.short]));
export const GUEST_TYPES = ["other_college", "external"];
export const isGuestType = (t) => GUEST_TYPES.includes(t);

// Event "who can register"
export const EVENT_AUDIENCES = [
  { value: "open", label: "Open to other colleges", help: "CEG students, guest participants from other colleges and external guests" },
  { value: "ceg_only", label: "CEG students only", help: "All departments of College of Engineering Guindy" },
  { value: "cse_only", label: "CSE department only", help: "Only CSE students of CEG" },
];
export const AUDIENCE_SHORT = { open: "Open to all colleges", ceg_only: "CEG only", cse_only: "CSE only" };

/** Mirrors the server rule (utils/eligibility.js). Null when allowed. */
export const audienceBlocker = (user, audience = "open") => {
  if (!user || audience === "open") return null;
  const type = user.participantType || "ceg_cse";
  if (audience === "cse_only" && type !== "ceg_cse") return "CSE students of CEG only";
  if (audience === "ceg_only" && !["ceg_cse", "ceg_other"].includes(type)) return "CEG students only";
  return null;
};
