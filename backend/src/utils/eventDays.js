/**
 * EVENT DAYS
 * ----------
 * A proposal names exactly which days the event runs on (they need not be
 * consecutive). Days are stored like Event.date: midnight UTC of the
 * calendar day. Sessions are compared by their calendar day in India time,
 * so a session from 10 pm to 1 am needs both days on the list.
 */

export const MAX_EVENT_DAYS = 30;
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

/** "YYYY-MM-DD" of a stored event day (midnight UTC). */
export const eventDayKey = (d) => new Date(d).toISOString().slice(0, 10);

/** "YYYY-MM-DD" of the moment `d` on the Indian calendar. */
export const istDayKey = (d) => new Date(d).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });

const realDay = (key) => {
  if (!DAY_RE.test(key)) return null;
  const d = new Date(`${key}T00:00:00.000Z`);
  return Number.isNaN(+d) || d.toISOString().slice(0, 10) !== key ? null : d;
};

/**
 * Validates the days of an event. `rawDays` is an array or a JSON array of
 * "YYYY-MM-DD"; `rawCount` the number of days the proposer said. Returns
 * the sorted days as Dates, or throws an Error with a message for people.
 * With countOptional (edits) a missing count means "as many as listed".
 */
export const parseEventDays = (rawDays, rawCount, { countOptional = false } = {}) => {
  let list = rawDays;
  if (typeof list === "string") {
    try {
      list = JSON.parse(list);
    } catch {
      throw new Error("Invalid event days");
    }
  }
  if (!Array.isArray(list) || !list.length) throw new Error("Choose the days the event happens on");

  const noCount = rawCount === undefined || rawCount === null || rawCount === "";
  const count = noCount && countOptional ? list.length : Number(rawCount);
  if (!Number.isInteger(count) || count < 1 || count > MAX_EVENT_DAYS) {
    throw new Error(`The number of days must be a whole number from 1 to ${MAX_EVENT_DAYS}`);
  }

  const keys = list.map((x) => (typeof x === "string" ? x.trim().slice(0, 10) : ""));
  const days = keys.map(realDay);
  if (days.some((d) => !d)) throw new Error("Every event day must be a valid date");
  if (new Set(keys).size !== keys.length) throw new Error("The same day is listed twice");
  if (days.length !== count) {
    throw new Error(`You said the event runs for ${count} day${count === 1 ? "" : "s"} but chose ${days.length}`);
  }
  return days.sort((a, b) => a - b);
};

/** Why a session does not fit the event's days (null when it fits). */
export const sessionDayProblem = (session, days) => {
  if (!days?.length) return null;
  const allowed = new Set(days.map(eventDayKey));
  const start = istDayKey(session.startAt);
  const end = istDayKey(session.endAt);
  if (!allowed.has(start) || !allowed.has(end)) {
    const label = session.name ? `"${session.name}"` : "A session";
    return `${label} is on a day the event does not run (${start}${end !== start ? ` to ${end}` : ""}). Pick one of the event days or add that day to the event.`;
  }
  return null;
};

/** Checks one proposed session's own fields. Returns a message or null. */
export const sessionFieldProblem = (s, n) => {
  const label = `Sub-event ${n}${s?.name ? ` ("${String(s.name).trim()}")` : ""}`;
  if (!s || typeof s !== "object") return `${label} is missing`;
  if (!String(s.name || "").trim()) return `${label}: enter a name`;
  if (!["workshop", "competitive"].includes(s.type)) return `${label}: choose workshop or competitive`;
  if (!String(s.description || "").trim()) return `${label}: enter a description`;
  const start = new Date(s.startAt);
  const end = new Date(s.endAt);
  if (!s.startAt || Number.isNaN(+start)) return `${label}: enter a start time`;
  if (!s.endAt || Number.isNaN(+end)) return `${label}: enter an end time`;
  if (end <= start) return `${label}: the end time must be after the start time`;
  return null;
};
