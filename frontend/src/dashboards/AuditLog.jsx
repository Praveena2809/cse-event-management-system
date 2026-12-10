import { useEffect, useState } from "react";
import { api } from "../services/api";
import PageHeader from "../components/ui/PageHeader";
import EmptyState from "../components/ui/EmptyState";
import { SkeletonList } from "../components/ui/Skeleton";
import { Pagination } from "../components/ui/DataTableControls";
import { fmtDateTime } from "../utils/format";
import { ROLE_LABELS } from "../utils/roles";
import { TYPE_LABEL } from "../utils/participantTypes";

const ACTION_LABELS = {
  "user.created": "Account created",
  "user.deleted": "Account deleted",
  "user.role_changed": "Role changed",
  "user.participant_type_changed": "Student type changed",
  "head_coordinator.appointed": "Head coordinator appointed",
  "head_coordinator.revoked": "Head coordinator revoked",
  "event.deleted": "Event deleted",
  "event.restored": "Event restored",
  "event.team_changed": "Event team changed",
  "event.cloned": "Event copied",
  "event.advisor_review": "Faculty advisor review",
  "site.flagship_updated": "Homepage flagship edited",
  "performance.note_added": "Performance note added",
  "performance.note_deleted": "Performance note deleted",
};

const FILTERS = [
  ["", "Everything"],
  ["user", "Accounts"],
  ["head_coordinator", "Head coordinators"],
  ["event", "Events"],
  ["site", "Homepage"],
  ["performance", "Performance notes"],
];

const label = (v) => ROLE_LABELS[v] || TYPE_LABEL[v] || v;

/** One-line description of an entry's details. */
const describe = (e) => {
  const d = e.details || {};
  if (d.from !== undefined && d.to !== undefined && typeof d.from === "string") return `${label(d.from)} → ${label(d.to)}`;
  if (e.action === "event.team_changed") {
    return [d.added?.length && `added ${d.added.join(", ")}`, d.removed?.length && `removed ${d.removed.join(", ")}`].filter(Boolean).join("; ");
  }
  if (e.action === "event.advisor_review") return `${d.decision === "endorse" ? "Endorsed" : "Changes requested"}${d.remarks ? `: ${d.remarks}` : ""}`;
  if (e.action === "event.cloned") return `from ${d.from}`;
  if (d.reason) return d.reason;
  if (d.remarks) return d.remarks;
  if (d.role) return label(d.role);
  if (d.title) return d.title;
  return "";
};

// Admin and HOD: who changed what (roles, student types, appointments, deletions…).
export default function AuditLog() {
  const [filter, setFilter] = useState("");
  const [page, setPage] = useState(1);
  const [state, setState] = useState({ loading: true, entries: [] });

  useEffect(() => {
    let alive = true;
    api.get("/audit", { params: { action: filter || undefined, page, limit: 25 } }).then(
      ({ data }) => alive && setState({ loading: false, ...data }),
      (err) => alive && setState({ loading: false, entries: [], error: err?.response?.data?.message || "Could not load the audit log" })
    );
    return () => {
      alive = false;
    };
  }, [filter, page]);

  return (
    <div className="space-y-6">
      <PageHeader
        index="//"
        eyebrow="Accountability"
        title="Audit log"
        description="Every change to roles, student types, accounts, head coordinator appointments, deleted events, event teams and the homepage — who did it and when. Entries cannot be edited or removed."
      />
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter">
        {FILTERS.map(([k, l]) => (
          <button
            key={k || "all"}
            type="button"
            className={`chip ${filter === k ? "is-active" : ""}`}
            aria-pressed={filter === k}
            onClick={() => {
              setState((s) => ({ ...s, loading: true }));
              setFilter(k);
              setPage(1);
            }}
          >
            {l}
          </button>
        ))}
      </div>
      <section className="card">
        {state.loading ? (
          <div className="p-5">
            <SkeletonList rows={6} />
          </div>
        ) : state.error ? (
          <div className="p-5">
            <EmptyState compact title="Connection error" description={state.error} />
          </div>
        ) : !state.entries.length ? (
          <div className="p-5">
            <EmptyState compact title="Nothing recorded yet" description="Changes appear here as they happen." />
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="table-x min-w-[760px]">
                <thead>
                  <tr>
                    <th>When</th>
                    <th>Who</th>
                    <th>What</th>
                    <th>On</th>
                    <th>Details</th>
                  </tr>
                </thead>
                <tbody>
                  {state.entries.map((e) => (
                    <tr key={e._id}>
                      <td className="whitespace-nowrap font-mono text-[12px] tabular-nums">{fmtDateTime(e.createdAt)}</td>
                      <td>
                        <p className="text-fg">{e.actorName || "System"}</p>
                        {e.actorRole && <p className="font-mono text-[11px] text-muted">{label(e.actorRole)}</p>}
                      </td>
                      <td>{ACTION_LABELS[e.action] || e.action}</td>
                      <td className="text-fg-2">{e.targetLabel || "—"}</td>
                      <td className="max-w-[320px] text-[13px] text-muted">{describe(e) || "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination
              page={state.page}
              pages={state.pages}
              total={state.total}
              label="entries"
              onPage={(p) => {
                setState((s) => ({ ...s, loading: true }));
                setPage(p);
              }}
            />
          </>
        )}
      </section>
    </div>
  );
}
