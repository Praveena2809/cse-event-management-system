import { useCallback, useEffect, useState } from "react";
import toast from "react-hot-toast";
import { ClockIcon, HandRaisedIcon, MapPinIcon } from "@heroicons/react/24/outline";
import { api, saveBlob } from "../services/api";
import PageHeader from "../components/ui/PageHeader";
import Panel from "../components/ui/Panel";
import Stat from "../components/ui/Stat";
import EmptyState from "../components/ui/EmptyState";
import StatusBadge from "../components/ui/StatusBadge";
import { SkeletonList } from "../components/ui/Skeleton";
import { confirmDialog } from "../utils/confirm";
import { fmtDateTime, fmtTime } from "../utils/format";

// Students: volunteer for department events and collect volunteer certificates.
export default function Volunteering() {
  const [state, setState] = useState({ loading: true, slots: [], mine: [], totalHours: 0 });
  const [busy, setBusy] = useState(null);

  const load = useCallback(
    () =>
      Promise.all([api.get("/volunteers/slots"), api.get("/volunteers/me")]).then(
        ([{ data: open }, { data: me }]) =>
          setState({ loading: false, slots: open.slots || [], mine: me.signups || [], totalHours: me.totalHours || 0 }),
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
      toast.success(`You're volunteering: ${slot.title}`);
      await load();
    } catch (err) {
      toast.error(err?.response?.data?.message || "Could not sign up");
    } finally {
      setBusy(null);
    }
  };

  const cancel = async (signup) => {
    if (!(await confirmDialog(`Stop volunteering for "${signup.slot?.title}"?`, { title: "Cancel sign-up", confirmLabel: "Cancel sign-up", tone: "danger" })))
      return;
    setBusy(signup._id);
    try {
      await api.patch(`/volunteers/signups/${signup._id}/cancel`);
      toast.success("Sign-up cancelled");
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
        description="Help run department events — registration desks, hall setup, tech support. Completed slots earn a volunteer certificate."
      />

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <Stat label="Hours volunteered" value={state.totalHours} icon={ClockIcon} loading={state.loading} tone="accent" />
        <Stat label="Slots completed" value={completed} icon={HandRaisedIcon} loading={state.loading} />
        <Stat label="Open slots" value={open.length} loading={state.loading} className="col-span-2 sm:col-span-1" />
      </div>

      {state.error && <EmptyState compact title="Connection error" description={state.error} />}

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
                </div>
                <div className="flex items-center gap-2">
                  {m.status === "signed_up" ? <span className="badge badge-accent">Signed up</span> : <StatusBadge status={m.status} />}
                  {m.status === "signed_up" && (
                    <button type="button" className="btn btn-ghost btn-sm text-danger" disabled={busy === m._id} onClick={() => cancel(m)}>
                      Cancel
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
                      {busy === s._id ? "Signing up…" : "Volunteer"}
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
