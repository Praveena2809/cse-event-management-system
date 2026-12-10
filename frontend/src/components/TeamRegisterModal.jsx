import { useState } from "react";
import toast from "react-hot-toast";
import { PlusIcon, XMarkIcon } from "@heroicons/react/24/outline";
import { api } from "../services/api";
import { openCheckout } from "../services/razorpay";
import Modal from "./ui/Modal";

// Team leader registers the whole team (members by email or register number).
export default function TeamRegisterModal({ subevent, onClose, onDone }) {
  const { minSize, maxSize } = subevent.team;
  const [teamName, setTeamName] = useState("");
  const [members, setMembers] = useState(() => Array.from({ length: Math.max(1, minSize - 1) }, () => ""));
  const [busy, setBusy] = useState(false);
  const paid = Number(subevent.entryFee) > 0;

  const setAt = (i, v) => setMembers((m) => m.map((x, j) => (j === i ? v : x)));

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const { data } = await api.post(`/registrations/${subevent._id}/team`, {
        teamName: teamName.trim(),
        members: members.map((m) => m.trim()).filter(Boolean),
      });
      toast.success(data.message);
      onDone?.();
      onClose();
      if (data.razorpay) {
        const ok = await openCheckout(data.razorpay, api);
        toast[ok ? "success" : "error"](ok ? "Payment successful — your team is confirmed" : "Payment not completed. Pay later from My Registrations.");
      }
    } catch (err) {
      toast.error(err?.response?.data?.message || "Could not register the team");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open
      onClose={busy ? () => {} : onClose}
      title={`team // ${subevent.name}`}
      footer={
        <>
          <button type="button" className="btn btn-ghost" onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button type="submit" form="team-form" className="btn btn-primary" disabled={busy}>
            {busy ? "Registering…" : paid ? `Register & pay ₹${subevent.entryFee}` : "Register team"}
          </button>
        </>
      }
    >
      <form id="team-form" onSubmit={submit} className="space-y-4">
        <p className="text-sm text-muted">
          Teams of {minSize === maxSize ? minSize : `${minSize}–${maxSize}`} including you (the leader). Members need a student account on this site — enter
          their email or register number. Everyone gets their own QR code and certificate.
          {paid ? ` You pay the entry fee once for the whole team.` : ""}
        </p>
        <div>
          <label htmlFor="team-name" className="field-label">
            Team name
          </label>
          <input id="team-name" value={teamName} minLength={2} maxLength={80} onChange={(e) => setTeamName(e.target.value)} className="input mt-1 w-full" required />
        </div>
        <div className="space-y-2">
          <p className="field-label">Members (besides you)</p>
          {members.map((m, i) => (
            <div key={i} className="flex gap-2">
              <input
                value={m}
                onChange={(e) => setAt(i, e.target.value)}
                placeholder="Email or register number"
                aria-label={`Member ${i + 1}`}
                className="input flex-1"
                required={i < minSize - 1}
              />
              {members.length > Math.max(1, minSize - 1) && (
                <button type="button" className="btn btn-ghost btn-icon" aria-label={`Remove member ${i + 1}`} onClick={() => setMembers((x) => x.filter((_, j) => j !== i))}>
                  <XMarkIcon className="h-4 w-4" />
                </button>
              )}
            </div>
          ))}
          {members.length < maxSize - 1 && (
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setMembers((x) => [...x, ""])}>
              <PlusIcon className="h-4 w-4" aria-hidden="true" /> Add member
            </button>
          )}
        </div>
      </form>
    </Modal>
  );
}
