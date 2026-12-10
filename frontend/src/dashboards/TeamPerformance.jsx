import { useEffect, useMemo, useState } from "react";
import toast from "react-hot-toast";
import { ArrowDownTrayIcon, TrashIcon } from "@heroicons/react/24/outline";
import { api, saveBlob } from "../services/api";
import { useAuth } from "../context/AuthContext";
import PageHeader from "../components/ui/PageHeader";
import Panel from "../components/ui/Panel";
import Stat from "../components/ui/Stat";
import Modal from "../components/ui/Modal";
import EmptyState from "../components/ui/EmptyState";
import StatusBadge from "../components/ui/StatusBadge";
import { SkeletonList } from "../components/ui/Skeleton";
import { SortHeader } from "../components/ui/DataTableControls";
import { confirmDialog } from "../utils/confirm";
import { fmtDate } from "../utils/format";
import { periodPresets } from "../utils/periods";
import { ROLE_LABELS } from "../utils/roles";

const roleLabel = (r) => ROLE_LABELS[r] || r;

const inr = (n) => `₹${Number(n || 0).toLocaleString("en-IN")}`;
const pctText = (v) => (v === null || v === undefined ? "—" : `${v}%`);

// numbers sort numerically, missing values last
const sortBy = (rows, { col, dir }) => {
  const get = (r) => (col === "name" ? r.user.name.toLowerCase() : r[col]);
  return [...rows].sort((a, b) => {
    const x = get(a);
    const y = get(b);
    if (x === null || x === undefined) return 1;
    if (y === null || y === undefined) return -1;
    return (x < y ? -1 : x > y ? 1 : 0) * (dir === "asc" ? 1 : -1);
  });
};

/** Colour for a rate compared with the department average. */
const vsAvg = (v, avg, higherIsBetter = true) => {
  if (v === null || v === undefined || avg === null || avg === undefined) return "";
  const diff = higherIsBetter ? v - avg : avg - v;
  return diff >= 10 ? "text-success" : diff <= -10 ? "text-danger" : "";
};

function Bars({ items, valueKey, format = (v) => v, max }) {
  const top = max ?? Math.max(1, ...items.map((i) => i[valueKey] || 0));
  return (
    <ul className="space-y-2">
      {items.map((i) => (
        <li key={i.label}>
          <div className="mb-1 flex justify-between font-mono text-[11px] uppercase tracking-[0.12em]">
            <span className="text-muted">{i.label}</span>
            <span className="tabular-nums text-fg">{i[valueKey] === null || i[valueKey] === undefined ? "—" : format(i[valueKey])}</span>
          </div>
          <div className="h-2 border border-line bg-surface-2">
            <div className="h-full bg-accent transition-all duration-700" style={{ width: `${((i[valueKey] || 0) / top) * 100}%` }} />
          </div>
        </li>
      ))}
    </ul>
  );
}

