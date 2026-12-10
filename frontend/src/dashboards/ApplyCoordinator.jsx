import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import {
  CheckBadgeIcon,
  ClockIcon,
  ExclamationTriangleIcon,
  PencilSquareIcon,
} from "@heroicons/react/24/outline";
import { api } from "../services/api";
import { useAuth } from "../context/AuthContext";
import PageHeader from "../components/ui/PageHeader";
import EmptyState from "../components/ui/EmptyState";
import { Skeleton } from "../components/ui/Skeleton";
import { fmtDateTime } from "../utils/format";
import { yearLabel } from "../utils/year";
import { ProofList, ProofPicker } from "../components/ProofFiles";
import { blockEnterSubmit } from "../utils/forms";

const NO_PROOFS = { achievementProofs: [], experienceProofs: [] };

const EMPTY = {
  position: "",
  eventCategories: [],
  motivation: "",
  previousExperience: "",
  skills: [],
  cgpa: "",
  additionalInfo: "",
  declarationAccepted: false,
};

const DEFAULT_LIMITS = {
  motivation: { min: 50, max: 2000 },
  previousExperience: { min: 20, max: 2000 },
  additionalInfo: { max: 1000 },
};

const validate = (f, limits) => {
  const e = {};
  if (!f.position) e.position = "Select a position";
  if (!f.eventCategories.length) e.eventCategories = "Select at least one category";
  if (f.motivation.trim().length < limits.motivation.min) e.motivation = `At least ${limits.motivation.min} characters`;
  if (f.previousExperience.trim().length < limits.previousExperience.min)
    e.previousExperience = `At least ${limits.previousExperience.min} characters`;
  if (!f.skills.length) e.skills = "Select at least one skill";
  if (f.cgpa !== "" && (Number.isNaN(Number(f.cgpa)) || Number(f.cgpa) < 0 || Number(f.cgpa) > 10))
    e.cgpa = "Between 0 and 10";
  if (!f.declarationAccepted) e.declarationAccepted = "Please accept the declaration";
  return e;
};

function FieldError({ id, msg }) {
  if (!msg) return null;
  return (
    <p id={id} className="mt-1.5 text-[13px] text-danger">
      {msg}
    </p>
  );
}

function Counter({ value, min, max }) {
  const n = value.trim().length;
  const ok = !min || n >= min;
  return (
    <span className={`font-mono text-[10.5px] tabular-nums tracking-[0.1em] ${ok ? "text-faint" : "text-warn"}`}>
      {n}
      {min ? ` / min ${min}` : ""} · max {max}
    </span>
  );
}

function ChipGroup({ name, options, value, onToggle, invalid, describedBy }) {
  return (
    <div role="group" aria-labelledby={`${name}-label`} aria-describedby={describedBy} className="mt-2 flex flex-wrap gap-2">
      {options.map((opt) => {
        const on = value.includes(opt);
        return (
          <label key={opt} className={`chip select-none ${on ? "is-active" : ""} ${invalid && !on ? "border-danger/60" : ""}`}>
            <input type="checkbox" className="sr-only" checked={on} onChange={() => onToggle(opt)} />
            <span aria-hidden="true">{on ? "■" : "□"}</span>
            {opt}
          </label>
        );
      })}
    </div>
  );
}

