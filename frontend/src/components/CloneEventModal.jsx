import { useState } from "react";
import { blockEnterSubmit } from "../utils/forms";
import toast from "react-hot-toast";
import { api } from "../services/api";
import Modal from "./ui/Modal";

// Copies an event and its sessions to a new date as a fresh proposal.
export default function CloneEventModal({ event, onClose, onDone }) {
  const [name, setName] = useState(`${event.name} (copy)`);
  const [date, setDate] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const { data } = await api.post(`/events/${event._id}/clone`, { name, date });
      toast.success(data.message, { duration: data.venuesDropped ? 8000 : 4000 });
      onDone?.(data.event);
      onClose();
    } catch (err) {
      toast.error(err?.response?.data?.message || "Could not copy the event");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open
      onClose={busy ? () => {} : onClose}
      title="copy // event"
      footer={
        <>
          <button type="button" className="btn btn-ghost" onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button type="submit" form="clone-form" className="btn btn-primary" disabled={busy || !date}>
            {busy ? "Copying…" : "Copy as new proposal"}
          </button>
        </>
      }
    >
      <form id="clone-form" onSubmit={submit} onKeyDown={blockEnterSubmit} className="space-y-4">
        <p className="text-sm text-muted">
          Copies the description, audience, budget, certificate template and every session (times move with the new date). Registrations, winners and
          reports are not copied. The copy goes to the HOD for approval{event.facultyAdvisor ? " after your faculty advisor signs off" : ""}.
        </p>
        <div>
          <label htmlFor="clone-name" className="field-label">
            Name
          </label>
          <input id="clone-name" value={name} maxLength={150} onChange={(e) => setName(e.target.value)} className="input mt-1 w-full" required />
        </div>
        <div>
          <label htmlFor="clone-date" className="field-label">
            New date
          </label>
          <input id="clone-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} className="input mt-1 w-full" required />
        </div>
      </form>
    </Modal>
  );
}
