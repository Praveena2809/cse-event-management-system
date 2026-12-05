import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import toast from "react-hot-toast";
import { api, getErrorMessage } from "../services/api";
import GuestResendAccess from "../components/GuestResendAccess";

const inputClass = "input";

const fmt = (d) =>
  d ? new Date(d).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" }) : "-";

const WINDOW_BADGE = {
  open: "badge-success",
  not_open: "badge-warn",
  closed: "badge-danger",
  disabled: "",
};

// Public guest registration for students of other colleges (no account).
export default function GuestRegister() {
  const { subeventId } = useParams();
  const navigate = useNavigate();

  const [info, setInfo] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errors, setErrors] = useState({});
  const [form, setForm] = useState({ name: "", email: "", phone: "", collegeName: "" });
  const [extra, setExtra] = useState({});
  const [consent, setConsent] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const { data } = await api.get(`/guest/subevents/${subeventId}`);
        setInfo(data);
      } catch (err) {
        setLoadError(await getErrorMessage(err, "Guest registration is not available"));
      } finally {
        setLoading(false);
      }
    })();
  }, [subeventId]);

  const validate = () => {
    const e = {};
    if (form.name.trim().length < 2) e.name = "Enter your full name";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(form.email.trim())) e.email = "Enter a valid email";
    if (!/^\+?[0-9][0-9\s-]{6,18}$/.test(form.phone.trim())) e.phone = "Enter a valid phone number";
    if (form.collegeName.trim().length < 2) e.collegeName = "Enter your college name";
    for (const f of info?.guestRegistration?.extraFields || []) {
      if (f.required && !(extra[f.label] || "").trim()) e[`extra:${f.label}`] = "Required";
    }
    if (!consent) e.consent = "Please accept to continue";
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const submit = async (e) => {
    e.preventDefault();
    if (!validate()) return;
    try {
      setSubmitting(true);
      const { data } = await api.post(`/guest/subevents/${subeventId}/register`, {
        ...form,
        extraFields: extra,
      });
      toast.success(data.message);
      navigate(`/guest/access?token=${data.accessToken}`, { replace: true });
    } catch (err) {
      toast.error(await getErrorMessage(err, "Registration failed"));
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) return <div className="p-8 text-center text-muted">Loading...</div>;

  if (loadError) {
    return (
      <div className="mx-auto max-w-xl rounded-2xl border border-line bg-surface p-6 text-center">
        <p className="text-lg font-semibold text-fg">{loadError}</p>
        <Link to="/events" className="btn btn-primary mt-4">
          Back to events
        </Link>
      </div>
    );
  }

  const { subevent, event, guestRegistration, window: win, spotsLeft, retentionDays } = info;
  const field = (key, label, type = "text", placeholder = "") => (
    <div>
      <label className="field-label mb-1">{label} *</label>
      <input
        type={type}
        value={form[key]}
        placeholder={placeholder}
        onChange={(e) => setForm((f) => ({ ...f, [key]: e.target.value }))}
        className={inputClass}
      />
      {errors[key] && <p className="mt-1 text-xs text-danger">{errors[key]}</p>}
    </div>
  );

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="rounded-2xl border border-line bg-surface p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-muted">Guest registration</p>
            <h1 className="page-title mt-1">{subevent.name}</h1>
            <p className="text-sm text-muted">{event.name}</p>
          </div>
          <span className={`badge ${WINDOW_BADGE[win.state]}`}>{win.message}</span>
        </div>
        <div className="mt-4 grid gap-2 text-sm text-muted sm:grid-cols-2">
          <p>📅 {fmt(subevent.startAt)}</p>
          <p>📍 {subevent.venue?.name || "TBA"}</p>
          <p>🟢 Opens: {fmt(guestRegistration.opensAt)}</p>
          <p>🔴 Closes: {fmt(guestRegistration.closesAt)}</p>
          {spotsLeft !== null && <p>👥 Spots left: {spotsLeft}</p>}
        </div>
        {subevent.description && <p className="mt-4 text-sm text-fg-2">{subevent.description}</p>}
        <p className="mt-4 border-t border-line pt-3 text-[13px] text-muted">
          Coming to more events? <Link to="/register?type=other_college" className="link">Create a guest participant account</Link> to
          register with one login, keep your QR codes and download certificates any time.
        </p>
      </div>

      {win.open ? (
        <form
          onSubmit={submit}
          noValidate
          className="space-y-4 rounded-2xl border border-line bg-surface p-6"
        >
          <div>
            <h2 className="text-lg text-fg">Your details</h2>
            <p className="text-sm text-muted">
              For students of other colleges. No account is created; you get a private link by email to view your
              registration, QR code, announcements and certificate.
            </p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            {field("name", "Full name")}
            {field("email", "Email", "email")}
            {field("phone", "Phone number", "tel", "+91 98765 43210")}
            {field("collegeName", "College name")}
          </div>

          {guestRegistration.extraFields?.length > 0 && (
            <div className="grid gap-4 sm:grid-cols-2">
              {guestRegistration.extraFields.map((f) => (
                <div key={f.label}>
                  <label className="field-label mb-1">
                    {f.label} {f.required && "*"}
                  </label>
                  <input
                    value={extra[f.label] || ""}
                    onChange={(e) => setExtra((x) => ({ ...x, [f.label]: e.target.value }))}
                    className={inputClass}
                  />
                  {errors[`extra:${f.label}`] && <p className="mt-1 text-xs text-danger">{errors[`extra:${f.label}`]}</p>}
                </div>
              ))}
            </div>
          )}

          <label className="flex items-start gap-2 text-sm text-fg-2">
            <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-1" />
            <span>
              I understand my contact details are used only for this event and are removed {retentionDays} days after it
              ends. My name and certificate record are kept so certificates stay verifiable.
            </span>
          </label>
          {errors.consent && <p className="text-xs text-danger">{errors.consent}</p>}

          <button
            disabled={submitting}
            className="btn btn-primary w-full sm:w-auto"
          >
            {submitting ? "Registering..." : "Register as guest"}
          </button>
        </form>
      ) : (
        <div className="rounded-2xl border border-dashed border-line-strong p-6 text-center text-sm text-muted">
          {win.message}
        </div>
      )}

      <div className="rounded-2xl border border-line bg-surface p-6">
        <p className="mb-3 text-sm font-medium text-fg-2">Already registered? Lost your link?</p>
        <GuestResendAccess subeventId={subeventId} />
      </div>
    </div>
  );
}
