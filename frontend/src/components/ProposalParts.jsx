// Pieces shared by the HOD approval page and the faculty advisor queue.
import { assetUrl } from "../utils/media";
import { fmtDateTime } from "../utils/format";
import { eligibilityText } from "../utils/year";

export function Poster({ url, alt, label, tall }) {
  return url ? (
    <figure>
      <img src={assetUrl(url)} alt={alt} className={`${tall ? "h-64" : "h-44"} w-full border border-line object-cover`} />
      <figcaption className="meta mt-1">{label}</figcaption>
    </figure>
  ) : (
    <div className={`flex ${tall ? "h-64" : "h-44"} items-center justify-center border-2 border-dashed border-line-strong text-sm text-muted`}>
      No {label.toLowerCase()} uploaded
    </div>
  );
}

export function Detail({ label, children }) {
  return (
    <p>
      <span className="text-muted">{label}:</span> <span className="text-fg">{children ?? "—"}</span>
    </p>
  );
}

/** What a sub-event proposes (shared by proposals and added sessions). */
export function SessionDetails({ s }) {
  return (
    <div className="grid gap-x-6 gap-y-1.5 text-sm md:grid-cols-2">
      <Detail label="Type">{s.type}</Detail>
      <Detail label="Venue">{s.venue?.name || "Not selected"}</Detail>
      <Detail label="Starts">{s.startAt ? fmtDateTime(s.startAt) : "—"}</Detail>
      <Detail label="Ends">{s.endAt ? fmtDateTime(s.endAt) : "—"}</Detail>
      <Detail label="Eligibility">{eligibilityText(s.eligibility)}</Detail>
      <Detail label="Max participants">{s.maxParticipants || "No limit"}</Detail>
      <Detail label="Entry fee">₹{s.entryFee || 0}</Detail>
      <Detail label="Prize pool">{s.prizePool || "—"}</Detail>
      <Detail label="Event manager">{s.eventManager || "—"}</Detail>
      <Detail label="Manager phone">{s.managerPhone || "—"}</Detail>
      <Detail label="Attendance sessions">{s.totalSessions || 1}</Detail>
      <Detail label="Certificate rule">
        {s.certificateSettings?.mode === "attendance_percentage"
          ? `Minimum ${s.certificateSettings?.minimumPercentage}% attendance`
          : "At least one attendance"}
      </Detail>
      {s.team?.enabled && (
        <Detail label="Teams">
          {s.team.minSize}–{s.team.maxSize} members
        </Detail>
      )}
    </div>
  );
}