function PersonModal({ userId, range, onClose }) {
  const [state, setState] = useState({ loading: true });
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  const load = () =>
    api.get(`/performance/${userId}`, { params: range }).then(
      ({ data }) => setState({ loading: false, ...data }),
      (err) => setState({ loading: false, error: err?.response?.data?.message || "Could not load this profile" })
    );
  useEffect(() => {
    let alive = true;
    api.get(`/performance/${userId}`, { params: range }).then(
      ({ data }) => alive && setState({ loading: false, ...data }),
      (err) => alive && setState({ loading: false, error: err?.response?.data?.message || "Could not load this profile" })
    );
    return () => {
      alive = false;
    };
  }, [userId, range]);

  const addNote = async (e) => {
    e.preventDefault();
    if (!note.trim()) return;
    setBusy(true);
    try {
      await api.post(`/performance/${userId}/notes`, { text: note.trim() });
      setNote("");
      await load();
    } catch (err) {
      toast.error(err?.response?.data?.message || "Could not save the note");
    } finally {
      setBusy(false);
    }
  };

  const removeNote = async (n) => {
    if (!(await confirmDialog("Delete this note?", { title: "Delete note", confirmLabel: "Delete", tone: "danger" }))) return;
    try {
      await api.delete(`/performance/notes/${n._id}`);
      await load();
    } catch (err) {
      toast.error(err?.response?.data?.message || "Could not delete");
    }
  };

  const t = state.totals;
  return (
    <Modal open onClose={onClose} size="lg" title={`profile // ${state.user?.name || "…"}`}>
      {state.loading ? (
        <SkeletonList rows={4} />
      ) : state.error ? (
        <p className="text-sm text-danger">{state.error}</p>
      ) : (
        <div className="space-y-6">
          <p className="text-sm text-muted">
            {roleLabel(state.user.role)}
            {state.user.registerNumber ? ` · ${state.user.registerNumber}` : ""} · {state.user.email}
          </p>
          <div className="grid grid-cols-2 gap-px border border-line bg-line sm:grid-cols-4">
            {[
              ["Events run", `${t.eventsRun} · ${t.proposals} proposed · ${t.eventsCoCoordinated} co`],
              ["Approval", `${pctText(t.approvalRate)} · ${t.revisionsRequested} rev.`],
              ["Attendance", pctText(t.attendanceRate)],
              ["Rating", t.averageRating ? `${t.averageRating}/5 (${t.feedbackCount})` : "—"],
              ["Registrations", `${t.registrations} · fill ${pctText(t.fillRate)}`],
              ["Certificates", pctText(t.certificateRate)],
              ["Budget", t.budgetPlanned ? `${inr(t.budgetSpent)} / ${inr(t.budgetPlanned)}` : "—"],
              ["Reports filed", `${t.reportsFiled} / ${t.reportsDue}`],
            ].map(([k, v]) => (
              <div key={k} className="bg-surface px-3 py-2.5">
                <p className="eyebrow">{k}</p>
                <p className="mt-1 font-mono text-[13px] tabular-nums text-fg">{v}</p>
              </div>
            ))}
          </div>
          {t.fewEvents && <p className="text-[13px] text-warn">Fewer than two events in this period — read the figures with care.</p>}

          <div className="grid gap-6 md:grid-cols-2">
            <div>
              <p className="eyebrow mb-2">Events per semester</p>
              <Bars items={state.trend} valueKey="events" />
            </div>
            <div>
              <p className="eyebrow mb-2">Attendance per semester</p>
              <Bars items={state.trend} valueKey="attendanceRate" format={(v) => `${v}%`} max={100} />
            </div>
          </div>

          <div>
            <p className="eyebrow mb-2">Events in this period</p>
            {!state.events.length ? (
              <p className="text-sm text-muted">No events in this period.</p>
            ) : (
              <div className="overflow-x-auto border border-line">
                <table className="table-x min-w-[640px]">
                  <thead>
                    <tr>
                      <th>Event</th>
                      <th>Status</th>
                      <th className="text-right">Reg.</th>
                      <th className="text-right">Att.</th>
                      <th className="text-right">Rating</th>
                      <th className="text-right">Edits</th>
                      <th>Report</th>
                    </tr>
                  </thead>
                  <tbody>
                    {state.events.map((e) => (
                      <tr key={e._id}>
                        <td>
                          <p className="text-fg">{e.name}</p>
                          <p className="font-mono text-[11.5px] text-muted">
                            {fmtDate(e.date)} · {e.role === "lead" ? "lead" : "co-coordinator"}
                            {e.revisions ? ` · ${e.revisions} revision${e.revisions === 1 ? "" : "s"}` : ""}
                          </p>
                        </td>
                        <td>
                          <StatusBadge status={e.status} />
                        </td>
                        <td className="text-right tabular-nums">{e.registrations}</td>
                        <td className="text-right tabular-nums">{pctText(e.attendanceRate)}</td>
                        <td className="text-right tabular-nums">{e.averageRating ?? "—"}</td>
                        <td className="text-right tabular-nums">{e.editsAfterApproval}</td>
                        <td>{e.reportFiled ? <span className="badge badge-success">Filed</span> : <span className="text-faint">—</span>}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {state.lowFeedback.length > 0 && (
            <div>
              <p className="eyebrow mb-2">Lowest-rated written feedback</p>
              <ul className="space-y-2">
                {state.lowFeedback.map((f, i) => (
                  <li key={i} className="border border-line p-3 text-sm">
                    <p className="font-mono text-[11.5px] text-muted">
                      {"★".repeat(f.rating)}
                      {"☆".repeat(5 - f.rating)} · {f.event} · {f.session}
                    </p>
                    <p className="mt-1 text-fg-2">{f.text}</p>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {state.canNote && (
            <div>
              <p className="eyebrow mb-2">Private notes (only the HOD sees these)</p>
              <form onSubmit={addNote} className="flex flex-col gap-2 sm:flex-row">
                <input
                  value={note}
                  maxLength={1000}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="e.g. Ready to be appointed head coordinator"
                  className="input flex-1"
                  aria-label="New note"
                />
                <button type="submit" className="btn btn-primary" disabled={busy || !note.trim()}>
                  {busy ? "Saving…" : "Add note"}
                </button>
              </form>
              <ul className="mt-3 space-y-2">
                {state.notes.map((n) => (
                  <li key={n._id} className="flex items-start justify-between gap-3 border border-line p-3 text-sm">
                    <div>
                      <p className="text-fg-2">{n.text}</p>
                      <p className="mt-1 font-mono text-[11px] text-muted">
                        {n.author?.name} · {fmtDate(n.createdAt)}
                      </p>
                    </div>
                    <button type="button" className="btn btn-ghost btn-icon btn-sm text-danger" aria-label="Delete note" onClick={() => removeNote(n)}>
                      <TrashIcon className="h-4 w-4" />
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </Modal>
  );
}

const COLUMNS = [
  ["name", "Name"],
  ["eventsRun", "Events"],
  ["approvalRate", "Approval"],
  ["revisionsRequested", "Revisions"],
  ["registrations", "Reg."],
  ["fillRate", "Fill"],
  ["attendanceRate", "Attend."],
  ["averageRating", "Rating"],
  ["editsAfterApproval", "Edits"],
  ["budgetUse", "Budget used"],
  ["reportsFiled", "Reports"],
];

// HOD (and head coordinators, read-only): how coordinators and faculty are doing.
export default function TeamPerformance() {
  const { user } = useAuth();
  const [now] = useState(() => new Date());
  const presets = useMemo(() => periodPresets(now), [now]);
  const [range, setRange] = useState({ from: presets[0][1], to: presets[0][2] });
  const [group, setGroup] = useState("coordinators");
  const [state, setState] = useState({ loading: true });
  const [sort, setSort] = useState({ col: "eventsRun", dir: "desc" });
  const [showIdle, setShowIdle] = useState(false);
  const [open, setOpen] = useState(null);
  const [busy, setBusy] = useState("");

  useEffect(() => {
    if (!range.from || !range.to) return undefined;
    let alive = true;
    api.get("/performance", { params: { ...range, group } }).then(
      ({ data }) => alive && setState({ loading: false, report: data }),
      (err) => alive && setState({ loading: false, error: err?.response?.data?.message || "Could not load performance" })
    );
    return () => {
      alive = false;
    };
  }, [range, group]);

  const download = async (format) => {
    setBusy(format);
    try {
      const res = await api.get("/performance", { params: { ...range, group, format }, responseType: "blob" });
      saveBlob(res.data, `team-performance_${group}_${range.from}_${range.to}.${format}`);
    } catch {
      toast.error("Download failed");
    } finally {
      setBusy("");
    }
  };

  const r = state.report;
  const d = r?.department;
  const rows = useMemo(() => {
    if (!r) return [];
    const list = showIdle ? r.rows : r.rows.filter((x) => x.eventsLed || x.eventsCoCoordinated || x.announcementsSent);
    return sortBy(list, sort);
  }, [r, showIdle, sort]);
  const onSort = (col) => setSort((s) => ({ col, dir: s.col === col && s.dir === "desc" ? "asc" : "desc" }));
  const reload = (patch) => {
    setState({ loading: true });
    patch();
  };

  return (
    <div className="space-y-6">
      <PageHeader
        index="//"
        eyebrow="Insights"
        title="Team performance"
        description={`How coordinators and faculty are doing, from the events they ran. Rates and averages, so people with fewer events are not penalised.${
          user?.role === "hod" ? " Only you can see the notes." : " Read-only view."
        }`}
        actions={
          <>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => download("csv")} disabled={!!busy || !r}>
              <ArrowDownTrayIcon className="h-4 w-4" aria-hidden="true" />
              {busy === "csv" ? "Preparing…" : "Excel (CSV)"}
            </button>
            <button type="button" className="btn btn-primary btn-sm" onClick={() => download("pdf")} disabled={!!busy || !r}>
              <ArrowDownTrayIcon className="h-4 w-4" aria-hidden="true" />
              {busy === "pdf" ? "Preparing…" : "PDF"}
            </button>
          </>
        }
      />

      <section className="card flex flex-col gap-4 p-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="space-y-3">
          <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Group">
            {[
              ["coordinators", "Coordinators"],
              ["faculty", "Faculty"],
            ].map(([k, label]) => (
              <button key={k} type="button" role="tab" aria-selected={group === k} className={`chip ${group === k ? "is-active" : ""}`} onClick={() => reload(() => setGroup(k))}>
                {label}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Period">
            {presets.map(([label, from, to]) => (
              <button
                key={label}
                type="button"
                className={`chip ${range.from === from && range.to === to ? "is-active" : ""}`}
                aria-pressed={range.from === from && range.to === to}
                onClick={() => reload(() => setRange({ from, to }))}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
        <div className="flex flex-wrap items-end gap-2">
          <div>
            <label htmlFor="tp-from" className="field-label">
              From
            </label>
            <input id="tp-from" type="date" value={range.from} max={range.to} onChange={(e) => setRange((x) => ({ ...x, from: e.target.value }))} className="input mt-1" />
          </div>
          <div>
            <label htmlFor="tp-to" className="field-label">
              To
            </label>
            <input id="tp-to" type="date" value={range.to} min={range.from} onChange={(e) => setRange((x) => ({ ...x, to: e.target.value }))} className="input mt-1" />
          </div>
        </div>
      </section>

      {state.error ? (
        <EmptyState compact title="Could not load performance" description={state.error} />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Stat label="Active" value={d?.active || 0} loading={state.loading} note={d ? `of ${d.people}` : ""} />
            <Stat label="Avg approval" value={Math.round(d?.approvalRate || 0)} loading={state.loading} note="%" />
            <Stat label="Avg attendance" value={Math.round(d?.attendanceRate || 0)} tone="accent" loading={state.loading} note="%" />
            <Stat
              label="Avg rating"
              value={Math.round(d?.averageRating || 0)}
              tone="success"
              loading={state.loading}
              note={d?.averageRating ? `${d.averageRating}/5` : "no ratings"}
            />
          </div>

          <Panel
            eyebrow={group === "faculty" ? "Faculty" : "Coordinators & head coordinators"}
            title="People"
            bodyClassName=""
            className="min-w-0"
            action={
              <label className="flex items-center gap-2 text-[13px] text-muted">
                <input type="checkbox" checked={showIdle} onChange={(e) => setShowIdle(e.target.checked)} />
                Show people with no activity
              </label>
            }
          >
            {state.loading ? (
              <div className="p-5">
                <SkeletonList rows={5} />
              </div>
            ) : !rows.length ? (
              <p className="p-5 text-sm text-muted">Nobody ran events in this period.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="table-x min-w-[980px]">
                  <thead>
                    <tr>
                      {COLUMNS.map(([col, label]) => (
                        <SortHeader key={col} col={col} label={label} sort={sort} onSort={onSort} className={col === "name" ? "" : "text-right"} />
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((x) => (
                      <tr key={x.user._id}>
                        <td>
                          <button type="button" className="text-left hover:text-accent-text" onClick={() => setOpen(x.user._id)}>
                            <span className="font-medium text-fg">{x.user.name}</span>
                            {x.fewEvents && (
                              <span className="badge badge-warn ml-2" title="Fewer than two events in this period">
                                few events
                              </span>
                            )}
                            <span className="block font-mono text-[11px] text-muted">{roleLabel(x.user.role)}</span>
                          </button>
                        </td>
                        <td className="text-right tabular-nums">
                          {x.eventsRun}
                          <span className="block font-mono text-[10.5px] text-muted">
                            {x.proposals} proposed · {x.eventsCoCoordinated} co
                          </span>
                        </td>
                        <td className={`text-right tabular-nums ${vsAvg(x.approvalRate, d?.approvalRate)}`}>{pctText(x.approvalRate)}</td>
                        <td className="text-right tabular-nums">{x.revisionsRequested}</td>
                        <td className="text-right tabular-nums">{x.registrations}</td>
                        <td className="text-right tabular-nums">{pctText(x.fillRate)}</td>
                        <td className={`text-right tabular-nums ${vsAvg(x.attendanceRate, d?.attendanceRate)}`}>{pctText(x.attendanceRate)}</td>
                        <td className="text-right tabular-nums">{x.averageRating ? `${x.averageRating} (${x.feedbackCount})` : "—"}</td>
                        <td className="text-right tabular-nums">{x.editsAfterApproval}</td>
                        <td className={`text-right tabular-nums ${x.overBudgetEvents ? "text-danger" : ""}`}>
                          {pctText(x.budgetUse)}
                          {x.overBudgetEvents ? <span className="block font-mono text-[10.5px]">{x.overBudgetEvents} over</span> : null}
                        </td>
                        <td className="text-right tabular-nums">
                          {x.reportsFiled}/{x.reportsDue}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Panel>
          <p className="text-[12.5px] text-muted">
            Green / red: at least 10 points above / below the department average. Events count for everyone who ran them (lead and co-coordinators); approval
            figures only for the person who proposed the event. Click a name for the full profile.
          </p>
        </>
      )}

      {open && <PersonModal userId={open} range={range} onClose={() => setOpen(null)} />}
    </div>
  );
}
