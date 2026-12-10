import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import { api } from "../services/api";
import { confirmDialog } from "../utils/confirm";
import { blockEnterSubmit } from "../utils/forms";

const blank = { name: "", location: "", capacity: "", notes: "" };

const fromVenue = (v) => ({
  name: v.name || "",
  location: v.location || "",
  capacity: v.capacity ? String(v.capacity) : "",
  notes: v.notes || "",
});

const capacityProblem = (c) =>
  c === "" || (/^\d+$/.test(String(c).trim()) && Number(c) <= 100000) ? "" : "Capacity must be a whole number (0 or more)";

function VenueFields({ form, setForm, idPrefix }) {
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const capErr = capacityProblem(form.capacity);
  return (
    <>
      <div>
        <label htmlFor={`${idPrefix}-name`} className="field-label">
          Venue name
        </label>
        <input id={`${idPrefix}-name`} value={form.name} onChange={set("name")} className="input" maxLength={100} required />
      </div>
      <div>
        <label htmlFor={`${idPrefix}-location`} className="field-label">
          Location
        </label>
        <input id={`${idPrefix}-location`} value={form.location} onChange={set("location")} className="input" maxLength={200} />
      </div>
      <div>
        <label htmlFor={`${idPrefix}-capacity`} className="field-label">
          Capacity
        </label>
        <input
          id={`${idPrefix}-capacity`}
          value={form.capacity}
          onChange={set("capacity")}
          inputMode="numeric"
          placeholder="0"
          className="input"
          aria-invalid={!!capErr}
        />
        {capErr && <p className="field-error">{capErr}</p>}
      </div>
      <div className="md:col-span-3">
        <label htmlFor={`${idPrefix}-notes`} className="field-label">
          Notes
        </label>
        <textarea id={`${idPrefix}-notes`} value={form.notes} onChange={set("notes")} rows={2} maxLength={1000} className="input" />
      </div>
    </>
  );
}

const payload = (form) => ({
  name: form.name.trim(),
  location: form.location.trim(),
  capacity: form.capacity === "" ? 0 : Number(form.capacity),
  notes: form.notes.trim(),
});

export default function ManageVenues() {
  const [venues, setVenues] = useState(null);
  const [form, setForm] = useState(blank);
  const [editing, setEditing] = useState(null); // venue id
  const [editForm, setEditForm] = useState(blank);
  const [busy, setBusy] = useState("");

  const load = () =>
    api.get("/venues").then(
      ({ data }) => setVenues(data.venues || []),
      () => {
        setVenues([]);
        toast.error("Couldn't load venues");
      }
    );

  useEffect(() => {
    load();
  }, []);

  const create = async (e) => {
    e.preventDefault();
    if (!form.name.trim()) return toast.error("Venue name is required");
    if (capacityProblem(form.capacity)) return toast.error(capacityProblem(form.capacity));
    setBusy("create");
    try {
      await api.post("/venues", payload(form));
      toast.success("Venue added");
      setForm(blank);
      load();
    } catch (err) {
      toast.error(err?.response?.data?.message || "Couldn't add the venue");
    } finally {
      setBusy("");
    }
  };

  const startEdit = (v) => {
    setEditing(v._id);
    setEditForm(fromVenue(v));
  };

  const save = async (e) => {
    e.preventDefault();
    if (!editForm.name.trim()) return toast.error("Venue name is required");
    if (capacityProblem(editForm.capacity)) return toast.error(capacityProblem(editForm.capacity));
    setBusy(editing);
    try {
      await api.patch(`/venues/${editing}`, payload(editForm));
      toast.success("Venue updated");
      setEditing(null);
      load();
    } catch (err) {
      toast.error(err?.response?.data?.message || "Couldn't save the venue");
    } finally {
      setBusy("");
    }
  };

  const remove = async (v) => {
    const ok = await confirmDialog(
      `Delete "${v.name}"? It will no longer be offered when events are planned. Past events that used it keep showing its name.`,
      { title: "Delete venue", confirmLabel: "Delete venue", tone: "danger" }
    );
    if (!ok) return;
    setBusy(v._id);
    try {
      const { data } = await api.delete(`/venues/${v._id}`);
      toast.success(data?.message || "Venue deleted");
      if (editing === v._id) setEditing(null);
      load();
    } catch (err) {
      toast.error(err?.response?.data?.message || "Couldn't delete the venue", { duration: 7000 });
    } finally {
      setBusy("");
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h3 className="page-title">Manage Venues</h3>
        <p className="mt-1 text-sm text-muted">Add, edit and delete the venues coordinators can book.</p>
      </div>

      <form
        onSubmit={create}
        onKeyDown={blockEnterSubmit}
        noValidate
        className="grid gap-3 rounded-xl border border-line bg-surface-2 p-4 md:grid-cols-3"
      >
        <p className="font-semibold text-fg md:col-span-3">Add a venue</p>
        <VenueFields form={form} setForm={setForm} idPrefix="new" />
        <div className="md:col-span-3">
          <button className="btn btn-primary" disabled={busy === "create"}>
            {busy === "create" ? "Adding…" : "Add venue"}
          </button>
        </div>
      </form>

      {venues === null ? (
        <p className="text-sm text-muted">Loading venues…</p>
      ) : venues.length === 0 ? (
        <p className="text-sm text-muted">No venues yet.</p>
      ) : (
        <ul className="grid gap-3 md:grid-cols-2" aria-label="Venues">
          {venues.map((v) =>
            editing === v._id ? (
              <li key={v._id} className="rounded-xl border border-line-strong bg-surface p-4 md:col-span-2">
                <form onSubmit={save} onKeyDown={blockEnterSubmit} noValidate className="grid gap-3 md:grid-cols-3">
                  <p className="font-semibold text-fg md:col-span-3">Edit {v.name}</p>
                  <VenueFields form={editForm} setForm={setEditForm} idPrefix={`edit-${v._id}`} />
                  <div className="flex gap-2 md:col-span-3">
                    <button className="btn btn-primary" disabled={busy === v._id}>
                      {busy === v._id ? "Saving…" : "Save changes"}
                    </button>
                    <button type="button" className="btn btn-ghost" onClick={() => setEditing(null)}>
                      Cancel
                    </button>
                  </div>
                </form>
              </li>
            ) : (
              <li key={v._id} className="flex flex-col gap-3 rounded-xl border border-line bg-surface p-4">
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-fg">{v.name}</p>
                  {v.location && <p className="text-sm text-muted">{v.location}</p>}
                  <p className="mt-1 text-xs text-muted">Capacity: {v.capacity || 0}</p>
                  {v.notes ? <p className="mt-2 whitespace-pre-line text-xs text-muted">{v.notes}</p> : null}
                </div>
                <div className="flex gap-2">
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => startEdit(v)} disabled={!!busy}>
                    Edit
                  </button>
                  <button type="button" className="btn btn-danger btn-sm" onClick={() => remove(v)} disabled={!!busy}>
                    {busy === v._id ? "Deleting…" : "Delete"}
                  </button>
                </div>
              </li>
            )
          )}
        </ul>
      )}
    </div>
  );
}
