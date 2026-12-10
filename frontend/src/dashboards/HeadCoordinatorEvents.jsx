import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import toast from "react-hot-toast";
import { ArrowPathIcon, MagnifyingGlassIcon } from "@heroicons/react/24/outline";
import { api } from "../services/api";
import { assetUrl } from "../utils/media";
import { useAuth } from "../context/AuthContext";
import PageHeader from "../components/ui/PageHeader";
import Modal from "../components/ui/Modal";
import StatusBadge from "../components/ui/StatusBadge";
import EmptyState from "../components/ui/EmptyState";
import { SkeletonList } from "../components/ui/Skeleton";
import { Pagination, SortHeader } from "../components/ui/DataTableControls";
import { confirmDialog } from "../utils/confirm";
import { sortRows } from "../utils/table";
import { fmtDate, fmtDateTime, fmtEventDays } from "../utils/format";

const PHASES = [
  ["all", "All"],
  ["upcoming", "Upcoming"],
  ["completed", "Completed"],
  ["pending", "Awaiting HOD"],
  ["other", "Rejected / cancelled"],
];
const PAGE = 10;
const EDITABLE = ["pending_review", "revision_requested", "rejected", "approved", "cancel_requested"];

const phaseMatch = (e, phase) =>
  phase === "all" ||
  (phase === "pending" ? ["pending_review", "revision_requested"].includes(e.status) : phase === "other" ? ["rejected", "cancelled", "cancel_requested"].includes(e.status) : e.phase === phase);

