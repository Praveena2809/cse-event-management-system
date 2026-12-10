import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import { TrashIcon } from "@heroicons/react/24/outline";
import { api } from "../services/api";
import { assetUrl } from "../utils/media";
import { fmtDateTime } from "../utils/format";
import Modal from "./ui/Modal";
import { SkeletonList } from "./ui/Skeleton";

const FIELDS = [
  ["summary", "Summary", "What happened, how many took part, how it went (required)", 4000, 5],
  ["highlights", "Highlights", "Speakers, best moments, notable submissions", 2000, 3],
  ["outcomes", "Outcomes", "Winners, skills gained, follow-ups, collaborations", 2000, 3],
  ["challenges", "Challenges", "What to do differently next time", 2000, 3],
];

/**
 * Post-event report. Event team: file/edit (readOnly=false).
 * HOD / head coordinators: read (readOnly).
 */
export default function EventReportModal({ eventId, eventName, onClose, onSaved, readOnly = false }) {
  const [state, setState] = useState({ loading: true });
  const [form, setForm] = useState({ summary: "", highlights: "", outcomes: "", challenges: "" });
  const [keep, setKeep] = useState([]);
  const [files, setFiles] = useState([]);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    api.get(`/events/${eventId}/report`).then(
      ({ data }) => {
        if (!alive) return;
        const r = data.event.report || {};
        setForm({ summary: r.summary || "", highlights: r.highlights || "", outcomes: r.outcomes || "", challenges: r.challenges || "" });
        setKeep((r.photos || []).map((p) => p.url));
        setState({ loading: false, report: r, results: data.results || [] });
      },
      (err) => alive && setState({ loading: false, error: err?.response?.data?.message || "Could not load the report" })
    );
    return () => {
      alive = false;
    };
  }, [eventId]);

  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const fd = new FormData();
      Object.entries(form).forEach(([k, v]) => fd.append(k, v));
      fd.append("keepPhotos", JSON.stringify(keep));
      files.forEach((f) => fd.append("photos", f));
      const { data } = await api.put(`/events/${eventId}/report`, fd, { headers: { "Content-Type": "multipart/form-data" } });
      toast.success(data.message);
      onSaved?.();
      onClose();
    } catch (err) {
      toast.error(err?.response?.data?.message || "Could not save the report");
    } finally {
      setBusy(false);
    }
  };

  const r = state.report;
  const photos = (r?.photos || []).filter((p) => keep.includes(p.url));

  return (
    <Modal
      open
      onClose={busy ? () => {} : onClose}
      size="lg"
      title={`report // ${eventName}`}
      footer={
        readOnly ? null : (
          <>
            <button type="button" className="btn btn-ghost" onClick={onClose} disabled={busy}>
              Cancel
            </button>
            <button type="submit" form="report-form" className="btn btn-primary" disabled={busy || state.loading || !!state.error}>
              {busy ? "Saving…" : r?.submittedAt ? "Update report" : "File report"}
            </button>
          </>
        )
      }
    >
      {state.loading ? (
        <SkeletonList rows={4} />
      ) : state.error ? (
        <p className="text-sm text-danger">{state.error}</p>
      ) : readOnly ? (
        !r?.submittedAt ? (
          <p className="text-sm text-muted">No report filed yet.</p>
        ) : (
          <div className="space-y-4">
            <p className="meta">
              Filed {fmtDateTime(r.submittedAt)}
              {r.submittedBy?.name ? ` by ${r.submittedBy.name}` : ""}
              {r.updatedAt && r.updatedAt !== r.submittedAt ? ` · updated ${fmtDateTime(r.updatedAt)}` : ""}
            </p>
            {FIELDS.filter(([k]) => r[k]).map(([k, label]) => (
              <div key={k}>
                <p className="eyebrow mb-1">{label}</p>
                <p className="whitespace-pre-line text-sm text-fg-2">{r[k]}</p>
              </div>
            ))}
            {state.results.length > 0 && (
              <div>
                <p className="eyebrow mb-1">Results</p>
                <ul className="text-sm text-fg-2">
                  {state.results.map((s) => (
                    <li key={s._id}>
                      {s.name}: {s.results.winner ? `🏆 ${s.results.winner.team || s.results.winner.name}` : ""}
                      {s.results.runner ? ` · 🥈 ${s.results.runner.team || s.results.runner.name}` : ""}
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {r.photos?.length > 0 && (
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {r.photos.map((p) => (
                  <a key={p.url} href={assetUrl(p.url)} target="_blank" rel="noreferrer">
                    <img src={assetUrl(p.url)} alt="" className="aspect-square w-full border border-line object-cover" />
                  </a>
                ))}
              </div>
            )}
          </div>
        )
      ) : (
        <form id="report-form" onSubmit={save} className="space-y-4">
          <p className="text-sm text-muted">Filing the report marks the event completed. It goes into the department report for accreditation paperwork.</p>
          {FIELDS.map(([k, label, hint, max, rows]) => (
            <div key={k}>
              <label htmlFor={`rep-${k}`} className="field-label">
                {label}
              </label>
              <textarea
                id={`rep-${k}`}
                rows={rows}
                maxLength={max}
                placeholder={hint}
                value={form[k]}
                onChange={(e) => setForm((f) => ({ ...f, [k]: e.target.value }))}
                className="input mt-1 w-full resize-y"
                required={k === "summary"}
                minLength={k === "summary" ? 20 : undefined}
              />
            </div>
          ))}
          <div>
            <p className="field-label">Photos (up to 8)</p>
            {photos.length > 0 && (
              <div className="mt-1 grid grid-cols-3 gap-2 sm:grid-cols-6">
                {photos.map((p) => (
                  <div key={p.url} className="relative">
                    <img src={assetUrl(p.url)} alt="" className="aspect-square w-full border border-line object-cover" />
                    <button
                      type="button"
                      className="btn btn-ghost btn-icon btn-sm absolute right-1 top-1 bg-surface text-danger"
                      aria-label="Remove photo"
                      onClick={() => setKeep((k) => k.filter((u) => u !== p.url))}
                    >
                      <TrashIcon className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
            <input
              type="file"
              accept="image/png,image/jpeg"
              multiple
              aria-label="Add photos"
              onChange={(e) => setFiles(Array.from(e.target.files || []).slice(0, Math.max(0, 8 - photos.length)))}
              className="input mt-2 w-full"
            />
          </div>
        </form>
      )}
    </Modal>
  );
}
