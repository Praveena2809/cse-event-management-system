import { useState } from "react";
import toast from "react-hot-toast";
import { api } from "../services/api";
import { Link } from "react-router-dom";
import AuthShell from "../components/ui/AuthShell";

export default function ForgotPassword() {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);

  const onSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      await api.post("/auth/forgot-password", { email });
      toast.success("If the email exists, a reset link was sent.");
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell
      windowTitle="recover.sys"
      eyebrow="// Account recovery"
      title="Forgot password"
      subtitle="Enter your account email and we will send you a reset link."
      footer={
        <Link to="/login" className="link">
          ← Back to login
        </Link>
      }
    >
      <form onSubmit={onSubmit} className="space-y-5">
        <div>
          <label htmlFor="fp-email" className="field-label">
            Email
          </label>
          <input
            id="fp-email"
            type="email"
            autoComplete="email"
            placeholder="you@college.edu"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="input"
            required
          />
        </div>
        <button disabled={loading} className="btn btn-primary btn-lg w-full">
          {loading ? "Sending…" : "Send reset link"}
        </button>
      </form>
    </AuthShell>
  );
}
