import { useEffect, useMemo, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { api } from "../services/api";
import AuthShell from "../components/ui/AuthShell";

function useQuery() {
  const { search } = useLocation();
  return useMemo(() => new URLSearchParams(search), [search]);
}

export default function VerifyEmail() {
  const q = useQuery();
  const token = q.get("token");
  const [status, setStatus] = useState("verifying");
  const [message, setMessage] = useState("");

  useEffect(() => {
    (async () => {
      try {
        const { data } = await api.get(`/auth/verify-email?token=${token}`);
        setStatus("success");
        setMessage(data.message || "Verified");
      } catch (err) {
        setStatus("error");
        setMessage(err?.response?.data?.message || "Verification failed");
      }
    })();
  }, [token]);

  const badge =
    status === "success" ? "badge-success" : status === "error" ? "badge-danger" : "badge-accent";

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
