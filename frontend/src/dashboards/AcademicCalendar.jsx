import { useCallback, useEffect, useState } from "react";
import toast from "react-hot-toast";
import { AcademicCapIcon, ArrowPathIcon, CalendarDaysIcon } from "@heroicons/react/24/outline";
import { api } from "../services/api";
import PageHeader from "../components/ui/PageHeader";
import Panel from "../components/ui/Panel";
import Stat from "../components/ui/Stat";
import EmptyState from "../components/ui/EmptyState";
import { Skeleton } from "../components/ui/Skeleton";
import { confirmDialog } from "../utils/confirm";
import { fmtDate, fmtDateTime } from "../utils/format";

const DAY = 86400000;

// <input type="date"> works in local dates: start at 00:00, end at 23:59:59
const toInput = (d) => {
  if (!d) return "";
  const x = new Date(d);
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`;
};
const fromInput = (s, endOfDay) => (s ? new Date(`${s}T${endOfDay ? "23:59:59" : "00:00:00"}`).toISOString() : "");

export default function AcademicCalendar() {
  const [state, setState] = useState({ loading: true });
  const [form, setForm] = useState({ startDate: "", endDate: "" });
  const [saving, setSaving] = useState(false);
  const [closing, setClosing] = useState(false);

  const apply = (data) => {
    setState({ loading: false, ...data });
    setForm({ startDate: toInput(data.calendar?.startDate), endDate: toInput(data.calendar?.endDate) });
  };

  const [now] = useState(() => Date.now());

  const load = useCallback(
    () =>
      api.get("/admin/academic-calendar").then(
        ({ data }) => apply(data),
        (err) => setState({ loading: false, error: err?.response?.data?.message || "Could not load the academic calendar" })
      ),
    []
  );

  useEffect(() => {
    load();
  }, [load]);

  const onSave = async (e) => {
    e.preventDefault();
    if (!form.startDate || !form.endDate) return toast.error("Enter both dates");
    setSaving(true);
    try {
      const { data } = await api.put("/admin/academic-calendar", {
        startDate: fromInput(form.startDate),
        endDate: fromInput(form.endDate, true),
      });
      apply(data);
      toast.success("Academic year saved");
    } catch (err) {
      toast.error(err?.response?.data?.message || "Could not save");
    } finally {
      setSaving(false);
    }
  };

  const onClose = async () => {
    const d = state.distribution || {};
    const ok = await confirmDialog(
      `Close academic year ${state.calendar.label} now? ${d[1] || 0} → 2nd year, ${d[2] || 0} → 3rd year, ${d[3] || 0} → 4th year and ${
        d[4] || 0
      } 4th-year student(s) will be marked as passed out. PG / M.Sc students and research scholars are not changed. The calendar then moves forward by one year. This cannot be undone automatically.`,
      { title: "Close academic year", confirmLabel: "Promote students", tone: "danger" }
    );
    if (!ok) return;
    setClosing(true);
    try {
      const { data } = await api.post("/admin/academic-calendar/close-year");
      apply(data);
      toast.success(`Academic year ${data.result?.closed || ""} closed — students promoted`);
    } catch (err) {
      toast.error(err?.response?.data?.message || "Could not close the academic year");
    } finally {
      setClosing(false);
    }
  };

  if (state.loading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-48 w-full" />
      </div>
    );
  }
  if (state.error) {
    return (
      <EmptyState
        title="Connection error"
        description={state.error}
        action={
          <button type="button" className="btn btn-ghost btn-sm" onClick={load}>
            Retry
          </button>
        }
      />
    );
  }

  const cal = state.calendar;
  const d = state.distribution || {};
  const total = cal ? new Date(cal.endDate) - new Date(cal.startDate) : 0;
  const progress = cal ? Math.min(1, Math.max(0, (now - new Date(cal.startDate)) / total)) : 0;
  const daysLeft = cal ? Math.max(0, Math.ceil((new Date(cal.endDate) - now) / DAY)) : 0;
  const dirty = cal && (form.startDate !== toInput(cal.startDate) || form.endDate !== toInput(cal.endDate));

  return (
    <div className="space-y-6">
      <PageHeader
        index="//"
        eyebrow="System"
        title="Academic year"
        description="Set when the academic year starts and ends. When it ends, every student moves up a year automatically and 4th-year students become passed-out students."
        actions={
          <button type="button" onClick={load} className="btn btn-ghost btn-sm">
            <ArrowPathIcon className="h-4 w-4" aria-hidden="true" />
            Refresh
          </button>
        }
      />

      <div className="grid gap-6 xl:grid-cols-[1.2fr_1fr]">
        <Panel eyebrow="Calendar" title={cal ? `Academic year ${cal.label}` : "Not configured"}>
          {cal ? (
            <div className="mb-6 space-y-3">
              <div className="flex flex-wrap items-end justify-between gap-2">
                <p className="text-sm text-muted">
                  {fmtDate(cal.startDate)} → {fmtDate(cal.endDate)}
                </p>
                <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-accent-text">
                  {daysLeft > 0 ? `Students move up in ${daysLeft} day${daysLeft === 1 ? "" : "s"}` : "Promotion due"}
                </p>
              </div>
              <div className="h-2 w-full border border-line bg-surface-2" role="progressbar" aria-valuenow={Math.round(progress * 100)} aria-valuemin={0} aria-valuemax={100} aria-label="Academic year progress">
                <div className="h-full bg-accent transition-[width] duration-700" style={{ width: `${progress * 100}%` }} />
              </div>
            </div>
          ) : (
            <p className="mb-6 text-sm text-muted">
              No academic year is set, so students are not promoted automatically. Enter the current academic year to turn it on.
            </p>
          )}

          <form onSubmit={onSave} className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="ay-start" className="field-label">
                Starts on
              </label>
              <input
                id="ay-start"
                type="date"
                value={form.startDate}
                onChange={(e) => setForm((f) => ({ ...f, startDate: e.target.value }))}
                className="input mt-1 w-full"
                required
              />
            </div>
            <div>
              <label htmlFor="ay-end" className="field-label">
                Ends on
              </label>
              <input
                id="ay-end"
                type="date"
                value={form.endDate}
                min={form.startDate || undefined}
                onChange={(e) => setForm((f) => ({ ...f, endDate: e.target.value }))}
                className="input mt-1 w-full"
                required
              />
            </div>
            <p className="text-[13px] text-muted sm:col-span-2">
              Students are promoted after the end date (checked every hour). The calendar then rolls forward one year — adjust the
              dates here whenever the university publishes the new schedule.
            </p>
            <div className="flex flex-wrap justify-end gap-2 sm:col-span-2">
              {cal && (
                <button type="button" className="btn btn-danger" onClick={onClose} disabled={closing || saving}>
                  {closing ? "Promoting…" : "Close academic year now"}
                </button>
              )}
              <button type="submit" className="btn btn-primary" disabled={saving || (cal && !dirty)}>
                <CalendarDaysIcon className="h-4 w-4" aria-hidden="true" />
                {saving ? "Saving…" : cal ? "Save dates" : "Set academic year"}
              </button>
            </div>
          </form>
        </Panel>

        <Panel eyebrow="Students" title="By year of study" bodyClassName="p-4">
          <div className="grid grid-cols-2 gap-3">
            {[
              ["1st year", d[1]],
              ["2nd year", d[2]],
              ["3rd year", d[3]],
              ["4th year", d[4]],
            ].map(([label, v]) => (
              <Stat key={label} label={label} value={v || 0} icon={AcademicCapIcon} />
            ))}
            <Stat label="PG / M.Sc / Research" value={d.other || 0} icon={AcademicCapIcon} note="not promoted" />
            <Stat label="Passed out" value={d.passed_out || 0} tone="dim" note="alumni" />
          </div>
          {d.unset > 0 && (
            <p className="mt-3 text-[13px] text-warn">
              {d.unset} student account(s) have no year set and are not promoted.
            </p>
          )}
        </Panel>
      </div>

      <Panel eyebrow="Log" title="Promotion history" bodyClassName="">
        {cal?.history?.length ? (
          <div className="overflow-x-auto">
            <table className="table-x min-w-[640px]">
              <thead>
                <tr>
                  <th>Run at</th>
                  <th>Year closed</th>
                  <th>Trigger</th>
                  <th className="text-right">→ 2nd</th>
                  <th className="text-right">→ 3rd</th>
                  <th className="text-right">→ 4th</th>
                  <th className="text-right">Passed out</th>
                </tr>
              </thead>
              <tbody>
                {cal.history.map((h, i) => (
                  <tr key={i}>
                    <td className="font-mono text-[13px] tabular-nums">{fmtDateTime(h.ranAt)}</td>
                    <td>{h.academicYear}</td>
                    <td>
                      <span className={`badge ${h.trigger === "manual" ? "badge-warn" : ""}`}>
                        {h.trigger === "manual" ? `Manual${h.by?.name ? ` · ${h.by.name}` : ""}` : "Automatic"}
                      </span>
                    </td>
                    <td className="text-right tabular-nums">{h.promoted?.toYear2 ?? 0}</td>
                    <td className="text-right tabular-nums">{h.promoted?.toYear3 ?? 0}</td>
                    <td className="text-right tabular-nums">{h.promoted?.toYear4 ?? 0}</td>
                    <td className="text-right tabular-nums">{h.promoted?.passedOut ?? 0}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="p-5 text-sm text-muted">No promotions have run yet.</p>
        )}
      </Panel>
    </div>
  );
}
