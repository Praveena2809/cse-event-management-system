import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import { api, getErrorMessage } from "../services/api";
import { useAuth } from "../context/AuthContext";
import { AudienceBadge } from "../components/AnnouncementCard";
import { announcementScope } from "../utils/announcements";
import { confirmDialog } from "../utils/confirm";

/*
 * Coordinators / faculty post event announcements for events they manage.
 * Recipients: registered participants of the whole event or one sub-event
 * (guests are emailed). The backend checks that the user manages the target.
 */

const fieldClass = "input";

export default function CoordinatorAnnouncements() {
  const { user } = useAuth();
  const [events, setEvents] = useState([]);
  const [announcements, setAnnouncements] = useState([]);
  const [target, setTarget] = useState(""); // "event:<id>" | "sub:<id>"
  const [title, setTitle] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);
  const [tab, setTab] = useState("mine");
  const [refreshKey, setRefreshKey] = useState(0);
  const loadAnnouncements = () => setRefreshKey((k) => k + 1);

  useEffect(() => {
    let active = true;
    api
      .get("/announcements")
      .then((res) => active && setAnnouncements(res.data || []))
      .catch(async (err) => toast.error(await getErrorMessage(err, "Failed to load announcements")));
    return () => {
      active = false;
    };
  }, [refreshKey]);

  useEffect(() => {
    api
      .get("/events/me/list")
      .then(({ data }) => setEvents((data.events || []).filter((e) => e.status !== "cancelled")))
      .catch(async (err) => toast.error(await getErrorMessage(err, "Failed to load events")));
  }, []);

  const describeTarget = () => {
    const [kind, id] = target.split(":");
    if (kind === "event") return `all participants of "${events.find((e) => e._id === id)?.name}"`;
    for (const e of events) {
      const s = (e.subevents || []).find((x) => x._id === id);
      if (s) return `participants of "${s.name}" (${e.name})`;
    }
    return "the selected event";
  };

  const submit = async (e) => {
    e.preventDefault();
    if (!target) return toast.error("Please select an event");
    if (!title.trim() || !message.trim()) return toast.error("Title and message are required");
    if (!(await confirmDialog(`Send this announcement to ${describeTarget()}?`, { tone: "primary" }))) return;

    const [kind, id] = target.split(":");
    try {
      setLoading(true);
      const { data } = await api.post("/announcements", {
        title,
        message,
        audience: "event",
        ...(kind === "event" ? { eventId: id } : { subeventId: id }),
      });
      toast.success(
        data.guestsNotified ? `Announcement posted (emailed ${data.guestsNotified} guest(s))` : "Announcement posted"
      );
      setTitle("");
      setMessage("");
      setTarget("");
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

  const isMine = (a) => String(a.createdBy?._id) === String(user?.id);
  const mine = announcements.filter(isMine);
  const received = announcements.filter((a) => !isMine(a));
  const list = tab === "mine" ? mine : received;

  return (
    <div className="min-h-screen bg-bg p-4 text-fg sm:p-6">
      <div className="mx-auto grid max-w-6xl gap-6 lg:grid-cols-2">
        {/* Left - Form */}
        <div className="rounded-2xl border border-line bg-surface p-6">
          <h1 className="page-title mb-2">Event Announcement</h1>
          <p className="mb-6 text-muted">
            Sent only to participants registered for the selected event or sub-event. Guest participants are also
            emailed.
          </p>

          <form onSubmit={submit} className="space-y-5">
            <div>
              <label className="field-label mb-2">Send to</label>
              <select value={target} onChange={(e) => setTarget(e.target.value)} className={fieldClass} required>
                <option value="">Select event</option>
                {events.map((event) => (
                  <optgroup key={event._id} label={event.name}>
                    <option value={`event:${event._id}`}>{event.name} — all sub-events</option>
                    {(event.subevents || []).map((s) => (
                      <option key={s._id} value={`sub:${s._id}`}>
                        {event.name} — {s.name}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
            </div>

            <div>
              <label className="field-label mb-2">Title</label>
              <input
                type="text"
                value={title}
                maxLength={150}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Announcement title"
                className={fieldClass}
                required
              />
            </div>

            <div>
              <label className="field-label mb-2">Message</label>
              <textarea
                rows={6}
                value={message}
                maxLength={5000}
                onChange={(e) => setMessage(e.target.value)}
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
          <div className="mb-5 flex gap-2">
            {[
              ["mine", `Posted by me (${mine.length})`],
              ["received", `Received (${received.length})`],
            ].map(([key, label]) => (
              <button
                key={key}
                onClick={() => setTab(key)}
                className={`chip ${
                  tab === key ? "is-active" : ""
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="space-y-4">
            {list.length === 0 ? (
              <p className="text-muted">No announcements yet</p>
            ) : (
              list.map((a) => (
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
                        Posted by {a.createdBy?.name || "Unknown"} ·{" "}
                        {new Date(a.createdAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}
                      </p>
                    </div>
                    {isMine(a) && (
                      <button
                        onClick={() => deleteAnnouncement(a._id)}
                        className="btn btn-danger shrink-0"
                      >
                        🗑 Delete
                      </button>
                    )}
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