function StatusPanel({ application, role, onOpenCoordinator }) {
  const { status } = application;
  const tone =
    status === "approved"
      ? { Icon: CheckBadgeIcon, box: "border-success/50 bg-success-soft", text: "text-success", title: "Approved" }
      : status === "rejected"
        ? { Icon: ExclamationTriangleIcon, box: "border-danger/50 bg-danger-soft", text: "text-danger", title: "Rejected" }
        : { Icon: ClockIcon, box: "border-warn/50 bg-warn-soft", text: "text-warn", title: "Pending approval" };

  return (
    <section className={`card border ${tone.box} p-5 sm:p-6`} aria-live="polite">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex items-start gap-4">
          <tone.Icon className={`mt-0.5 h-7 w-7 shrink-0 ${tone.text}`} aria-hidden="true" />
          <div>
            <p className="eyebrow">Application status</p>
            <p className={`mt-1 font-pixel text-[22px] tracking-[0.08em] ${tone.text}`}>{tone.title}</p>
            <p className="mt-2 text-sm text-muted">
              {application.position || "Coordinator"} · applied {fmtDateTime(application.appliedAt || application.createdAt)}
              {application.reviewedAt && <> · reviewed {fmtDateTime(application.reviewedAt)}</>}
            </p>
          </div>
        </div>
        {status === "approved" && (
          <button type="button" onClick={onOpenCoordinator} className="btn btn-primary shrink-0">
            Open coordinator dashboard →
          </button>
        )}
      </div>

      {status === "pending" && (
        <p className="mt-4 border-t border-line pt-4 text-sm text-muted">
          The HOD will review your application. You will receive an email when a decision is made, and you cannot submit another
          application while this one is pending.
        </p>
      )}
      {status === "approved" && (
        <p className="mt-4 border-t border-line pt-4 text-sm text-fg">
          Congratulations — you have been granted <b>coordinator access</b>.{" "}
          {role === "participant"
            ? "Open the coordinator dashboard to start proposing and managing events."
            : "Use the coordinator dashboard to propose and manage events."}
        </p>
      )}
      {status === "rejected" && (
        <div className="mt-4 border-t border-line pt-4">
          <p className="eyebrow">HOD remarks</p>
          <p className="mt-2 whitespace-pre-line text-sm text-fg">{application.hodRemarks || "No remarks were provided."}</p>
        </div>
      )}
    </section>
  );
}

function Summary({ application }) {
  const rows = [
    ["Position", application.position],
    ["Event categories", application.eventCategories?.join(", ")],
    ["Skills", application.skills?.join(", ")],
    ["CGPA", application.cgpa],
    ["Why coordinator", application.motivation],
    ["Previous experience", application.previousExperience],
    ["Additional information", application.additionalInfo],
  ].filter(([, v]) => v !== undefined && v !== null && v !== "");
  const hasProofs = application.achievementProofs?.length || application.experienceProofs?.length;
  if (!rows.length && !hasProofs) return null;
  return (
    <details className="card group">
      <summary className="flex cursor-pointer list-none items-center justify-between px-5 py-4 font-mono text-[11px] uppercase tracking-[0.18em] text-muted hover:text-fg">
        Your submitted answers
        <span aria-hidden="true" className="transition-transform group-open:rotate-180">
          ▾
        </span>
      </summary>
      <dl className="grid gap-4 border-t border-line p-5 sm:grid-cols-[200px_1fr]">
        {rows.map(([k, v]) => (
          <div key={k} className="contents">
            <dt className="eyebrow pt-0.5">{k}</dt>
            <dd className="whitespace-pre-line text-sm text-fg">{String(v)}</dd>
          </div>
        ))}
        <div className="contents">
          <dt className="eyebrow pt-0.5">Achievement proofs</dt>
          <dd>
            <ProofList applicationId={application._id} files={application.achievementProofs} />
          </dd>
        </div>
        <div className="contents">
          <dt className="eyebrow pt-0.5">Experience proofs</dt>
          <dd>
            <ProofList applicationId={application._id} files={application.experienceProofs} />
          </dd>
        </div>
      </dl>
    </details>
  );
}

