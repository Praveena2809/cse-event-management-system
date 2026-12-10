import { useCallback, useEffect, useState } from "react";
import toast from "react-hot-toast";
import { ClockIcon, HandRaisedIcon, MapPinIcon } from "@heroicons/react/24/outline";
import { Link, useNavigate } from "react-router-dom";
import { api, saveBlob } from "../services/api";
import PageHeader from "../components/ui/PageHeader";
import Panel from "../components/ui/Panel";
import Stat from "../components/ui/Stat";
import EmptyState from "../components/ui/EmptyState";
import StatusBadge from "../components/ui/StatusBadge";
import { SkeletonList } from "../components/ui/Skeleton";
import { confirmDialog } from "../utils/confirm";
import { fmtDateTime, fmtTime } from "../utils/format";

const TASK_LABEL = { attendance: "Take attendance", certificates: "Make certificates" };

// what the student sees for one of their requests
function RequestBadge({ signup }) {
  if (signup.approval === "pending") return <span className="badge badge-warn">Waiting for approval</span>;
  if (signup.approval === "rejected") return <span className="badge">Not accepted</span>;
  if (signup.status === "signed_up") return <span className="badge badge-success">Accepted</span>;
  return <StatusBadge status={signup.status} />;
}

// Students: volunteer for department events, do the tasks the event team
// gives them, and collect volunteer certificates.
export default function Volunteering() {
  const [state, setState] = useState({ loading: true, slots: [], mine: [], totalHours: 0, tasks: [] });
  const [busy, setBusy] = useState(null);
  const navigate = useNavigate();

  const load = useCallback(
    () =>
      Promise.all([api.get("/volunteers/slots"), api.get("/volunteers/me"), api.get("/volunteers/tasks")]).then(
        ([{ data: open }, { data: me }, { data: t }]) =>
          setState({
            loading: false,
            slots: open.slots || [],
            mine: me.signups || [],
            totalHours: me.totalHours || 0,
            tasks: t.events || [],
          }),
        (err) => setState((s) => ({ ...s, loading: false, error: err?.response?.data?.message || "Could not load volunteering" }))
      ),
    []
  );

  useEffect(() => {
    load();
  }, [load]);

  const signUp = async (slot) => {
    setBusy(slot._id);
    try {
      await api.post(`/volunteers/slots/${slot._id}/signup`);
      toast.success(`Request sent for "${slot.title}". The event team will accept or reject it.`);
      await load();
    } catch (err) {
      toast.error(err?.response?.data?.message || "Could not sign up");
    } finally {
      setBusy(null);
    }
  };

  const cancel = async (signup) => {
    const waiting = signup.approval === "pending";
    if (
      !(await confirmDialog(
        waiting ? `Withdraw your request for "${signup.slot?.title}"?` : `Stop volunteering for "${signup.slot?.title}"? Any tasks you were given end too.`,
        { title: waiting ? "Withdraw request" : "Cancel sign-up", confirmLabel: waiting ? "Withdraw" : "Cancel sign-up", tone: "danger" }
      ))
    )
      return;
    setBusy(signup._id);
    try {
      await api.patch(`/volunteers/signups/${signup._id}/cancel`);
      toast.success(waiting ? "Request withdrawn" : "Sign-up cancelled");
      await load();
    } catch (err) {
      toast.error(err?.response?.data?.message || "Could not cancel");
    } finally {
      setBusy(null);
    }
  };

  const certificate = async (signup) => {
    setBusy(signup._id);
    try {
      const res = await api.get(`/volunteers/signups/${signup._id}/certificate`, { responseType: "blob" });
      saveBlob(res.data, `volunteer-certificate-${signup.slot?.title || signup._id}.pdf`);
    } catch {
      toast.error("Certificate not available yet");
    } finally {
      setBusy(null);
    }
  };

  const open = state.slots.filter((s) => !s.mySignup || s.mySignup.status === "cancelled");
  const completed = state.mine.filter((m) => m.status === "completed").length;

  return (
    <div className="space-y-6">
      <PageHeader
        index="//"
        eyebrow="Give back"
        title="Volunteer"
        description="Help run department events — registration desks, hall setup, tech support. Ask for a slot, and once the event team accepts you, do any tasks they give you here. Completed slots earn a volunteer certificate."
      />

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <Stat label="Hours volunteered" value={state.totalHours} icon={ClockIcon} loading={state.loading} tone="accent" />
        <Stat label="Slots completed" value={completed} icon={HandRaisedIcon} loading={state.loading} />
        <Stat label="Open slots" value={open.length} loading={state.loading} className="col-span-2 sm:col-span-1" />
      </div>

      {state.error && <EmptyState compact title="Connection error" description={state.error} />}

      {state.tasks.length > 0 && (
        <Panel eyebrow="Tasks" title="My tasks" bodyClassName="">
          <ul className="divide-y divide-line" aria-label="My tasks">
            {state.tasks.map((ev) => (
              <li key={ev._id} className="space-y-3 px-5 py-4">
                <div>
                  <p className="font-medium text-fg">{ev.name}</p>
                  <p className="text-xs text-muted">
                    {ev.tasks.map((t) => TASK_LABEL[t]).join(" · ")}
                    {ev.roles?.length ? ` · as ${ev.roles.join(", ")}` : ""}
                  </p>
                </div>

                {ev.tasks.includes("attendance") && (
                  <div className="space-y-2">
                    <p className="field-label">Attendance</p>
                    {!ev.subevents.length ? (
                      <p className="text-sm text-muted">No approved sub-events yet.</p>
                    ) : (
                      ev.subevents.map((sub) => {
                        const sessions = Array.from({ length: sub.totalSessions || 1 }, (_, i) => i + 1);
                        return (
                          <div key={sub._id} className="rounded-lg border border-line p-3">
                            <p className="text-sm font-medium text-fg">{sub.name}</p>
                            <p className="text-xs text-muted">{fmtDateTime(sub.startAt)}</p>
                            <div className="mt-2 space-y-1.5">
                              {sessions.map((n) => (
                                <div key={n} className="flex flex-wrap items-center gap-2">
                                  {sessions.length > 1 && <span className="meta w-20">Session {n}</span>}
                                  <Link
                                    to={`/dashboard/participant/volunteer/attendance/${sub._id}?session=${n}`}
                                    className="btn btn-primary btn-sm"
                                  >
                                    Participant list
                                  </Link>
                                  <button
                                    type="button"
                                    className="btn btn-ghost btn-sm"
                                    onClick={() =>
                                      navigate("/dashboard/participant/volunteer/scan", {
                                        state: { subeventId: sub._id, sessionNumber: n },
                                      })
                                    }
                                  >
                                    Scan QR
                                  </button>
                                </div>
                              ))}
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                )}

                {ev.tasks.includes("certificates") && (
                  <div>
                    <p className="field-label">Certificates</p>
                    <Link to={`/dashboard/participant/volunteer/certificates/${ev._id}`} className="btn btn-primary btn-sm mt-1">
                      Design the certificate
                    </Link>
                  </div>
                )}
              </li>
            ))}
          </ul>
        </Panel>
      )}

      <Panel eyebrow="Mine" title="My volunteering" bodyClassName="">
        {state.loading ? (
          <div className="p-5">
            <SkeletonList rows={2} />
          </div>
        ) : !state.mine.length ? (
          <p className="p-5 text-sm text-muted">You haven't signed up for any slots yet.</p>
        ) : (
          <ul className="divide-y divide-line">
            {state.mine.map((m) => (
              <li key={m._id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
                <div className="min-w-0">
                  <p className="font-medium text-fg">
                    {m.slot?.title} <span className="text-muted">· {m.event?.name}</span>
                  </p>
                  <p className="mt-0.5 font-mono text-[12px] text-muted">
                    {fmtDateTime(m.slot?.startAt)} – {fmtTime(m.slot?.endAt)}
                    {m.slot?.location ? ` · ${m.slot.location}` : ""}
                    {m.hours ? ` · ${m.hours} h` : ""}
                  </p>
                  {m.approval === "approved" && m.tasks?.length > 0 && (
                    <p className="mt-1 text-xs text-accent-text">Tasks: {m.tasks.map((t) => TASK_LABEL[t]).join(", ")}</p>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <RequestBadge signup={m} />
                  {m.status === "signed_up" && m.approval !== "rejected" && new Date(m.slot?.startAt) > new Date() && (
                    <button type="button" className="btn btn-ghost btn-sm text-danger" disabled={busy === m._id} onClick={() => cancel(m)}>
                      {m.approval === "pending" ? "Withdraw" : "Cancel"}
                    </button>
                  )}
                  {m.status === "completed" && (
                    <button type="button" className="btn btn-primary btn-sm" disabled={busy === m._id} onClick={() => certificate(m)}>
                      Certificate
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <Panel eyebrow="Open" title="Volunteer slots" bodyClassName="p-4">
        {state.loading ? (
          <SkeletonList rows={3} />
        ) : !open.length ? (
          <EmptyState compact title="No open slots" description="Event teams post volunteer slots here. Check back closer to the next event." />
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            {open.map((s) => {
              const left = Math.max(0, s.capacity - s.taken);
              return (
                <article key={s._id} className="card flex flex-col p-4">
                  <p className="eyebrow-accent">{s.event?.name}</p>
                  <h3 className="mt-1 font-sans text-[17px] font-semibold normal-case tracking-normal text-fg">{s.title}</h3>
                  {s.description && <p className="mt-1 text-sm text-muted">{s.description}</p>}
                  <p className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-[12px] text-fg-2">
                    <span className="inline-flex items-center gap-1.5">
                      <ClockIcon className="h-3.5 w-3.5" aria-hidden="true" />
                      {fmtDateTime(s.startAt)} – {fmtTime(s.endAt)}
                    </span>
                    {s.location && (
                      <span className="inline-flex items-center gap-1.5">
                        <MapPinIcon className="h-3.5 w-3.5" aria-hidden="true" />
                        {s.location}
                      </span>
                    )}
                  </p>
                  <div className="mt-4 flex items-center justify-between gap-3 border-t border-line pt-3">
                    <span className={`meta ${left ? "" : "text-danger"}`}>{left ? `${left} of ${s.capacity} places left` : "Full"}</span>
                    <button type="button" className="btn btn-primary btn-sm" disabled={!left || busy === s._id} onClick={() => signUp(s)}>
                      {busy === s._id ? "Sending…" : "Ask to volunteer"}
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </Panel>
    </div>
  );
}
