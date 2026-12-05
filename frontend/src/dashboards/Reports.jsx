import { useEffect, useMemo, useState } from "react";
import toast from "react-hot-toast";
import { ArrowDownTrayIcon } from "@heroicons/react/24/outline";
import { api, saveBlob } from "../services/api";
import PageHeader from "../components/ui/PageHeader";
import Panel from "../components/ui/Panel";
import Stat from "../components/ui/Stat";
import EmptyState from "../components/ui/EmptyState";
import { SkeletonList } from "../components/ui/Skeleton";

const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

// Odd semester Jul–Dec, even semester Jan–Jun (Anna University pattern)
const presetsFor = (now) => {
  const y = now.getFullYear();
  const odd = now.getMonth() >= 6;
  return [
    odd
      ? ["This semester (odd)", `${y}-07-01`, `${y}-12-31`]
      : ["This semester (even)", `${y}-01-01`, `${y}-06-30`],
    odd
      ? ["Last semester (even)", `${y}-01-01`, `${y}-06-30`]
      : ["Last semester (odd)", `${y - 1}-07-01`, `${y - 1}-12-31`],
    odd ? ["Academic year", `${y}-07-01`, `${y + 1}-06-30`] : ["Academic year", `${y - 1}-07-01`, `${y}-06-30`],
    ["Last 30 days", ymd(new Date(+now - 30 * 86400000)), ymd(now)],
  ];
};

const TYPES = [
  ["ceg_cse", "CEG CSE"],
  ["ceg_other", "Other CEG depts"],
  ["other_college", "Guests · other colleges"],
  ["external", "External guests"],
  ["guest_link", "Guest-link registrations"],
];

const YEARS = [
  ["1", "1st year"],
  ["2", "2nd year"],
  ["3", "3rd year"],
  ["4", "4th year"],
  ["passed_out", "Passed out"],
  ["unknown", "Not set"],
  ["guests", "Guests"],
];

