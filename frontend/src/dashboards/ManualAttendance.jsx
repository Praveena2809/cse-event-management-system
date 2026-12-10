import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import toast from "react-hot-toast";
import { api } from "../services/api";
import { fmtDateTime, fmtTime } from "../utils/format";
import { yearLabel } from "../utils/year";

/**
 * Roll call: the coordinator ticks registered participants present for one
 * session. Every tick is saved straight away (same records as the QR
 * scanner), and can be unticked if it was a mistake.
 */

const FILTERS = [
  ["all", "All"],
  ["present", "Present"],
  ["absent", "Not marked"],
];

const yearText = (p) => {
  const bits = [];
  if (p.year) bits.push(yearLabel(p.year));
  if (p.section) bits.push(`Sec ${p.section}`);
  return bits.join(" · ");
};

function Detail({ label, value, wide = false, nowrap = false }) {
  if (!value) return null;
  return (
    <div className={`min-w-0 ${wide ? "col-span-2" : ""}`}>
      <dt className="text-[10.5px] uppercase tracking-wider text-muted">{label}</dt>
      <dd className={`text-sm text-fg-2 ${nowrap ? "whitespace-nowrap" : "[overflow-wrap:anywhere]"}`}>{value}</dd>
    </div>
  );
}

// Where each kind of user loads and saves the list. Volunteers use their own
// routes, which check the event team gave them the attendance task.
const MODES = {
  coordinator: {
    sheet: (id) => `/registrations/subevent/${id}/attendance`,
    mark: (id) => `/registrations/${id}/attendance`,
    back: "/dashboard/coordinator/attendance",
    backLabel: "Attendance",
    scan: "/dashboard/coordinator/qr-attendance",
  },
  volunteer: {
    sheet: (id) => `/volunteers/tasks/subevents/${id}/attendance`,
    mark: (id) => `/volunteers/tasks/registrations/${id}/attendance`,
    back: "/dashboard/participant/volunteer",
    backLabel: "Volunteer",
    scan: "/dashboard/participant/volunteer/scan",
  },
};

