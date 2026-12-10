import { useCallback, useEffect, useMemo, useState } from "react";
import toast from "react-hot-toast";
import {
  ArrowPathIcon,
  CheckCircleIcon,
  ClockIcon,
  InboxStackIcon,
  MagnifyingGlassIcon,
  XCircleIcon,
} from "@heroicons/react/24/outline";
import { api } from "../services/api";
import PageHeader from "../components/ui/PageHeader";
import Stat from "../components/ui/Stat";
import Modal from "../components/ui/Modal";
import { ProofList } from "../components/ProofFiles";
import StatusBadge from "../components/ui/StatusBadge";
import EmptyState from "../components/ui/EmptyState";
import { Skeleton, SkeletonList } from "../components/ui/Skeleton";
import { Pagination, SortHeader } from "../components/ui/DataTableControls";
import { confirmDialog } from "../utils/confirm";
import { sortRows } from "../utils/table";
import { fmtDate, fmtDateTime } from "../utils/format";
import { yearLabel } from "../utils/year";

const FILTERS = [
  ["pending", "Pending"],
  ["approved", "Approved"],
  ["rejected", "Rejected"],
  ["all", "All applications"],
];
const PAGE = 10;
const REMARKS_MIN = 5;

function Chips({ items }) {
  if (!items?.length) return <span className="text-faint">—</span>;
  return (
    <div className="flex flex-wrap gap-1.5">
      {items.map((x) => (
        <span key={x} className="badge">
          {x}
        </span>
      ))}
    </div>
  );
}

function Block({ label, children }) {
  return (
    <div>
      <p className="eyebrow mb-2">{label}</p>
      <div className="whitespace-pre-line text-[15px] leading-relaxed text-fg">{children || <span className="text-faint">—</span>}</div>
    </div>
  );
}

