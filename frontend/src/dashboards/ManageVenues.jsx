import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import { api } from "../services/api";

export default function ManageVenues() {
  const [venues, setVenues] = useState([]);
  const [form, setForm] = useState({ name: "", location: "", capacity: "", notes: "" });

  const load = async () => {
    const { data } = await api.get("/venues");
    setVenues(data.venues || []);
  };

  useEffect(() => {
    load();
  }, []);

  const create = async (e) => {
    e.preventDefault();
    try {
      await api.post("/venues", { ...form, capacity: Number(form.capacity || 0) });
      toast.success("Venue created");
      setForm({ name: "", location: "", capacity: "", notes: "" });
      load();
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed");
    }
  };

  return (
    <div className="space-y-6">
      <h3 className="page-title">Manage Venues</h3>

      <form onSubmit={create} className="grid gap-3 rounded-xl border border-line bg-surface-2 p-4 md:grid-cols-4">
        <input
          placeholder="Venue name"
          value={form.name}
          onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
          className="input"
          required
        />
        <input
          placeholder="Location"
          value={form.location}
          onChange={(e) => setForm((f) => ({ ...f, location: e.target.value }))}
          className="input"
        />
        <input
          placeholder="Capacity"
          value={form.capacity}
          onChange={(e) => setForm((f) => ({ ...f, capacity: e.target.value }))}
          className="input"
        />
        <button className="btn btn-primary">
          Add Venue
        </button>
        <textarea
          placeholder="Notes"
          value={form.notes}
          onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
          rows={2}
          className="input md:col-span-4"
        />
      </form>

      <div className="grid gap-3 md:grid-cols-2">
        {venues.map((v) => (
          <div key={v._id} className="rounded-xl border border-line bg-surface p-4">
            <p className="font-semibold text-fg">{v.name}</p>
            <p className="text-sm text-muted">{v.location}</p>
            <p className="mt-1 text-xs text-muted">Capacity: {v.capacity || 0}</p>
            {v.notes ? <p className="mt-2 text-xs text-muted">{v.notes}</p> : null}
          </div>
        ))}
      </div>
    </div>
  );
}

