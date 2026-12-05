import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import toast from "react-hot-toast";
import { api } from "../services/api";
import PageHeader from "../components/ui/PageHeader";
import Panel from "../components/ui/Panel";
import { SkeletonList } from "../components/ui/Skeleton";
import { fmtDate, fmtDateTime } from "../utils/format";

// Head coordinators, the HOD and the admin choose the homepage flagship event.
export default function FlagshipSettings() {
  const [state, setState] = useState({ loading: true, events: [] });
  const [form, setForm] = useState({ eventId: "", title: "", blurb: "", ctaLabel: "" });
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    Promise.all([api.get("/site/flagship"), api.get("/events/public")]).then(
      ([{ data: f }, { data: e }]) => {
        if (!alive) return;
        setState({ loading: false, flagship: f.flagship, events: e.events || [] });
        setForm({
          eventId: f.flagship.eventId || "",
          title: f.flagship.title || "",
          blurb: f.flagship.blurb || "",
          ctaLabel: f.flagship.ctaLabel || "",
        });
      },
      () => alive && setState({ loading: false, events: [], error: true })
    );
    return () => {
      alive = false;
    };
  }, []);

  const chosen = useMemo(() => state.events.find((e) => String(e._id) === String(form.eventId)), [state.events, form.eventId]);
  const set = (patch) => setForm((f) => ({ ...f, ...patch }));

  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const { data } = await api.put("/site/flagship", { ...form, eventId: form.eventId || null });
      setState((s) => ({ ...s, flagship: data.flagship }));
      toast.success(form.eventId ? "Flagship updated" : "Flagship set to automatic");
    } catch (err) {
      toast.error(err?.response?.data?.message || "Could not save");
    } finally {
      setBusy(false);
    }
  };

  if (state.loading) return <SkeletonList rows={3} />;
  const f = state.flagship || {};

  return (
    <div className="space-y-6">
      <PageHeader
        index="//"
        eyebrow="Homepage"
        title="Flagship event"
        description="Choose the event featured on the homepage and, optionally, the headline, description and button text shown for it. Leave it on automatic to feature the upcoming event with the most sessions."
        actions={
          <Link to="/" className="btn btn-ghost btn-sm">
            View homepage
          </Link>
        }
      />
      {f.staleEvent && (
        <p className="border border-warn/60 bg-warn-soft p-3 text-sm text-warn">
          The previously chosen event is no longer live (deleted or not approved), so the homepage is using the automatic choice.
        </p>
      )}
      <Panel eyebrow={form.eventId ? "Manual" : "Automatic"} title="Featured event">
        <form onSubmit={save} className="grid gap-4">
          <div>
            <label htmlFor="fl-event" className="field-label">
              Event
            </label>
            <select id="fl-event" value={form.eventId} onChange={(e) => set({ eventId: e.target.value })} className="input mt-1 w-full">
              <option value="">Automatic (upcoming event with the most sessions)</option>
              {state.events.map((e) => (
                <option key={e._id} value={e._id}>
                  {e.name} · {fmtDate(e.date)}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="fl-title" className="field-label">
              Headline <span className="normal-case text-faint">(optional — defaults to the event name)</span>
            </label>
            <input
              id="fl-title"
              value={form.title}
              maxLength={120}
              onChange={(e) => set({ title: e.target.value })}
              placeholder={chosen?.name || "Event name"}
              className="input mt-1 w-full"
            />
          </div>
          <div>
            <label htmlFor="fl-blurb" className="field-label">
              Description <span className="normal-case text-faint">(optional — defaults to the event description)</span>
            </label>
            <textarea
              id="fl-blurb"
              rows={4}
              maxLength={600}
              value={form.blurb}
              onChange={(e) => set({ blurb: e.target.value })}
              placeholder={chosen?.description || "Why students should come"}
              className="input mt-1 w-full resize-y"
            />
            <p className="mt-1 text-right font-mono text-[11px] text-faint">{form.blurb.length}/600</p>
          </div>
          <div>
            <label htmlFor="fl-cta" className="field-label">
              Button text <span className="normal-case text-faint">(optional)</span>
            </label>
            <input id="fl-cta" value={form.ctaLabel} maxLength={40} onChange={(e) => set({ ctaLabel: e.target.value })} placeholder="Register" className="input mt-1 w-full sm:w-72" />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
            <span className="meta">
              {f.updatedAt ? `Last changed ${fmtDateTime(f.updatedAt)}${f.updatedBy ? ` by ${f.updatedBy.name}` : ""}` : "Never changed"}
            </span>
            <button type="submit" className="btn btn-primary" disabled={busy}>
              {busy ? "Saving…" : "Save flagship"}
            </button>
          </div>
        </form>
      </Panel>
    </div>
  );
}
