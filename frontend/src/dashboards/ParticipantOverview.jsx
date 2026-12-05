import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  CalendarDaysIcon,
  CheckCircleIcon,
  ClipboardDocumentListIcon,
  CreditCardIcon,
  TrophyIcon,
  UserCircleIcon,
} from "@heroicons/react/24/outline";
import { api } from "../services/api";
import { useAuth } from "../context/AuthContext";
import AnnouncementBanner from "../components/AnnouncementBanner";
import PageHeader from "../components/ui/PageHeader";
import Stat from "../components/ui/Stat";
import Panel from "../components/ui/Panel";
import RetroWindow from "../components/ui/RetroWindow";
import Countdown from "../components/ui/Countdown";
import EmptyState from "../components/ui/EmptyState";
import StatusBadge from "../components/ui/StatusBadge";
import { fmtDate, fmtTime } from "../utils/format";

export default function ParticipantOverview() {
  const { user } = useAuth();
  const [regs, setRegs] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      try {
        const { data } = await api.get("/registrations/me");
        setRegs(data.registrations || []);
      } catch (err) {
        console.error(err);
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const stats = useMemo(() => {
    const total = regs.length;
    const paid = regs.filter((r) => r.status === "paid").length;
    const attended = regs.filter((r) => r.status === "attended").length;
    return { total, paid, attended };
  }, [regs]);

  const upcoming = useMemo(
    () =>
      regs
        .filter((r) => r.subevent?.startAt && new Date(r.subevent.startAt) > new Date())
        .sort((a, b) => new Date(a.subevent.startAt) - new Date(b.subevent.startAt)),
    [regs]
  );
  const next = upcoming[0];
  const firstName = user?.name?.split(" ")[0] || "there";

  return (
    <div className="space-y-8">
      <PageHeader
        index="01"
        eyebrow="Student console"
        title={`Hello, ${firstName}`}
        description="Your registrations, attendance and certificates at a glance."
        actions={
          <Link to="/events" className="btn btn-primary">
            Browse events <span className="btn-arrow">→</span>
          </Link>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Registered" value={stats.total} icon={ClipboardDocumentListIcon} loading={loading} />
        <Stat label="Upcoming" value={upcoming.length} icon={CalendarDaysIcon} tone={upcoming.length ? "accent" : "dim"} loading={loading} />
        <Stat label="Paid" value={stats.paid} icon={CreditCardIcon} loading={loading} />
        <Stat label="Attended" value={stats.attended} icon={CheckCircleIcon} tone="success" loading={loading} />
      </div>

      <div className="grid gap-6 xl:grid-cols-[1.1fr_0.9fr]">
        <RetroWindow title="Next_session.exe" bodyClassName="p-6">
          {next ? (
            <div className="grid gap-6 md:grid-cols-[1fr_auto] md:items-end">
              <div className="min-w-0">
                <p className="eyebrow">Starts in</p>
                <p className="mt-2 truncate font-pixel text-2xl tracking-[0.08em]">{next.subevent.name}</p>
                <p className="meta mt-1">
                  {next.subevent.event?.name} · {fmtDate(next.subevent.startAt)} · {fmtTime(next.subevent.startAt)}
                </p>
                <div className="mt-5 max-w-md">
                  <Countdown to={next.subevent.startAt} />
                </div>
              </div>
              <Link to="/dashboard/participant/registrations" className="btn btn-ghost">
                Show my QR <span className="btn-arrow">→</span>
              </Link>
            </div>
          ) : (
            <EmptyState
              compact
              title={loading ? "Loading" : "No upcoming sessions"}
              description="Register for a session and your countdown and QR pass will appear here."
              action={
                <Link to="/events" className="btn btn-primary btn-sm">
                  Find a session
                </Link>
              }
            />
          )}
        </RetroWindow>

        <Panel title="Quick actions" bodyClassName="grid grid-cols-2 gap-px bg-line">
          {[
            ["/events", "Browse events", CalendarDaysIcon],
            ["/dashboard/participant/registrations", "Registrations", ClipboardDocumentListIcon],
            ["/leaderboard", "Leaderboard", TrophyIcon],
            ["/dashboard/participant/profile", "Profile", UserCircleIcon],
          ].map(([to, label, Icon]) => (
            <Link key={to} to={to} className="group flex flex-col gap-6 bg-surface p-5 transition-colors hover:bg-surface-2">
              <Icon className="h-5 w-5 text-muted transition-colors group-hover:text-accent-text" aria-hidden="true" />
              <span className="flex items-center justify-between text-sm text-fg">
                {label} <span className="font-mono text-faint transition-transform group-hover:translate-x-1">→</span>
              </span>
            </Link>
          ))}
        </Panel>
      </div>

      {regs.length > 0 && (
        <Panel
          title="Recent registrations"
          action={
            <Link to="/dashboard/participant/registrations" className="btn btn-quiet btn-sm">
              View all →
            </Link>
          }
          bodyClassName="overflow-x-auto"
        >
          <table className="table-x">
            <thead>
              <tr>
                <th>Session</th>
                <th>Event</th>
                <th>Date</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {regs.slice(0, 5).map((r) => (
                <tr key={r._id}>
                  <td className="font-medium text-fg">{r.subevent?.name || "—"}</td>
                  <td className="text-muted">{r.subevent?.event?.name || "—"}</td>
                  <td className="font-mono text-[12.5px] text-fg-2">{fmtDate(r.subevent?.startAt)}</td>
                  <td>
                    <StatusBadge status={r.status} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Panel>
      )}

      <AnnouncementBanner />
    </div>
  );
}
