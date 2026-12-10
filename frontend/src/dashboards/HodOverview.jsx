import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  CalendarDaysIcon,
  ChartBarIcon,
  ClipboardDocumentCheckIcon,
  IdentificationIcon,
  RectangleStackIcon,
} from "@heroicons/react/24/outline";
import { api } from "../services/api";
import AnnouncementBanner from "../components/AnnouncementBanner";
import PageHeader from "../components/ui/PageHeader";
import Stat from "../components/ui/Stat";
import Panel from "../components/ui/Panel";
import EmptyState from "../components/ui/EmptyState";
import StatusBadge from "../components/ui/StatusBadge";
import { fmtDate, fmtEventDays, fmtTime } from "../utils/format";

export default function HodOverview() {
  const [proposals, setProposals] = useState([]);
  const [applications, setApplications] = useState([]);
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.allSettled([
      api.get("/events/hod/pending"),
      api.get("/coordinator-applications"),
      api.get("/events/public"),
    ]).then(([p, a, e]) => {
      if (p.status === "fulfilled") setProposals(p.value.data?.proposals || []);
      if (a.status === "fulfilled") setApplications(a.value.data?.applications || []);
      if (e.status === "fulfilled") setEvents(e.value.data?.events || []);
      setLoading(false);
    });
  }, []);

  const pendingApps = applications.filter((a) => a.status === "pending");
  const sessions = useMemo(() => events.flatMap((e) => (e.subevents || []).map((s) => ({ ...s, _parent: e }))), [events]);
  const upcoming = useMemo(
    () =>
      sessions
        .filter((s) => new Date(s.startAt) > new Date())
        .sort((a, b) => new Date(a.startAt) - new Date(b.startAt)),
    [sessions]
  );

  return (
    <div className="space-y-8">
      <PageHeader
        index="01"
        eyebrow="Department console"
        title="HOD overview"
        description="Approve or return event proposals, review coordinator applications and follow department activity."
        actions={
          <Link to="/dashboard/hod/pending-approvals" className="btn btn-primary">
            Review proposals <span className="btn-arrow">→</span>
          </Link>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Awaiting review" value={proposals.length} icon={ClipboardDocumentCheckIcon} tone={proposals.length ? "warn" : "dim"} loading={loading} />
        <Stat label="Applications" value={pendingApps.length} note="pending" icon={IdentificationIcon} tone={pendingApps.length ? "accent" : "dim"} loading={loading} />
        <Stat label="Approved events" value={events.length} icon={RectangleStackIcon} loading={loading} />
        <Stat label="Upcoming sessions" value={upcoming.length} icon={CalendarDaysIcon} tone="success" loading={loading} />
      </div>

      <div className="grid gap-6 xl:grid-cols-2">
        <Panel
          title="Proposal queue"
          action={
            <Link to="/dashboard/hod/pending-approvals" className="btn btn-quiet btn-sm">
              Open queue →
            </Link>
          }
          bodyClassName={proposals.length ? "divide-y divide-line" : "p-5"}
        >
          {proposals.length ? (
            proposals.slice(0, 5).map(({ event: e, subevents = [] }) => (
              <Link key={e._id} to="/dashboard/hod/pending-approvals" className="group flex items-center gap-4 px-5 py-4 transition-colors hover:bg-surface-2">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium text-fg">{e.name}</p>
                  <p className="meta">
                    {e.createdBy?.name || "—"} · {fmtEventDays(e)} · {subevents.length} session{subevents.length === 1 ? "" : "s"}
                  </p>
                </div>
                <StatusBadge status={e.status} />
              </Link>
            ))
          ) : (
            <EmptyState compact title={loading ? "Loading" : "Queue clear"} description="No proposals are waiting for review." />
          )}
        </Panel>

        <Panel
          title="Coordinator applications"
          action={
            <Link to="/dashboard/hod/coordinator-applications" className="btn btn-quiet btn-sm">
              Review →
            </Link>
          }
          bodyClassName={applications.length ? "divide-y divide-line" : "p-5"}
        >
          {applications.length ? (
            applications.slice(0, 5).map((a) => (
              <div key={a._id} className="flex items-center gap-4 px-5 py-4">
                <span className="grid h-9 w-9 shrink-0 place-items-center border border-line-strong font-pixel text-xs">
                  {(a.name || a.applicant?.name || "?").slice(0, 2).toUpperCase()}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium text-fg">{a.name || a.applicant?.name}</p>
                  <p className="meta truncate">
                    {a.department || "—"}
                    {a.cgpa ? ` · CGPA ${a.cgpa}` : ""}
                  </p>
                </div>
                <StatusBadge status={a.status} />
              </div>
            ))
          ) : (
            <EmptyState compact title={loading ? "Loading" : "No applications"} />
          )}
        </Panel>
      </div>

      <Panel
        title="Upcoming sessions"
        action={
          <Link to="/dashboard/hod/analytics" className="btn btn-quiet btn-sm">
            <ChartBarIcon className="h-4 w-4" /> Analytics
          </Link>
        }
        bodyClassName={upcoming.length ? "overflow-x-auto" : "p-5"}
      >
        {upcoming.length ? (
          <table className="table-x">
            <thead>
              <tr>
                <th>Session</th>
                <th>Event</th>
                <th>When</th>
                <th>Venue</th>
                <th>Type</th>
              </tr>
            </thead>
            <tbody>
              {upcoming.slice(0, 8).map((s) => (
                <tr key={s._id}>
                  <td className="font-medium text-fg">{s.name}</td>
                  <td className="text-muted">{s._parent?.name}</td>
                  <td className="whitespace-nowrap font-mono text-[12.5px] text-fg-2">
                    {fmtDate(s.startAt)} · {fmtTime(s.startAt)}
                  </td>
                  <td className="text-fg-2">{s.venue?.name || "TBA"}</td>
                  <td>
                    <span className="badge badge-accent">{s.type}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <EmptyState compact title={loading ? "Loading" : "Nothing scheduled"} />
        )}
      </Panel>

      <AnnouncementBanner />
    </div>
  );
}