function ReviewModal({ id, onClose, onReviewed }) {
  const [app, setApp] = useState(null);
  const [error, setError] = useState("");
  const [mode, setMode] = useState("view"); // view | reject
  const [remarks, setRemarks] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!id) return undefined;
    let alive = true;
    api
      .get(`/coordinator-applications/${id}`)
      .then(({ data }) => alive && setApp(data.application))
      .catch((err) => alive && setError(err?.response?.data?.message || "Could not load the application"));
    return () => {
      alive = false;
    };
  }, [id]);

  const approve = async () => {
    const ok = await confirmDialog(
      `Approve ${app.name}'s application? Their role will change from participant to coordinator and they will get access to the coordinator dashboard.`,
      { title: "Approve application", confirmLabel: "Approve", tone: "success" }
    );
    if (!ok) return;
    setBusy(true);
    try {
      const { data } = await api.patch(`/coordinator-applications/${app._id}/approve`);
      toast.success(`${app.name} is now a coordinator`);
      setApp((a) => ({ ...a, ...data.application, reviewedBy: a.reviewedBy }));
      onReviewed();
      onClose();
    } catch (err) {
      toast.error(err?.response?.data?.message || "Approval failed");
    } finally {
      setBusy(false);
    }
  };

  const reject = async () => {
    if (remarks.trim().length < REMARKS_MIN) return;
    setBusy(true);
    try {
      await api.patch(`/coordinator-applications/${app._id}/reject`, { remarks: remarks.trim() });
      toast.success("Application rejected");
      onReviewed();
      onClose();
    } catch (err) {
      toast.error(err?.response?.data?.message || "Rejection failed");
    } finally {
      setBusy(false);
    }
  };

  const pending = app?.status === "pending";
  const footer = !app ? null : !pending ? (
    <button type="button" className="btn btn-ghost" onClick={onClose}>
      Close
    </button>
  ) : mode === "reject" ? (
    <>
      <button type="button" className="btn btn-ghost" onClick={() => setMode("view")} disabled={busy}>
        Back
      </button>
      <button type="button" className="btn btn-danger" onClick={reject} disabled={busy || remarks.trim().length < REMARKS_MIN}>
        {busy ? "Rejecting…" : "Confirm rejection"}
      </button>
    </>
  ) : (
    <>
      <button type="button" className="btn btn-danger" onClick={() => setMode("reject")} disabled={busy}>
        <XCircleIcon className="h-4 w-4" aria-hidden="true" />
        Reject
      </button>
      <button type="button" className="btn btn-success" onClick={approve} disabled={busy}>
        <CheckCircleIcon className="h-4 w-4" aria-hidden="true" />
        {busy ? "Approving…" : "Approve"}
      </button>
    </>
  );

  return (
    <Modal open={!!id} onClose={busy ? () => {} : onClose} title={app ? `application // ${app.name}` : "application"} size="lg" footer={footer}>
      {error ? (
        <p className="text-sm text-danger">{error}</p>
      ) : !app ? (
        <div className="space-y-4">
          <Skeleton className="h-6 w-1/2" />
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-32 w-full" />
        </div>
      ) : (
        <div className="space-y-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="font-pixel text-[22px] tracking-[0.08em]">{app.name}</p>
              <p className="mt-1 text-sm text-muted">
                {app.position || "—"} · applied {fmtDateTime(app.appliedAt || app.createdAt)}
              </p>
            </div>
            <StatusBadge status={app.status} />
          </div>

          <dl className="grid gap-px border border-line bg-line sm:grid-cols-3">
            {[
              ["Register number", app.registerNumber],
              ["Department", app.department],
              ["Year", yearLabel(app.year)],
              ["Section", app.section],
              ["Email", app.email],
              ["Phone", app.phone],
              ["CGPA", app.cgpa],
            ].map(([k, v], i, all) => (
              <div key={k} className={`bg-surface px-4 py-3 ${i === all.length - 1 ? "sm:col-span-3" : ""}`}>
                <dt className="eyebrow">{k}</dt>
                <dd className="mt-1 break-words text-sm text-fg">{v ?? <span className="text-faint">—</span>}</dd>
              </div>
            ))}
          </dl>

          <div className="grid gap-6 sm:grid-cols-2">
            <Block label="Event categories">
              <Chips items={app.eventCategories} />
            </Block>
            <Block label="Skills">
              <Chips items={app.skills} />
            </Block>
          </div>
          <Block label="Why they want to be a coordinator">{app.motivation}</Block>
          <Block label="Previous event organising experience">{app.previousExperience}</Block>
          {app.additionalInfo && <Block label="Additional information">{app.additionalInfo}</Block>}
          <div className="grid gap-6 sm:grid-cols-2">
            <Block label="Achievement proofs">
              <ProofList applicationId={app._id} files={app.achievementProofs} emptyText="No achievement proofs attached" />
            </Block>
            <Block label="Experience proofs">
              <ProofList applicationId={app._id} files={app.experienceProofs} emptyText="No experience proofs attached" />
            </Block>
          </div>

          {app.status !== "pending" && (
            <div className="border-t border-line pt-5">
              <p className="eyebrow mb-2">Review</p>
              <p className="text-sm text-muted">
                {app.status === "approved" ? "Approved" : "Rejected"}
                {app.reviewedBy?.name ? ` by ${app.reviewedBy.name}` : ""}
                {app.reviewedAt ? ` · ${fmtDateTime(app.reviewedAt)}` : ""}
              </p>
              {app.hodRemarks && <p className="mt-2 whitespace-pre-line text-sm text-fg">“{app.hodRemarks}”</p>}
            </div>
          )}

          {pending && mode === "reject" && (
            <div className="animate-fade-up border-t border-line pt-5">
              <label htmlFor="reject-remarks" className="field-label">
                Rejection remarks <span className="text-accent-text">*</span>
              </label>
              <textarea
                id="reject-remarks"
                rows={4}
                autoFocus
                value={remarks}
                onChange={(e) => setRemarks(e.target.value)}
                maxLength={1000}
                placeholder="Explain the decision. The student sees these remarks and receives them by email."
                className="input mt-1 w-full resize-y"
              />
              <p className="mt-1.5 text-[13px] text-muted">
                Required (min {REMARKS_MIN} characters). The student keeps the participant role and may apply again.
              </p>
            </div>
          )}
        </div>
      )}
    </Modal>
  );
}

