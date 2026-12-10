import { useCallback, useEffect, useState } from "react";
import toast from "react-hot-toast";
import { PlusIcon, TrashIcon } from "@heroicons/react/24/outline";
import { api } from "../services/api";
import PageHeader from "../components/ui/PageHeader";
import Panel from "../components/ui/Panel";
import Modal from "../components/ui/Modal";
import EmptyState from "../components/ui/EmptyState";
import StatusBadge from "../components/ui/StatusBadge";
import { SkeletonList } from "../components/ui/Skeleton";
import { confirmDialog } from "../utils/confirm";
import { fmtDate, fmtDateTime, fmtTime } from "../utils/format";
import { yearLabel } from "../utils/year";

const EMPTY = { eventId: "", title: "", description: "", location: "", startAt: "", endAt: "", capacity: 5 };

function SlotForm({ events, onClose, onSaved }) {
  const [form, setForm] = useState({ ...EMPTY, eventId: events[0]?._id || "" });
  const [busy, setBusy] = useState(false);
  const set = (patch) => setForm((f) => ({ ...f, ...patch }));

  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await api.post("/volunteers/slots", {
        ...form,
        capacity: Number(form.capacity),
        startAt: new Date(form.startAt).toISOString(),
        endAt: new Date(form.endAt).toISOString(),
      });
      toast.success("Volunteer slot posted");
      onSaved();
      onClose();
    } catch (err) {
      toast.error(err?.response?.data?.message || "Could not save the slot");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open
      onClose={busy ? () => {} : onClose}
      title="new // volunteer slot"
      footer={
        <>
          <button type="button" className="btn btn-ghost" onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button type="submit" form="slot-form" className="btn btn-primary" disabled={busy}>
            {busy ? "Saving…" : "Post slot"}
          </button>
        </>
      }
    >
      <form id="slot-form" onSubmit={save} className="grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <label htmlFor="vs-event" className="field-label">
            Event
          </label>
          <select id="vs-event" value={form.eventId} onChange={(e) => set({ eventId: e.target.value })} className="input mt-1 w-full" required>
            {events.map((ev) => (
              <option key={ev._id} value={ev._id}>
                {ev.name} · {fmtDate(ev.date)}
              </option>
            ))}
          </select>
        </div>
        <div className="sm:col-span-2">
          <label htmlFor="vs-title" className="field-label">
            Role
          </label>
          <input id="vs-title" value={form.title} maxLength={120} onChange={(e) => set({ title: e.target.value })} placeholder="e.g. Registration desk" className="input mt-1 w-full" required />
        </div>
        <div className="sm:col-span-2">
          <label htmlFor="vs-desc" className="field-label">
            What volunteers do <span className="normal-case text-faint">(optional)</span>
          </label>
          <textarea id="vs-desc" rows={2} maxLength={1000} value={form.description} onChange={(e) => set({ description: e.target.value })} className="input mt-1 w-full resize-y" />
        </div>
        <div>
          <label htmlFor="vs-start" className="field-label">
            Starts
          </label>
          <input id="vs-start" type="datetime-local" value={form.startAt} onChange={(e) => set({ startAt: e.target.value })} className="input mt-1 w-full" required />
        </div>
        <div>
          <label htmlFor="vs-end" className="field-label">
            Ends
          </label>
          <input id="vs-end" type="datetime-local" value={form.endAt} min={form.startAt || undefined} onChange={(e) => set({ endAt: e.target.value })} className="input mt-1 w-full" required />
        </div>
        <div>
          <label htmlFor="vs-loc" className="field-label">
            Location
          </label>
          <input id="vs-loc" value={form.location} maxLength={150} onChange={(e) => set({ location: e.target.value })} className="input mt-1 w-full" />
        </div>
        <div>
          <label htmlFor="vs-cap" className="field-label">
            Volunteers needed
          </label>
          <input id="vs-cap" type="number" min={1} max={500} value={form.capacity} onChange={(e) => set({ capacity: e.target.value })} className="input mt-1 w-full" required />
        </div>
      </form>
    </Modal>
  );
}

const APPROVAL_TABS = [
  ["pending", "Waiting"],
  ["approved", "Accepted"],
  ["rejected", "Not accepted"],
];

const TASKS = [
  ["attendance", "Take attendance", "Tick participants present and scan QR codes for this event"],
  ["certificates", "Make certificates", "Design this event's certificate template"],
];

