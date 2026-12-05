import { useEffect, useMemo, useState } from "react";
import toast from "react-hot-toast";
import { PaperClipIcon, TrashIcon } from "@heroicons/react/24/outline";
import { api, getErrorMessage } from "../services/api";
import { useAuth } from "../context/AuthContext";
import PageHeader from "../components/ui/PageHeader";
import Panel from "../components/ui/Panel";
import { SkeletonList } from "../components/ui/Skeleton";
import { AudienceBadge, Attachment } from "../components/AnnouncementCard";
import { ANNOUNCEMENTS_CHANGED } from "../components/NotificationBell";
import { AUDIENCE_LABELS, GROUP_LABELS, announcementScope, audienceOf } from "../utils/announcements";
import { confirmDialog } from "../utils/confirm";

/*
 * Department announcements, used by the HOD and by head coordinators.
 * The backend enforces who may post to which audience; this page only
 * offers the options the signed-in role is allowed to use.
 */

const AUDIENCES = [
  {
    value: "general",
    label: "Everyone",
    help: "Every user: students, coordinators, head coordinators, faculty and the HOD.",
    roles: ["hod", "head_coordinator"],
  },
  {
    value: "roles",
    label: "Selected groups",
    help: "One or more groups. Recipients are taken from users' roles at the moment you send it.",
    roles: ["hod", "head_coordinator"],
  },
  {
    value: "event",
    label: "Event",
    help: "Registered participants (including guests, by email) of one event or sub-event, plus its coordinators.",
    roles: ["hod", "head_coordinator"],
  },
  {
    value: "faculty_coordinators",
    label: "Faculty & coordinators",
    help: "Coordinators, faculty and HOD. Participants and guests never see it.",
    roles: ["hod"],
  },
  {
    value: "faculty_only",
    label: "Faculty only",
    help: "Faculty and HOD only. Students, coordinators and guests never see it.",
    roles: ["hod"],
  },
];

const GROUPS_FOR = {
  hod: ["participant", "coordinator", "head_coordinator", "hod"],
  head_coordinator: ["participant", "coordinator", "head_coordinator"],
};

const EMPTY = { title: "", message: "", audience: "general", groups: [], eventId: "", subeventId: "", sendEmail: false, later: false, scheduledFor: "" };

// <input type="datetime-local"> value for a date
const localInput = (d) => {
  const x = new Date(d);
  x.setMinutes(x.getMinutes() - x.getTimezoneOffset());
  return x.toISOString().slice(0, 16);
};

