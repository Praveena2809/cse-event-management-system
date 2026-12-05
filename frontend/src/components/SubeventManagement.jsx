import { useState } from "react";
import toast from "react-hot-toast";
import { api, getErrorMessage } from "../services/api";
import WorkshopResults from "./WorkshopResults";
import { confirmDialog } from "../utils/confirm";

/*
 * Per-subevent coordinator tools shown in "My Events":
 *  - status chips for guest registration and the workshop test
 *  - guest registration settings (window + extra questions)
 *  - workshop test & results
 *  - participant list with a Students / Guests filter
 */

const inputClass = "input";

const toLocalInput = (d) => {
  if (!d) return "";
  const date = new Date(d);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
};
const fmt = (d) => (d ? new Date(d).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" }) : "");

const guestWindow = (sub) => {
  const g = sub.guestRegistration || {};
  const now = new Date();
  if (!g.enabled) return ["Guests: off", ""];
  if (g.opensAt && now < new Date(g.opensAt))
    return [`Guests: opens ${fmt(g.opensAt)}`, "badge-warn"];
  if ((g.closesAt && now > new Date(g.closesAt)) || sub.registrationsClosed || new Date(sub.endAt) < now)
    return ["Guests: closed", "badge-danger"];
  return [`Guests: open until ${fmt(g.closesAt)}`, "badge-success"];
};

function Chip({ children, className }) {
  return <span className={`badge ${className}`}>{children}</span>;
}

function GuestSettings({ sub, onSaved }) {
  const g = sub.guestRegistration || {};
  const [form, setForm] = useState({
    enabled: !!g.enabled,
    opensAt: toLocalInput(g.opensAt),
    closesAt: toLocalInput(g.closesAt),
    extraFields: (g.extraFields || []).map((f) => ({ ...f })),
  });
  const [saving, setSaving] = useState(false);
  const paid = Number(sub.entryFee) > 0;
  const link = `${window.location.origin}/guest/register/${sub._id}`;

  const save = async () => {
    if (form.enabled) {
      if (!form.opensAt || !form.closesAt) return toast.error("Choose when guest registration opens and closes");
      if (new Date(form.closesAt) <= new Date(form.opensAt)) return toast.error("Closing must be after opening");
      if (new Date(form.closesAt) > new Date(sub.endAt)) return toast.error("Guest registration must close before the event ends");
      if (form.extraFields.some((f) => !f.label.trim())) return toast.error("Every extra question needs a label");
    } else if (g.enabled && !(await confirmDialog("Turn off guest registration? Existing guest registrations are kept.", { tone: "danger" }))) {
      return;
    }
    try {
      setSaving(true);
      await api.patch(`/events/subevents/${sub._id}/guest-registration`, {
        enabled: form.enabled,
        opensAt: form.opensAt ? new Date(form.opensAt).toISOString() : null,
        closesAt: form.closesAt ? new Date(form.closesAt).toISOString() : null,
        extraFields: form.extraFields.map((f) => ({ label: f.label.trim(), required: !!f.required })),
      });
      toast.success(form.enabled ? "Guest registration saved" : "Guest registration turned off");
      onSaved();
    } catch (err) {
      toast.error(await getErrorMessage(err, "Could not save guest settings"));
    } finally {
      setSaving(false);
    }
  };

  if (paid) {
    return (
      <p className="rounded-xl border border-line p-4 text-sm text-muted">
        Guest registration is only available for free sub-events.
      </p>
    );
  }

  return (
    <div className="space-y-3 rounded-xl border border-line p-4">
      <div>
        <p className="font-semibold text-fg">Guest registration (other colleges)</p>
        <p className="text-xs text-muted">
          Guests register without an account and get their QR code, announcements and certificate through a private
          email link. Capacity is shared with students.
        </p>
      </div>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={form.enabled} onChange={(e) => setForm((f) => ({ ...f, enabled: e.target.checked }))} />
        Allow guest registration
      </label>

      {form.enabled && (
        <>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="text-xs text-muted">Opens</label>
              <input type="datetime-local" value={form.opensAt} onChange={(e) => setForm((f) => ({ ...f, opensAt: e.target.value }))} className={inputClass} />
            </div>
            <div>
              <label className="text-xs text-muted">Closes (before {fmt(sub.endAt)})</label>
              <input type="datetime-local" value={form.closesAt} onChange={(e) => setForm((f) => ({ ...f, closesAt: e.target.value }))} className={inputClass} />
            </div>
          </div>

          <div className="space-y-2">
            <p className="text-xs text-muted">
              Extra questions (optional). Name, email, phone and college are always asked.
            </p>
            {form.extraFields.map((f, i) => (
              <div key={i} className="flex items-center gap-2">
                <input
                  value={f.label}
                  maxLength={100}
                  placeholder="e.g. Department"
                  onChange={(e) =>
                    setForm((s) => {
                      const extraFields = [...s.extraFields];
                      extraFields[i] = { ...extraFields[i], label: e.target.value };
                      return { ...s, extraFields };
                    })
                  }
                  className={inputClass}
                />
                <label className="flex shrink-0 items-center gap-1 text-xs">
                  <input
                    type="checkbox"
                    checked={!!f.required}
                    onChange={(e) =>
                      setForm((s) => {
                        const extraFields = [...s.extraFields];
                        extraFields[i] = { ...extraFields[i], required: e.target.checked };
                        return { ...s, extraFields };
                      })
                    }
                  />
                  Required
                </label>
                <button
                  onClick={() => setForm((s) => ({ ...s, extraFields: s.extraFields.filter((_, j) => j !== i) }))}
                  className="shrink-0 text-xs font-medium text-danger hover:underline"
                >
                  Remove
                </button>
              </div>
            ))}
            {form.extraFields.length < 10 && (
              <button
                onClick={() => setForm((s) => ({ ...s, extraFields: [...s.extraFields, { label: "", required: false }] }))}
                className="link text-xs"
              >
                + Add question
              </button>
            )}
          </div>
        </>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <button
          onClick={save}
          disabled={saving}
          className="btn btn-primary"
        >
          {saving ? "Saving..." : "Save guest settings"}
        </button>
        {g.enabled && (
          <button
            onClick={() => navigator.clipboard?.writeText(link).then(() => toast.success("Guest link copied"))}
            className="link text-xs"
          >
            Copy guest registration link
          </button>
        )}
      </div>
    </div>
  );
}

function ParticipantList({ registrations }) {
  const [filter, setFilter] = useState("all");
  const guests = registrations.filter((r) => r.isGuest);
  const students = registrations.filter((r) => !r.isGuest);
  const list = filter === "guest" ? guests : filter === "student" ? students : registrations;

  return (
    <div className="space-y-2 rounded-xl border border-line p-4">
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <p className="mr-2 text-sm font-semibold text-fg">Participants</p>
        {[
          ["all", `All (${registrations.length})`],
          ["student", `Students (${students.length})`],
          ["guest", `Guests (${guests.length})`],
        ].map(([key, label]) => (
          <button
            key={key}
            onClick={() => setFilter(key)}
            className={`chip ${
              filter === key ? "is-active" : ""
            }`}
          >
            {label}
          </button>
        ))}
      </div>
      {list.length === 0 ? (
        <p className="text-sm text-muted">No participants in this view.</p>
      ) : (
        <div className="max-h-80 overflow-auto">
          <table className="min-w-full text-left text-sm">
            <thead className="text-xs uppercase text-muted">
              <tr>
                <th className="py-2 pr-3">Name</th>
                <th className="py-2 pr-3">Email</th>
                <th className="py-2 pr-3">Reg. no / College</th>
                <th className="py-2">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {list.map((r) => (
                <tr key={r._id}>
                  <td className="py-2 pr-3 font-medium text-fg">
                    {r.isGuest ? r.guest?.name : r.participant?.name}{" "}
                    {r.isGuest && (
                      <span className="rounded bg-accent-soft px-1.5 py-0.5 text-[10px] font-semibold text-accent-text">
                        GUEST
                      </span>
                    )}
                  </td>
                  <td className="py-2 pr-3 text-muted">
                    {r.isGuest ? r.guest?.email || "(removed)" : r.participant?.email}
                  </td>
                  <td className="py-2 pr-3 text-muted">
                    {r.isGuest ? r.guest?.collegeName : r.participant?.registerNumber}
                  </td>
                  <td className="py-2 text-xs capitalize text-muted">{r.status}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export default function SubeventManagement({ sub, registrations, onUpdated }) {
  const [panel, setPanel] = useState("");
  if (sub.status === "cancelled") return null;

  const [guestLabel, guestClass] = guestWindow(sub);
  const isWorkshop = sub.type === "workshop";
  const testRequired = isWorkshop && sub.certificateSettings?.testRequired;
  const toggle = (name) => setPanel((p) => (p === name ? "" : name));

  return (
    <div className="mt-4 space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <Chip className={guestClass}>{guestLabel}</Chip>
        {isWorkshop && (
          <Chip
            className={
              testRequired
                ? "badge-accent"
                : ""
            }
          >
            {testRequired
              ? `Test required · pass ${sub.certificateSettings.passMarks}/${sub.certificateSettings.maxMarks}`
              : "No test required"}
          </Chip>
        )}
        <button
          onClick={() => toggle("guest")}
          className="btn btn-ghost btn-sm"
        >
          {panel === "guest" ? "Hide guest settings" : "Guest registration"}
        </button>
        {isWorkshop && (
          <button
            onClick={() => toggle("test")}
            className="btn btn-ghost btn-sm"
          >
            {panel === "test" ? "Hide test & results" : "Test & results"}
          </button>
        )}
      </div>

      {panel === "guest" && (
        <GuestSettings
          sub={sub}
          onSaved={() => {
            setPanel("");
            onUpdated();
          }}
        />
      )}
      {panel === "test" && <WorkshopResults subeventId={sub._id} />}
      {registrations && <ParticipantList registrations={registrations} />}
    </div>
  );
}
