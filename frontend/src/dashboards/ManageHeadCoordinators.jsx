import { useCallback, useEffect, useMemo, useState } from "react";
import toast from "react-hot-toast";
import {
  ArrowPathIcon,
  MagnifyingGlassIcon,
  ShieldCheckIcon,
  UserGroupIcon,
  UsersIcon,
} from "@heroicons/react/24/outline";
import { api } from "../services/api";
import PageHeader from "../components/ui/PageHeader";
import Stat from "../components/ui/Stat";
import Modal from "../components/ui/Modal";
import StatusBadge from "../components/ui/StatusBadge";
import EmptyState from "../components/ui/EmptyState";
import { SkeletonList } from "../components/ui/Skeleton";
import { Pagination, SortHeader } from "../components/ui/DataTableControls";
import CoordinatorProfileModal, { Chips, RoleBadge } from "../components/CoordinatorProfileModal";
import { confirmDialog } from "../utils/confirm";
import { sortRows } from "../utils/table";
import { fmtDate, fmtDateTime } from "../utils/format";
import { yearLabel } from "../utils/year";

const TABS = [
  ["all", "All coordinators"],
  ["head", "Head coordinators"],
  ["regular", "Regular coordinators"],
  ["history", "Appointment history"],
];
const PAGE = 10;