export default function ManualAttendance({ mode = "coordinator" }) {
  const urls = MODES[mode] || MODES.coordinator;
  const { subeventId } = useParams();
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();

  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState({}); // registrationId -> value being saved (shown straight away)
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("all");

  const total = data?.subevent?.totalSessions || 1;
  const rawSession = Number(params.get("session"));
  const session = Number.isInteger(rawSession) && rawSession >= 1 && rawSession <= total ? rawSession : 1;

  useEffect(() => {
    let live = true;
    api.get(urls.sheet(subeventId)).then(
      ({ data: d }) => {
        if (!live) return;
        setData(d);
        setError("");
      },
      (err) => {
        if (live) setError(err?.response?.data?.message || "Couldn't load the participant list");
      }
    );
    return () => {
      live = false;
    };
  }, [subeventId, urls]);

  const setSession = (n) => {
    const next = new URLSearchParams(params);
    next.set("session", String(n));
    setParams(next, { replace: true });
  };

  const participants = useMemo(() => data?.participants || [], [data]);
  const isPresent = (p) => !!p.sessions?.[session];
  const presentCount = participants.filter(isPresent).length;

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return participants.filter((p) => {
      const present = !!p.sessions?.[session];
      if (filter === "present" && !present) return false;
      if (filter === "absent" && present) return false;
      if (!q) return true;
      return [p.name, p.registerNumber, p.email, p.phone, p.collegeName, p.teamName]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q));
    });
  }, [participants, query, filter, session]);

  const toggle = async (p) => {
    if (p._id in busy || !data?.canMark || p.isSelf) return;
    const present = !isPresent(p);
    setBusy((b) => ({ ...b, [p._id]: present }));
    try {
      const { data: r } = await api.put(urls.mark(p._id), {
        sessionNumber: session,
        present,
      });
      setData((d) => ({
        ...d,
        participants: d.participants.map((x) => {
          if (x._id !== p._id) return x;
          const sessions = { ...x.sessions };
          if (r.present && r.mark) sessions[session] = r.mark;
          else delete sessions[session];
          return { ...x, status: r.status, sessions };
        }),
      }));
      if (r.changed) toast.success(present ? `${p.name} marked present` : `${p.name} unmarked`);
    } catch (err) {
      toast.error(err?.response?.data?.message || "Couldn't save attendance");
    } finally {
      setBusy((b) => {
        const next = { ...b };
        delete next[p._id];
        return next;
      });
    }
  };

  if (error) {
    return (
      <div className="space-y-4">
        <h2 className="page-title">Attendance</h2>
        <p className="text-sm text-danger">{error}</p>
        <button className="btn btn-ghost" onClick={() => navigate(urls.back)}>
          ← Back to {urls.backLabel.toLowerCase()}
        </button>
      </div>
    );
  }
  if (!data) return <p className="text-sm text-muted">Loading participants…</p>;

  const { subevent, event, canMark } = data;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link to={urls.back} className="meta hover:text-fg">
            ← {urls.backLabel}
          </Link>
          <h2 className="page-title mt-1">{subevent.name}</h2>
          <p className="mt-1 text-sm text-muted">
            {event?.name && <>{event.name} · </>}
            {fmtDateTime(subevent.startAt)}
            {subevent.venue && <> · {subevent.venue}</>}
          </p>
        </div>
        <button
          className="btn btn-ghost btn-sm"
          onClick={() =>
            navigate(urls.scan, {
              state: { subeventId: subevent._id, sessionNumber: session },
            })
          }
        >
          Scan QR instead
        </button>
      </div>

      {total > 1 && (
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Session">
          <span className="meta">Session</span>
          {Array.from({ length: total }, (_, i) => i + 1).map((n) => (
            <button
              key={n}
              type="button"
              onClick={() => setSession(n)}
              aria-pressed={n === session}
              className={`chip ${n === session ? "is-active" : ""}`}
            >
              {n}
            </button>
          ))}
        </div>
      )}

      <div className="card flex flex-wrap items-center gap-x-6 gap-y-2 p-4">
        <p className="text-sm">
          <span className="text-2xl font-semibold text-success">{presentCount}</span>
          <span className="text-muted"> / {participants.length} present</span>
          {total > 1 && <span className="text-muted"> · session {session}</span>}
        </p>
        <p className="text-sm text-muted">{participants.length - presentCount} not marked</p>
        {!canMark && (
          <p className="text-sm text-warn">
            View only: attendance can be ticked by the event&apos;s coordinators while the sub-event is approved.
          </p>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search name, register no., email, phone…"
          aria-label="Search participants"
          className="input input-sm w-full sm:w-80"
        />
        {FILTERS.map(([key, label]) => {
          const n =
            key === "all" ? participants.length : key === "present" ? presentCount : participants.length - presentCount;
          return (
            <button
              key={key}
              type="button"
              onClick={() => setFilter(key)}
              aria-pressed={filter === key}
              className={`chip ${filter === key ? "is-active" : ""}`}
            >
              {label} ({n})
            </button>
          );
        })}
      </div>

      {participants.length === 0 ? (
        <p className="text-sm text-muted">No one has registered for this sub-event yet.</p>
      ) : visible.length === 0 ? (
        <p className="text-sm text-muted">No participants match.</p>
      ) : (
        <ol className="space-y-2" aria-label="Registered participants">
          {visible.map((p) => {
            const saving = p._id in busy;
            // while saving, show the new state right away; it reverts if the save fails
            const present = saving ? busy[p._id] : isPresent(p);
            const mark = p.sessions?.[session];
            const otherSessions = Object.keys(p.sessions || {})
              .map(Number)
              .filter((n) => n !== session)
              .sort((a, b) => a - b);
            return (
              <li
                key={p._id}
                className={`card flex gap-4 p-4 transition-colors ${
                  present ? "border-success/60 bg-success-soft" : ""
                }`}
              >
                <label className="flex shrink-0 cursor-pointer items-start pt-1">
                  <input
                    type="checkbox"
                    checked={present}
                    disabled={!canMark || saving || p.isSelf}
                    onChange={() => toggle(p)}
                    aria-label={`Mark ${p.name} present for session ${session}`}
                    className="h-6 w-6 cursor-pointer accent-[var(--success)] disabled:cursor-not-allowed"
                  />
                </label>

                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-base font-semibold text-fg">{p.name}</p>
                    {p.isSelf && <span className="badge badge-warn">You · can&apos;t mark yourself</span>}
                    {p.isGuest && <span className="badge badge-accent">Guest</span>}
                    {p.teamName && (
                      <span className="badge">
                        Team {p.teamName}
                        {p.isTeamLeader ? " · lead" : ""}
                      </span>
                    )}
                    {p.status === "paid" && <span className="badge">Paid</span>}
                  </div>

                  <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-3 lg:grid-cols-4">
                    <Detail label="Register no." value={p.registerNumber} />
                    <Detail label="Department" value={p.department} />
                    <Detail label="Year" value={yearText(p)} />
                    <Detail label="College" value={p.isGuest ? p.collegeName : null} />
                    <Detail label="Phone" value={p.phone} nowrap />
                    <Detail label="Email" value={p.email} wide />
                  </dl>

                  {otherSessions.length > 0 && (
                    <p className="mt-2 text-xs text-muted">
                      Also present in session{otherSessions.length > 1 ? "s" : ""} {otherSessions.join(", ")}
                    </p>
                  )}
                </div>

                <div className="shrink-0 text-right text-xs">
                  {saving ? (
                    <span className="text-muted">Saving…</span>
                  ) : present && mark ? (
                    <>
                      <span className="badge badge-success">Present</span>
                      <p className="mt-1 text-muted">
                        {fmtTime(mark.markedAt)}
                        {mark.markedBy && <> · {mark.markedBy}</>}
                      </p>
                    </>
                  ) : (
                    <span className="badge">Not marked</span>
                  )}
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}
