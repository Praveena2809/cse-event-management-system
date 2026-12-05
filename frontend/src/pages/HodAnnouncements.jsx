import { useEffect, useMemo, useState } from "react";
import toast from "react-hot-toast";
import { api, getErrorMessage } from "../services/api";
import { AudienceBadge } from "../components/AnnouncementCard";
import { AUDIENCE_LABELS, announcementScope, audienceOf } from "../utils/announcements";
import { confirmDialog } from "../utils/confirm";

// Who sees each audience (enforced by the backend)
const AUDIENCES = [
  {
    value: "general",
    label: "General",
    help: "Every logged-in user: students, coordinators and faculty.",
  },
  {
    value: "event",
    label: "Event",
    help: "Registered participants (including guests, by email) of one event or sub-event, plus its coordinators.",
  },
  {
    value: "faculty_coordinators",
    label: "Faculty & coordinators",
    help: "Coordinators, faculty and HOD. Participants and guests never see it.",
  },
  {
    value: "faculty_only",
    label: "Faculty only",
    help: "Faculty and HOD only. Students, coordinators and guests never see it.",
  },
];

const fieldClass = "input";

export default function HodAnnouncements() {
  const [form, setForm] = useState({ title: "", message: "", audience: "general", eventId: "", subeventId: "" });
  const [events, setEvents] = useState([]);
  const [announcements, setAnnouncements] = useState([]);
  const [filter, setFilter] = useState("all");
  const [loading, setLoading] = useState(false);
  const [listLoading, setListLoading] = useState(true);
  const [refreshKey, setRefreshKey] = useState(0);
  const loadAnnouncements = () => setRefreshKey((k) => k + 1);

  useEffect(() => {
    let active = true;
    api
      .get("/announcements")
      .then((res) => active && setAnnouncements(res.data || []))
      .catch(async (err) => toast.error(await getErrorMessage(err, "Could not load announcements")))
      .finally(() => active && setListLoading(false));
    return () => {
      active = false;
    };
  }, [refreshKey]);

  useEffect(() => {
    api
      .get("/events/public")
      .then(({ data }) => setEvents(data.events || []))
      .catch(() => setEvents([]));
  }, []);

  const selectedEvent = useMemo(() => events.find((e) => e._id === form.eventId), [events, form.eventId]);
  const set = (patch) => setForm((f) => ({ ...f, ...patch }));

  const submit = async (e) => {
    e.preventDefault();
    if (!form.title.trim() || !form.message.trim()) return toast.error("Title and message are required");
    if (form.audience === "event" && !form.eventId) return toast.error("Choose an event");

    const target =
      form.audience === "event"
        ? form.subeventId
          ? `participants of "${selectedEvent?.subevents.find((s) => s._id === form.subeventId)?.name}"`
          : `all participants of "${selectedEvent?.name}"`
        : AUDIENCES.find((a) => a.value === form.audience).label;
    if (!(await confirmDialog(`Post this announcement to: ${target}?`, { tone: "primary" }))) return;

    try {
      setLoading(true);
      const { data } = await api.post("/announcements", {
        title: form.title,
        message: form.message,
        audience: form.audience,
        ...(form.audience === "event"
          ? form.subeventId
            ? { subeventId: form.subeventId }
            : { eventId: form.eventId }
          : {}),
      });
      toast.success(
        data.guestsNotified ? `Announcement posted (emailed ${data.guestsNotified} guest(s))` : "Announcement posted"
      );
      setForm((f) => ({ ...f, title: "", message: "" }));
      loadAnnouncements();
    } catch (err) {
      toast.error(await getErrorMessage(err, "Failed to post announcement"));
    } finally {
      setLoading(false);
    }
  };

  const deleteAnnouncement = async (id) => {
    if (!(await confirmDialog("Delete this announcement?", { tone: "danger" }))) return;
    try {
      await api.delete(`/announcements/${id}`);
      toast.success("Announcement deleted");
      loadAnnouncements();
    } catch (err) {
      toast.error(await getErrorMessage(err, "Delete failed"));
    }
  };

  const visible = announcements.filter((a) => filter === "all" || audienceOf(a) === filter);

  return (
    <div className="min-h-screen bg-bg p-4 text-fg sm:p-6">
      <div className="mx-auto grid max-w-6xl gap-6 lg:grid-cols-2">
        {/* Left - Form */}
        <div className="rounded-2xl border border-line bg-surface p-6">
          <h1 className="page-title mb-2">Create Announcement</h1>
          <p className="mb-6 text-muted">Choose who should receive it.</p>

          <form onSubmit={submit} className="space-y-5">
            <fieldset>
              <legend className="mb-2 block text-sm font-medium">Audience</legend>
              <div className="grid gap-2 sm:grid-cols-2">
                {AUDIENCES.map((a) => (
                  <label
                    key={a.value}
                    className={`cursor-pointer rounded-xl border p-3 text-sm ${
                      form.audience === a.value ? "border-accent bg-accent-soft" : "border-line bg-surface-2 hover:border-line-strong"
                    }`}
                  >
                    <input
                      type="radio"
                      name="audience"
                      value={a.value}
                      checked={form.audience === a.value}
                      onChange={() => set({ audience: a.value })}
                      className="mr-2"
                    />
                    <span className="font-semibold">{a.label}</span>
                    <span className="mt-1 block text-xs text-muted">{a.help}</span>
                  </label>
                ))}
              </div>
            </fieldset>

            {form.audience === "event" && (
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="field-label mb-2">Event</label>
                  <select value={form.eventId} onChange={(e) => set({ eventId: e.target.value, subeventId: "" })} className={fieldClass}>
                    <option value="">Select event</option>
                    {events.map((e) => (
                      <option key={e._id} value={e._id}>
                        {e.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="field-label mb-2">Sub-event</label>
                  <select
                    value={form.subeventId}
                    onChange={(e) => set({ subeventId: e.target.value })}
                    disabled={!selectedEvent}
                    className={fieldClass}
                  >
                    <option value="">All sub-events</option>
                    {(selectedEvent?.subevents || []).map((s) => (
                      <option key={s._id} value={s._id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}

            <div>
              <label className="field-label mb-2">Title</label>
              <input
                type="text"
                value={form.title}
                maxLength={150}
                onChange={(e) => set({ title: e.target.value })}
                placeholder="Announcement title"
                className={fieldClass}
                required
              />
            </div>

            <div>
              <label className="field-label mb-2">Message</label>
              <textarea
                rows={6}
                value={form.message}
                maxLength={5000}
                onChange={(e) => set({ message: e.target.value })}
                placeholder="Write announcement..."
                className={fieldClass}
                required
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="btn btn-primary"
            >
              {loading ? "Posting..." : "Post Announcement"}
            </button>
          </form>
        </div>

        {/* Right - Announcements */}
        <div className="rounded-2xl border border-line bg-surface p-6">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-2xl">All Announcements</h2>
            <select value={filter} onChange={(e) => setFilter(e.target.value)} className="input">
              <option value="all">All audiences</option>
              {Object.entries(AUDIENCE_LABELS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-4">
            {listLoading ? (
              <p className="text-muted">Loading...</p>
            ) : visible.length === 0 ? (
              <p className="text-muted">No announcements yet</p>
            ) : (
              visible.map((a) => (
                <div key={a._id} className="rounded-xl border border-line bg-surface-2 p-4">
                  <div className="flex items-start justify-between gap-4">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-lg text-fg">📢 {a.title}</h3>
                        <AudienceBadge announcement={a} />
                      </div>
                      {announcementScope(a) && <p className="mt-1 text-xs text-warn">For: {announcementScope(a)}</p>}
                      <p className="mt-2 whitespace-pre-line text-muted">{a.message}</p>
                      <p className="mt-3 text-sm text-muted">
                        Posted by {a.createdBy?.name || "HOD"}
                        {a.createdBy?.role && ` (${a.createdBy.role})`} ·{" "}
                        {new Date(a.createdAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}
                      </p>
                    </div>
                    <button
                      onClick={() => deleteAnnouncement(a._id)}
                      className="btn btn-danger shrink-0"
                    >
                      🗑 Delete
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