const todayInput = () => {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

/** Appoint (term end + remarks) or revoke (remarks) one coordinator. */
function ActionModal({ action, coordinator, onClose, onDone }) {
  const [termEnd, setTermEnd] = useState("");
  const [remarks, setRemarks] = useState("");
  const [busy, setBusy] = useState(false);
  const appointing = action === "appoint";

  const submit = async () => {
    const ok = await confirmDialog(
      appointing
        ? `Appoint ${coordinator.name} as a Head Coordinator? They will be able to oversee and edit every department event, view all coordinators and send announcements. Existing head coordinators are not affected.`
        : `Revoke ${coordinator.name}'s Head Coordinator appointment? They go back to being a regular coordinator and keep their events and coordinator history.`,
      appointing
        ? { title: "Appoint head coordinator", confirmLabel: "Appoint", tone: "success" }
        : { title: "Revoke appointment", confirmLabel: "Revoke", tone: "danger" }
    );
    if (!ok) return;
    setBusy(true);
    try {
      if (appointing) {
        await api.post("/head-coordinators/appoint", {
          userId: coordinator._id,
          remarks: remarks.trim(),
          ...(termEnd ? { termEnd: new Date(`${termEnd}T23:59:59`).toISOString() } : {}),
        });
        toast.success(`${coordinator.name} is now a head coordinator`);
      } else {
        await api.patch(`/head-coordinators/${coordinator.appointment._id}/revoke`, { remarks: remarks.trim() });
        toast.success(`${coordinator.name} is a regular coordinator again`);
      }
      onDone();
      onClose();
    } catch (err) {
      toast.error(err?.response?.data?.message || "Something went wrong");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open
      onClose={busy ? () => {} : onClose}
      size="sm"
      title={appointing ? "appoint // head coordinator" : "revoke // head coordinator"}
      footer={
        <>
          <button type="button" className="btn btn-ghost" onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button type="button" className={`btn ${appointing ? "btn-success" : "btn-danger"}`} onClick={submit} disabled={busy}>
            {busy ? "Saving…" : appointing ? "Appoint as Head Coordinator" : "Revoke appointment"}
          </button>
        </>
      }
    >
      <div className="space-y-4">
        <div>
          <p className="font-pixel text-[20px] tracking-[0.08em]">{coordinator.name}</p>
          <p className="mt-1 text-sm text-muted">
            {[coordinator.registerNumber, coordinator.year && yearLabel(coordinator.year), coordinator.department].filter(Boolean).join(" · ")}
          </p>
        </div>
        {appointing ? (
          <div>
            <label htmlFor="hc-term" className="field-label">
              Term ends on <span className="normal-case text-faint">(optional)</span>
            </label>
            <input id="hc-term" type="date" min={todayInput()} value={termEnd} onChange={(e) => setTermEnd(e.target.value)} className="input mt-1 w-full" />
            <p className="mt-1.5 text-[12.5px] text-muted">Leave empty for an open-ended appointment. When a term ends they go back to coordinator automatically.</p>
          </div>
        ) : (
          <p className="text-sm text-muted">
            Appointed {fmtDateTime(coordinator.appointment?.appointedAt)}
            {coordinator.appointment?.appointedBy?.name ? ` by ${coordinator.appointment.appointedBy.name}` : ""}.
          </p>
        )}
        <div>
          <label htmlFor="hc-remarks" className="field-label">
            Remarks <span className="normal-case text-faint">(optional · included in the email)</span>
          </label>
          <textarea
            id="hc-remarks"
            rows={3}
            maxLength={1000}
            value={remarks}
            onChange={(e) => setRemarks(e.target.value)}
            className="input mt-1 w-full resize-y"
            placeholder={appointing ? "e.g. Led the symposium organising team" : "e.g. Term handed over to the next batch"}
          />
        </div>
      </div>
    </Modal>
  );
}

function HistoryTable({ refreshKey }) {
  const [state, setState] = useState({ loading: true, appointments: [] });

  useEffect(() => {
    let alive = true;
    api.get("/head-coordinators/history").then(
      ({ data }) => alive && setState({ loading: false, appointments: data.appointments || [] }),
      (err) => alive && setState({ loading: false, appointments: [], error: err?.response?.data?.message || "Could not load history" })
    );
    return () => {
      alive = false;
    };
  }, [refreshKey]);

  if (state.loading) return <div className="p-5"><SkeletonList rows={4} /></div>;
  if (state.error) return <div className="p-5"><EmptyState compact title="Connection error" description={state.error} /></div>;
  if (!state.appointments.length)
    return <div className="p-5"><EmptyState compact title="No appointments yet" description="Appointments and revocations will be listed here." /></div>;

  return (
    <div className="overflow-x-auto">
      <table className="table-x min-w-[900px]">
        <thead>
          <tr>
            <th>Coordinator</th>
            <th>Appointed</th>
            <th>Term</th>
            <th>Status</th>
            <th>Ended</th>
            <th>Remarks</th>
          </tr>
        </thead>
        <tbody>
          {state.appointments.map((a) => (
            <tr key={a._id}>
              <td>
                <p className="font-medium text-fg">{a.user?.name || "Deleted user"}</p>
                <p className="font-mono text-[12px] text-muted">{a.user?.registerNumber || ""}</p>
              </td>
              <td className="text-[13px]">
                <span className="font-mono tabular-nums">{fmtDate(a.appointedAt)}</span>
                <span className="block text-muted">by {a.appointedBy?.name || "HOD"}</span>
              </td>
              <td className="font-mono text-[13px] tabular-nums">
                {fmtDate(a.termStart || a.appointedAt)} → {a.termEnd ? fmtDate(a.termEnd) : "open"}
              </td>
              <td>
                <StatusBadge status={a.status} />
              </td>
              <td className="text-[13px]">
                {a.endedAt ? (
                  <>
                    <span className="font-mono tabular-nums">{fmtDate(a.endedAt)}</span>
                    <span className="block text-muted">{a.endedBy?.name ? `by ${a.endedBy.name}` : a.status === "completed" ? "term ended" : ""}</span>
                  </>
                ) : (
                  <span className="text-faint">—</span>
                )}
              </td>
              <td className="max-w-[260px] text-[13px] text-fg-2">
                {[a.remarks, a.endRemarks].filter(Boolean).join(" / ") || <span className="text-faint">—</span>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function ManageHeadCoordinators() {
  const [tab, setTab] = useState("all");
  const [state, setState] = useState({ loading: true, coordinators: [], stats: null });
  const [refreshKey, setRefreshKey] = useState(0);
  const [q, setQ] = useState("");
  const [sort, setSort] = useState({ col: "name", dir: "asc" });
  const [page, setPage] = useState(1);
  const [profile, setProfile] = useState(null); // { id, tab }
  const [action, setAction] = useState(null); // { type, coordinator }

  const load = useCallback(
    () =>
      api.get("/head-coordinators/eligible").then(
        ({ data }) => setState({ loading: false, coordinators: data.coordinators || [], stats: data.stats }),
        (err) => setState((s) => ({ ...s, loading: false, error: err?.response?.data?.message || "Could not load coordinators" }))
      ),
    []
  );

  useEffect(() => {
    load();
  }, [load, refreshKey]);

  const refresh = () => setRefreshKey((k) => k + 1);

  const rows = useMemo(() => {
    const term = q.trim().toLowerCase();
    let list = state.coordinators;
    if (tab === "head") list = list.filter((c) => c.isHeadCoordinator);
    if (tab === "regular") list = list.filter((c) => !c.isHeadCoordinator);
    if (term)
      list = list.filter((c) =>
        [c.name, c.registerNumber, c.department, ...(c.application?.skills || [])].some((v) => String(v || "").toLowerCase().includes(term))
      );
    return sortRows(
      list.map((c) => ({ ...c, since: c.becameCoordinatorAt || c.createdAt, eventsTotal: String(c.events.total).padStart(4, "0") })),
      sort
    );
  }, [state.coordinators, tab, q, sort]);

  const pages = Math.max(1, Math.ceil(rows.length / PAGE));
  const current = Math.min(page, pages);
  const visible = rows.slice((current - 1) * PAGE, current * PAGE);
  const onSort = (col) => setSort((s) => ({ col, dir: s.col === col && s.dir === "asc" ? "desc" : "asc" }));
  const st = state.stats || { totalCoordinators: 0, totalHeadCoordinators: 0, regularCoordinators: 0 };
  const loadingStats = state.loading && !state.stats;

  const openCoordinator = profile && state.coordinators.find((c) => c._id === profile.id);
  const profileFooter = openCoordinator && (
    <>
      <button type="button" className="btn btn-ghost" onClick={() => setProfile(null)}>
        Close
      </button>
      {openCoordinator.isHeadCoordinator ? (
        <button
          type="button"
          className="btn btn-danger"
          onClick={() => {
            setProfile(null);
            setAction({ type: "revoke", coordinator: openCoordinator });
          }}
        >
          Revoke Head Coordinator role
        </button>
      ) : (
        !openCoordinator.isPassedOut && (
          <button
            type="button"
            className="btn btn-success"
            onClick={() => {
              setProfile(null);
              setAction({ type: "appoint", coordinator: openCoordinator });
            }}
          >
            Appoint as Head Coordinator
          </button>
        )
      )}
    </>
  );

  return (
    <div className="space-y-6">
      <PageHeader
        index="//"
        eyebrow="Department"
        title="Manage head coordinators"
        description="Approved coordinators appear here automatically. Review their experience and contributions, then appoint as many head coordinators as you need — or revoke an appointment."
        actions={
          <button type="button" onClick={refresh} className="btn btn-ghost btn-sm" disabled={state.loading}>
            <ArrowPathIcon className={`h-4 w-4 ${state.loading ? "animate-spin" : ""}`} aria-hidden="true" />
            Refresh
          </button>
        }
      />

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Stat label="Total coordinators" value={st.totalCoordinators} icon={UsersIcon} loading={loadingStats} />
        <Stat label="Head coordinators" value={st.totalHeadCoordinators} tone="accent" icon={ShieldCheckIcon} loading={loadingStats} note="active" />
        <Stat label="Regular coordinators" value={st.regularCoordinators} icon={UserGroupIcon} loading={loadingStats} note="eligible" />
      </div>

      <section className="card">
        <div className="flex flex-col gap-3 border-b border-line p-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="tabs" role="tablist" aria-label="Filter coordinators">
            {TABS.map(([key, label]) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={tab === key}
                className="tab"
                onClick={() => {
                  setTab(key);
                  setPage(1);
                }}
              >
                {label}
                {key === "head" && st.totalHeadCoordinators > 0 && <span className="ml-1.5 tabular-nums opacity-70">{st.totalHeadCoordinators}</span>}
                {key === "regular" && st.regularCoordinators > 0 && <span className="ml-1.5 tabular-nums opacity-70">{st.regularCoordinators}</span>}
              </button>
            ))}
          </div>
          {tab !== "history" && (
            <label className="relative block w-full lg:w-72">
              <span className="sr-only">Search coordinators</span>
              <MagnifyingGlassIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-faint" aria-hidden="true" />
              <input
                value={q}
                onChange={(e) => {
                  setQ(e.target.value);
                  setPage(1);
                }}
                placeholder="Search name, reg. no, skill"
                className="input w-full pl-9"
              />
            </label>
          )}
        </div>

        {tab === "history" ? (
          <HistoryTable refreshKey={refreshKey} />
        ) : state.error ? (
          <div className="p-5">
            <EmptyState title="Connection error" description={state.error} compact />
          </div>
        ) : state.loading && !state.coordinators.length ? (
          <div className="p-5">
            <SkeletonList rows={4} />
          </div>
        ) : !rows.length ? (
          <div className="p-5">
            <EmptyState
              compact
              title={q ? "No matches" : tab === "head" ? "No head coordinators yet" : "No coordinators"}
              description={
                q
                  ? "Try a different search."
                  : tab === "head"
                    ? "Appoint coordinators from the All or Regular tab."
                    : "Coordinators appear here once you approve their coordinator applications."
              }
            />
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="table-x min-w-[920px]">
                <thead>
                  <tr>
                    <SortHeader label="Coordinator" col="name" sort={sort} onSort={onSort} />
                    <th>Experience</th>
                    <th>Skills</th>
                    <SortHeader label="Events" col="eventsTotal" sort={sort} onSort={onSort} className="text-right" />
                    <SortHeader label="Role / since" col="role" sort={sort} onSort={onSort} />
                    <th className="text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {visible.map((c) => (
                    <tr key={c._id}>
                      <td className="min-w-[170px]">
                        <p className="font-medium text-fg">{c.name}</p>
                        <p className="font-mono text-[12px] text-muted">{c.registerNumber || "—"}</p>
                        <p className="mt-0.5 text-[12px] text-muted">
                          {[c.year ? yearLabel(c.year, { short: true }) : null, c.department].filter(Boolean).join(" · ") || "—"}
                        </p>
                      </td>
                      <td className="min-w-[180px] max-w-[240px]">
                        <p className="line-clamp-3 text-[13px] text-fg-2" title={c.application?.previousExperience || ""}>
                          {c.application?.previousExperience || <span className="text-faint">—</span>}
                        </p>
                      </td>
                      <td className="max-w-[200px]">
                        <Chips items={c.application?.skills} max={2} />
                      </td>
                      <td className="text-right tabular-nums" title={`${c.events.approved} approved · ${c.events.upcoming} upcoming`}>
                        {c.events.total}
                      </td>
                      <td>
                        <RoleBadge role={c.role} />
                        <span className="mt-1 block font-mono text-[11px] tabular-nums text-muted">
                          {c.becameCoordinatorAt ? `since ${fmtDate(c.becameCoordinatorAt)}` : "since —"}
                        </span>
                        {c.isHeadCoordinator && c.appointment && (
                          <span className="block font-mono text-[11px] tabular-nums text-accent-text">
                            head since {fmtDate(c.appointment.appointedAt)}
                            {c.appointment.termEnd ? ` · until ${fmtDate(c.appointment.termEnd)}` : ""}
                          </span>
                        )}
                      </td>
                      <td className="w-[210px] min-w-[210px]">
                        <div className="flex flex-col items-stretch gap-1.5">
                          {c.isHeadCoordinator ? (
                            <button type="button" className="btn btn-danger btn-sm h-auto py-1.5 leading-snug" onClick={() => setAction({ type: "revoke", coordinator: c })}>
                              Revoke Head Coordinator role
                            </button>
                          ) : (
                            <button
                              type="button"
                              className="btn btn-success btn-sm h-auto py-1.5 leading-snug"
                              onClick={() => setAction({ type: "appoint", coordinator: c })}
                              disabled={c.isPassedOut}
                              title={c.isPassedOut ? "Passed-out students cannot be appointed" : undefined}
                            >
                              Appoint as Head Coordinator
                            </button>
                          )}
                          <div className="flex gap-1.5">
                            <button type="button" className="btn btn-ghost btn-sm flex-1" onClick={() => setProfile({ id: c._id, tab: "profile" })}>
                              Profile
                            </button>
                            {c.isHeadCoordinator ? (
                              <button type="button" className="btn btn-ghost btn-sm flex-1" onClick={() => setProfile({ id: c._id, tab: "appointments" })}>
                                Appointment
                              </button>
                            ) : (
                              <button type="button" className="btn btn-ghost btn-sm flex-1" onClick={() => setProfile({ id: c._id, tab: "application" })}>
                                Application
                              </button>
                            )}
                          </div>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination page={current} pages={pages} total={rows.length} onPage={setPage} label="coordinators" />
          </>
        )}
      </section>

      {profile && (
        <CoordinatorProfileModal userId={profile.id} initialTab={profile.tab} onClose={() => setProfile(null)} footer={profileFooter} />
      )}
      {action && (
        <ActionModal action={action.type} coordinator={action.coordinator} onClose={() => setAction(null)} onDone={refresh} />
      )}
    </div>
  );
}
