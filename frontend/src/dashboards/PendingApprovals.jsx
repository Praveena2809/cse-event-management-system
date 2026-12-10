import { useCallback, useEffect, useState } from "react";
import toast from "react-hot-toast";
import { api } from "../services/api";
import { eventDayList, fmtDate, sumAmounts as sum } from "../utils/format";
import { Detail, Poster, SessionDetails } from "../components/ProposalParts";

const DECISIONS = [
  ["approved", "Approve"],
  ["revision_requested", "Request revision"],
  ["rejected", "Reject"],
];

function DecisionPicker({ name, value, reason, onDecision, onReason }) {
  return (
    <div className="mt-4 border-t border-line pt-3">
      <div className="flex flex-wrap gap-5" role="radiogroup" aria-label="Decision">
        {DECISIONS.map(([v, label]) => (
          <label key={v} className="flex items-center gap-2 text-sm">
            <input type="radio" name={name} checked={value === v} onChange={() => onDecision(v)} />
            {label}
          </label>
        ))}
      </div>
      {(value === "revision_requested" || value === "rejected") && (
        <textarea
          rows={2}
          placeholder={value === "rejected" ? "Reason for rejection" : "What should be changed?"}
          value={reason || ""}
          onChange={(e) => onReason(e.target.value)}
          className="input mt-3 w-full"
        />
      )}
    </div>
  );
}

