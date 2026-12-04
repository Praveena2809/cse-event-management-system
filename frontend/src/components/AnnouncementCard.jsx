// Shared announcement card: title, message, sender, date, audience badge.
import { AUDIENCE_LABELS, announcementScope, audienceOf } from "../utils/announcements";

const AUDIENCE_BADGE = {
  event: "badge-accent",
  general: "",
  faculty_coordinators: "badge-warn",
  faculty_only: "badge-danger",
};

export function AudienceBadge({ announcement }) {
  const audience = audienceOf(announcement);
  return <span className={`badge shrink-0 ${AUDIENCE_BADGE[audience]}`}>{AUDIENCE_LABELS[audience]}</span>;
}

export default function AnnouncementCard({ announcement: a, children }) {
  const scope = announcementScope(a);
  return (
    <article className="card group relative overflow-hidden border-l-2 border-l-accent p-5 transition-colors hover:border-line-strong hover:border-l-accent">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="eyebrow-accent mb-1.5">// Announcement</p>
          <h3 className="font-sans text-[17px] font-semibold normal-case tracking-normal text-fg">{a.title}</h3>
          {scope && <p className="meta mt-1">For: {scope}</p>}
        </div>
        <AudienceBadge announcement={a} />
      </div>
      <p className="mt-3 whitespace-pre-line text-[15px] leading-relaxed text-fg-2">{a.message}</p>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3">
        <p className="font-mono text-[11px] uppercase tracking-[0.12em] text-muted">
          {a.createdBy?.name || "Admin"}
          {a.createdAt && ` · ${new Date(a.createdAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}`}
        </p>
        {children}
      </div>
    </article>
  );
}
