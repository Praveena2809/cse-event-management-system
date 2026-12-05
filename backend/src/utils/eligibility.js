import { GUEST_TYPES } from "../models/User.js";

/**
 * EVENT AUDIENCE ELIGIBILITY (one rule for every registration path)
 *
 *   event.audience   ceg_cse   ceg_other   other_college / external / guest link
 *   cse_only           yes        no              no
 *   ceg_only           yes        yes             no
 *   open               yes        yes             yes
 */
export const EVENT_AUDIENCES = ["cse_only", "ceg_only", "open"];

export const AUDIENCE_LABELS = {
  cse_only: "CSE department (CEG) only",
  ceg_only: "CEG students only",
  open: "Open to other colleges",
};

const ALLOWED = {
  cse_only: ["ceg_cse"],
  ceg_only: ["ceg_cse", "ceg_other"],
};

/** Accounts: returns null when allowed, otherwise the reason. */
export const audienceBlocker = (user, event) => {
  const audience = event?.audience || "open";
  if (audience === "open") return null;
  const type = user?.participantType || "ceg_cse";
  if (ALLOWED[audience].includes(type)) return null;
  return audience === "cse_only"
    ? "This event is only for CSE students of CEG"
    : "This event is only for students of College of Engineering Guindy";
};

/** Guest links (no account) need an event open to other colleges. */
export const guestLinkAllowed = (event) => (event?.audience || "open") === "open";

export const isGuestType = (type) => GUEST_TYPES.includes(type);
