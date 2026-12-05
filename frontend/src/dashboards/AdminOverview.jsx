import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { BuildingOffice2Icon, RectangleStackIcon, UsersIcon } from "@heroicons/react/24/outline";
import { api } from "../services/api";
import PageHeader from "../components/ui/PageHeader";
import Stat from "../components/ui/Stat";
import Panel from "../components/ui/Panel";
import { ROLE_LABELS } from "../utils/roles";

const ROLE_ORDER = ["participant", "coordinator", "head_coordinator", "faculty", "hod", "admin"];

export default function AdminOverview() {
  const [users, setUsers] = useState([]);
  const [venues, setVenues] = useState([]);
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.allSettled([api.get("/admin/users"), api.get("/venues"), api.get("/events/public")]).then(([u, v, e]) => {
      if (u.status === "fulfilled") setUsers(u.value.data?.users || []);
      if (v.status === "fulfilled") setVenues(v.value.data?.venues || []);
      if (e.status === "fulfilled") setEvents(e.value.data?.events || []);
      setLoading(false);
    });
  }, []);

  const byRole = useMemo(() => {
    const m = {};
    users.forEach((u) => (m[u.role] = (m[u.role] || 0) + 1));
    return m;
  }, [users]);
  const max = Math.max(1, ...Object.values(byRole));

  return (
    <div className="space-y-8">
      <PageHeader
        index="01"
        eyebrow="System console"
        title="Admin overview"
        description="Manage users and roles, venues and events across the platform."
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <Stat label="Users" value={users.length} icon={UsersIcon} loading={loading} />
        <Stat label="Venues" value={venues.length} icon={BuildingOffice2Icon} loading={loading} />
        <Stat label="Live events" value={events.length} icon={RectangleStackIcon} note="approved" loading={loading} />
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.2fr_0.8fr]">
        <Panel title="Users by role">
          <ul className="space-y-4">
            {ROLE_ORDER.map((r) => (
              <li key={r}>
                <div className="mb-1.5 flex justify-between font-mono text-[11px] uppercase tracking-[0.14em]">
                  <span className="text-muted">{ROLE_LABELS[r]}</span>
                  <span className="text-fg">{String(byRole[r] || 0).padStart(2, "0")}</span>
                </div>
                <div className="h-2 border border-line bg-surface-2">
                  <div className="h-full bg-accent transition-all duration-700" style={{ width: `${((byRole[r] || 0) / max) * 100}%` }} />
                </div>
              </li>
            ))}
          </ul>
        </Panel>

        <Panel title="Manage" bodyClassName="divide-y divide-line">
          {[
            ["/dashboard/admin/users", "Users & roles", UsersIcon],
            ["/dashboard/admin/venues", "Venues", BuildingOffice2Icon],
            ["/dashboard/admin/manage-events", "Events", RectangleStackIcon],
          ].map(([to, label, Icon]) => (
            <Link key={to} to={to} className="group flex items-center gap-4 px-5 py-4 transition-colors hover:bg-surface-2">
              <Icon className="h-5 w-5 text-muted transition-colors group-hover:text-accent-text" aria-hidden="true" />
              <span className="flex-1 text-sm text-fg">{label}</span>
              <span className="font-mono text-faint transition-transform group-hover:translate-x-1">→</span>
            </Link>
          ))}
        </Panel>
      </div>
    </div>
  );
}
