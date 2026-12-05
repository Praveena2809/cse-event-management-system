import { useEffect, useMemo, useState } from "react";
import toast from "react-hot-toast";
import { api } from "../services/api";
import PageHeader from "../components/ui/PageHeader";
import Panel from "../components/ui/Panel";
import EmptyState from "../components/ui/EmptyState";
import { confirmDialog } from "../utils/confirm";
import { Pagination, SortHeader } from "../components/ui/DataTableControls";
import { sortRows } from "../utils/table";
import { ROLE_LABELS, STUDENT_ROLES } from "../utils/roles";
import { PARTICIPANT_TYPES } from "../utils/participantTypes";
import { isPassedOut, yearLabel } from "../utils/year";

const PAGE_SIZE = 10;

export default function ManageUsers() {
  const [users, setUsers] = useState([]);
  const [createForm, setCreateForm] = useState({ name: "", email: "", role: "hod" });
  const [q, setQ] = useState("");
  const [roleFilter, setRoleFilter] = useState("all");
  const [sort, setSort] = useState({ col: "name", dir: "asc" });
  const [page, setPage] = useState(1);

  const load = () => api.get("/admin/users").then(({ data }) => setUsers(data.users || []));

  useEffect(() => {
    load();
  }, []);

  const create = async (e) => {
    e.preventDefault();
    try {
      await api.post("/admin/users", createForm);
      toast.success("User created (credentials emailed if SMTP configured)");
      setCreateForm({ name: "", email: "", role: "hod" });
      load();
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed");
    }
  };

  const updateType = async (id, participantType) => {
    try {
      await api.patch(`/admin/users/${id}/participant-type`, { participantType });
      toast.success("Account type updated");
      load();
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed");
    }
  };

  const updateRole = async (id, role) => {
    try {
      await api.patch(`/admin/users/${id}/role`, { role });
      toast.success("Role updated");
      load();
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed");
    }
  };

  const remove = async (id) => {
    if (!(await confirmDialog("Delete this user? This cannot be undone.", { title: "Delete user", confirmLabel: "Delete", tone: "danger" }))) return;
    try {
      await api.delete(`/admin/users/${id}`);
      toast.success("Deleted");
      load();
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed");
    }
  };

  const onSort = (col) => setSort((s) => ({ col, dir: s.col === col && s.dir === "asc" ? "desc" : "asc" }));

  const filtered = useMemo(() => {
    const term = q.trim().toLowerCase();
    const rows = users.filter(
      (u) =>
        (roleFilter === "all" || u.role === roleFilter) &&
        (!term || u.name?.toLowerCase().includes(term) || u.email?.toLowerCase().includes(term))
    );
    return sortRows(rows, sort);
  }, [users, q, roleFilter, sort]);

  const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const current = Math.min(page, pages);
  const visible = filtered.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE);

  return (
    <div className="space-y-8">
      <PageHeader index="02" eyebrow="System" title="Manage users" description="Create staff accounts, change roles and remove users." />

      <Panel title="Create user">
        <form onSubmit={create} className="grid gap-3 md:grid-cols-[1fr_1fr_180px_auto]">
          <input
            placeholder="Full name"
            aria-label="Name"
            value={createForm.name}
            onChange={(e) => setCreateForm((f) => ({ ...f, name: e.target.value }))}
            className="input"
            required
          />
          <input
            placeholder="Email"
            aria-label="Email"
            type="email"
            value={createForm.email}
            onChange={(e) => setCreateForm((f) => ({ ...f, email: e.target.value }))}
            className="input"
            required
          />
          <select
            aria-label="Role"
            value={createForm.role}
            onChange={(e) => setCreateForm((f) => ({ ...f, role: e.target.value }))}
            className="input"
          >
            <option value="admin">admin</option>
            <option value="hod">hod</option>
            <option value="coordinator">coordinator</option>
            <option value="faculty">faculty</option>
          </select>
          <button className="btn btn-primary">Create</button>
        </form>
      </Panel>

      <Panel
        title="Directory"
        action={
          <div className="flex flex-wrap gap-2">
            <input
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setPage(1);
              }}
              placeholder="Search name or email…"
              aria-label="Search users"
              className="input input-sm w-56"
            />
            <select
              value={roleFilter}
              onChange={(e) => {
                setRoleFilter(e.target.value);
                setPage(1);
              }}
              aria-label="Filter by role"
              className="input input-sm w-44"
            >
              <option value="all">All roles</option>
              {Object.entries(ROLE_LABELS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </div>
        }
        bodyClassName=""
      >
        {visible.length === 0 ? (
          <div className="p-5">
            <EmptyState compact title="No users found" />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="table-x">
              <thead>
                <tr>
                  <SortHeader label="Name" col="name" sort={sort} onSort={onSort} />
                  <SortHeader label="Email" col="email" sort={sort} onSort={onSort} />
                  <SortHeader label="Year" col="year" sort={sort} onSort={onSort} />
                  <SortHeader label="Type" col="participantType" sort={sort} onSort={onSort} />
                  <SortHeader label="Role" col="role" sort={sort} onSort={onSort} />
                  <th className="text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((u) => (
                  <tr key={u._id}>
                    <td className="font-medium text-fg">{u.name}</td>
                    <td className="font-mono text-[12.5px] text-fg-2">{u.email}</td>
                    <td className="whitespace-nowrap">
                      {isPassedOut(u.year) ? (
                        <span className="badge">Passed out</span>
                      ) : (
                        <span className={u.year ? "text-fg-2" : "text-faint"}>{yearLabel(u.year, { short: true })}</span>
                      )}
                    </td>
                    <td>
                      {STUDENT_ROLES.includes(u.role) ? (
                        <select
                          value={u.participantType || "ceg_cse"}
                          onChange={(e) => updateType(u._id, e.target.value)}
                          aria-label={`Type for ${u.name}`}
                          className="input input-sm w-48"
                          disabled={u.role !== "participant"}
                          title={u.role !== "participant" ? "Coordinators are CEG CSE students" : undefined}
                        >
                          {PARTICIPANT_TYPES.map((t) => (
                            <option key={t.value} value={t.value}>
                              {t.short}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <span className="text-faint">staff</span>
                      )}
                    </td>
                    <td>
                      {u.role === "head_coordinator" ? (
                        <span className="badge badge-accent" title="Appointed by the HOD. The HOD revokes it from Manage Head Coordinators.">
                          head coordinator
                        </span>
                      ) : (
                      <select
                        value={u.role}
                        onChange={(e) => updateRole(u._id, e.target.value)}
                        aria-label={`Role for ${u.name}`}
                        className="input input-sm w-40"
                      >
                        <option value="participant">participant</option>
                        <option value="coordinator">coordinator</option>
                        <option value="faculty">faculty</option>
                        <option value="hod">hod</option>
                        <option value="admin">admin</option>
                      </select>
                      )}
                    </td>
                    <td className="text-right">
                      <button onClick={() => remove(u._id)} className="btn btn-danger btn-sm">
                        Delete
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <Pagination page={current} pages={pages} total={filtered.length} onPage={setPage} label="users" />
      </Panel>
    </div>
  );
}
