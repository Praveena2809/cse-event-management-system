import { useCallback, useEffect, useState } from "react";
import toast from "react-hot-toast";
import { BanknotesIcon, ExclamationTriangleIcon, PaperClipIcon, TrashIcon, WalletIcon } from "@heroicons/react/24/outline";
import { api } from "../services/api";
import { useAuth } from "../context/AuthContext";
import PageHeader from "../components/ui/PageHeader";
import Stat from "../components/ui/Stat";
import Modal from "../components/ui/Modal";
import EmptyState from "../components/ui/EmptyState";
import { SkeletonList } from "../components/ui/Skeleton";
import { confirmDialog } from "../utils/confirm";
import { assetUrl } from "../utils/media";
import { fmtDate } from "../utils/format";

const inr = (n) => `₹${Number(n || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;

function Meter({ planned, spent }) {
  const pct = planned > 0 ? Math.min(100, (spent / planned) * 100) : spent > 0 ? 100 : 0;
  const over = planned > 0 && spent > planned;
  return (
    <div className="h-2 w-full border border-line bg-surface-2" role="img" aria-label={`${Math.round(pct)}% of budget used`}>
      <div className={`h-full ${over ? "bg-danger" : "bg-accent"}`} style={{ width: `${pct}%` }} />
    </div>
  );
}

function ExpensesModal({ eventRow, categories, onClose, onChanged }) {
  const { user } = useAuth();
  const overseer = ["hod", "head_coordinator"].includes(user?.role);
  const [state, setState] = useState({ loading: true });
  const [form, setForm] = useState({ title: "", amount: "", category: "Other", spentAt: "", notes: "" });
  const [file, setFile] = useState(null);
  const [fileKey, setFileKey] = useState(0);
  const [busy, setBusy] = useState(false);

  const load = useCallback(
    () =>
      api.get(`/budgets/events/${eventRow._id}/expenses`).then(
        ({ data }) => setState({ loading: false, ...data }),
        (err) => setState({ loading: false, error: err?.response?.data?.message || "Could not load expenses" })
      ),
    [eventRow._id]
  );
  useEffect(() => {
    load();
  }, [load]);

  const add = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const fd = new FormData();
      Object.entries(form).forEach(([k, v]) => v !== "" && fd.append(k, v));
      if (file) fd.append("receipt", file);
      await api.post(`/budgets/events/${eventRow._id}/expenses`, fd, { headers: { "Content-Type": "multipart/form-data" } });
      toast.success("Expense added");
      setForm({ title: "", amount: "", category: form.category, spentAt: "", notes: "" });
      setFile(null);
      setFileKey((k) => k + 1);
      await load();
      onChanged();
    } catch (err) {
      toast.error(err?.response?.data?.message || "Could not add the expense");
    } finally {
      setBusy(false);
    }
  };

  const remove = async (x) => {
    if (!(await confirmDialog(`Delete "${x.title}" (${inr(x.amount)})?`, { title: "Delete expense", confirmLabel: "Delete", tone: "danger" }))) return;
    try {
      await api.delete(`/budgets/expenses/${x._id}`);
      toast.success("Expense deleted");
      await load();
      onChanged();
    } catch (err) {
      toast.error(err?.response?.data?.message || "Could not delete");
    }
  };

  const myId = String(user?._id || user?.id || "");

  return (
    <Modal open onClose={onClose} size="lg" title={`budget // ${eventRow.name}`}>
      {state.loading ? (
        <SkeletonList rows={3} />
      ) : state.error ? (
        <p className="text-sm text-danger">{state.error}</p>
      ) : (
        <div className="space-y-5">
          <div className="grid grid-cols-3 gap-px border border-line bg-line">
            {[
              ["Planned", inr(state.event.planned)],
              ["Spent", inr(state.spent)],
              ["Remaining", inr(state.event.planned - state.spent)],
            ].map(([k, v]) => (
              <div key={k} className="bg-surface px-4 py-3">
                <p className="eyebrow">{k}</p>
                <p className={`mt-1 font-mono text-[15px] tabular-nums ${k === "Remaining" && state.event.planned - state.spent < 0 ? "text-danger" : "text-fg"}`}>{v}</p>
              </div>
            ))}
          </div>
          <Meter planned={state.event.planned} spent={state.spent} />
          {Object.keys(state.byCategory || {}).length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {Object.entries(state.byCategory).map(([c, v]) => (
                <span key={c} className="badge">
                  {c}: {inr(v)}
                </span>
              ))}
            </div>
          )}

          <form onSubmit={add} className="grid gap-3 border border-line p-4 sm:grid-cols-6">
            <p className="eyebrow sm:col-span-6">Log an expense</p>
            <input aria-label="Description" value={form.title} maxLength={150} onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))} placeholder="What was it for?" className="input sm:col-span-3" required />
            <input aria-label="Amount in rupees" type="number" min="0.01" step="0.01" value={form.amount} onChange={(e) => setForm((f) => ({ ...f, amount: e.target.value }))} placeholder="Amount ₹" className="input sm:col-span-1" required />
            <select aria-label="Category" value={form.category} onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))} className="input sm:col-span-2">
              {categories.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
            <input aria-label="Date" type="date" value={form.spentAt} onChange={(e) => setForm((f) => ({ ...f, spentAt: e.target.value }))} className="input sm:col-span-2" />
            <input key={fileKey} aria-label="Receipt (PDF, PNG or JPG)" type="file" accept="application/pdf,image/png,image/jpeg" onChange={(e) => setFile(e.target.files?.[0] || null)} className="input sm:col-span-3" />
            <button type="submit" className="btn btn-primary sm:col-span-1" disabled={busy}>
              {busy ? "…" : "Add"}
            </button>
          </form>

          {!state.expenses.length ? (
            <p className="text-sm text-muted">No expenses logged yet.</p>
          ) : (
            <div className="overflow-x-auto border border-line">
              <table className="table-x min-w-[620px]">
                <thead>
                  <tr>
                    <th>Expense</th>
                    <th>Category</th>
                    <th>Date</th>
                    <th className="text-right">Amount</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {state.expenses.map((x) => (
                    <tr key={x._id}>
                      <td>
                        <p className="text-fg">{x.title}</p>
                        <p className="text-[12px] text-muted">by {x.createdBy?.name || "—"}</p>
                      </td>
                      <td>{x.category}</td>
                      <td className="font-mono text-[12.5px] tabular-nums">{fmtDate(x.spentAt)}</td>
                      <td className="text-right font-mono tabular-nums">{inr(x.amount)}</td>
                      <td>
                        <div className="flex justify-end gap-1">
                          {x.receipt?.url && (
                            <a href={assetUrl(x.receipt.url)} target="_blank" rel="noreferrer" className="btn btn-ghost btn-icon btn-sm" aria-label="Open receipt">
                              <PaperClipIcon className="h-4 w-4" />
                            </a>
                          )}
                          {(overseer || String(x.createdBy?._id) === myId) && (
                            <button type="button" className="btn btn-ghost btn-icon btn-sm text-danger" aria-label={`Delete ${x.title}`} onClick={() => remove(x)}>
                              <TrashIcon className="h-4 w-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </Modal>
  );
}

// Planned vs spent. Coordinators see their events; HOD / head coordinators see all.
export default function Budgets() {
  const [state, setState] = useState({ loading: true, events: [], totals: null, categories: [] });
  const [open, setOpen] = useState(null);

  const load = useCallback(
    () =>
      api.get("/budgets").then(
        ({ data }) => setState({ loading: false, ...data }),
        (err) => setState({ loading: false, events: [], categories: [], error: err?.response?.data?.message || "Could not load budgets" })
      ),
    []
  );
  useEffect(() => {
    load();
  }, [load]);

  const t = state.totals || { planned: 0, spent: 0, overBudget: 0 };

  return (
    <div className="space-y-6">
      <PageHeader
        index="//"
        eyebrow="Finance"
        title="Budgets"
        description="Each event's planned budget against what has actually been spent. Log expenses with receipts as you go."
      />
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Stat label="Planned" value={Math.round(t.planned)} icon={WalletIcon} loading={state.loading} note="INR" />
        <Stat label="Spent" value={Math.round(t.spent)} icon={BanknotesIcon} tone="accent" loading={state.loading} note="INR" />
        <Stat label="Over budget" value={t.overBudget} icon={ExclamationTriangleIcon} tone={t.overBudget ? "danger" : "dim"} loading={state.loading} note="events" />
      </div>

      <section className="card">
        {state.loading ? (
          <div className="p-5">
            <SkeletonList rows={4} />
          </div>
        ) : state.error ? (
          <div className="p-5">
            <EmptyState compact title="Connection error" description={state.error} />
          </div>
        ) : !state.events.length ? (
          <div className="p-5">
            <EmptyState compact title="No events" description="Budgets appear for events you manage." />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="table-x min-w-[760px]">
              <thead>
                <tr>
                  <th>Event</th>
                  <th>Date</th>
                  <th className="text-right">Planned</th>
                  <th className="text-right">Spent</th>
                  <th className="w-[180px]">Used</th>
                  <th className="text-right">Details</th>
                </tr>
              </thead>
              <tbody>
                {state.events.map((e) => (
                  <tr key={e._id}>
                    <td>
                      <p className="font-medium text-fg">{e.name}</p>
                      <p className="text-[12px] text-muted">{e.createdBy?.name}</p>
                    </td>
                    <td className="font-mono text-[12.5px] tabular-nums">{fmtDate(e.date)}</td>
                    <td className="text-right font-mono tabular-nums">{inr(e.planned)}</td>
                    <td className={`text-right font-mono tabular-nums ${e.overBudget ? "text-danger" : ""}`}>{inr(e.spent)}</td>
                    <td>
                      <Meter planned={e.planned} spent={e.spent} />
                      {e.overBudget && <span className="mt-1 block font-mono text-[10.5px] text-danger">over by {inr(e.spent - e.planned)}</span>}
                    </td>
                    <td className="text-right">
                      <button type="button" className="btn btn-ghost btn-sm" onClick={() => setOpen(e)}>
                        Expenses{e.expenses ? ` (${e.expenses})` : ""}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {open && <ExpensesModal eventRow={open} categories={state.categories} onClose={() => setOpen(null)} onChanged={load} />}
    </div>
  );
}
