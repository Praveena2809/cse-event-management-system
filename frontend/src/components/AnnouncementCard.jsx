// Shared announcement card: title, message, sender, date, audience badge.
import { AUDIENCE_LABELS, announcementScope, audienceOf } from "../utils/announcements";
import { assetUrl } from "../utils/media";

const AUDIENCE_BADGE = {
  event: "badge-accent",
  general: "",
  faculty_coordinators: "badge-warn",
  faculty_only: "badge-danger",
  roles: "badge-accent",
};

export function AudienceBadge({ announcement }) {
  const audience = audienceOf(announcement);
  return <span className={`badge shrink-0 ${AUDIENCE_BADGE[audience]}`}>{AUDIENCE_LABELS[audience]}</span>;
}

export function Attachment({ attachment }) {
  if (!attachment?.url) return null;
  return (
    <a href={assetUrl(attachment.url)} target="_blank" rel="noreferrer" className="mt-3 inline-flex items-center gap-2 border border-line px-3 py-1.5 font-mono text-[12px] text-fg-2 transition-colors hover:border-accent hover:text-fg">
      <span aria-hidden="true">⎙</span> {attachment.name || "Attachment"}
    </a>
  );
}

export default function AnnouncementCard({ announcement: a, children, unread = false }) {
  const scope = announcementScope(a);
  return (
    <article className={`card group relative overflow-hidden border-l-2 p-5 transition-colors hover:border-line-strong ${unread ? "border-l-accent" : "border-l-line-strong"}`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="eyebrow-accent mb-1.5 flex items-center gap-2">
            // Announcement
            {unread && <span className="badge badge-solid">New</span>}
          </p>
          <h3 className="font-sans text-[17px] font-semibold normal-case tracking-normal text-fg">{a.title}</h3>
          {scope && <p className="meta mt-1">For: {scope}</p>}
        </div>
        <AudienceBadge announcement={a} />
      </div>
      <p className="mt-3 whitespace-pre-line text-[15px] leading-relaxed text-fg-2">{a.message}</p>
      <Attachment attachment={a.attachment} />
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
