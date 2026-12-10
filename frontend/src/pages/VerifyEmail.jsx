import { useEffect, useMemo, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import { api } from "../services/api";
import { useAuth } from "../context/AuthContext";
import AuthShell from "../components/ui/AuthShell";

function useQuery() {
  const { search } = useLocation();
  return useMemo(() => new URLSearchParams(search), [search]);
}

const RESEND_SECONDS = 60;

const HOME_FOR = {
  participant: "/dashboard/participant",
  coordinator: "/select-mode",
  head_coordinator: "/select-mode",
  faculty: "/dashboard/coordinator",
  hod: "/dashboard/hod",
  admin: "/dashboard/admin",
};

// Links sent before codes replaced them (?token=…) still work.
function LinkVerification({ token }) {
  const [status, setStatus] = useState("verifying");
  const [message, setMessage] = useState("");

  useEffect(() => {
    let alive = true;
    api.get("/auth/verify-email", { params: { token } }).then(
      ({ data }) => alive && (setStatus("success"), setMessage(data.message || "Verified")),
      (err) => alive && (setStatus("error"), setMessage(err?.response?.data?.message || "Verification failed"))
    );
    return () => {
      alive = false;
    };
  }, [token]);

  const badge = status === "success" ? "badge-success" : status === "error" ? "badge-danger" : "badge-accent";
  return (
    <AuthShell windowTitle="verify.sys" eyebrow="// Email verification" title="Verify email">
      <div className="space-y-6" aria-live="polite">
        <span className={`badge ${badge}`}>
          {status === "verifying" && <span className="dot dot-live" />}
          {status === "verifying" ? "Verifying" : status === "success" ? "Verified" : "Failed"}
        </span>
        <p className="text-[15px] text-fg-2">{status === "verifying" ? "Checking your verification link…" : message}</p>
        <Link to="/login/participant" className="btn btn-primary">
          Go to login <span className="btn-arrow">→</span>
        </Link>
      </div>
    </AuthShell>
  );
}

// The 6-digit code emailed at sign-up.
function CodeVerification({ initialEmail, justSent }) {
  const { acceptSession } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState(initialEmail);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [wait, setWait] = useState(justSent ? RESEND_SECONDS : 0);
  const [error, setError] = useState("");

  useEffect(() => {
    if (wait <= 0) return undefined;
    const t = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  const verify = async (e) => {
    e.preventDefault();
    setError("");
    if (!email.trim()) return setError("Enter the email you signed up with");
    if (!/^\d{6}$/.test(code)) return setError("Enter the 6-digit code from the email");
    setBusy(true);
    try {
      const { data } = await api.post("/auth/verify-otp", { email: email.trim(), otp: code });
      acceptSession(data.token, data.user);
      toast.success("Email verified — welcome!");
      navigate(HOME_FOR[data.user?.role] || "/", { replace: true });
    } catch (err) {
      setError(err?.response?.data?.message || "Could not verify the code");
      setCode("");
    } finally {
      setBusy(false);
    }
  };

  const resend = async () => {
    setError("");
    if (!email.trim()) return setError("Enter the email you signed up with");
    try {
      const { data } = await api.post("/auth/resend-otp", { email: email.trim() });
      toast.success(data.message || "A new code is on its way");
      setCode("");
      setWait(data.cooldown || RESEND_SECONDS);
    } catch (err) {
      const d = err?.response?.data;
      if (d?.cooldown) setWait(d.cooldown);
      setError(d?.message || "Could not send a new code");
    }
  };

  return (
    <AuthShell
      windowTitle="verify.sys"
      eyebrow="// Email verification"
      title="Enter your code"
      subtitle="We emailed a 6-digit code. It expires in 10 minutes."
    >
      <form onSubmit={verify} className="space-y-5" noValidate>
        <div>
          <label htmlFor="otp-email" className="field-label">
            Email
          </label>
          <input
            id="otp-email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            readOnly={!!initialEmail}
            className={`input mt-1 w-full ${initialEmail ? "opacity-80" : ""}`}
          />
        </div>
        <div>
          <label htmlFor="otp-code" className="field-label">
            Verification code
          </label>
          <input
            id="otp-code"
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="\d{6}"
            maxLength={6}
            autoFocus
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
            placeholder="••••••"
            className="input mt-1 w-full text-center font-mono text-2xl tracking-[0.6em]"
            aria-describedby="otp-help"
          />
          <p id="otp-help" className="field-hint">
            Check your spam folder if it has not arrived.
          </p>
          {error && (
            <p className="field-error" role="alert">
              {error}
            </p>
          )}
        </div>
        <button type="submit" className="btn btn-primary w-full" disabled={busy || code.length !== 6}>
          {busy ? "Verifying…" : "Verify email"}
        </button>
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
          <button type="button" className="btn btn-ghost btn-sm" onClick={resend} disabled={wait > 0}>
            {wait > 0 ? `Send a new code in ${wait}s` : "Send a new code"}
          </button>
          <Link to="/login/participant" className="text-muted underline-offset-4 hover:underline">
            Back to login
          </Link>
        </div>
      </form>
    </AuthShell>
  );
}

export default function VerifyEmail() {
  const q = useQuery();
  const token = q.get("token");
  if (token) return <LinkVerification token={token} />;
  return <CodeVerification key={q.get("email") || ""} initialEmail={q.get("email") || ""} justSent={q.get("sent") === "1"} />;
}