/** Registrations (and attendance) of one sub-event. */
function Registrations({ subeventId }) {
  const [state, setState] = useState({ loading: true, rows: [] });
  useEffect(() => {
    let alive = true;
    api.get(`/registrations/subevent/${subeventId}`).then(
      ({ data }) => alive && setState({ loading: false, rows: data.registrations || [] }),
      (err) => alive && setState({ loading: false, rows: [], error: err?.response?.data?.message || "Could not load registrations" })
    );
    return () => {
      alive = false;
    };
  }, [subeventId]);

  if (state.loading) return <SkeletonList rows={2} />;
  if (state.error) return <p className="text-sm text-danger">{state.error}</p>;
  if (!state.rows.length) return <p className="text-sm text-muted">No registrations yet.</p>;
  return (
    <div className="max-h-72 overflow-auto border border-line">
      <table className="table-x min-w-[560px]">
        <thead>
          <tr>
            <th>Participant</th>
            <th>Reg. no</th>
            <th>Status</th>
            <th>Checked in</th>
          </tr>
        </thead>
        <tbody>
          {state.rows.map((r) => (
            <tr key={r._id}>
              <td>
                <p className="text-fg">{r.participant?.name || r.guest?.name || "—"}</p>
                <p className="text-[12px] text-muted">{r.participant?.email || r.guest?.email || ""}</p>
              </td>
              <td className="font-mono text-[12.5px]">{r.participant?.registerNumber || (r.isGuest ? "guest" : "—")}</td>
              <td>
                <StatusBadge status={r.status} />
              </td>
              <td className="font-mono text-[12.5px] tabular-nums">{r.attendedAt ? fmtDateTime(r.attendedAt) : "—"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const ACTION_LABELS = {
  edited: "Edited",
  rescheduled: "Rescheduled",
  coordinators: "Team changed",
  deleted: "Deleted",
  restored: "Restored",
};

/** Co-coordinators: head coordinators and the HOD add or remove them. */
function TeamTab({ event, onSaved }) {
  const [all, setAll] = useState(null);
  const [team, setTeam] = useState(() => (event.coCoordinators || []).map((c) => String(c._id)));
  const [pick, setPick] = useState("");
  const [busy, setBusy] = useState(false);
  const creatorId = String(event.createdBy?._id || "");

  useEffect(() => {
    let alive = true;
    api.get("/head-coordinators/coordinators").then(
      ({ data }) => alive && setAll(data.coordinators || []),
      () => alive && setAll([])
    );
    return () => {
      alive = false;
    };
  }, []);

  const byId = new Map((all || []).map((c) => [String(c._id), c]));
  (event.coCoordinators || []).forEach((c) => byId.has(String(c._id)) || byId.set(String(c._id), c));
  const options = (all || []).filter((c) => String(c._id) !== creatorId && !team.includes(String(c._id)));
  const initial = (event.coCoordinators || []).map((c) => String(c._id)).sort().join();
  const dirty = [...team].sort().join() !== initial;

  const save = async () => {
    setBusy(true);
    try {
      const { data } = await api.put(`/events/${event._id}/coordinators`, { coordinatorIds: team });
      toast.success("Event team updated. New members were emailed.");
      onSaved(data.coCoordinators || []);
    } catch (err) {
      toast.error(err?.response?.data?.message || "Could not update the team");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted">
        Co-coordinators manage this event exactly like its creator: sub-events, registrations, attendance, winners, certificates and
        announcements. Use it when the organiser needs help or hands over.
      </p>
      <ul className="divide-y divide-line border border-line">
        <li className="flex items-center justify-between gap-3 px-4 py-3">
          <span>
            <span className="text-fg">{event.createdBy?.name || "—"}</span>
            <span className="ml-2 font-mono text-[11px] text-muted">{event.createdBy?.email}</span>
          </span>
          <span className="badge">Creator</span>
        </li>
        {team.map((id) => {
          const c = byId.get(id);
          return (
            <li key={id} className="flex items-center justify-between gap-3 px-4 py-3">
              <span>
                <span className="text-fg">{c?.name || "Coordinator"}</span>
                <span className="ml-2 font-mono text-[11px] text-muted">{c?.registerNumber || c?.email || ""}</span>
              </span>
              <button type="button" className="btn btn-ghost btn-sm text-danger" onClick={() => setTeam((t) => t.filter((x) => x !== id))}>
                Remove
              </button>
            </li>
          );
        })}
      </ul>
      <div className="flex flex-wrap items-end gap-2">
        <div className="min-w-[220px] flex-1">
          <label htmlFor="team-pick" className="field-label">
            Add a co-coordinator
          </label>
          <select id="team-pick" value={pick} onChange={(e) => setPick(e.target.value)} className="input mt-1 w-full" disabled={!all}>
            <option value="">{all ? "Choose a coordinator" : "Loading…"}</option>
            {options.map((c) => (
              <option key={c._id} value={c._id}>
                {c.name}
                {c.registerNumber ? ` · ${c.registerNumber}` : ""}
                {c.role === "head_coordinator" ? " · head coordinator" : ""}
              </option>
            ))}
          </select>
        </div>
        <button
          type="button"
          className="btn btn-ghost"
          disabled={!pick || team.length >= 10}
          onClick={() => {
            setTeam((t) => [...t, pick]);
            setPick("");
          }}
        >
          Add
        </button>
        <button type="button" className="btn btn-primary" disabled={!dirty || busy} onClick={save}>
          {busy ? "Saving…" : "Save team"}
        </button>
      </div>
    </div>
  );
}

function ChangeLogTab({ log }) {
  if (!log?.length) return <p className="text-sm text-muted">No changes recorded yet.</p>;
  return (
    <ol className="space-y-3">
      {log.map((entry, i) => (
        <li key={i} className="border border-line p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm text-fg">
              <span className="font-semibold">{ACTION_LABELS[entry.action] || entry.action}</span> by {entry.byName || "—"}
              {entry.byRole && <span className="text-muted"> ({entry.byRole.replace(/_/g, " ")})</span>}
            </p>
            <span className="font-mono text-[11.5px] tabular-nums text-muted">{fmtDateTime(entry.at)}</span>
          </div>
          {(entry.afterApproval || entry.notified > 0) && (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {entry.afterApproval && <span className="badge badge-warn">After approval</span>}
              {entry.notified > 0 && <span className="badge badge-accent">{entry.notified} registrant(s) notified</span>}
            </div>
          )}
          {entry.changes?.length > 0 && (
            <ul className="mt-3 space-y-1 text-[13.5px]">
              {entry.changes.map((c, j) => (
                <li key={j} className="text-fg-2">
                  {c.scope && c.scope !== "event" && <span className="text-muted">{c.scope}: </span>}
                  <span className="text-fg">{c.field}</span>
                  {c.from || c.to ? (
                    <>
                      {" "}
                      {c.from && <span className="line-through decoration-danger/60">{c.from}</span>}
                      {c.from && c.to && " → "}
                      {c.to && <span>{c.to}</span>}
                    </>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </li>
      ))}
    </ol>
  );
}

function ReportTab({ report }) {
  if (!report?.submittedAt) return <p className="text-sm text-muted">The event team has not filed a post-event report yet.</p>;
  return (
    <div className="space-y-4">
      <p className="meta">Filed {fmtDate(report.submittedAt)}</p>
      {[
        ["summary", "Summary"],
        ["highlights", "Highlights"],
        ["outcomes", "Outcomes"],
        ["challenges", "Challenges"],
      ]
        .filter(([k]) => report[k])
        .map(([k, label]) => (
          <div key={k}>
            <p className="eyebrow mb-1">{label}</p>
            <p className="whitespace-pre-line text-sm text-fg-2">{report[k]}</p>
          </div>
        ))}
      {report.photos?.length > 0 && (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {report.photos.map((ph) => (
            <a key={ph.url} href={assetUrl(ph.url)} target="_blank" rel="noreferrer">
              <img src={assetUrl(ph.url)} alt="" className="aspect-square w-full border border-line object-cover" />
            </a>
          ))}
        </div>
      )}
    </div>
  );
}

// `event` comes from the page's list, so it refreshes (team, change log) after a save
function EventModal({ event, onClose, onChanged }) {
  const [openSub, setOpenSub] = useState(null);
  const [tab, setTab] = useState("overview");
  const tabs = [
    ["overview", "Overview"],
    ...(event.deletedAt ? [] : [["team", `Team ${1 + (event.coCoordinators?.length || 0)}`]]),
    ["log", `Change log${event.changeLog?.length ? ` ${event.changeLog.length}` : ""}`],
    ["report", event.report?.submittedAt ? "Report ✓" : "Report"],
  ];
  return (
    <Modal open onClose={onClose} size="lg" title={`event // ${event.name}`}>
      <div className="space-y-5">
        <div className="tabs" role="tablist" aria-label="Event details">
          {tabs.map(([key, label]) => (
            <button key={key} type="button" role="tab" aria-selected={tab === key} className="tab" onClick={() => setTab(key)}>
              {label}
            </button>
          ))}
        </div>
        {tab === "team" && (
          <TeamTab key={(event.coCoordinators || []).map((c) => c._id).join()} event={event} onSaved={onChanged} />
        )}
        {tab === "log" && <ChangeLogTab log={event.changeLog} />}
        {tab === "report" && <ReportTab report={event.report} />}
        {tab === "overview" && (
          <div className="space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="font-pixel text-[22px] tracking-[0.08em]">{event.name}</p>
            <p className="mt-1 text-sm text-muted">
              {fmtEventDays(event)} · organised by {event.createdBy?.name || "—"}
            </p>
          </div>
          {event.deletedAt ? <span className="badge badge-danger">Deleted</span> : <StatusBadge status={event.phase} />}
        </div>
        {event.description && <p className="whitespace-pre-line text-[15px] text-fg-2">{event.description}</p>}
        <dl className="grid grid-cols-2 gap-px border border-line bg-line sm:grid-cols-4">
          {[
            ["Status", event.status.replace(/_/g, " ")],
            ["Sub-events", event.subevents.length],
            ["Registrations", event.registrations],
            ["Attended", event.attended],
          ].map(([k, v]) => (
            <div key={k} className="bg-surface px-4 py-3">
              <dt className="eyebrow">{k}</dt>
              <dd className="mt-1 text-sm capitalize text-fg">{v}</dd>
            </div>
          ))}
        </dl>
        {event.deletedAt && (
          <p className="text-sm text-danger">
            Deleted {fmtDateTime(event.deletedAt)}
            {event.deletedBy?.name ? ` by ${event.deletedBy.name}` : ""}
            {event.deleteReason ? ` — ${event.deleteReason}` : ""}
          </p>
        )}

        <div>
          <p className="eyebrow mb-2">Sub-events</p>
          {event.subevents.length === 0 ? (
            <p className="text-sm text-muted">No sub-events.</p>
          ) : (
            <ul className="space-y-2">
              {event.subevents.map((s) => (
                <li key={s._id} className="border border-line">
                  <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                    <div className="min-w-0">
                      <p className="font-medium text-fg">
                        {s.name} <span className="badge ml-1">{s.type}</span>
                      </p>
                      <p className="mt-0.5 font-mono text-[12px] text-muted">
                        {fmtDateTime(s.startAt)} · {s.venue?.name || "venue TBA"} · {s.registrations} registered · {s.attended} attended
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <StatusBadge status={s.status} />
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        aria-expanded={openSub === s._id}
                        onClick={() => setOpenSub((id) => (id === s._id ? null : s._id))}
                      >
                        {openSub === s._id ? "Hide" : "Registrations"}
                      </button>
                    </div>
                  </div>
                  {openSub === s._id && (
                    <div className="border-t border-line p-3">
                      <Registrations subeventId={s._id} />
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
          </div>
        )}
      </div>
    </Modal>
  );
}

function DeleteModal({ event, onClose, onDone }) {
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    setBusy(true);
    try {
      await api.delete(`/events/${event._id}`, { data: { reason: reason.trim() } });
      toast.success("Event deleted. It can be restored from Archived.");
      onDone();
      onClose();
    } catch (err) {
      toast.error(err?.response?.data?.message || "Delete failed");
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal
      open
      size="sm"
      onClose={busy ? () => {} : onClose}
      title="delete // event"
      footer={
        <>
          <button type="button" className="btn btn-ghost" onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button type="button" className="btn btn-danger" onClick={submit} disabled={busy}>
            {busy ? "Deleting…" : "Delete event"}
          </button>
        </>
      }
    >
      <div className="space-y-4">
        <p className="text-[15px] text-fg">
          Delete <b>{event.name}</b>?
        </p>
        <p className="text-sm text-muted">
          It disappears from public listings and stops taking registrations. Its {event.registrations} registration(s), payments,
          attendance and certificates are kept, and it can be restored later.
        </p>
        <div>
          <label htmlFor="del-reason" className="field-label">
            Reason <span className="normal-case text-faint">(optional)</span>
          </label>
          <textarea id="del-reason" rows={3} maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} className="input mt-1 w-full resize-y" />
        </div>
      </div>
    </Modal>
  );
}

const RECENT_MS = 14 * 86400000;

export default function HeadCoordinatorEvents() {
  const { user } = useAuth();
  // the HOD reviews from here; editing approved events is a head coordinator task
  const canEdit = user?.role === "head_coordinator";
  const [now] = useState(() => Date.now());
  const [archived, setArchived] = useState(false);
  const [state, setState] = useState({ loading: true, events: [] });
  const [refreshKey, setRefreshKey] = useState(0);
  const [phase, setPhase] = useState("all");
  const [q, setQ] = useState("");
  const [sort, setSort] = useState({ col: "date", dir: "desc" });
  const [page, setPage] = useState(1);
  const [viewing, setViewing] = useState(null);
  const [deleting, setDeleting] = useState(null);

  const load = useCallback(
    () =>
      api.get("/head-coordinators/events", { params: archived ? { deleted: 1 } : {} }).then(
        ({ data }) => setState({ loading: false, events: data.events || [] }),
        (err) => setState({ loading: false, events: [], error: err?.response?.data?.message || "Could not load events" })
      ),
    [archived]
  );

  useEffect(() => {
    load();
  }, [load, refreshKey]);
  const refresh = () => setRefreshKey((k) => k + 1);

  const restore = async (e) => {
    const ok = await confirmDialog(`Restore "${e.name}"? It returns to listings with its previous status (${e.status.replace(/_/g, " ")}).`, {
      title: "Restore event",
      confirmLabel: "Restore",
      tone: "success",
    });
    if (!ok) return;
    try {
      await api.patch(`/events/${e._id}/restore`);
      toast.success("Event restored");
      refresh();
    } catch (err) {
      toast.error(err?.response?.data?.message || "Restore failed");
    }
  };

  const rows = useMemo(() => {
    const term = q.trim().toLowerCase();
    const list = state.events
      .filter((e) => archived || phaseMatch(e, phase))
      .filter((e) => !term || [e.name, e.createdBy?.name].some((v) => String(v || "").toLowerCase().includes(term)))
      .map((e) => ({
        ...e,
        organiser: e.createdBy?.name || "",
        regs: String(e.registrations).padStart(6, "0"),
        dateKey: new Date(e.date).toISOString(),
      }));
    return sortRows(list, sort.col === "date" ? { ...sort, col: "dateKey" } : sort.col === "registrations" ? { ...sort, col: "regs" } : sort);
  }, [state.events, archived, phase, q, sort]);

  const viewingEvent = viewing && state.events.find((e) => e._id === viewing);
  const pages = Math.max(1, Math.ceil(rows.length / PAGE));
  const current = Math.min(page, pages);
  const visible = rows.slice((current - 1) * PAGE, current * PAGE);
  const onSort = (col) => setSort((s) => ({ col, dir: s.col === col && s.dir === "asc" ? "desc" : "asc" }));

  return (
    <div className="space-y-6">
      <PageHeader
        index="//"
        eyebrow="Department"
        title="All events"
        description={
          canEdit
            ? "Every department event regardless of organiser. Edit, delete (archive) or restore events, assign co-coordinators, and check registrations, attendance and the change log."
            : "Every department event. Review changes made after approval in each event's change log, assign co-coordinators, archive or restore events."
        }
        actions={
          <>
            {canEdit && (
              <Link to="/dashboard/head-coordinator/create-event" className="btn btn-primary btn-sm">
                Propose event
              </Link>
            )}
            <button type="button" onClick={refresh} className="btn btn-ghost btn-sm" disabled={state.loading}>
              <ArrowPathIcon className={`h-4 w-4 ${state.loading ? "animate-spin" : ""}`} aria-hidden="true" />
              Refresh
            </button>
          </>
        }
      />

      <section className="card">
        <div className="flex flex-col gap-3 border-b border-line p-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-3">
            <div className="tabs" role="tablist" aria-label="Active or archived events">
              {[
                [false, "Active"],
                [true, "Archived"],
              ].map(([val, label]) => (
                <button
                  key={label}
                  type="button"
                  role="tab"
                  aria-selected={archived === val}
                  className="tab"
                  onClick={() => {
                    setArchived(val);
                    setPage(1);
                    setState((s) => ({ ...s, loading: true }));
                  }}
                >
                  {label}
                </button>
              ))}
            </div>
            {!archived && (
              <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter by phase">
                {PHASES.map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    className={`chip ${phase === key ? "is-active" : ""}`}
                    aria-pressed={phase === key}
                    onClick={() => {
                      setPhase(key);
                      setPage(1);
                    }}
                  >
                    {label}
                  </button>
                ))}
              </div>
            )}
          </div>
          <label className="relative block w-full lg:w-64">
            <span className="sr-only">Search events</span>
            <MagnifyingGlassIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-faint" aria-hidden="true" />
            <input
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setPage(1);
              }}
              placeholder="Search event or organiser"
              className="input w-full pl-9"
            />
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
            <EmptyState
              compact
              title={q ? "No matches" : archived ? "Nothing archived" : "No events"}
              description={q ? "Try a different search." : archived ? "Deleted events appear here and can be restored." : "No events match this filter."}
            />
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="table-x min-w-[900px]">
                <thead>
                  <tr>
                    <SortHeader label="Event" col="name" sort={sort} onSort={onSort} />
                    <SortHeader label="Organiser" col="organiser" sort={sort} onSort={onSort} />
                    <SortHeader label="Date" col="date" sort={sort} onSort={onSort} />
                    <th>Status</th>
                    <SortHeader label="Reg. / attended" col="registrations" sort={sort} onSort={onSort} className="text-right" />
                    <th className="text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {visible.map((e) => (
                    <tr key={e._id}>
                      <td className="max-w-[260px]">
                        <p className="truncate font-medium text-fg">{e.name}</p>
                        <p className="flex flex-wrap items-center gap-1.5 font-mono text-[11.5px] text-muted">
                          {e.subevents.length} session{e.subevents.length === 1 ? "" : "s"}
                          {e.coCoordinators?.length > 0 && <span>· team of {e.coCoordinators.length + 1}</span>}
                          {e.changeLog?.some((c) => c.afterApproval && now - new Date(c.at) < RECENT_MS) && (
                            <span className="badge badge-warn" title="Changed after approval in the last 14 days — see the change log">
                              edited
                            </span>
                          )}
                        </p>
                      </td>
                      <td className="text-fg-2">{e.organiser || "—"}</td>
                      <td className="whitespace-nowrap font-mono text-[13px] tabular-nums">{fmtDate(e.date)}</td>
                      <td>{archived ? <span className="badge badge-danger">Deleted</span> : <StatusBadge status={e.phase} />}</td>
                      <td className="text-right font-mono text-[13px] tabular-nums">
                        {e.registrations} <span className="text-faint">/</span> {e.attended}
                      </td>
                      <td className="w-[1%]">
                        <div className="flex justify-end gap-1.5">
                          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setViewing(e._id)}>
                            View
                          </button>
                          {archived ? (
                            <button type="button" className="btn btn-success btn-sm" onClick={() => restore(e)}>
                              Restore
                            </button>
                          ) : (
                            <>
                              {canEdit && EDITABLE.includes(e.status) && (
                                <Link to={`/dashboard/head-coordinator/edit-event/${e._id}`} className="btn btn-ghost btn-sm">
                                  Edit
                                </Link>
                              )}
                              <button type="button" className="btn btn-danger btn-sm" onClick={() => setDeleting(e)}>
                                Delete
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination page={current} pages={pages} total={rows.length} onPage={setPage} label="events" />
          </>
        )}
      </section>

      {viewingEvent && <EventModal event={viewingEvent} onClose={() => setViewing(null)} onChanged={refresh} />}
      {deleting && <DeleteModal event={deleting} onClose={() => setDeleting(null)} onDone={refresh} />}
    </div>
  );
}
