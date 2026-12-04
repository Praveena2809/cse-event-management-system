import { useEffect, useMemo, useState } from "react";
import toast from "react-hot-toast";
import { api, getErrorMessage } from "../services/api";
import { TestResultBadge } from "./CertificateStatus";
import { confirmDialog } from "../utils/confirm";

/*
 * Workshop test eligibility: configuration + participant-wise results.
 * The backend validates everything and only lets the workshop's managers
 * (and HOD) use these endpoints.
 */

const inputClass = "input input-sm";
const FILTERS = ["all", "pending", "passed", "failed"];

export default function WorkshopResults({ subeventId }) {
  const [config, setConfig] = useState(null);
  const [form, setForm] = useState({ testRequired: false, maxMarks: 100, passMarks: 40 });
  const [rows, setRows] = useState([]);
  const [marks, setMarks] = useState({}); // registrationId -> string being edited
  const [filter, setFilter] = useState("all");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState("");

  const apply = (data) => {
    setConfig(data.config);
    setForm({
      testRequired: data.config.testRequired,
      maxMarks: data.config.maxMarks,
      passMarks: data.config.passMarks,
    });
    if (data.results) {
      setRows(data.results);
      setMarks(Object.fromEntries(data.results.map((r) => [r.registrationId, r.marks ?? ""])));
    }
  };

  const [refreshKey, setRefreshKey] = useState(0);
  const load = () => setRefreshKey((k) => k + 1);

  useEffect(() => {
    let active = true;
    api
      .get(`/events/subevents/${subeventId}/test-results`)
      .then(({ data }) => active && apply(data))
      .catch(async (err) => toast.error(await getErrorMessage(err, "Could not load results")))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [subeventId, refreshKey]);

  const saveConfig = async () => {
    const maxMarks = Number(form.maxMarks);
    const passMarks = Number(form.passMarks);
    if (form.testRequired) {
      if (!Number.isFinite(maxMarks) || maxMarks < 1 || maxMarks > 1000)
        return toast.error("Maximum marks must be between 1 and 1000");
      if (!Number.isFinite(passMarks) || passMarks < 0 || passMarks > maxMarks)
        return toast.error("Pass marks must be between 0 and the maximum marks");
    }
    if (
      config.testRequired &&
      !form.testRequired &&
      !(await confirmDialog(
        "Disable the test requirement?\n\nCertificate eligibility will go back to the attendance rules only. Entered marks are kept."
      , { tone: "danger" }))
    )
      return;
    try {
      setSaving("config");
      await api.patch(`/events/subevents/${subeventId}/test-config`, {
        testRequired: form.testRequired,
        maxMarks,
        passMarks,
      });
      toast.success(form.testRequired ? "Test requirement saved" : "Test requirement disabled");
      load();
    } catch (err) {
      toast.error(await getErrorMessage(err, "Could not save settings"));
    } finally {
      setSaving("");
    }
  };

  const changed = useMemo(
    () => rows.filter((r) => String(marks[r.registrationId] ?? "") !== String(r.marks ?? "")),
    [rows, marks]
  );

  const saveResults = async () => {
    const max = config.maxMarks;
    const results = [];
    for (const r of changed) {
      const raw = String(marks[r.registrationId]).trim();
      if (raw === "") {
        results.push({ registrationId: r.registrationId, marks: null });
        continue;
      }
      const value = Number(raw);
      if (!Number.isFinite(value) || value < 0 || value > max) {
        toast.error(`Marks for ${r.name} must be between 0 and ${max}`);
        return;
      }
      results.push({ registrationId: r.registrationId, marks: value });
    }
    try {
      setSaving("results");
      const { data } = await api.put(`/events/subevents/${subeventId}/test-results`, { results });
      apply(data);
      toast.success(`Saved ${results.length} result(s)`);
    } catch (err) {
      toast.error(await getErrorMessage(err, "Could not save results"));
    } finally {
      setSaving("");
    }
  };

  if (loading && !config) return <p className="text-sm text-muted">Loading results...</p>;
  if (!config) return null;

  const counts = rows.reduce(
    (acc, r) => ({ ...acc, [r.testStatus]: (acc[r.testStatus] || 0) + 1, eligible: acc.eligible + (r.eligible ? 1 : 0) }),
    { eligible: 0 }
  );
  const visibleRows = rows.filter((r) => filter === "all" || r.testStatus === filter);

  return (
    <div className="space-y-4 rounded-xl border border-line p-4">
      <div>
        <p className="font-semibold text-fg">Workshop test eligibility</p>
        <p className="text-xs text-muted">
          Without a test, the attendance rules decide certificates. With a test, participants must also pass it.
          Certificates already issued stay valid.
        </p>
      </div>

      <div className="flex flex-wrap items-end gap-3">
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={form.testRequired}
            onChange={(e) => setForm((f) => ({ ...f, testRequired: e.target.checked }))}
          />
          Test required for certificate
        </label>
        {form.testRequired && (
          <>
            <div>
              <label className="block text-xs text-muted">Maximum marks</label>
              <input type="number" min={1} max={1000} value={form.maxMarks}
                onChange={(e) => setForm((f) => ({ ...f, maxMarks: e.target.value }))} className={`${inputClass} w-28`} />
            </div>
            <div>
              <label className="block text-xs text-muted">Pass marks (≥)</label>
              <input type="number" min={0} value={form.passMarks}
                onChange={(e) => setForm((f) => ({ ...f, passMarks: e.target.value }))} className={`${inputClass} w-28`} />
            </div>
          </>
        )}
        <button
          onClick={saveConfig}
          disabled={!!saving}
          className="btn btn-primary"
        >
          {saving === "config" ? "Saving..." : "Save settings"}
        </button>
      </div>

      {config.testRequired && (
        <>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            {FILTERS.map((f) => (
              <button
                key={f}
                onClick={() => setFilter(f)}
                className={`chip ${
                  filter === f ? "is-active" : ""
                }`}
              >
                {f} ({f === "all" ? rows.length : counts[f] || 0})
              </button>
            ))}
            <span className="ml-auto text-muted">
              Eligible for certificate: <b>{counts.eligible}</b> / {rows.length}
            </span>
          </div>

          {rows.length === 0 ? (
            <p className="text-sm text-muted">No registered participants yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full text-left text-sm">
                <thead className="text-xs uppercase text-muted">
                  <tr>
                    <th className="py-2 pr-3">Participant</th>
                    <th className="py-2 pr-3">Attendance</th>
                    <th className="py-2 pr-3">Marks / {config.maxMarks}</th>
                    <th className="py-2 pr-3">Result</th>
                    <th className="py-2">Certificate</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {visibleRows.map((r) => (
                    <tr key={r.registrationId}>
                      <td className="py-2 pr-3">
                        <p className="font-medium text-fg">
                          {r.name}{" "}
                          {r.isGuest && (
                            <span className="rounded bg-accent-soft px-1.5 py-0.5 text-[10px] font-semibold text-accent-text">
                              GUEST
                            </span>
                          )}
                        </p>
                        <p className="text-xs text-muted">{r.isGuest ? r.collegeName : r.registerNumber || r.email}</p>
                      </td>
                      <td className="py-2 pr-3 text-muted">{r.attendancePercentage}%</td>
                      <td className="py-2 pr-3">
                        <input
                          type="number"
                          min={0}
                          max={config.maxMarks}
                          placeholder="Pending"
                          aria-label={`Marks for ${r.name}`}
                          value={marks[r.registrationId] ?? ""}
                          onChange={(e) => setMarks((m) => ({ ...m, [r.registrationId]: e.target.value }))}
                          className={`${inputClass} w-24`}
                        />
                      </td>
                      <td className="py-2 pr-3">
                        <TestResultBadge test={{ required: true, status: r.testStatus }} />
                      </td>
                      <td className="py-2 text-xs">
                        {r.eligible ? (
                          <span className="font-medium text-success">Eligible</span>
                        ) : (
                          <span className="text-muted" title={r.reason}>
                            Not eligible
                          </span>
                        )}
                        {r.certificateIssued && <span className="ml-1 text-muted">(issued)</span>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <div className="flex items-center gap-3">
            <button
              onClick={saveResults}
              disabled={!changed.length || !!saving}
              className="btn btn-success"
            >
              {saving === "results" ? "Saving..." : `Save results${changed.length ? ` (${changed.length})` : ""}`}
            </button>
            <span className="text-xs text-muted">Leave marks empty to keep a result pending.</span>
          </div>
        </>
      )}
    </div>
  );
}
