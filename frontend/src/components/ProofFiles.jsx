import { useState } from "react";
import toast from "react-hot-toast";
import { DocumentTextIcon, PhotoIcon, XMarkIcon } from "@heroicons/react/24/outline";
import { getErrorMessage, openProtectedFile } from "../services/api";

export const PROOF_ACCEPT = "application/pdf,image/png,image/jpeg,.pdf,.png,.jpg,.jpeg";
const MAX_FILES = 5;
const MAX_BYTES = 5 * 1024 * 1024;
const OK_TYPES = ["application/pdf", "image/png", "image/jpeg"];

const kb = (n) => (n >= 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);
const Icon = ({ type }) =>
  type === "application/pdf" ? (
    <DocumentTextIcon className="h-4 w-4 shrink-0 text-muted" aria-hidden="true" />
  ) : (
    <PhotoIcon className="h-4 w-4 shrink-0 text-muted" aria-hidden="true" />
  );

/** Choose up to 5 PDF/PNG/JPG files (5 MB each) before submitting. */
export function ProofPicker({ id, label, hint, files, onChange, disabled }) {
  const add = (e) => {
    const picked = [...(e.target.files || [])];
    e.target.value = ""; // the same file can be picked again after removing it
    const ok = [];
    for (const f of picked) {
      if (!OK_TYPES.includes(f.type) || !/\.(pdf|png|jpe?g)$/i.test(f.name)) {
        toast.error(`"${f.name}" is not a PDF, PNG or JPG file`);
      } else if (f.size > MAX_BYTES) {
        toast.error(`"${f.name}" is larger than 5 MB`);
      } else if (files.some((x) => x.name === f.name && x.size === f.size)) {
        // already chosen
      } else ok.push(f);
    }
    const room = MAX_FILES - files.length;
    if (ok.length > room) toast.error(`Up to ${MAX_FILES} files — ${ok.length - room} not added`);
    if (ok.length) onChange([...files, ...ok.slice(0, Math.max(0, room))]);
  };
  return (
    <div>
      <div className="flex items-end justify-between gap-3">
        <label htmlFor={id} className="field-label">
          {label} <span className="text-faint">(optional)</span>
        </label>
        <span className="font-mono text-[11px] text-muted">
          {files.length}/{MAX_FILES}
        </span>
      </div>
      <input
        id={id}
        type="file"
        multiple
        accept={PROOF_ACCEPT}
        onChange={add}
        disabled={disabled || files.length >= MAX_FILES}
        className="mt-1 w-full rounded-md border border-line-strong bg-surface px-3 py-2 text-sm text-fg"
        aria-describedby={`${id}-hint`}
      />
      <p id={`${id}-hint`} className="field-hint">
        {hint} PDF, PNG or JPG · up to {MAX_FILES} files · 5 MB each.
      </p>
      {files.length > 0 && (
        <ul className="mt-2 divide-y divide-line border border-line">
          {files.map((f, i) => (
            <li key={`${f.name}-${f.size}`} className="flex items-center gap-2 px-3 py-2 text-sm">
              <Icon type={f.type} />
              <span className="min-w-0 flex-1 truncate text-fg">{f.name}</span>
              <span className="font-mono text-[11px] text-muted">{kb(f.size)}</span>
              <button
                type="button"
                className="btn btn-ghost btn-icon btn-sm"
                aria-label={`Remove ${f.name}`}
                onClick={() => onChange(files.filter((_, j) => j !== i))}
                disabled={disabled}
              >
                <XMarkIcon className="h-4 w-4" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Proof files already on an application; each opens in a new tab. */
export function ProofList({ applicationId, files, emptyText = "None attached" }) {
  const [busy, setBusy] = useState("");
  if (!files?.length) return <p className="text-sm text-faint">{emptyText}</p>;
  const open = async (f) => {
    setBusy(f._id);
    try {
      await openProtectedFile(`/coordinator-applications/${applicationId}/files/${f._id}`, f.name);
    } catch (err) {
      toast.error(await getErrorMessage(err, "Could not open the file"));
    } finally {
      setBusy("");
    }
  };
  return (
    <ul className="divide-y divide-line border border-line">
      {files.map((f) => (
        <li key={f._id} className="flex items-center gap-2 px-3 py-2 text-sm">
          <Icon type={f.mimeType} />
          <span className="min-w-0 flex-1 truncate text-fg">{f.name}</span>
          <span className="font-mono text-[11px] text-muted">{kb(f.size || 0)}</span>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => open(f)} disabled={busy === f._id}>
            {busy === f._id ? "Opening…" : "Open"}
          </button>
        </li>
      ))}
    </ul>
  );
}
