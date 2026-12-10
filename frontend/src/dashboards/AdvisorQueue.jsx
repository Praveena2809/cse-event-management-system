import { useCallback, useEffect, useState } from "react";
import toast from "react-hot-toast";
import { api } from "../services/api";
import PageHeader from "../components/ui/PageHeader";
import Panel from "../components/ui/Panel";
import EmptyState from "../components/ui/EmptyState";
import StatusBadge from "../components/ui/StatusBadge";
import { SkeletonList } from "../components/ui/Skeleton";
import { eventDayList, fmtDate, fmtEventDays, sumAmounts } from "../utils/format";
import { AUDIENCE_SHORT } from "../utils/participantTypes";
import { Detail, Poster, SessionDetails } from "../components/ProposalParts";

function Proposal({ event, onDone }) {
  const [remarks, setRemarks] = useState("");
  const [busy, setBusy] = useState("");

  const decide = async (decision) => {
    if (decision === "request_changes" && !remarks.trim()) {
      toast.error("Tell the coordinator what to change");
      return;
    }
    setBusy(decision);
    try {
      const { data } = await api.post(`/events/${event._id}/advisor-review`, { decision, remarks: remarks.trim() });
      toast.success(data.message);
      onDone();
    } catch (err) {
      toast.error(err?.response?.data?.message || "Could not save your review");
    } finally {
      setBusy("");
    }
  };

  const subs = event.subevents || [];
  const days = eventDayList(event);
  const proposer = event.createdBy;
  return (
    <Panel eyebrow={`${fmtEventDays(event)} · from ${proposer?.name || "—"}`} title={event.name} bodyClassName="space-y-5 p-5">
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className="min-w-0 space-y-4">
          <p className="whitespace-pre-line text-sm text-fg-2">{event.description}</p>
          <div className="grid gap-x-6 gap-y-1.5 text-sm md:grid-cols-2">
            <Detail label={days.length > 1 ? `Days (${days.length})` : "Day"}>{days.map(fmtDate).join(", ") || "—"}</Detail>
            <Detail label="Who can register">{AUDIENCE_SHORT[event.audience] || "Open"}</Detail>
            <Detail label="Sub-events">
              {subs.length}
              {event.numberOfSubevents && event.numberOfSubevents !== subs.length ? ` (proposal said ${event.numberOfSubevents})` : ""}
            </Detail>
            <Detail label="Budget">₹{Number(event.budgetEstimate || 0).toLocaleString("en-IN")}</Detail>
            <Detail label="Total capacity">{sumAmounts(subs, "maxParticipants") || "No limit"}</Detail>
            <Detail label="Total prize pool">₹{sumAmounts(subs, "prizePool").toLocaleString("en-IN")}</Detail>
            <Detail label="Proposed by">{proposer?.name || "—"}</Detail>
            <Detail label="Contact">{[proposer?.email, proposer?.phone].filter(Boolean).join(" · ") || "—"}</Detail>
          </div>
          {event.miscNotesForHod && (
            <p className="border-l-2 border-line-strong pl-3 text-[13px] text-muted">
              <span className="eyebrow mr-2">Notes</span>
              {event.miscNotesForHod}
            </p>
          )}
          {event.clonedFrom && <p className="meta">Copied from an earlier event</p>}
          <div className="rounded-lg bg-accent-soft p-3">
            <p className="font-semibold">Checklist</p>
            <ul className="mt-2 list-disc pl-5 text-sm">
              <li>Event poster uploaded: {event.posterUrl ? "✅" : "❌"}</li>
              <li>All sub-events have venues: {subs.length && subs.every((x) => x.venue) ? "✅" : "❌"}</li>
              <li>All sub-events have managers: {subs.length && subs.every((x) => x.eventManager) ? "✅" : "❌"}</li>
            </ul>
          </div>
        </div>
        <Poster url={event.posterUrl} alt={`${event.name} poster`} label="Event poster" tall />
      </div>

      <div className="space-y-3">
        <p className="eyebrow">Sub-events ({subs.length})</p>
        {!subs.length && <p className="text-sm text-muted">This proposal has no sub-events.</p>}
        {subs.map((x, i) => (
          <div key={x._id} className="grid gap-4 rounded-lg border border-line p-4 md:grid-cols-[minmax(0,1fr)_200px]">
            <div className="min-w-0">
              <h5 className="text-lg font-bold">
                <span className="meta mr-2">{i + 1}.</span>
                {x.name}
              </h5>
              <p className="mt-1 whitespace-pre-line text-sm text-muted">{x.description}</p>
              <div className="mt-3">
                <SessionDetails s={x} />
              </div>
            </div>
            <Poster url={x.posterUrl} alt={`${x.name} poster`} label="Sub-event poster" />
          </div>
        ))}
      </div>

      <div>
        <label htmlFor={`adv-${event._id}`} className="field-label">
          Remarks <span className="normal-case text-faint">(required when asking for changes)</span>
        </label>
        <textarea
          id={`adv-${event._id}`}
          rows={2}
          maxLength={1000}
          value={remarks}
          onChange={(e) => setRemarks(e.target.value)}
          className="input mt-1 w-full resize-y"
        />
      </div>
      <div className="flex flex-wrap justify-end gap-2">
        <button type="button" className="btn btn-ghost" disabled={!!busy} onClick={() => decide("request_changes")}>
          {busy === "request_changes" ? "Sending…" : "Ask for changes"}
        </button>
        <button type="button" className="btn btn-primary" disabled={!!busy} onClick={() => decide("endorse")}>
          {busy === "endorse" ? "Endorsing…" : "Endorse → send to HOD"}
        </button>
      </div>
    </Panel>
  );
}