export default function PendingApprovals() {
  const [data, setData] = useState({ proposals: [], pendingSubevents: [], cancellationRequests: [] });
  const [loading, setLoading] = useState(true);
  const [decisions, setDecisions] = useState({}); // subevent id -> { action, reason }
  const [feedback, setFeedback] = useState({}); // event id -> overall feedback
  const [busy, setBusy] = useState("");

  const load = useCallback(
    () =>
      api.get("/events/hod/pending").then(
        ({ data: d }) => {
          setData({
            proposals: d.proposals || [],
            pendingSubevents: d.pendingSubevents || [],
            cancellationRequests: d.cancellationRequests || [],
          });
          setLoading(false);
        },
        (err) => {
          toast.error(err?.response?.data?.message || "Could not load pending approvals");
          setLoading(false);
        }
      ),
    []
  );
  useEffect(() => {
    load();
  }, [load]);

  const setDecision = (id, patch) => setDecisions((d) => ({ ...d, [id]: { ...(d[id] || {}), ...patch } }));

  const reviewProposal = async (eventId, subevents) => {
    for (const s of subevents) {
      const d = decisions[s._id];
      if (!d?.action) return toast.error(`Choose a decision for "${s.name}"`);
      if (d.action !== "approved" && !d.reason?.trim()) return toast.error(`Enter a reason for "${s.name}"`);
    }
    setBusy(eventId);
    try {
      await api.put(`/events/hod/events/${eventId}/review-proposal`, {
        overallFeedback: feedback[eventId] || "",
        subevents: subevents.map((s) => ({
          subeventId: s._id,
          action: decisions[s._id].action,
          reason: decisions[s._id].reason || "",
        })),
      });
      toast.success("Proposal reviewed");
      await load();
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed");
    } finally {
      setBusy("");
    }
  };

  const reviewAddedSession = async (s) => {
    const d = decisions[s._id];
    if (!d?.action) return toast.error("Choose approve, request revision or reject");
    if (d.action !== "approved" && !d.reason?.trim()) return toast.error("Enter a reason");
    setBusy(s._id);
    try {
      if (d.action === "approved") await api.post(`/events/hod/subevents/${s._id}/approve`);
      else await api.post(`/events/hod/subevents/${s._id}/reject`, { reason: d.reason, action: d.action });
      toast.success(d.action === "approved" ? "Sub-event approved" : "Review sent to the coordinator");
      await load();
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed");
    } finally {
      setBusy("");
    }
  };

  const approveCancel = async (id) => {
    setBusy(id);
    try {
      await api.patch(`/events/hod/events/${id}/approve-cancel`);
      toast.success("Event cancelled");
      await load();
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed");
    } finally {
      setBusy("");
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex items-center justify-between">
        <h3 className="page-title">Pending Approvals</h3>
        <button type="button" onClick={load} className="btn btn-ghost">
          Refresh
        </button>
      </div>

      {/* EVENT PROPOSALS */}
      <section className="space-y-4" aria-labelledby="pa-proposals">
        <h4 id="pa-proposals" className="font-semibold text-fg">
          Event proposals <span className="font-mono text-sm text-muted">({data.proposals.length})</span>
        </h4>
        {loading ? (
          <p className="text-sm text-muted">Loading…</p>
        ) : !data.proposals.length ? (
          <p className="text-sm text-muted">No pending proposals.</p>
        ) : (
          data.proposals.map(({ event, subevents = [] }) => {
            const days = eventDayList(event);
            const proposer = event.createdBy;
            return (
              <article key={event._id} className="rounded-xl border border-line bg-surface p-5">
                <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
                  <div className="min-w-0">
                    <h2 className="text-2xl">{event.name}</h2>
                    <p className="mt-2 whitespace-pre-line text-muted">{event.description}</p>

                    <div className="mt-4 grid gap-x-6 gap-y-1.5 text-sm md:grid-cols-2">
                      <Detail label={days.length > 1 ? `Days (${days.length})` : "Day"}>{days.map(fmtDate).join(", ") || "—"}</Detail>
                      <Detail label="Sub-events">
                        {subevents.length}
                        {event.numberOfSubevents && event.numberOfSubevents !== subevents.length ? ` (proposal said ${event.numberOfSubevents})` : ""}
                      </Detail>
                      <Detail label="Budget">₹{Number(event.budgetEstimate || 0).toLocaleString("en-IN")}</Detail>
                      <Detail label="Total capacity">{sum(subevents, "maxParticipants") || "No limit"}</Detail>
                      <Detail label="Total prize pool">₹{sum(subevents, "prizePool").toLocaleString("en-IN")}</Detail>
                      <Detail label="Proposed by">
                        {proposer?.name || "—"}
                        {proposer?.role && (
                          <span className="badge badge-accent ml-2">{proposer.role === "faculty" ? "Faculty" : "Student coordinator"}</span>
                        )}
                      </Detail>
                      <Detail label="Contact">{[proposer?.email, proposer?.phone].filter(Boolean).join(" · ") || "—"}</Detail>
                    </div>

                    {event.advisorReview?.status === "endorsed" && (
                      <p className="mt-3">
                        <span className="badge badge-success">
                          Endorsed by {event.facultyAdvisor?.name || event.advisorReview.by?.name || "faculty advisor"}
                        </span>
                        {event.advisorReview.remarks && <span className="meta ml-2">“{event.advisorReview.remarks}”</span>}
                      </p>
                    )}
                    {event.clonedFrom && <p className="meta mt-2">Copied from an earlier event</p>}

                    {event.miscNotesForHod && (
                      <div className="mt-4">
                        <p className="font-semibold">Notes for HOD</p>
                        <p className="whitespace-pre-line text-sm text-muted">{event.miscNotesForHod}</p>
                      </div>
                    )}

                    <div className="mt-4 rounded-lg bg-accent-soft p-3">
                      <p className="font-semibold">Approval checklist</p>
                      <ul className="mt-2 list-disc pl-5 text-sm">
                        <li>Event poster uploaded: {event.posterUrl ? "✅" : "❌"}</li>
                        <li>All sub-events have venues: {subevents.length && subevents.every((s) => s.venue) ? "✅" : "❌"}</li>
                        <li>All sub-events have managers: {subevents.length && subevents.every((s) => s.eventManager) ? "✅" : "❌"}</li>
                      </ul>
                    </div>
                  </div>
                  <Poster url={event.posterUrl} alt={`${event.name} poster`} label="Event poster" tall />
                </div>

                <div className="mt-6 space-y-4">
                  <p className="eyebrow">Sub-events to review</p>
                  {!subevents.length && <p className="text-sm text-muted">This proposal has no sub-events.</p>}
                  {subevents.map((s, i) => (
                    <div key={s._id} className="rounded-lg border border-line p-4">
                      <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_220px]">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <h5 className="text-lg font-bold">
                              <span className="meta mr-2">{i + 1}.</span>
                              {s.name}
                            </h5>
                            <span className="badge badge-warn">{s.status === "revision_requested" ? "Revision requested" : "Pending review"}</span>
                          </div>
                          <p className="mt-1 whitespace-pre-line text-sm text-muted">{s.description}</p>
                          <div className="mt-3">
                            <SessionDetails s={s} />
                          </div>
                        </div>
                        <Poster url={s.posterUrl} alt={`${s.name} poster`} label="Sub-event poster" />
                      </div>
                      <DecisionPicker
                        name={`decision-${s._id}`}
                        value={decisions[s._id]?.action}
                        reason={decisions[s._id]?.reason}
                        onDecision={(action) => setDecision(s._id, { action })}
                        onReason={(reason) => setDecision(s._id, { reason })}
                      />
                    </div>
                  ))}
                </div>

                <textarea
                  placeholder="Overall feedback to the coordinator (optional)"
                  value={feedback[event._id] || ""}
                  onChange={(e) => setFeedback((f) => ({ ...f, [event._id]: e.target.value }))}
                  className="input mt-4 w-full"
                />
                <button
                  type="button"
                  onClick={() => reviewProposal(event._id, subevents)}
                  className="btn btn-primary mt-4"
                  disabled={busy === event._id || !subevents.length}
                >
                  {busy === event._id ? "Submitting…" : "Submit review"}
                </button>
              </article>
            );
          })
        )}
      </section>

      {/* CANCELLATION REQUESTS */}
      <section className="space-y-3" aria-labelledby="pa-cancel">
        <h4 id="pa-cancel" className="font-semibold text-fg">
          Cancellation requests <span className="font-mono text-sm text-muted">({data.cancellationRequests.length})</span>
        </h4>
        {!data.cancellationRequests.length ? (
          <p className="text-sm text-muted">No cancellation requests.</p>
        ) : (
          data.cancellationRequests.map((event) => (
            <div key={event._id} className="rounded-xl border border-danger/40 bg-surface p-5">
              <h3 className="text-xl">{event.name}</h3>
              <p className="mt-2 text-sm">
                <span className="text-muted">Coordinator:</span> {event.createdBy?.name}
              </p>
              <p className="mt-1 text-sm">
                <span className="text-muted">Reason:</span> {event.cancelReason || "—"}
              </p>
              <button type="button" onClick={() => approveCancel(event._id)} className="btn btn-danger mt-4" disabled={busy === event._id}>
                Approve cancellation
              </button>
            </div>
          ))
        )}
      </section>

      {/* SUB-EVENTS ADDED TO RUNNING EVENTS */}
      <section className="space-y-3" aria-labelledby="pa-added">
        <h4 id="pa-added" className="font-semibold text-fg">
          Sub-events added to approved events <span className="font-mono text-sm text-muted">({data.pendingSubevents.length})</span>
        </h4>
        {!data.pendingSubevents.length ? (
          <p className="text-sm text-muted">No added sub-events waiting.</p>
        ) : (
          data.pendingSubevents.map((s) => (
            <div key={s._id} className="rounded-xl border border-line bg-surface p-4">
              <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_220px]">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h5 className="text-lg font-bold">{s.name}</h5>
                    <span className="badge badge-warn">Pending review</span>
                  </div>
                  <p className="meta mt-1">
                    Part of {s.event?.name || "an event"}
                    {s.createdBy?.name ? ` · added by ${s.createdBy.name}` : ""}
                  </p>
                  <p className="mt-2 whitespace-pre-line text-sm text-muted">{s.description}</p>
                  <div className="mt-3">
                    <SessionDetails s={s} />
                  </div>
                </div>
                <Poster url={s.posterUrl} alt={`${s.name} poster`} label="Sub-event poster" />
              </div>
              <DecisionPicker
                name={`standalone-${s._id}`}
                value={decisions[s._id]?.action}
                reason={decisions[s._id]?.reason}
                onDecision={(action) => setDecision(s._id, { action })}
                onReason={(reason) => setDecision(s._id, { reason })}
              />
              <button type="button" onClick={() => reviewAddedSession(s)} className="btn btn-primary mt-3" disabled={busy === s._id}>
                {busy === s._id ? "Submitting…" : "Submit review"}
              </button>
            </div>
          ))
        )}
      </section>
    </div>
  );
}
