// Announcement audience helpers shared by dashboards and the guest page.

export const AUDIENCE_LABELS = {
  event: "EVENT",
  general: "GENERAL",
  faculty_coordinators: "FACULTY & COORDINATORS",
  faculty_only: "FACULTY ONLY",
};

// Older announcements only have `type` ("general" | "event")
export const audienceOf = (a) => a.audience || (a.type === "event" ? "event" : "general");

export const announcementScope = (a) =>
  audienceOf(a) !== "event"
    ? ""
    : a.subevent?.name
      ? `${a.subevent.name}${a.event?.name ? ` · ${a.event.name}` : ""}`
      : a.event?.name
        ? `${a.event.name} (all sub-events)`
        : "";
