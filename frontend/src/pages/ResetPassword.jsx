import { useMemo, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import { api } from "../services/api";
import AuthShell from "../components/ui/AuthShell";
import PasswordInput from "../components/ui/PasswordInput";

function useQuery() {
  const { search } = useLocation();
  return useMemo(() => new URLSearchParams(search), [search]);
}

export default function ResetPassword() {
  const q = useQuery();
  const navigate = useNavigate();
  const token = q.get("token") || "";
  const email = q.get("email") || "";
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);

  const onSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      await api.post("/auth/reset-password", { token, email, password });
      toast.success("Password updated. Please login.");
      navigate("/login");
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell
      windowTitle="reset.sys"
      eyebrow="// Account recovery"
      title="Reset password"
      subtitle={`Set a new password for ${email || "your account"}.`}
    >
      <form onSubmit={onSubmit} className="space-y-5">
        <div>
          <label htmlFor="rp-password" className="field-label">
            New password
          </label>
          <PasswordInput
            id="rp-password"
            autoComplete="new-password"
            placeholder="Minimum 6 characters"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            minLength={6}
          />
        </div>
        <button disabled={loading} className="btn btn-primary btn-lg w-full">
          {loading ? "Updating…" : "Update password"}
        </button>
      </form>
    </AuthShell>
  );
}