export default function CoordinatorApplications() {
  const [status, setStatus] = useState("pending");
  const [data, setData] = useState({ loading: true, applications: [], stats: null });
  const [q, setQ] = useState("");
  const [sort, setSort] = useState({ col: "appliedAt", dir: "desc" });
  const [page, setPage] = useState(1);
  const [openId, setOpenId] = useState(null);

  const load = useCallback(async () => {
    setData((d) => ({ ...d, loading: true }));
    try {
      const { data: res } = await api.get("/coordinator-applications", { params: { status } });
      setData({ loading: false, applications: res.applications || [], stats: res.stats });
    } catch (err) {
      setData((d) => ({ ...d, loading: false, error: err?.response?.data?.message || "Could not load applications" }));
    }
  }, [status]);

  useEffect(() => {
    load();
  }, [load]);

  const rows = useMemo(() => {
    const term = q.trim().toLowerCase();
    const filtered = term
      ? data.applications.filter((a) =>
          [a.name, a.registerNumber, a.position].some((v) => String(v || "").toLowerCase().includes(term))
        )
      : data.applications;
    const withDate = filtered.map((a) => ({ ...a, appliedAt: a.appliedAt || a.createdAt }));
    return sortRows(withDate, sort);
  }, [data.applications, q, sort]);

  const pages = Math.max(1, Math.ceil(rows.length / PAGE));
  const current = Math.min(page, pages);
  const visible = rows.slice((current - 1) * PAGE, current * PAGE);
  const onSort = (col) => setSort((s) => ({ col, dir: s.col === col && s.dir === "asc" ? "desc" : "asc" }));

  const st = data.stats || { total: 0, pending: 0, approved: 0, rejected: 0 };
  const loadingStats = data.loading && !data.stats;

  return (
    <div className="space-y-6">
      <PageHeader
        index="//"
        eyebrow="Department"
        title="Coordinator applications"
        description="Review students who want to become coordinators. Approving grants coordinator access immediately; rejecting requires remarks."
        actions={
          <button type="button" onClick={load} className="btn btn-ghost btn-sm" disabled={data.loading}>
            <ArrowPathIcon className={`h-4 w-4 ${data.loading ? "animate-spin" : ""}`} aria-hidden="true" />
            Refresh
          </button>
        }
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Total" value={st.total} icon={InboxStackIcon} loading={loadingStats} />
        <Stat label="Pending" value={st.pending} tone="warn" icon={ClockIcon} loading={loadingStats} note={st.pending ? "needs review" : ""} />
        <Stat label="Approved" value={st.approved} tone="success" icon={CheckCircleIcon} loading={loadingStats} />
        <Stat label="Rejected" value={st.rejected} tone="danger" icon={XCircleIcon} loading={loadingStats} />
      </div>

      <section className="card">
        <div className="flex flex-col gap-3 border-b border-line p-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="tabs" role="tablist" aria-label="Filter applications by status">
            {FILTERS.map(([key, label]) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={status === key}
                className="tab"
                onClick={() => {
                  setStatus(key);
                  setPage(1);
                }}
              >
                {label}
                {key !== "all" && st[key] > 0 && <span className="ml-1.5 tabular-nums opacity-70">{st[key]}</span>}
              </button>
            ))}
          </div>
          <label className="relative block w-full lg:w-72">
            <span className="sr-only">Search applications</span>
            <MagnifyingGlassIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-faint" aria-hidden="true" />
            <input
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setPage(1);
              }}
              placeholder="Search name, reg. no, position"
              className="input w-full pl-9"
            />
          </label>
        </div>

        {data.error ? (
          <div className="p-5">
            <EmptyState title="Connection error" description={data.error} compact />
          </div>
        ) : data.loading && !data.applications.length ? (
          <div className="p-5">
            <SkeletonList rows={4} />
          </div>
        ) : !rows.length ? (
          <div className="p-5">
            <EmptyState
              compact
              title={q ? "No matches" : "No applications"}
              description={q ? "Try a different search." : `There are no ${status === "all" ? "" : status} applications right now.`}
            />
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="table-x min-w-[820px]">
                <thead>
                  <tr>
                    <SortHeader label="Student" col="name" sort={sort} onSort={onSort} />
                    <SortHeader label="Register no." col="registerNumber" sort={sort} onSort={onSort} />
                    <SortHeader label="Year" col="year" sort={sort} onSort={onSort} />
                    <SortHeader label="Position" col="position" sort={sort} onSort={onSort} />
                    <SortHeader label="Applied" col="appliedAt" sort={sort} onSort={onSort} />
                    <th>Status</th>
                    <th className="text-right">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {visible.map((a) => (
                    <tr key={a._id}>
                      <td className="font-medium text-fg">{a.name}</td>
                      <td className="font-mono text-[13px]">{a.registerNumber || "—"}</td>
                      <td>{yearLabel(a.year, { short: true })}</td>
                      <td>
                        {a.position || <span className="text-faint">Legacy application</span>}
                        {(a.achievementProofs?.length || 0) + (a.experienceProofs?.length || 0) > 0 && (
                          <span className="meta ml-2" title="Proof documents attached">
                            📎 {(a.achievementProofs?.length || 0) + (a.experienceProofs?.length || 0)}
                          </span>
                        )}
                      </td>
                      <td className="font-mono text-[13px] tabular-nums">{fmtDate(a.appliedAt)}</td>
                      <td>
                        <StatusBadge status={a.status} />
                      </td>
                      <td className="text-right">
                        <button type="button" className="btn btn-ghost btn-sm" onClick={() => setOpenId(a._id)}>
                          View details
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination page={current} pages={pages} total={rows.length} onPage={setPage} label="applications" />
          </>
        )}
      </section>

      {openId && <ReviewModal id={openId} onClose={() => setOpenId(null)} onReviewed={load} />}
    </div>
  );
}