export default function HodAnnouncements() {
  const { user } = useAuth();
  const role = user?.role;
  const isHod = role === "hod";
  const audiences = AUDIENCES.filter((a) => a.roles.includes(role));
  const groups = GROUPS_FOR[role] || [];

  const [form, setForm] = useState(EMPTY);
  const [minWhen] = useState(() => localInput(Date.now() + 60000));
  const [file, setFile] = useState(null);
  const [fileKey, setFileKey] = useState(0);
  const [events, setEvents] = useState([]);
  const [announcements, setAnnouncements] = useState([]);
  const [filter, setFilter] = useState("all");
  const [loading, setLoading] = useState(false);
  const [listLoading, setListLoading] = useState(true);
  const [refreshKey, setRefreshKey] = useState(0);
  const loadAnnouncements = () => setRefreshKey((k) => k + 1);

  useEffect(() => {
    let active = true;
    // HOD: every announcement. Head coordinator: their sent history.
    api
      .get(isHod ? "/announcements" : "/announcements/sent")
      .then((res) => active && setAnnouncements(isHod ? res.data || [] : res.data.announcements || []))
      .catch(async (err) => toast.error(await getErrorMessage(err, "Could not load announcements")))
      .finally(() => active && setListLoading(false));
    return () => {
      active = false;
    };
  }, [refreshKey, isHod]);

  useEffect(() => {
    api
      .get("/events/public")
      .then(({ data }) => setEvents(data.events || []))
      .catch(() => setEvents([]));
  }, []);

  const selectedEvent = useMemo(() => events.find((e) => e._id === form.eventId), [events, form.eventId]);
  const set = (patch) => setForm((f) => ({ ...f, ...patch }));
  const toggleGroup = (g) =>
    set({ groups: form.groups.includes(g) ? form.groups.filter((x) => x !== g) : [...form.groups, g] });
  const canEmail = form.audience === "general" || form.audience === "roles";

  const submit = async (e) => {
    e.preventDefault();
    if (!form.title.trim() || !form.message.trim()) return toast.error("Title and message are required");
    if (form.audience === "event" && !form.eventId) return toast.error("Choose an event");
    if (form.audience === "roles" && form.groups.length === 0) return toast.error("Choose at least one group");

    const target =
      form.audience === "event"
        ? form.subeventId
          ? `participants of "${selectedEvent?.subevents.find((s) => s._id === form.subeventId)?.name}"`
          : `all participants of "${selectedEvent?.name}"`
        : form.audience === "roles"
          ? form.groups.map((g) => GROUP_LABELS[g]).join(", ")
          : AUDIENCES.find((a) => a.value === form.audience).label;
    if (form.later && (!form.scheduledFor || new Date(form.scheduledFor) <= new Date())) return toast.error("Choose a future time");
    const emailNote = canEmail && form.sendEmail ? " Recipients will also get an email." : "";
    const whenNote = form.later ? ` It will be published on ${new Date(form.scheduledFor).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}.` : "";
    if (
      !(await confirmDialog(`${form.later ? "Schedule" : "Send"} this announcement to: ${target}?${emailNote}${whenNote}`, {
        title: form.later ? "Schedule announcement" : "Send announcement",
        confirmLabel: form.later ? "Schedule" : "Send",
        tone: "primary",
      }))
    )
      return;

    const fields = {
      title: form.title,
      message: form.message,
      audience: form.audience,
      ...(form.audience === "event"
        ? form.subeventId
          ? { subeventId: form.subeventId }
          : { eventId: form.eventId }
        : {}),
      ...(form.audience === "roles" ? { targetRoles: form.groups } : {}),
      ...(canEmail ? { sendEmail: form.sendEmail } : {}),
      ...(form.later ? { scheduledFor: new Date(form.scheduledFor).toISOString() } : {}),
    };

    let body = fields;
    if (file) {
      body = new FormData();
      Object.entries(fields).forEach(([k, v]) => body.append(k, Array.isArray(v) ? JSON.stringify(v) : String(v)));
      body.append("attachment", file);
    }

    try {
      setLoading(true);
      const { data } = await api.post("/announcements", body, file ? { headers: { "Content-Type": "multipart/form-data" } } : undefined);
      const reach = data.recipientCount ? ` to ${data.recipientCount} user(s)` : "";
      toast.success(
        data.state === "scheduled"
          ? "Announcement scheduled"
          : data.guestsNotified
            ? `Announcement posted (emailed ${data.guestsNotified} guest(s))`
            : `Announcement sent${reach}`
      );
      setForm((f) => ({ ...f, title: "", message: "", sendEmail: false, later: false, scheduledFor: "" }));
      setFile(null);
      setFileKey((k) => k + 1);
      loadAnnouncements();
      window.dispatchEvent(new Event(ANNOUNCEMENTS_CHANGED));
    } catch (err) {
      toast.error(await getErrorMessage(err, "Failed to post announcement"));
    } finally {
      setLoading(false);
    }
  };

  const deleteAnnouncement = async (id) => {
    if (!(await confirmDialog("Delete this announcement? Recipients will no longer see it.", { title: "Delete announcement", confirmLabel: "Delete", tone: "danger" })))
      return;
    try {
      await api.delete(`/announcements/${id}`);
      toast.success("Announcement deleted");
      loadAnnouncements();
      window.dispatchEvent(new Event(ANNOUNCEMENTS_CHANGED));
    } catch (err) {
      toast.error(await getErrorMessage(err, "Delete failed"));
    }
  };

  const visible = announcements.filter((a) => filter === "all" || audienceOf(a) === filter);

  return (
    <div className="space-y-6">
      <PageHeader
        index="//"
        eyebrow="Communicate"
        title="Announcements"
        description={
          isHod
            ? "Send announcements to everyone, selected groups or one event. Recipients see them in their dashboard and can get an email."
            : "Send announcements to everyone, participants, coordinators or head coordinators. Your sent history is on the right."
        }
      />

      <div className="grid gap-6 xl:grid-cols-[1fr_1.05fr]">
        <Panel eyebrow="Compose" title="New announcement">
          <form onSubmit={submit} className="space-y-5">
            <fieldset>
              <legend className="field-label mb-2">Target audience</legend>
              <div className="grid gap-2 sm:grid-cols-2">
                {audiences.map((a) => (
                  <label
                    key={a.value}
                    className={`cursor-pointer border p-3 text-sm transition-colors ${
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

            {form.audience === "roles" && (
              <fieldset className="animate-fade-up">
                <legend className="field-label mb-2">
                  Groups <span className="text-accent-text">*</span>
                </legend>
                <div className="flex flex-wrap gap-2">
                  {groups.map((g) => (
                    <label key={g} className={`chip cursor-pointer ${form.groups.includes(g) ? "is-active" : ""}`}>
                      <input type="checkbox" className="sr-only" checked={form.groups.includes(g)} onChange={() => toggleGroup(g)} />
                      {GROUP_LABELS[g]}
                    </label>
                  ))}
                </div>
                <p className="mt-1.5 text-[12.5px] text-muted">Coordinators includes faculty coordinators.</p>
              </fieldset>
            )}

            {form.audience === "event" && (
              <div className="grid animate-fade-up gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="an-event" className="field-label mb-2">
                    Event
                  </label>
                  <select id="an-event" value={form.eventId} onChange={(e) => set({ eventId: e.target.value, subeventId: "" })} className="input w-full">
                    <option value="">Select event</option>
                    {events.map((e) => (
                      <option key={e._id} value={e._id}>
                        {e.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="an-sub" className="field-label mb-2">
                    Sub-event
                  </label>
                  <select
                    id="an-sub"
                    value={form.subeventId}
                    onChange={(e) => set({ subeventId: e.target.value })}
                    disabled={!selectedEvent}
                    className="input w-full"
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
              <label htmlFor="an-title" className="field-label mb-2">
                Title
              </label>
              <input
                id="an-title"
                type="text"
                value={form.title}
                maxLength={150}
                onChange={(e) => set({ title: e.target.value })}
                placeholder="Announcement title"
                className="input w-full"
                required
              />
            </div>

            <div>
              <label htmlFor="an-message" className="field-label mb-2">
                Message
              </label>
              <textarea
                id="an-message"
                rows={6}
                value={form.message}
                maxLength={5000}
                onChange={(e) => set({ message: e.target.value })}
                placeholder="Write the announcement…"
                className="input w-full resize-y"
                required
              />
              <p className="mt-1 text-right font-mono text-[11px] text-faint">{form.message.length} / 5000</p>
            </div>

            <div>
              <label htmlFor="an-file" className="field-label mb-2 flex items-center gap-2">
                <PaperClipIcon className="h-4 w-4" aria-hidden="true" /> Attachment <span className="normal-case text-faint">(optional · PDF, PNG or JPG · 5 MB)</span>
              </label>
              <input
                key={fileKey}
                id="an-file"
                type="file"
                accept="application/pdf,image/png,image/jpeg"
                onChange={(e) => setFile(e.target.files?.[0] || null)}
                className="input w-full"
              />
            </div>

            {canEmail && (
              <label className="flex cursor-pointer items-start gap-3 text-sm">
                <input type="checkbox" checked={form.sendEmail} onChange={(e) => set({ sendEmail: e.target.checked })} className="mt-1" />
                <span>
                  Also send it by email
                  <span className="block text-xs text-muted">Uses the department mail account. Recipients are BCC'd.</span>
                </span>
              </label>
            )}

            <div className="space-y-2">
              <label className="flex cursor-pointer items-center gap-3 text-sm">
                <input
                  type="checkbox"
                  checked={form.later}
                  onChange={(e) =>
                    set({ later: e.target.checked, scheduledFor: form.scheduledFor || localInput(Date.now() + 3600000) })
                  }
                />
                Send later
              </label>
              {form.later && (
                <div className="animate-fade-up">
                  <label htmlFor="an-when" className="field-label">
                    Publish on
                  </label>
                  <input
                    id="an-when"
                    type="datetime-local"
                    value={form.scheduledFor}
                    min={minWhen}
                    onChange={(e) => set({ scheduledFor: e.target.value })}
                    className="input mt-1 w-full sm:w-72"
                  />
                  <p className="mt-1 text-xs text-muted">
                    Hidden from recipients until then. Group recipients are worked out when it is published (up to 60 days ahead).
                  </p>
                </div>
              )}
            </div>

            <div className="flex justify-end">
              <button type="submit" disabled={loading} className="btn btn-primary">
                {loading ? "Saving…" : form.later ? "Schedule announcement" : "Send announcement"}
              </button>
            </div>
          </form>
        </Panel>

        <Panel
          eyebrow={isHod ? "All" : "History"}
          title={isHod ? "All announcements" : "Sent by you"}
          action={
            <select value={filter} onChange={(e) => setFilter(e.target.value)} className="input input-sm" aria-label="Filter by audience">
              <option value="all">All audiences</option>
              {Object.entries(AUDIENCE_LABELS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          }
        >
          <div className="space-y-3">
            {listLoading ? (
              <SkeletonList rows={3} />
            ) : visible.length === 0 ? (
              <p className="text-sm text-muted">No announcements yet.</p>
            ) : (
              visible.map((a) => {
                const scope = announcementScope(a);
                const reach = audienceOf(a) === "roles" || audienceOf(a) === "general";
                return (
                  <article key={a._id} className="border border-line bg-surface-2 p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="font-sans text-[16px] font-semibold normal-case tracking-normal text-fg">{a.title}</h3>
                          <AudienceBadge announcement={a} />
                          {a.state === "scheduled" && (
                            <span className="badge badge-warn">
                              Scheduled · {new Date(a.scheduledFor).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}
                            </span>
                          )}
                        </div>
                        {scope && <p className="meta mt-1">For: {scope}</p>}
                      </div>
                      {(isHod || String(a.createdBy?._id) === String(user?._id || user?.id)) && (
                        <button
                          type="button"
                          onClick={() => deleteAnnouncement(a._id)}
                          className="btn btn-ghost btn-icon btn-sm shrink-0 text-danger"
                          aria-label={`Delete ${a.title}`}
                        >
                          <TrashIcon className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                    <p className="mt-2 line-clamp-4 whitespace-pre-line text-sm text-fg-2">{a.message}</p>
                    <Attachment attachment={a.attachment} />
                    <p className="mt-3 font-mono text-[10.5px] uppercase tracking-[0.12em] text-muted">
                      {a.createdBy?.name || "HOD"}
                      {a.createdBy?.role && ` (${a.createdBy.role.replace(/_/g, " ")})`} ·{" "}
                      {new Date(a.createdAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}
                      {reach && a.recipientCount ? ` · ${a.recipientCount} recipients` : ""}
                      {` · ${a.readCount || 0} read`}
                      {a.emailRequested ? ` · emailed${a.emailedCount ? ` ${a.emailedCount}` : ""}` : ""}
                    </p>
                  </article>
                );
              })
            )}
          </div>
        </Panel>
      </div>
    </div>
  );
}
