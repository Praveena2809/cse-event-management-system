import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import { api } from "../services/api";
import { useAuth } from "../context/AuthContext";
import PageHeader from "../components/ui/PageHeader";
import Panel from "../components/ui/Panel";
import EmptyState from "../components/ui/EmptyState";
import StatusBadge from "../components/ui/StatusBadge";
import { SkeletonList } from "../components/ui/Skeleton";
import { fmtDate, fmtDateTime } from "../utils/format";

// Head coordinators leave notes for whoever comes next; everyone in the role (and the HOD) can read them.
export default function HandoverNotes() {
  const { user } = useAuth();
  const canWrite = user?.role === "head_coordinator";
  const [state, setState] = useState({ loading: true, notes: [] });
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    api.get("/head-coordinators/handover").then(
      ({ data }) => {
        if (!alive) return;
        setState({ loading: false, ...data });
        setDraft(data.mine?.notes || "");
      },
      (err) => alive && setState({ loading: false, notes: [], error: err?.response?.data?.message || "Could not load notes" })
    );
    return () => {
      alive = false;
    };
  }, []);

  const save = async () => {
    setBusy(true);
    try {
      const { data } = await api.put("/head-coordinators/handover", { notes: draft });
      setState((s) => ({ ...s, mine: { notes: data.notes, updatedAt: data.updatedAt } }));
      toast.success("Handover notes saved");
    } catch (err) {
      toast.error(err?.response?.data?.message || "Could not save");
    } finally {
      setBusy(false);
    }
  };

  const others = state.notes.filter((n) => n.notes !== state.mine?.notes || !canWrite);

  return (
    <div className="space-y-6">
      <PageHeader
        index="//"
        eyebrow="Continuity"
        title="Handover notes"
        description="What the next head coordinator should know: contacts, vendors, recurring events, lessons learned. Notes stay after a term ends."
      />
      {canWrite && (
        <Panel eyebrow="Your notes" title="For the next head coordinator">
          <textarea
            rows={8}
            maxLength={5000}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder={"• Venue bookings: …\n• Sponsor contacts: …\n• What worked / what didn't: …"}
            className="input w-full resize-y"
            aria-label="Handover notes"
          />
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            <span className="meta">
              {state.mine?.updatedAt ? `Last saved ${fmtDateTime(state.mine.updatedAt)}` : "Not saved yet"} · {draft.length}/5000
            </span>
            <button type="button" className="btn btn-primary btn-sm" onClick={save} disabled={busy || draft === (state.mine?.notes || "")}>
              {busy ? "Saving…" : "Save notes"}
            </button>
          </div>
        </Panel>
      )}
      <Panel eyebrow="Archive" title="Notes from head coordinators" bodyClassName="">
        {state.loading ? (
          <div className="p-5">
            <SkeletonList rows={2} />
          </div>
        ) : state.error ? (
          <div className="p-5">
            <EmptyState compact title="Connection error" description={state.error} />
          </div>
        ) : !others.length ? (
          <p className="p-5 text-sm text-muted">No handover notes yet.</p>
        ) : (
          <ul className="divide-y divide-line">
            {others.map((n) => (
              <li key={n._id} className="px-5 py-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-medium text-fg">{n.author}</p>
                  <span className="flex items-center gap-2">
                    <span className="font-mono text-[11.5px] text-muted">
                      {fmtDate(n.term.from)} – {n.term.to ? fmtDate(n.term.to) : "present"}
                    </span>
                    <StatusBadge status={n.status} />
                  </span>
                </div>
                <p className="mt-2 whitespace-pre-line text-[14.5px] leading-relaxed text-fg-2">{n.notes}</p>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}