export default function ApplyCoordinator() {
  const { user, reload } = useAuth();
  const navigate = useNavigate();
  const [state, setState] = useState({ loading: true });
  const [options, setOptions] = useState(null);
  const [form, setForm] = useState(EMPTY);
  const [proofs, setProofs] = useState(NO_PROOFS);
  const [touched, setTouched] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [showForm, setShowForm] = useState(false);

  const load = useCallback(
    () =>
      Promise.all([api.get("/coordinator-applications/my-application"), api.get("/coordinator-applications/options")]).then(
        ([mine, opts]) => {
          setOptions(opts.data);
          setState({ loading: false, ...mine.data });
        },
        (err) => setState({ loading: false, error: err?.response?.data?.message || "Could not load your application" })
      ),
    []
  );

  useEffect(() => {
    load();
  }, [load]);

  const limits = options?.limits || DEFAULT_LIMITS;
  const errors = useMemo(() => validate(form, limits), [form, limits]);
  const shown = touched ? errors : {};
  const requiredDone = ["position", "eventCategories", "motivation", "previousExperience", "skills", "declarationAccepted"].filter(
    (k) => !errors[k]
  ).length;

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.type === "checkbox" ? e.target.checked : e.target.value }));
  const toggle = (k) => (opt) =>
    setForm((f) => ({ ...f, [k]: f[k].includes(opt) ? f[k].filter((x) => x !== opt) : [...f[k], opt] }));

  const onSubmit = async (e) => {
    e.preventDefault();
    setTouched(true);
    if (Object.keys(errors).length) {
      toast.error("Please complete the highlighted fields");
      requestAnimationFrame(() => document.querySelector("[aria-invalid='true'], [data-invalid='true']")?.focus?.());
      return;
    }
    if (submitting) return;
    setSubmitting(true);
    try {
      // the answers travel as JSON in "data"; proof files alongside
      const fd = new FormData();
      fd.append("data", JSON.stringify({ ...form, cgpa: form.cgpa === "" ? undefined : Number(form.cgpa) }));
      proofs.achievementProofs.forEach((f) => fd.append("achievementProofs", f));
      proofs.experienceProofs.forEach((f) => fd.append("experienceProofs", f));
      await api.post("/coordinator-applications", fd, { headers: { "Content-Type": "multipart/form-data" } });
      toast.success("Application submitted — the HOD will review it");
      setForm(EMPTY);
      setProofs(NO_PROOFS);
      setTouched(false);
      setShowForm(false);
      await load();
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err) {
      toast.error(err?.response?.data?.message || "Could not submit the application");
      if (err?.response?.status === 409) load();
    } finally {
      setSubmitting(false);
    }
  };

  const openCoordinator = async () => {
    await reload();
    navigate("/dashboard/coordinator");
  };

  if (state.loading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-40 w-full" />
        <Skeleton className="h-72 w-full" />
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

  const { application, canApply, reason } = state;
  const formOpen = canApply && (!application || application.status !== "rejected" || showForm);

  const profile = [
    ["Full name", user?.name],
    ["Register number", user?.registerNumber],
    ["Department", user?.department],
    ["Year of study", user?.year ? yearLabel(user.year) : ""],
    ["Section", user?.section],
    ["College email", user?.email],
    ["Contact number", user?.phone],
  ];
  const missing = profile.filter(([, v]) => !v).map(([k]) => k);

  return (
    <div className="space-y-6">
      <PageHeader
        index="//"
        eyebrow="Account"
        title="Coordinator application"
        description="Apply to organise department events. The HOD reviews every application; approved students get coordinator access automatically."
      />

      {application && <StatusPanel application={application} role={state.role} onOpenCoordinator={openCoordinator} />}
      {application && <Summary application={application} />}

      {application?.status === "rejected" && canApply && !showForm && (
        <div className="flex justify-end">
          <button type="button" className="btn btn-accent" onClick={() => setShowForm(true)}>
            <PencilSquareIcon className="h-4 w-4" aria-hidden="true" />
            Apply again
          </button>
        </div>
      )}

      {!application && !canApply && (
        <EmptyState title="Not eligible to apply" description={reason || "You cannot apply right now."} />
      )}

      {formOpen && options && (
        <form onSubmit={onSubmit} onKeyDown={blockEnterSubmit} noValidate className="space-y-6">
          {/* 01 — student details */}
          <section className="card">
            <header className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-4">
              <div>
                <p className="eyebrow mb-1">01 · From your profile</p>
                <h2 className="font-pixel text-[17px] tracking-[0.1em]">Student details</h2>
              </div>
              <Link to="/dashboard/participant/profile" className="btn btn-quiet btn-sm">
                Edit profile
              </Link>
            </header>
            <dl className="grid gap-px bg-line sm:grid-cols-2 lg:grid-cols-4">
              {profile.map(([k, v], i) => (
                <div key={k} className={`bg-surface px-5 py-4 ${i === profile.length - 1 ? "sm:col-span-2" : ""}`}>
                  <dt className="eyebrow">{k}</dt>
                  <dd className={`mt-1.5 truncate text-[15px] ${v ? "text-fg" : "text-faint"}`} title={v || undefined}>
                    {v || "Not set"}
                  </dd>
                </div>
              ))}
            </dl>
            {missing.length > 0 && (
              <p className="border-t border-line px-5 py-3 text-[13px] text-warn">
                Missing: {missing.join(", ")}. You can still apply — complete your{" "}
                <Link to="/dashboard/participant/profile" className="link">
                  profile
                </Link>{" "}
                to give the HOD the full picture.
              </p>
            )}
          </section>

          {/* 02 — role */}
          <section className="card space-y-6 p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="eyebrow mb-1">02 · Role</p>
                <h2 className="font-pixel text-[17px] tracking-[0.1em]">What do you want to coordinate?</h2>
              </div>
              <span className="meta">{requiredDone} / 6 required complete</span>
            </div>
            <div className="h-1 w-full bg-surface-2" aria-hidden="true">
              <div className="h-full bg-accent transition-[width] duration-500" style={{ width: `${(requiredDone / 6) * 100}%` }} />
            </div>

            <div className="grid gap-6 md:grid-cols-2">
              <div>
                <label htmlFor="ca-position" className="field-label">
                  Position applying for <span className="text-accent-text">*</span>
                </label>
                <select
                  id="ca-position"
                  value={form.position}
                  onChange={set("position")}
                  className="input mt-1 w-full"
                  aria-invalid={!!shown.position}
                  aria-describedby={shown.position ? "ca-position-err" : undefined}
                >
                  <option value="">Select a position</option>
                  {options.positions.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
                <FieldError id="ca-position-err" msg={shown.position} />
              </div>
              <div>
                <label htmlFor="ca-cgpa" className="field-label">
                  Current CGPA <span className="text-faint">(optional)</span>
                </label>
                <input
                  id="ca-cgpa"
                  type="number"
                  inputMode="decimal"
                  step="0.01"
                  min="0"
                  max="10"
                  value={form.cgpa}
                  onChange={set("cgpa")}
                  placeholder="e.g. 8.4"
                  className="input mt-1 w-full"
                  aria-invalid={!!shown.cgpa}
                />
                <FieldError msg={shown.cgpa} />
              </div>
            </div>

            <div data-invalid={!!shown.eventCategories}>
              <p id="eventCategories-label" className="field-label">
                Event categories interested in <span className="text-accent-text">*</span>
              </p>
              <ChipGroup
                name="eventCategories"
                options={options.eventCategories}
                value={form.eventCategories}
                onToggle={toggle("eventCategories")}
                invalid={!!shown.eventCategories}
                describedBy={shown.eventCategories ? "ca-cat-err" : undefined}
              />
              <FieldError id="ca-cat-err" msg={shown.eventCategories} />
            </div>

            <div>
              <p id="skills-label" className="field-label">
                Skills <span className="text-accent-text">*</span>
              </p>
              <ChipGroup
                name="skills"
                options={options.skills}
                value={form.skills}
                onToggle={toggle("skills")}
                invalid={!!shown.skills}
                describedBy={shown.skills ? "ca-skills-err" : undefined}
              />
              <FieldError id="ca-skills-err" msg={shown.skills} />
            </div>
          </section>

          {/* 03 — questions */}
          <section className="card space-y-6 p-5 sm:p-6">
            <div>
              <p className="eyebrow mb-1">03 · Questions</p>
              <h2 className="font-pixel text-[17px] tracking-[0.1em]">Tell the HOD about yourself</h2>
            </div>

            {[
              ["motivation", "Why do you want to become a coordinator?", true, 5, "What would you bring to the department's events? What do you want to achieve?"],
              ["previousExperience", "Previous event organising experience", true, 4, "Events you have organised, volunteered at or led — your role and what you did. If none, describe related experience."],
              ["additionalInfo", "Additional information", false, 3, "Anything else the HOD should know (optional)."],
            ].map(([k, label, req, rows, hint]) => (
              <div key={k}>
                <div className="flex items-end justify-between gap-3">
                  <label htmlFor={`ca-${k}`} className="field-label">
                    {label} {req ? <span className="text-accent-text">*</span> : <span className="text-faint">(optional)</span>}
                  </label>
                  <Counter value={form[k]} min={limits[k]?.min} max={limits[k]?.max} />
                </div>
                <textarea
                  id={`ca-${k}`}
                  rows={rows}
                  value={form[k]}
                  onChange={set(k)}
                  maxLength={limits[k]?.max}
                  placeholder={hint}
                  className="input mt-1 w-full resize-y"
                  aria-invalid={!!shown[k]}
                  aria-describedby={shown[k] ? `ca-${k}-err` : undefined}
                />
                <FieldError id={`ca-${k}-err`} msg={shown[k]} />
              </div>
            ))}
          </section>

          {/* 04 — proof documents */}
          <section className="card space-y-5 p-5 sm:p-6">
            <div>
              <p className="eyebrow mb-1">04 · Proof documents</p>
              <h2 className="font-pixel text-[17px] tracking-[0.1em]">Back up your answers</h2>
              <p className="mt-1 text-sm text-muted">Only you and the HOD can open these files.</p>
            </div>
            <ProofPicker
              id="ca-achievementProofs"
              label="Achievement proofs"
              hint="Certificates, prizes, rankings or selections."
              files={proofs.achievementProofs}
              onChange={(list) => setProofs((p) => ({ ...p, achievementProofs: list }))}
              disabled={submitting}
            />
            <ProofPicker
              id="ca-experienceProofs"
              label="Experience proofs"
              hint="Volunteer or organiser certificates, letters, or posters naming you."
              files={proofs.experienceProofs}
              onChange={(list) => setProofs((p) => ({ ...p, experienceProofs: list }))}
              disabled={submitting}
            />
          </section>

          {/* 05 — declaration + submit */}
          <section className="card p-5 sm:p-6">
            <label className="flex cursor-pointer items-start gap-3">
              <input
                type="checkbox"
                checked={form.declarationAccepted}
                onChange={set("declarationAccepted")}
                className="mt-1 h-4 w-4 shrink-0 accent-[var(--accent)]"
                aria-invalid={!!shown.declarationAccepted}
              />
              <span className="text-sm text-fg">
                {options.declaration} <span className="text-accent-text">*</span>
              </span>
            </label>
            <FieldError msg={shown.declarationAccepted} />

            <div className="mt-6 flex flex-col-reverse gap-3 border-t border-line pt-5 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-[13px] text-muted">You can have only one application pending at a time.</p>
              <div className="flex gap-2">
                {application?.status === "rejected" && (
                  <button type="button" className="btn btn-ghost" onClick={() => setShowForm(false)} disabled={submitting}>
                    Cancel
                  </button>
                )}
                <button type="submit" className="btn btn-primary" disabled={submitting} aria-busy={submitting}>
                  {submitting ? "Submitting…" : "Submit application"}
                </button>
              </div>
            </div>
          </section>
        </form>
      )}
    </div>
  );
}
