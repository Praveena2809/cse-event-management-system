import { useEffect, useState } from "react";
import { api } from "../services/api";
import Modal from "./ui/Modal";
import StatusBadge from "./ui/StatusBadge";
import { Skeleton } from "./ui/Skeleton";
import { fmtDate, fmtDateTime } from "../utils/format";
import { yearLabel } from "../utils/year";

export function Chips({ items, max }) {
  if (!items?.length) return <span className="text-faint">—</span>;
  const shown = max ? items.slice(0, max) : items;
  return (
    <div className="flex flex-wrap gap-1.5">
      {shown.map((x) => (
        <span key={x} className="badge">
          {x}
        </span>
      ))}
      {max && items.length > max && <span className="badge text-faint">+{items.length - max}</span>}
    </div>
  );
}

export function RoleBadge({ role }) {
  return role === "head_coordinator" ? (
    <span className="badge badge-solid">Head coordinator</span>
  ) : (
    <span className="badge">Coordinator</span>
  );
}

function Block({ label, children }) {
  return (
    <div>
      <p className="eyebrow mb-2">{label}</p>
      <div className="whitespace-pre-line text-[15px] leading-relaxed text-fg">{children || <span className="text-faint">—</span>}</div>
    </div>
  );
}

const TABS = [
  ["profile", "Profile"],
  ["application", "Application"],
  ["events", "Events"],
  ["appointments", "Appointments"],
];

const termLabel = (a) => `${fmtDate(a.termStart || a.appointedAt)} → ${a.termEnd ? fmtDate(a.termEnd) : "open-ended"}`;

/**
 * A coordinator's full record for the HOD and head coordinators: profile,
 * approved coordinator application, events organised and head coordinator
 * appointment history. `footer` adds actions (e.g. appoint / revoke).
 */
export default function CoordinatorProfileModal({ userId, initialTab = "profile", onClose, footer }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [tab, setTab] = useState(initialTab);

  useEffect(() => {
    if (!userId) return undefined;
    let alive = true;
    api.get(`/head-coordinators/coordinators/${userId}`).then(
      ({ data: res }) => alive && setData(res),
      (err) => alive && setError(err?.response?.data?.message || "Could not load the coordinator")
    );
    return () => {
      alive = false;
    };
  }, [userId]);

  const u = data?.user;
  const app = data?.application;

  return (
    <Modal open={!!userId} onClose={onClose} title={u ? `coordinator // ${u.name}` : "coordinator"} size="lg" footer={footer}>
      {error ? (
        <p className="text-sm text-danger">{error}</p>
      ) : !data ? (
        <div className="space-y-4">
          <Skeleton className="h-6 w-1/2" />
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-32 w-full" />
        </div>
      ) : (
        <div className="space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="font-pixel text-[22px] tracking-[0.08em]">{u.name}</p>
              <p className="mt-1 text-sm text-muted">
                {app?.position || "Coordinator"}
                {app?.reviewedAt ? ` · coordinator since ${fmtDate(app.reviewedAt)}` : ""}
              </p>
            </div>
            <RoleBadge role={u.role} />
          </div>

          <div className="tabs" role="tablist" aria-label="Coordinator record">
            {TABS.map(([key, label]) => (
              <button key={key} type="button" role="tab" aria-selected={tab === key} className="tab" onClick={() => setTab(key)}>
                {label}
                {key === "events" && <span className="ml-1.5 tabular-nums opacity-70">{data.events.length}</span>}
                {key === "appointments" && data.appointments.length > 0 && (
                  <span className="ml-1.5 tabular-nums opacity-70">{data.appointments.length}</span>
                )}
              </button>
            ))}
          </div>

          {tab === "profile" && (
            <dl className="grid gap-px border border-line bg-line sm:grid-cols-3">
              {[
                ["Register number", u.registerNumber],
                ["Department", u.department],
                ["Year", u.year ? yearLabel(u.year) : null],
                ["Section", u.section],
                ["Email", u.email],
                ["Phone", u.phone],
                ["Events organised", data.events.filter((e) => !e.deletedAt).length],
                ["Sub-events created", data.subevents.length],
                ["Registrations (their events)", data.registrations],
              ].map(([k, v]) => (
                <div key={k} className="bg-surface px-4 py-3">
                  <dt className="eyebrow">{k}</dt>
                  <dd className="mt-1 break-words text-sm text-fg">{v ?? <span className="text-faint">—</span>}</dd>
                </div>
              ))}
            </dl>
          )}

          {tab === "application" &&
            (app ? (
              <div className="space-y-5">
                <p className="text-sm text-muted">
                  Approved{app.reviewedBy?.name ? ` by ${app.reviewedBy.name}` : ""} · {fmtDateTime(app.reviewedAt)}
                  {app.cgpa != null ? ` · CGPA ${app.cgpa}` : ""}
                </p>
                <div className="grid gap-5 sm:grid-cols-2">
                  <Block label="Event categories">
                    <Chips items={app.eventCategories} />
                  </Block>
                  <Block label="Skills">
                    <Chips items={app.skills} />
                  </Block>
                </div>
                <Block label="Previous event organising experience">{app.previousExperience}</Block>
                <Block label="Motivation">{app.motivation}</Block>
                {app.additionalInfo && <Block label="Additional information">{app.additionalInfo}</Block>}
              </div>
            ) : (
              <p className="text-sm text-muted">
                No approved coordinator application on record (the account was set up as a coordinator directly).
              </p>
            ))}

          {tab === "events" &&
            (data.events.length ? (
              <div className="overflow-x-auto border border-line">
                <table className="table-x min-w-[520px]">
                  <thead>
                    <tr>
                      <th>Event</th>
                      <th>Date</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.events.map((e) => (
                      <tr key={e._id}>
                        <td className="font-medium text-fg">{e.name}</td>
                        <td className="font-mono text-[13px] tabular-nums">{fmtDate(e.date)}</td>
                        <td>{e.deletedAt ? <span className="badge badge-danger">Deleted</span> : <StatusBadge status={e.status} />}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="text-sm text-muted">No events organised yet.</p>
            ))}

          {tab === "appointments" &&
            (data.appointments.length ? (
              <ol className="space-y-3">
                {data.appointments.map((a) => (
                  <li key={a._id} className="border border-line p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-sm font-medium text-fg">{termLabel(a)}</p>
                      <StatusBadge status={a.status} />
                    </div>
                    <p className="mt-1 text-[13px] text-muted">
                      Appointed by {a.appointedBy?.name || "HOD"} · {fmtDateTime(a.appointedAt)}
                    </p>
                    {a.remarks && <p className="mt-2 text-sm text-fg-2">“{a.remarks}”</p>}
                    {a.status !== "active" && (
                      <p className="mt-2 text-[13px] text-muted">
                        {a.status === "revoked" ? "Revoked" : "Completed"}
                        {a.endedBy?.name ? ` by ${a.endedBy.name}` : ""} · {fmtDateTime(a.endedAt)}
                        {a.endRemarks ? ` — ${a.endRemarks}` : ""}
                      </p>
                    )}
                  </li>
                ))}
              </ol>
            ) : (
              <p className="text-sm text-muted">Never appointed as a head coordinator.</p>
            ))}
        </div>
      )}
    </Modal>
  );
}
