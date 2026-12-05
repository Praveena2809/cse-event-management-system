import { useEffect, useMemo, useState } from "react";
import { MagnifyingGlassIcon, ShieldCheckIcon, UsersIcon } from "@heroicons/react/24/outline";
import { api } from "../services/api";
import PageHeader from "../components/ui/PageHeader";
import Stat from "../components/ui/Stat";
import EmptyState from "../components/ui/EmptyState";
import { SkeletonList } from "../components/ui/Skeleton";
import { SortHeader } from "../components/ui/DataTableControls";
import CoordinatorProfileModal, { Chips, RoleBadge } from "../components/CoordinatorProfileModal";
import { sortRows } from "../utils/table";
import { fmtDate } from "../utils/format";
import { yearLabel } from "../utils/year";

// Read-only coordinator overview for head coordinators. Appointing and
// revoking stay with the HOD (the backend refuses it for everyone else).
export default function HeadCoordinatorCoordinators() {
  const [state, setState] = useState({ loading: true, coordinators: [] });
  const [q, setQ] = useState("");
  const [sort, setSort] = useState({ col: "name", dir: "asc" });
  const [profile, setProfile] = useState(null);

  useEffect(() => {
    let alive = true;
    api.get("/head-coordinators/coordinators").then(
      ({ data }) => alive && setState({ loading: false, coordinators: data.coordinators || [], stats: data.stats }),
      (err) => alive && setState({ loading: false, coordinators: [], error: err?.response?.data?.message || "Could not load coordinators" })
    );
    return () => {
      alive = false;
    };
  }, []);

  const rows = useMemo(() => {
    const term = q.trim().toLowerCase();
    const list = state.coordinators
      .filter((c) => !term || [c.name, c.registerNumber, c.application?.position].some((v) => String(v || "").toLowerCase().includes(term)))
      .map((c) => ({ ...c, position: c.application?.position || "", eventsKey: String(c.events.total).padStart(4, "0") }));
    return sortRows(list, sort);
  }, [state.coordinators, q, sort]);

  const onSort = (col) => setSort((s) => ({ col, dir: s.col === col && s.dir === "asc" ? "desc" : "asc" }));
  const st = state.stats || {};

  return (
    <div className="space-y-6">
      <PageHeader
        index="//"
        eyebrow="People"
        title="Coordinators"
        description="Every coordinator, their role, the events they manage and their coordinator application."
      />

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <Stat label="Coordinators" value={st.totalCoordinators || 0} icon={UsersIcon} loading={state.loading} />
        <Stat label="Head coordinators" value={st.totalHeadCoordinators || 0} tone="accent" icon={ShieldCheckIcon} loading={state.loading} />
        <Stat
          label="Events managed"
          value={state.coordinators.reduce((t, c) => t + c.events.total, 0)}
          loading={state.loading}
          className="col-span-2 sm:col-span-1"
        />
      </div>

      <section className="card">
        <div className="flex justify-end border-b border-line p-4">
          <label className="relative block w-full sm:w-72">
            <span className="sr-only">Search coordinators</span>
            <MagnifyingGlassIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-faint" aria-hidden="true" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name, reg. no, position" className="input w-full pl-9" />
          </label>
        </div>
        {state.error ? (
          <div className="p-5">
            <EmptyState compact title="Connection error" description={state.error} />
          </div>
        ) : state.loading ? (
          <div className="p-5">
            <SkeletonList rows={4} />
          </div>
        ) : !rows.length ? (
          <div className="p-5">
            <EmptyState compact title={q ? "No matches" : "No coordinators yet"} />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="table-x min-w-[900px]">
              <thead>
                <tr>
                  <SortHeader label="Coordinator" col="name" sort={sort} onSort={onSort} />
                  <SortHeader label="Position" col="position" sort={sort} onSort={onSort} />
                  <SortHeader label="Year" col="year" sort={sort} onSort={onSort} />
                  <th>Categories</th>
                  <SortHeader label="Events" col="eventsKey" sort={sort} onSort={onSort} className="text-right" />
                  <th className="text-right">Upcoming</th>
                  <SortHeader label="Role" col="role" sort={sort} onSort={onSort} />
                  <th className="text-right">Details</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((c) => (
                  <tr key={c._id}>
                    <td>
                      <p className="font-medium text-fg">{c.name}</p>
                      <p className="font-mono text-[12px] text-muted">{c.registerNumber || c.email}</p>
                    </td>
                    <td className="text-fg-2">{c.position || <span className="text-faint">—</span>}</td>
                    <td>{c.year ? yearLabel(c.year, { short: true }) : "—"}</td>
                    <td className="max-w-[220px]">
                      <Chips items={c.application?.eventCategories} max={2} />
                    </td>
                    <td className="text-right tabular-nums">{c.events.total}</td>
                    <td className="text-right tabular-nums">{c.events.upcoming}</td>
                    <td>
                      <RoleBadge role={c.role} />
                      {c.becameCoordinatorAt && <span className="mt-1 block font-mono text-[10.5px] text-muted">since {fmtDate(c.becameCoordinatorAt)}</span>}
                    </td>
                    <td className="text-right">
                      <button type="button" className="btn btn-ghost btn-sm" onClick={() => setProfile(c._id)}>
                        View
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {profile && (
        <CoordinatorProfileModal
          userId={profile}
          onClose={() => setProfile(null)}
          footer={
            <button type="button" className="btn btn-ghost" onClick={() => setProfile(null)}>
              Close
            </button>
          }
        />
      )}
    </div>
  );
}
