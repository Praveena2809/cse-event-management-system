import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  CheckBadgeIcon,
  DocumentPlusIcon,
  MegaphoneIcon,
  QrCodeIcon,
  UserGroupIcon,
} from "@heroicons/react/24/outline";
import { api } from "../services/api";
import { useAuth } from "../context/AuthContext";
import AnnouncementBanner from "../components/AnnouncementBanner";
import PageHeader from "../components/ui/PageHeader";
import Stat from "../components/ui/Stat";
import Panel from "../components/ui/Panel";
import EmptyState from "../components/ui/EmptyState";
import StatusBadge from "../components/ui/StatusBadge";
import { fmtDate } from "../utils/format";

const SEGMENTS = [
  ["approved", "Approved", "bg-success"],
  ["pending_review", "Pending", "bg-warn"],
  ["revision_requested", "Changes", "bg-accent"],
  ["rejected", "Rejected", "bg-danger"],
];

export default function CoordinatorOverview() {
  const { user } = useAuth();
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      try {
        const { data } = await api.get("/events/me/list");
        setEvents(data.events || []);
      } catch (err) {
        console.error(err);
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const stats = useMemo(() => {
    const count = (s) => events.filter((e) => e.status === s).length;
    return {
      total: events.length,
      pending: count("pending_review"),
      approved: count("approved"),
      rejected: count("rejected"),
      revision: count("revision_requested"),
    };
  }, [events]);

  const recent = useMemo(
    () => [...events].sort((a, b) => new Date(b.createdAt || b.date) - new Date(a.createdAt || a.date)).slice(0, 6),
    [events]
  );

  const isFaculty = user?.role === "faculty";

  return (
    <div className="space-y-8">
      <PageHeader
        index="01"
        eyebrow={isFaculty ? "Faculty console" : "Coordinator console"}
        title="Overview"
        description="Propose events, then run them end to end — sessions, attendance, marks and certificates. Proposals go to the HOD for approval."
        actions={
          <Link to="/dashboard/coordinator/create-event" className="btn btn-primary">
            Propose event <span className="btn-arrow">→</span>
          </Link>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <Stat label="Total" value={stats.total} loading={loading} />
        <Stat label="Pending" value={stats.pending} tone={stats.pending ? "warn" : "dim"} loading={loading} />
        <Stat label="Changes requested" value={stats.revision} tone={stats.revision ? "accent" : "dim"} loading={loading} />
        <Stat label="Approved" value={stats.approved} tone="success" loading={loading} />
        <Stat label="Rejected" value={stats.rejected} tone={stats.rejected ? "danger" : "dim"} loading={loading} />
      </div>

      {stats.total > 0 && (
        <Panel title="Proposal pipeline" bodyClassName="p-5">
          <div className="flex h-3 w-full overflow-hidden border border-line" role="img" aria-label="Proposal status distribution">
            {SEGMENTS.map(([k, , bg]) => {
              const n = events.filter((e) => e.status === k).length;
              return n ? <div key={k} className={`${bg} transition-all duration-700`} style={{ width: `${(n / stats.total) * 100}%` }} /> : null;
            })}
          </div>
          <ul className="mt-4 flex flex-wrap gap-x-6 gap-y-2">
            {SEGMENTS.map(([k, label, bg]) => (
              <li key={k} className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.14em] text-muted">
                <span className={`h-2 w-2 ${bg}`} /> {label} · {events.filter((e) => e.status === k).length}
              </li>
            ))}
          </ul>
        </Panel>
      )}

      <div className="grid gap-6 xl:grid-cols-[1.3fr_0.7fr]">
        <Panel
          title="Recent events"
          action={
            <Link to="/dashboard/coordinator/my-events" className="btn btn-quiet btn-sm">
              Manage all →
            </Link>
          }
          bodyClassName={recent.length ? "overflow-x-auto" : "p-5"}
        >
          {recent.length ? (
            <table className="table-x">
              <thead>
                <tr>
                  <th>Event</th>
                  <th>Date</th>
                  <th>Sessions</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {recent.map((e) => (
                  <tr key={e._id}>
                    <td className="max-w-[260px] truncate font-medium text-fg">{e.name}</td>
                    <td className="font-mono text-[12.5px] text-fg-2">{fmtDate(e.date)}</td>
                    <td className="font-mono text-[12.5px] text-fg-2">{e.subevents?.length ?? e.numberOfSubevents ?? "—"}</td>
                    <td>
                      <StatusBadge status={e.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <EmptyState
              compact
              title={loading ? "Loading" : "No events yet"}
              description="Start by proposing your first event."
              action={
                <Link to="/dashboard/coordinator/create-event" className="btn btn-primary btn-sm">
                  Propose event
                </Link>
              }
            />
          )}
        </Panel>

        <Panel title="Operations" bodyClassName="divide-y divide-line">
          {[
            ["/dashboard/coordinator/create-event", "Propose event", DocumentPlusIcon],
            ["/dashboard/coordinator/attendance", "Attendance", UserGroupIcon],
            ["/dashboard/coordinator/qr-attendance", "QR scanner", QrCodeIcon],
            ["/dashboard/coordinator/certificate-templates", "Certificate templates", CheckBadgeIcon],
            ["/dashboard/coordinator/announcements", "Announcements", MegaphoneIcon],
          ].map(([to, label, Icon]) => (
            <Link key={to} to={to} className="group flex items-center gap-4 px-5 py-4 transition-colors hover:bg-surface-2">
              <Icon className="h-5 w-5 text-muted transition-colors group-hover:text-accent-text" aria-hidden="true" />
              <span className="flex-1 text-sm text-fg">{label}</span>
              <span className="font-mono text-faint transition-transform group-hover:translate-x-1">→</span>
            </Link>
          ))}
        </Panel>
      </div>

      <AnnouncementBanner />
    </div>
  );
}
