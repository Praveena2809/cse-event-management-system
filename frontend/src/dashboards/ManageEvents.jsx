import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import toast from "react-hot-toast";
import { api } from "../services/api";
import { confirmDialog } from "../utils/confirm";
import { fmtDateTime, fmtEventDays } from "../utils/format";
import { AUDIENCE_SHORT } from "../utils/participantTypes";
import StatusBadge from "../components/ui/StatusBadge";

// Admin: every event in every state. Edit any detail, delete, restore.

const FILTERS = [
  ["active", "All active"],
  ["pending", "Awaiting review"],
  ["approved", "Approved"],
  ["closed", "Rejected / cancelled"],
  ["deleted", "Deleted"],
];

const PENDING = ["draft", "pending_review", "revision_requested"];
const CLOSED = ["rejected", "cancelled"];

const matches = (e, filter) => {
  if (filter === "deleted") return !!e.deletedAt;
  if (e.deletedAt) return false;
  if (filter === "pending") return PENDING.includes(e.status);
  if (filter === "approved") return ["approved", "cancel_requested"].includes(e.status);
  if (filter === "closed") return CLOSED.includes(e.status);
  return true;
};

export default function ManageEvents() {
  const [events, setEvents] = useState(null);
  const [filter, setFilter] = useState("active");
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState("");

  const load = () =>
    api.get("/events/admin/all").then(
      ({ data }) => setEvents(data.events || []),
      (err) => {
        setEvents([]);
        toast.error(err?.response?.data?.message || "Failed to load events");
      }
    );

  useEffect(() => {
    load();
  }, []);

  const counts = useMemo(
    () => Object.fromEntries(FILTERS.map(([k]) => [k, (events || []).filter((e) => matches(e, k)).length])),
    [events]
  );

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (events || []).filter(
      (e) =>
        matches(e, filter) &&
        (!q ||
          [e.name, e.description, e.createdBy?.name, ...(e.subevents || []).map((s) => s.name)]
            .filter(Boolean)
            .some((v) => v.toLowerCase().includes(q)))
    );
  }, [events, filter, query]);

  const remove = async (event) => {
    const ok = await confirmDialog(
      `Delete "${event.name}"? It is hidden from everyone and registration stops. Registrations, attendance and certificates are kept, and you can restore it later.`,
      { title: "Delete event", confirmLabel: "Delete event", tone: "danger" }
    );
    if (!ok) return;
    setBusy(event._id);
    try {
      await api.delete(`/events/${event._id}`);
      toast.success("Event deleted");
      load();
    } catch (err) {
      toast.error(err?.response?.data?.message || "Delete failed");
    } finally {
      setBusy("");
    }
  };

  const restore = async (event) => {
    setBusy(event._id);
    try {
      await api.patch(`/events/${event._id}/restore`);
      toast.success("Event restored");
      load();
    } catch (err) {
      toast.error(err?.response?.data?.message || "Restore failed");
    } finally {
      setBusy("");
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="page-title">Manage Events</h1>
        <p className="text-muted">Edit any event&apos;s details, delete it, or restore a deleted one.</p>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search events, sub-events, organisers…"
          aria-label="Search events"
          className="input input-sm w-full sm:w-80"
        />
        {FILTERS.map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setFilter(key)}
            aria-pressed={filter === key}
            className={`chip ${filter === key ? "is-active" : ""}`}
          >
            {label} ({counts[key] || 0})
          </button>
        ))}
      </div>

      {events === null ? (
        <p>Loading events...</p>
      ) : !visible.length ? (
        <div className="rounded-xl border border-dashed border-line-strong p-8 text-center text-muted">No events found</div>
      ) : (
        <ul className="grid grid-cols-1 gap-4" aria-label="Events">
          {visible.map((event) => {
            const subs = (event.subevents || []).filter((s) => !s.deletedAt || event.deletedAt);
            return (
              <li key={event._id} className="min-w-0 rounded-xl border border-line bg-surface p-5 shadow-sm">
                <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-xl text-fg">{event.name}</h3>
                      {event.deletedAt ? <span className="badge badge-danger">Deleted</span> : <StatusBadge status={event.status} />}
                    </div>
                    {event.description && <p className="mt-1 line-clamp-2 text-sm text-muted">{event.description}</p>}
                    <dl className="mt-3 grid grid-cols-1 gap-x-6 gap-y-1 text-sm sm:grid-cols-2">
                      <div>
                        <dt className="inline text-muted">Days: </dt>
                        <dd className="inline text-fg-2">{fmtEventDays(event)}</dd>
                      </div>
                      <div>
                        <dt className="inline text-muted">Organiser: </dt>
                        <dd className="inline text-fg-2">{event.createdBy?.name || "—"}</dd>
                      </div>
                      <div>
                        <dt className="inline text-muted">Who can register: </dt>
                        <dd className="inline text-fg-2">{AUDIENCE_SHORT[event.audience || "open"]}</dd>
                      </div>
                      {event.deletedAt && (
                        <div>
                          <dt className="inline text-muted">Deleted: </dt>
                          <dd className="inline text-fg-2">
                            {fmtDateTime(event.deletedAt)}
                            {event.deletedBy?.name ? ` by ${event.deletedBy.name}` : ""}
                          </dd>
                        </div>
                      )}
                    </dl>
                  </div>

                  <div className="flex shrink-0 gap-2">
                    {event.deletedAt ? (
                      <button onClick={() => restore(event)} disabled={busy === event._id} className="btn btn-primary btn-sm">
                        {busy === event._id ? "Restoring…" : "Restore"}
                      </button>
                    ) : (
                      <>
                        <Link to={`/dashboard/admin/edit-event/${event._id}`} className="btn btn-primary btn-sm">
                          Edit
                        </Link>
                        <button onClick={() => remove(event)} disabled={busy === event._id} className="btn btn-danger btn-sm">
                          {busy === event._id ? "Deleting…" : "Delete"}
                        </button>
                      </>
                    )}
                  </div>
                </div>

                {subs.length > 0 && (
                  <div className="mt-4 overflow-x-auto border-t border-line pt-3">
                    <table className="min-w-full text-left text-sm">
                      <thead className="text-xs uppercase text-muted">
                        <tr>
                          <th className="py-1.5 pr-3">Sub-event</th>
                          <th className="py-1.5 pr-3">Status</th>
                          <th className="py-1.5 pr-3">Starts</th>
                          <th className="py-1.5 pr-3">Venue</th>
                          <th className="py-1.5 pr-3">Seats</th>
                          <th className="py-1.5">Fee</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-line">
                        {subs.map((s) => (
                          <tr key={s._id}>
                            <td className="py-1.5 pr-3 text-fg">
                              {s.name} <span className="text-xs capitalize text-muted">· {s.type}</span>
                            </td>
                            <td className="py-1.5 pr-3">
                              <StatusBadge status={s.status} />
                            </td>
                            <td className="whitespace-nowrap py-1.5 pr-3 text-fg-2">{fmtDateTime(s.startAt)}</td>
                            <td className="py-1.5 pr-3 text-fg-2">{s.venue?.name || "—"}</td>
                            <td className="py-1.5 pr-3 text-fg-2">{Number(s.maxParticipants) > 0 ? s.maxParticipants : "No limit"}</td>
                            <td className="py-1.5 text-fg-2">{Number(s.entryFee) > 0 ? `₹${s.entryFee}` : "Free"}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
