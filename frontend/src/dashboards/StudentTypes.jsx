import { useEffect, useMemo, useState } from "react";
import toast from "react-hot-toast";
import { MagnifyingGlassIcon } from "@heroicons/react/24/outline";
import { api } from "../services/api";
import PageHeader from "../components/ui/PageHeader";
import EmptyState from "../components/ui/EmptyState";
import { SkeletonList } from "../components/ui/Skeleton";
import { Pagination } from "../components/ui/DataTableControls";
import { PARTICIPANT_TYPES, TYPE_LABEL } from "../utils/participantTypes";
import { ROLE_LABELS } from "../utils/roles";
import { confirmDialog } from "../utils/confirm";

const STUDENT_ROLES = ["participant", "coordinator", "head_coordinator"];
const PAGE = 25;

// HOD: correct a student's type (CEG CSE / other CEG department / other college / external).
export default function StudentTypes() {
  const [state, setState] = useState({ loading: true, users: [] });
  const [q, setQ] = useState("");
  const [type, setType] = useState("");
  const [page, setPage] = useState(1);
  const [saving, setSaving] = useState("");

  useEffect(() => {
    let alive = true;
    api.get("/admin/users").then(
      ({ data }) => alive && setState({ loading: false, users: (data.users || []).filter((u) => STUDENT_ROLES.includes(u.role)) }),
      (err) => alive && setState({ loading: false, users: [], error: err?.response?.data?.message || "Could not load students" })
    );
    return () => {
      alive = false;
    };
  }, []);

  const filtered = useMemo(() => {
    const term = q.trim().toLowerCase();
    return state.users.filter(
      (u) =>
        (!type || (u.participantType || "ceg_cse") === type) &&
        (!term || [u.name, u.email, u.registerNumber, u.collegeName].some((v) => String(v || "").toLowerCase().includes(term)))
    );
  }, [state.users, q, type]);
  const pages = Math.max(1, Math.ceil(filtered.length / PAGE));
  const shown = filtered.slice((Math.min(page, pages) - 1) * PAGE, Math.min(page, pages) * PAGE);

  const change = async (u, next) => {
    if (next === (u.participantType || "ceg_cse")) return;
    const ok = await confirmDialog(`Change ${u.name} from "${TYPE_LABEL[u.participantType || "ceg_cse"]}" to "${TYPE_LABEL[next]}"? This decides which events they can join and whether they appear on the leaderboard.`, {
      title: "Change student type",
      confirmLabel: "Change",
    });
    if (!ok) return;
    setSaving(u._id);
    try {
      await api.patch(`/admin/users/${u._id}/participant-type`, { participantType: next });
      setState((s) => ({ ...s, users: s.users.map((x) => (x._id === u._id ? { ...x, participantType: next } : x)) }));
      toast.success(`${u.name} is now "${TYPE_LABEL[next]}"`);
    } catch (err) {
      toast.error(err?.response?.data?.message || "Could not change the type");
    } finally {
      setSaving("");
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        index="//"
        eyebrow="Department"
        title="Student types"
        description="Fix a student's type when they chose the wrong one at sign-up. Guests (other colleges, external) can only join open events, never appear on the leaderboard and cannot apply as coordinators. Changes are recorded in the audit log."
      />
      <section className="card flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <MagnifyingGlassIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-faint" aria-hidden="true" />
          <input
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setPage(1);
            }}
            placeholder="Search name, email, register number, college"
            className="input w-full pl-9"
            aria-label="Search students"
          />
        </div>
        <select
          value={type}
          onChange={(e) => {
            setType(e.target.value);
            setPage(1);
          }}
          className="input sm:w-56"
          aria-label="Filter by type"
        >
          <option value="">All types</option>
          {PARTICIPANT_TYPES.map((t) => (
            <option key={t.value} value={t.value}>
              {t.short}
            </option>
          ))}
        </select>
      </section>
      <section className="card">
        {state.loading ? (
          <div className="p-5">
            <SkeletonList rows={6} />
          </div>
        ) : state.error ? (
          <div className="p-5">
            <EmptyState compact title="Connection error" description={state.error} />
          </div>
        ) : !filtered.length ? (
          <div className="p-5">
            <EmptyState compact title="No students match" description="Try another search or type." />
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="table-x min-w-[720px]">
                <thead>
                  <tr>
                    <th>Student</th>
                    <th>College · department</th>
                    <th>Role</th>
                    <th className="w-56">Type</th>
                  </tr>
                </thead>
                <tbody>
                  {shown.map((u) => (
                    <tr key={u._id}>
                      <td>
                        <p className="text-fg">{u.name}</p>
                        <p className="font-mono text-[11.5px] text-muted">{u.registerNumber || u.email}</p>
                      </td>
                      <td className="text-[13px] text-fg-2">
                        {u.collegeName || "—"}
                        {u.department ? ` · ${u.department}` : ""}
                      </td>
                      <td>{ROLE_LABELS[u.role] || u.role}</td>
                      <td>
                        <select
                          value={u.participantType || "ceg_cse"}
                          disabled={saving === u._id}
                          onChange={(e) => change(u, e.target.value)}
                          className="input input-sm w-full"
                          aria-label={`Type of ${u.name}`}
                        >
                          {PARTICIPANT_TYPES.map((t) => (
                            <option key={t.value} value={t.value}>
                              {t.short}
                            </option>
                          ))}
                        </select>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination page={Math.min(page, pages)} pages={pages} total={filtered.length} label="students" onPage={setPage} />
          </>
        )}
      </section>
    </div>
  );
}