// HOD / head coordinators: department report for a period, with CSV and PDF export.
export default function Reports() {
  const [now] = useState(() => new Date());
  const presets = useMemo(() => presetsFor(now), [now]);
  const [range, setRange] = useState({ from: presets[0][1], to: presets[0][2] });
  const [state, setState] = useState({ loading: true });
  const [busy, setBusy] = useState("");

  useEffect(() => {
    if (!range.from || !range.to) return undefined;
    let alive = true;
    api.get("/reports/department", { params: range }).then(
      ({ data }) => alive && setState({ loading: false, report: data }),
      (err) => alive && setState({ loading: false, error: err?.response?.data?.message || "Could not build the report" })
    );
    return () => {
      alive = false;
    };
  }, [range]);

  const download = async (format) => {
    setBusy(format);
    try {
      const res = await api.get("/reports/department", { params: { ...range, format }, responseType: "blob" });
      saveBlob(res.data, `cse-events-report_${range.from}_${range.to}.${format}`);
    } catch {
      toast.error("Download failed");
    } finally {
      setBusy("");
    }
  };

  const r = state.report;
  const s = r?.summary;
  const maxYear = r ? Math.max(1, ...YEARS.map(([k]) => r.participationByYear[k] || 0)) : 1;

  return (
    <div className="space-y-6">
      <PageHeader
        index="//"
        eyebrow="Insights"
        title="Department reports"
        description="Events held, participation by year of study, attendance, feedback, volunteering and budgets for any period — ready for accreditation paperwork."
        actions={
          <>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => download("csv")} disabled={!!busy || !r}>
              <ArrowDownTrayIcon className="h-4 w-4" aria-hidden="true" />
              {busy === "csv" ? "Preparing…" : "Excel (CSV)"}
            </button>
            <button type="button" className="btn btn-primary btn-sm" onClick={() => download("pdf")} disabled={!!busy || !r}>
              <ArrowDownTrayIcon className="h-4 w-4" aria-hidden="true" />
              {busy === "pdf" ? "Preparing…" : "PDF"}
            </button>
          </>
        }
      />

      <section className="card flex flex-col gap-4 p-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Report period">
          {presets.map(([label, from, to]) => (
            <button
              key={label}
              type="button"
              className={`chip ${range.from === from && range.to === to ? "is-active" : ""}`}
              aria-pressed={range.from === from && range.to === to}
              onClick={() => {
                setState({ loading: true });
                setRange({ from, to });
              }}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-end gap-2">
          <div>
            <label htmlFor="rp-from" className="field-label">
              From
            </label>
            <input id="rp-from" type="date" value={range.from} max={range.to} onChange={(e) => setRange((x) => ({ ...x, from: e.target.value }))} className="input mt-1" />
          </div>
          <div>
            <label htmlFor="rp-to" className="field-label">
              To
            </label>
            <input id="rp-to" type="date" value={range.to} min={range.from} onChange={(e) => setRange((x) => ({ ...x, to: e.target.value }))} className="input mt-1" />
          </div>
        </div>
      </section>

      {state.error ? (
        <EmptyState compact title="Could not build the report" description={state.error} />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Stat label="Events held" value={s?.events || 0} loading={state.loading} note={s ? `${s.sessions} sessions` : ""} />
            <Stat label="Registrations" value={s?.registrations || 0} loading={state.loading} note={s ? `${s.uniqueStudents} students` : ""} />
            <Stat label="Attendance" value={Math.round(s?.attendanceRate || 0)} tone="accent" loading={state.loading} note="%" />
            <Stat
              label="Feedback"
              value={s?.feedbackCount || 0}
              tone="success"
              loading={state.loading}
              note={s?.averageRating ? `avg ${s.averageRating}/5` : "no ratings"}
            />
          </div>

          <div className="grid gap-6 xl:grid-cols-[1fr_1.6fr]">
            <Panel eyebrow="Who took part" title="By year of study" className="min-w-0">
              {state.loading ? (
                <SkeletonList rows={4} />
              ) : (
                <ul className="space-y-3">
                  {YEARS.map(([k, label]) => {
                    const v = r.participationByYear[k] || 0;
                    return (
                      <li key={k}>
                        <div className="mb-1 flex justify-between font-mono text-[11px] uppercase tracking-[0.14em]">
                          <span className="text-muted">{label}</span>
                          <span className="tabular-nums text-fg">{v}</span>
                        </div>
                        <div className="h-2 border border-line bg-surface-2">
                          <div className="h-full bg-accent transition-all duration-700" style={{ width: `${(v / maxYear) * 100}%` }} />
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
              {r?.participationByType && (
                <div className="mt-6">
                  <p className="eyebrow mb-2">By account type</p>
                  <div className="flex flex-wrap gap-1.5">
                    {TYPES.map(([k, label]) => (
                      <span key={k} className="badge">
                        {label}: {r.participationByType[k] || 0}
                      </span>
                    ))}
                  </div>
                </div>
              )}
              {s && (
                <dl className="mt-6 grid grid-cols-2 gap-px border border-line bg-line">
                  {[
                    ["Workshops", s.workshops],
                    ["Competitions", s.competitions],
                    ["Volunteers", `${s.volunteers} · ${s.volunteerHours} h`],
                    ["Spent / planned", `₹${s.budgetSpent.toLocaleString("en-IN")} / ₹${s.budgetPlanned.toLocaleString("en-IN")}`],
                  ].map(([k, v]) => (
                    <div key={k} className="bg-surface px-3 py-2.5">
                      <dt className="eyebrow">{k}</dt>
                      <dd className="mt-1 font-mono text-[13px] tabular-nums text-fg">{v}</dd>
                    </div>
                  ))}
                </dl>
              )}
            </Panel>

            <Panel eyebrow="Detail" title="Events" bodyClassName="" className="min-w-0">
              {state.loading ? (
                <div className="p-5">
                  <SkeletonList rows={4} />
                </div>
              ) : !r.events.length ? (
                <p className="p-5 text-sm text-muted">No approved events in this period.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="table-x min-w-[680px]">
                    <thead>
                      <tr>
                        <th>Event</th>
                        <th className="text-right">Reg.</th>
                        <th className="text-right">Att.</th>
                        <th className="text-right">Rating</th>
                        <th className="text-right">Vol. h</th>
                        <th className="text-right">Spent</th>
                      </tr>
                    </thead>
                    <tbody>
                      {r.events.map((e) => (
                        <tr key={`${e.event}-${e.date}`}>
                          <td>
                            <p className="font-medium text-fg">{e.event}</p>
                            <p className="font-mono text-[11.5px] text-muted">
                              {e.date} · {e.sessions} session{e.sessions === 1 ? "" : "s"}
                            </p>
                          </td>
                          <td className="text-right tabular-nums">{e.registrations}</td>
                          <td className="text-right tabular-nums">{e.attendanceRate}%</td>
                          <td className="text-right tabular-nums">{e.averageRating ?? "—"}</td>
                          <td className="text-right tabular-nums">{e.volunteerHours}</td>
                          <td className="text-right font-mono text-[12.5px] tabular-nums">₹{e.budgetSpent.toLocaleString("en-IN")}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Panel>
          </div>
        </>
      )}
    </div>
  );
}