// Faculty: proposals that name me as faculty advisor.
export default function AdvisorQueue() {
  const [state, setState] = useState({ loading: true, pending: [], reviewed: [] });
  const load = useCallback(
    () =>
      api.get("/events/advisor/queue").then(
        ({ data }) => setState({ loading: false, ...data }),
        (err) => setState({ loading: false, pending: [], reviewed: [], error: err?.response?.data?.message || "Could not load proposals" })
      ),
    []
  );
  useEffect(() => {
    load();
  }, [load]);

  return (
    <div className="space-y-6">
      <PageHeader
        index="//"
        eyebrow="Faculty advisor"
        title="Proposals to sign off"
        description="Coordinators who name you as faculty advisor need your endorsement before their proposal reaches the HOD."
      />
      {state.loading ? (
        <SkeletonList rows={3} />
      ) : state.error ? (
        <EmptyState compact title="Connection error" description={state.error} />
      ) : (
        <>
          {!state.pending.length ? (
            <EmptyState title="Nothing waiting" description="New proposals that name you as advisor appear here, and you get an email." />
          ) : (
            state.pending.map((e) => <Proposal key={e._id} event={e} onDone={load} />)
          )}
          {state.reviewed.length > 0 && (
            <Panel eyebrow="History" title="Already reviewed" bodyClassName="">
              <ul className="divide-y divide-line">
                {state.reviewed.map((e) => (
                  <li key={e._id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3">
                    <div className="min-w-0">
                      <p className="text-fg">{e.name}</p>
                      <p className="font-mono text-[11.5px] text-muted">
                        {fmtEventDays(e)} · {e.createdBy?.name}
                        {e.advisorReview?.remarks ? ` · “${e.advisorReview.remarks}”` : ""}
                      </p>
                    </div>
                    <div className="flex gap-1.5">
                      <StatusBadge status={e.advisorReview?.status} />
                      <StatusBadge status={e.status} />
                    </div>
                  </li>
                ))}
              </ul>
            </Panel>
          )}
        </>
      )}
    </div>
  );
}
