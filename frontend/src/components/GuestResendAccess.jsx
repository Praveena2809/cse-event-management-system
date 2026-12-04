import { useState } from "react";
import toast from "react-hot-toast";
import { api, getErrorMessage } from "../services/api";

// Lets a guest request a fresh private access link by email.
export default function GuestResendAccess({ subeventId }) {
  const [email, setEmail] = useState("");
  const [sending, setSending] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim())) {
      toast.error("Enter the email you registered with");
      return;
    }
    try {
      setSending(true);
      const { data } = await api.post("/guest/resend-access", {
        email: email.trim(),
        ...(subeventId ? { subeventId } : {}),
      });
      toast.success(data.message);
      setEmail("");
    } catch (err) {
      toast.error(await getErrorMessage(err, "Could not send the link"));
    } finally {
      setSending(false);
    }
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-2 sm:flex-row">
      <input
        type="email"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        placeholder="Email used for guest registration"
        className="input flex-1"
      />
      <button
        disabled={sending}
        className="btn btn-ghost"
      >
        {sending ? "Sending..." : "Email me my access link"}
      </button>
    </form>
  );
}