function Detail({ label, value }) {
  if (!value) return null;
  return (
    <div className="min-w-0">
      <dt className="text-[10.5px] uppercase tracking-wider text-muted">{label}</dt>
      <dd className="text-sm text-fg-2 [overflow-wrap:anywhere]">{value}</dd>
    </div>
  );
}

function SignupsModal({ slot, onClose, onChanged }) {
  const [state, setState] = useState({ loading: true, signups: [] });
  const [tab, setTab] = useState("pending");
  const [hours, setHours] = useState({});
  const [tasks, setTasks] = useState({}); // signup id -> unsaved task list
  const [busy, setBusy] = useState("");

  const load = useCallback(
    () =>
      api.get(`/volunteers/slots/${slot._id}/signups`).then(
        ({ data }) => setState({ loading: false, signups: data.signups || [] }),
        (err) => setState({ loading: false, signups: [], error: err?.response?.data?.message || "Could not load sign-ups" })
      ),
    [slot._id]
  );
  useEffect(() => {
    load();
  }, [load]);

  const run = async (key, fn, success) => {
    setBusy(key);
    try {
      await fn();
      if (success) toast.success(success);
      await load();
      onChanged();
      return true;
    } catch (err) {
      toast.error(err?.response?.data?.message || "Could not update", { duration: 6000 });
      return false;
    } finally {
      setBusy("");
    }
  };

  const review = (s, decision) =>
    run(
      `${s._id}:review`,
      () => api.patch(`/volunteers/signups/${s._id}/review`, { decision }),
      decision === "approved" ? `${s.user?.name} accepted` : `${s.user?.name} not accepted`
    );

  const mark = (s, status) =>
    run(
      `${s._id}:mark`,
      () => api.patch(`/volunteers/signups/${s._id}`, { status, ...(status === "completed" && hours[s._id] ? { hours: Number(hours[s._id]) } : {}) }),
      status === "completed" ? `${s.user?.name} marked as completed` : status === "no_show" ? "Marked as no-show" : "Reset"
    );

  const saveTasks = async (s) => {
    const ok = await run(
      `${s._id}:tasks`,
      () => api.put(`/volunteers/signups/${s._id}/tasks`, { tasks: tasks[s._id] }),
      `Tasks saved for ${s.user?.name}`
    );
    if (ok)
      setTasks((t) => {
        const next = { ...t };
        delete next[s._id];
        return next;
      });
  };

  const remove = async (s) => {
    const done = s.status === "completed";
    const ok = await confirmDialog(
      `Remove ${s.user?.name} from "${slot.title}"? Their request${s.tasks?.length ? " and tasks" : ""} will be deleted${
        done ? ", and their volunteer certificate will stop working" : ""
      }. They can ask to volunteer again.`,
      { title: "Remove volunteer", confirmLabel: "Remove", tone: "danger" }
    );
    if (ok) run(`${s._id}:remove`, () => api.delete(`/volunteers/signups/${s._id}`), `${s.user?.name} removed`);
  };

  const defaultHours = Math.round(((new Date(slot.endAt) - new Date(slot.startAt)) / 3600000) * 2) / 2;
  const accepted = state.signups.filter((s) => s.approval === "approved").length;
  const full = accepted >= slot.capacity;
  const shown = state.signups.filter((s) => s.approval === tab);
  const isBusy = (s) => busy.startsWith(`${s._id}:`);

  return (
    <Modal open onClose={onClose} size="lg" title={`volunteers // ${slot.title}`}>
      <p className="mb-3 text-sm text-muted">
        {fmtDateTime(slot.startAt)} – {fmtTime(slot.endAt)} · <b className="text-fg">{accepted}</b> of {slot.capacity} places filled. Accept or reject each
        request, give accepted volunteers tasks, and mark them completed after the slot so they can download a volunteer certificate.
      </p>

      <div className="mb-3 flex flex-wrap gap-2" role="group" aria-label="Show requests">
        {APPROVAL_TABS.map(([key, label]) => (
          <button
            key={key}
            type="button"
            aria-pressed={tab === key}
            onClick={() => setTab(key)}
            className={`chip ${tab === key ? "is-active" : ""}`}
          >
            {label} ({state.signups.filter((s) => s.approval === key).length})
          </button>
        ))}
      </div>

      {state.loading ? (
        <SkeletonList rows={3} />
      ) : state.error ? (
        <p className="text-sm text-danger">{state.error}</p>
      ) : !state.signups.length ? (
        <p className="text-sm text-muted">Nobody has asked to volunteer yet.</p>
      ) : !shown.length ? (
        <p className="text-sm text-muted">No one here.</p>
      ) : (
        <ul className="space-y-3" aria-label="Volunteer requests">
          {shown.map((s) => {
            const u = s.user || {};
            const draft = tasks[s._id];
            const current = draft ?? s.tasks ?? [];
            const tasksDirty = draft !== undefined && [...draft].sort().join() !== [...(s.tasks || [])].sort().join();
            return (
              <li key={s._id} className="card p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-base font-semibold text-fg">{u.name || "Former student"}</p>
                    <p className="text-xs text-muted">
                      Asked {fmtDateTime(s.createdAt)}
                      {s.reviewedBy?.name && s.approval !== "pending" ? ` · ${s.approval === "approved" ? "accepted" : "not accepted"} by ${s.reviewedBy.name}` : ""}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {s.approval === "approved" && s.status !== "signed_up" && <StatusBadge status={s.status} />}
                    {s.approval === "pending" && (
                      <>
                        <button
                          type="button"
                          className="btn btn-success btn-sm"
                          disabled={isBusy(s) || full}
                          title={full ? "All places are filled" : undefined}
                          onClick={() => review(s, "approved")}
                        >
                          Accept
                        </button>
                        <button type="button" className="btn btn-ghost btn-sm" disabled={isBusy(s)} onClick={() => review(s, "rejected")}>
                          Reject
                        </button>
                      </>
                    )}
                    {s.approval === "rejected" && (
                      <button
                        type="button"
                        className="btn btn-success btn-sm"
                        disabled={isBusy(s) || full}
                        title={full ? "All places are filled" : undefined}
                        onClick={() => review(s, "approved")}
                      >
                        Accept instead
                      </button>
                    )}
                    {s.approval === "approved" && s.status === "signed_up" && (
                      <button type="button" className="btn btn-ghost btn-sm" disabled={isBusy(s)} onClick={() => review(s, "rejected")}>
                        Reject
                      </button>
                    )}
                    <button
                      type="button"
                      className="btn btn-ghost btn-icon btn-sm text-danger"
                      aria-label={`Remove ${u.name}`}
                      title="Remove volunteer"
                      disabled={isBusy(s)}
                      onClick={() => remove(s)}
                    >
                      <TrashIcon className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-3">
                  <Detail label="Register no." value={u.registerNumber} />
                  <Detail label="Department" value={u.department} />
                  <Detail label="Year" value={u.year ? [yearLabel(u.year), u.section && `Sec ${u.section}`].filter(Boolean).join(" · ") : null} />
                  <Detail label="College" value={u.participantType && !["ceg_cse", "ceg_other"].includes(u.participantType) ? u.collegeName : null} />
                  <Detail label="Phone" value={u.phone} />
                  <div className="col-span-2 min-w-0">
                    <Detail label="Email" value={u.email} />
                  </div>
                </dl>

                {s.approval === "approved" && (
                  <div className="mt-4 grid gap-4 border-t border-line pt-3 md:grid-cols-2">
                    <fieldset>
                      <legend className="field-label">Tasks for this event</legend>
                      <div className="mt-1 space-y-1.5">
                        {TASKS.map(([key, label, hint]) => (
                          <label key={key} className="flex items-start gap-2 text-sm">
                            <input
                              type="checkbox"
                              className="mt-1"
                              checked={current.includes(key)}
                              onChange={(e) =>
                                setTasks((t) => ({
                                  ...t,
                                  [s._id]: e.target.checked ? [...current, key] : current.filter((x) => x !== key),
                                }))
                              }
                            />
                            <span>
                              <span className="text-fg">{label}</span>
                              <span className="block text-xs text-muted">{hint}</span>
                            </span>
                          </label>
                        ))}
                      </div>
                      <button
                        type="button"
                        className="btn btn-primary btn-sm mt-2"
                        disabled={!tasksDirty || isBusy(s)}
                        onClick={() => saveTasks(s)}
                      >
                        {busy === `${s._id}:tasks` ? "Saving…" : "Save tasks"}
                      </button>
                    </fieldset>

                    <div>
                      <p className="field-label">After the slot</p>
                      {s.status === "completed" ? (
                        <p className="mt-1 text-sm text-fg-2">
                          Completed · <span className="font-mono tabular-nums">{s.hours} h</span>
                        </p>
                      ) : s.status === "no_show" ? (
                        <p className="mt-1 text-sm text-fg-2">Marked as no-show</p>
                      ) : (
                        <div className="mt-1 flex items-center gap-2">
                          <input
                            type="number"
                            min={0.5}
                            max={24}
                            step={0.5}
                            aria-label={`Hours for ${u.name}`}
                            placeholder={`${defaultHours} h`}
                            value={hours[s._id] ?? ""}
                            onChange={(e) => setHours((h) => ({ ...h, [s._id]: e.target.value }))}
                            className="input input-sm w-24"
                          />
                          <button type="button" className="btn btn-success btn-sm" disabled={isBusy(s)} onClick={() => mark(s, "completed")}>
                            Completed
                          </button>
                          <button type="button" className="btn btn-ghost btn-sm" disabled={isBusy(s)} onClick={() => mark(s, "no_show")}>
                            No-show
                          </button>
                        </div>
                      )}
                      {s.status !== "signed_up" && (
                        <button type="button" className="btn btn-ghost btn-sm mt-2" disabled={isBusy(s)} onClick={() => mark(s, "signed_up")}>
                          Undo
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </Modal>
  );
}

// Event team (coordinators, co-coordinators, head coordinators): volunteer slots.
export default function VolunteerManager() {
  const [state, setState] = useState({ loading: true, events: [] });
  const [creating, setCreating] = useState(false);
  const [viewing, setViewing] = useState(null);

  const load = useCallback(
    () =>
      api.get("/volunteers/manage").then(
        ({ data }) => setState({ loading: false, events: data.events || [] }),
        (err) => setState({ loading: false, events: [], error: err?.response?.data?.message || "Could not load volunteer slots" })
      ),
    []
  );
  useEffect(() => {
    load();
  }, [load]);

  const remove = async (slot) => {
    if (!(await confirmDialog(`Delete the "${slot.title}" slot? Its volunteers lose their place and any tasks.`, { title: "Delete slot", confirmLabel: "Delete", tone: "danger" })))
      return;
    try {
      await api.delete(`/volunteers/slots/${slot._id}`);
      toast.success("Slot deleted");
      load();
    } catch (err) {
      toast.error(err?.response?.data?.message || "Could not delete");
    }
  };

  const openEvents = state.events.filter((e) => e.status !== "rejected" && e.status !== "cancelled");
  const withSlots = state.events.filter((e) => e.slots.length);

  return (
    <div className="space-y-6">
      <PageHeader
        index="//"
        eyebrow="Operations"
        title="Volunteers"
        description="Post volunteer slots, accept or reject students who ask to help, give accepted volunteers attendance or certificate tasks, and mark them completed so they can download a volunteer certificate."
        actions={
          <button type="button" className="btn btn-primary btn-sm" onClick={() => setCreating(true)} disabled={!openEvents.length}>
            <PlusIcon className="h-4 w-4" aria-hidden="true" />
            New slot
          </button>
        }
      />

      {state.loading ? (
        <SkeletonList rows={3} />
      ) : state.error ? (
        <EmptyState compact title="Connection error" description={state.error} />
      ) : !withSlots.length ? (
        <EmptyState
          title="No volunteer slots yet"
          description={openEvents.length ? "Post the first slot for one of your events." : "Volunteer slots can be added once you manage an event."}
        />
      ) : (
        withSlots.map((ev) => (
          <Panel key={ev._id} eyebrow={fmtDate(ev.date)} title={ev.name} bodyClassName="">
            <ul className="divide-y divide-line">
              {ev.slots.map((s) => (
                <li key={s._id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
                  <div className="min-w-0">
                    <p className="font-medium text-fg">{s.title}</p>
                    <p className="mt-0.5 font-mono text-[12px] text-muted">
                      {fmtDateTime(s.startAt)} – {fmtTime(s.endAt)}
                      {s.location ? ` · ${s.location}` : ""}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="meta">
                      {s.taken}/{s.capacity} accepted{s.completed ? ` · ${s.completed} completed` : ""}
                    </span>
                    {s.pending > 0 && <span className="badge badge-warn">{s.pending} waiting</span>}
                    <button type="button" className="btn btn-ghost btn-sm" onClick={() => setViewing(s)}>
                      Volunteers &amp; requests
                    </button>
                    <button type="button" className="btn btn-ghost btn-icon btn-sm text-danger" aria-label={`Delete ${s.title}`} onClick={() => remove(s)}>
                      <TrashIcon className="h-4 w-4" />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          </Panel>
        ))
      )}

      {creating && <SlotForm events={openEvents} onClose={() => setCreating(false)} onSaved={load} />}
      {viewing && <SignupsModal slot={viewing} onClose={() => setViewing(null)} onChanged={load} />}
    </div>
  );
}
