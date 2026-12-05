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

function SignupsModal({ slot, onClose, onChanged }) {
  const [state, setState] = useState({ loading: true, signups: [] });
  const [hours, setHours] = useState({});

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

  const mark = async (s, status) => {
    try {
      await api.patch(`/volunteers/signups/${s._id}`, { status, ...(status === "completed" && hours[s._id] ? { hours: Number(hours[s._id]) } : {}) });
      toast.success(status === "completed" ? `${s.user?.name} marked as completed` : status === "no_show" ? "Marked as no-show" : "Reset");
      await load();
      onChanged();
    } catch (err) {
      toast.error(err?.response?.data?.message || "Could not update");
    }
  };

  const defaultHours = Math.round(((new Date(slot.endAt) - new Date(slot.startAt)) / 3600000) * 2) / 2;

  return (
    <Modal open onClose={onClose} size="lg" title={`volunteers // ${slot.title}`}>
      <p className="mb-4 text-sm text-muted">
        {fmtDateTime(slot.startAt)} – {fmtTime(slot.endAt)} · {state.signups.length} / {slot.capacity} signed up. Mark volunteers as completed after the slot;
        they can then download a volunteer certificate.
      </p>
      {state.loading ? (
        <SkeletonList rows={3} />
      ) : state.error ? (
        <p className="text-sm text-danger">{state.error}</p>
      ) : !state.signups.length ? (
        <p className="text-sm text-muted">Nobody has signed up yet.</p>
      ) : (
        <div className="overflow-x-auto border border-line">
          <table className="table-x min-w-[640px]">
            <thead>
              <tr>
                <th>Volunteer</th>
                <th>Status</th>
                <th>Hours</th>
                <th className="text-right">Mark</th>
              </tr>
            </thead>
            <tbody>
              {state.signups.map((s) => (
                <tr key={s._id}>
                  <td>
                    <p className="text-fg">{s.user?.name}</p>
                    <p className="font-mono text-[11.5px] text-muted">{s.user?.registerNumber || s.user?.email}</p>
                  </td>
                  <td>
                    <StatusBadge status={s.status} />
                  </td>
                  <td>
                    {s.status === "completed" ? (
                      <span className="font-mono tabular-nums">{s.hours} h</span>
                    ) : (
                      <input
                        type="number"
                        min={0.5}
                        max={24}
                        step={0.5}
                        aria-label={`Hours for ${s.user?.name}`}
                        placeholder={String(defaultHours)}
                        value={hours[s._id] ?? ""}
                        onChange={(e) => setHours((h) => ({ ...h, [s._id]: e.target.value }))}
                        className="input input-sm w-20"
                      />
                    )}
                  </td>
                  <td>
                    <div className="flex justify-end gap-1.5">
                      {s.status !== "completed" && (
                        <button type="button" className="btn btn-success btn-sm" onClick={() => mark(s, "completed")}>
                          Completed
                        </button>
                      )}
                      {s.status === "signed_up" && (
                        <button type="button" className="btn btn-ghost btn-sm" onClick={() => mark(s, "no_show")}>
                          No-show
                        </button>
                      )}
                      {s.status !== "signed_up" && (
                        <button type="button" className="btn btn-ghost btn-sm" onClick={() => mark(s, "signed_up")}>
                          Undo
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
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
    if (!(await confirmDialog(`Delete the "${slot.title}" slot? Volunteers who signed up lose their place.`, { title: "Delete slot", confirmLabel: "Delete", tone: "danger" })))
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
        description="Post volunteer slots for your events, see who signed up, and mark them completed so they can download a volunteer certificate."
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
                      {s.taken}/{s.capacity} signed up{s.completed ? ` · ${s.completed} completed` : ""}
                    </span>
                    <button type="button" className="btn btn-ghost btn-sm" onClick={() => setViewing(s)}>
                      Volunteers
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
