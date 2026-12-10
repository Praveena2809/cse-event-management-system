import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import toast from "react-hot-toast";
import AuthShell from "../components/ui/AuthShell";
import PasswordInput from "../components/ui/PasswordInput";
import { useAuth } from "../context/AuthContext";
import { HOME_COLLEGE, PARTICIPANT_TYPES } from "../utils/participantTypes";

const EMPTY = {
  participantType: "",
  name: "",
  registerNumber: "",
  year: "",
  section: "",
  department: "",
  phone: "",
  email: "",
  password: "",
  confirmPassword: "",
  collegeName: "",
};

export default function Register() {
  const { signup } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const preset = PARTICIPANT_TYPES.some((t) => t.value === params.get("type")) ? params.get("type") : "";
  const [form, setForm] = useState({ ...EMPTY, participantType: preset });
  const [loading, setLoading] = useState(false);

  const type = form.participantType;
  const isCeg = type === "ceg_cse" || type === "ceg_other";
  const isGuest = type === "other_college" || type === "external";
  const isStudent = type && type !== "external";

  const onChange = (e) => setForm((f) => ({ ...f, [e.target.name]: e.target.value }));

  const onSubmit = async (e) => {
    e.preventDefault();
    if (!type) return toast.error("Choose who you are first");
    if (form.password !== form.confirmPassword) return toast.error("Passwords do not match");
    setLoading(true);
    try {
      const payload = { ...form };
      delete payload.confirmPassword;
      const created = await signup({
        ...payload,
        collegeName: isCeg ? HOME_COLLEGE : form.collegeName.trim(),
        department: type === "ceg_cse" ? "CSE" : form.department.trim(),
        year: isStudent ? form.year : "",
        registerNumber: isCeg ? form.registerNumber : form.registerNumber || "",
        role: "participant",
      });
      toast.success("Account created. Enter the code we emailed you.");
      navigate(`/verify-email?email=${encodeURIComponent(created?.email || form.email)}&sent=1`);
    } catch (err) {
      toast.error(err?.response?.data?.message || "Sign up failed");
    } finally {
      setLoading(false);
    }
  };

  const field = (name, label, props = {}, span = false) => (
    <div className={span ? "md:col-span-2" : ""}>
      <label htmlFor={`reg-${name}`} className="field-label">
        {label}
      </label>
      <input id={`reg-${name}`} name={name} value={form[name]} onChange={onChange} className="input" {...props} />
    </div>
  );

  const mismatch = form.confirmPassword && form.password !== form.confirmPassword;

  return (
    <AuthShell
      wide
      windowTitle="signup.exe"
      eyebrow="// New participant"
      title="Sign up"
      subtitle="CEG students and guests from other colleges register for events, track attendance and collect certificates with one account."
      footer={
        <span>
          Already have an account?{" "}
          <Link to="/login/participant" className="link">
            Login
          </Link>
        </span>
      }
    >
      <form onSubmit={onSubmit} className="grid gap-5 md:grid-cols-2">
        <fieldset className="md:col-span-2">
          <legend className="field-label mb-2">
            I am a <span className="text-accent-text">*</span>
          </legend>
          <div className="grid gap-2 sm:grid-cols-2">
            {PARTICIPANT_TYPES.map((t) => (
              <label
                key={t.value}
                className={`cursor-pointer border p-3 text-sm transition-colors ${
                  type === t.value ? "border-accent bg-accent-soft" : "border-line bg-surface-2 hover:border-line-strong"
                }`}
              >
                <input
                  type="radio"
                  name="participantType"
                  value={t.value}
                  checked={type === t.value}
                  onChange={onChange}
                  className="mr-2"
                  required
                />
                <span className="font-semibold text-fg">{t.label}</span>
                <span className="mt-1 block text-xs text-muted">{t.help}</span>
              </label>
            ))}
          </div>
          {isGuest && (
            <p className="mt-2 text-[13px] text-muted">
              Guest participants can register for events open to other colleges. Guests don't appear on the leaderboard and can't apply to be
              coordinators.
            </p>
          )}
        </fieldset>

        {type && (
          <>
            {field("name", "Full name", { placeholder: "Your full name", autoComplete: "name", required: true }, true)}
            {field("email", "Email", { type: "email", placeholder: "you@example.com", autoComplete: "email", required: true })}
            {field("phone", isGuest ? "Phone number" : "Phone number (optional)", {
              placeholder: "10-digit mobile",
              autoComplete: "tel",
              inputMode: "tel",
              required: isGuest,
            })}

            {isCeg ? (
              <div className="md:col-span-2">
                <p className="field-label">College</p>
                <p className="input flex items-center text-fg-2">{HOME_COLLEGE}</p>
              </div>
            ) : (
              field(
                "collegeName",
                type === "external" ? "Organisation (optional)" : "College name",
                { placeholder: type === "external" ? "Company / institution" : "e.g. PSG College of Technology", required: type === "other_college", maxLength: 150 },
                true
              )
            )}

            {type === "ceg_cse" ? (
              <div>
                <p className="field-label">Department</p>
                <p className="input flex items-center text-fg-2">Computer Science & Engineering</p>
              </div>
            ) : (
              type !== "external" && field("department", "Department", { placeholder: "e.g. ECE, IT, Mechanical", required: true, maxLength: 80 })
            )}

            {isStudent && (
              <div>
                <label htmlFor="reg-year" className="field-label">
                  Year of study
                </label>
                <select id="reg-year" name="year" value={form.year} onChange={onChange} className="input" required>
                  <option value="">Select year</option>
                  <option value="1">1st year</option>
                  <option value="2">2nd year</option>
                  <option value="3">3rd year</option>
                  <option value="4">4th year</option>
                  <option value="other">Others (PG / M.Sc / Research scholars)</option>
                </select>
              </div>
            )}

            {isStudent &&
              field("registerNumber", isCeg ? "Register number" : "Roll / register number (optional)", {
                placeholder: "e.g. 2023503041",
                required: isCeg,
                maxLength: 30,
              })}
            {isCeg && field("section", "Section (optional)", { placeholder: "e.g. A", maxLength: 10, autoCapitalize: "characters" })}

            <div>
              <label htmlFor="reg-password" className="field-label">
                Password
              </label>
              <PasswordInput
                id="reg-password"
                name="password"
                value={form.password}
                onChange={onChange}
                placeholder="Minimum 6 characters"
                autoComplete="new-password"
                minLength={6}
                required
              />
            </div>
            <div>
              <label htmlFor="reg-confirm" className="field-label">
                Confirm password
              </label>
              <PasswordInput
                id="reg-confirm"
                name="confirmPassword"
                value={form.confirmPassword}
                onChange={onChange}
                placeholder="Re-enter password"
                autoComplete="new-password"
                aria-invalid={mismatch ? "true" : undefined}
                aria-describedby="reg-confirm-status"
                required
              />
              {form.confirmPassword && (
                <p id="reg-confirm-status" className={mismatch ? "field-error" : "mt-1.5 font-mono text-[11.5px] text-success"}>
                  {mismatch ? "✗ Passwords do not match" : "✓ Passwords match"}
                </p>
              )}
            </div>

            <button type="submit" disabled={loading} className="btn btn-primary btn-lg mt-2 md:col-span-2">
              {loading ? "Creating account…" : isGuest ? "Create guest account" : "Create account"}
              {!loading && <span className="btn-arrow">→</span>}
            </button>
          </>
        )}
      </form>
    </AuthShell>
  );
}
