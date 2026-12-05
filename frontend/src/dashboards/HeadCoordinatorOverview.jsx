import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  CalendarDaysIcon,
  CheckCircleIcon,
  ClipboardDocumentListIcon,
  MegaphoneIcon,
  RectangleStackIcon,
  UserGroupIcon,
  UsersIcon,
} from "@heroicons/react/24/outline";
import { api } from "../services/api";
import { useAuth } from "../context/AuthContext";
import AnnouncementBanner from "../components/AnnouncementBanner";
import PageHeader from "../components/ui/PageHeader";
import Stat from "../components/ui/Stat";
import Panel from "../components/ui/Panel";
import EmptyState from "../components/ui/EmptyState";
import { fmtDate } from "../utils/format";

export default function HeadCoordinatorOverview() {
  const { user } = useAuth();
  const [state, setState] = useState({ loading: true });

  useEffect(() => {
    let alive = true;
    api.get("/head-coordinators/dashboard").then(
      ({ data }) => alive && setState({ loading: false, ...data }),
      (err) => alive && setState({ loading: false, error: err?.response?.data?.message || "Could not load the overview" })
    );
    return () => {
      alive = false;
    };
  }, []);

  const s = state.stats || {};
  const loading = state.loading;

  return (
    <div className="space-y-8">
      <PageHeader
        index="01"
        eyebrow="Head coordinator"
        title={`Hello, ${user?.name?.split(" ")[0] || "there"}`}
        description="Department-wide view of every event, its registrations and attendance, and the coordinators who run them."
        actions={
          <Link to="/dashboard/head-coordinator/events" className="btn btn-primary btn-sm">
            View all events
          </Link>
        }
      />

      {state.error && <EmptyState compact title="Connection error" description={state.error} />}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Stat label="Total events" value={s.totalEvents || 0} icon={RectangleStackIcon} loading={loading} note={s.pendingEvents ? `${s.pendingEvents} pending` : ""} />
        <Stat label="Upcoming" value={s.upcomingEvents || 0} tone="accent" icon={CalendarDaysIcon} loading={loading} />
        <Stat label="Completed" value={s.completedEvents || 0} tone="success" icon={CheckCircleIcon} loading={loading} />
        <Stat label="Registrations" value={s.totalRegistrations || 0} icon={ClipboardDocumentListIcon} loading={loading} note={s.attended ? `${s.attended} attended` : ""} />
        <Stat
          label="Coordinators"
          value={s.totalCoordinators || 0}
          icon={UsersIcon}
          loading={loading}
          note={s.headCoordinators ? `${s.headCoordinators} head` : ""}
          className="col-span-2 lg:col-span-1"
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <Panel eyebrow="Next up" title="Upcoming events" bodyClassName="overflow-x-auto" className="min-w-0">
          {state.upcoming?.length ? (
            <table className="table-x">
              <thead>
                <tr>
                  <th>Event</th>
                  <th>Organiser</th>
                  <th>Date</th>
                </tr>
              </thead>
              <tbody>
                {state.upcoming.map((e) => (
                  <tr key={e._id}>
                    <td className="max-w-[260px] truncate font-medium text-fg">{e.name}</td>
                    <td className="text-fg-2">{e.createdBy?.name || "—"}</td>
                    <td className="font-mono text-[12.5px] tabular-nums text-fg-2">{fmtDate(e.date)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <div className="p-5">
              <EmptyState compact title={loading ? "Loading" : "No upcoming events"} description="Approved events dated today or later appear here." />
            </div>
          )}
        </Panel>

        <Panel title="Oversight" bodyClassName="divide-y divide-line" className="min-w-0">
          {[
            ["/dashboard/head-coordinator/events", "All events, registrations & attendance", RectangleStackIcon],
            ["/dashboard/head-coordinator/manage", "Event operations (attendance, winners, sub-events)", ClipboardDocumentListIcon],
            ["/dashboard/head-coordinator/coordinators", "Coordinators", UserGroupIcon],
            ["/dashboard/head-coordinator/announcements", "Send an announcement", MegaphoneIcon],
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
