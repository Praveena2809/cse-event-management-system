import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import { api } from "../services/api";

export default function ApplyCoordinator() {
  const [application, setApplication] = useState(null);
  const [form, setForm] = useState({ cgpa: "", achievements: "", visionForEvent: "" });
  const [loading, setLoading] = useState(false);

  const load = async () => {
    const { data } = await api.get("/coordinator-applications/me");
    setApplication(data.application);
  };

  useEffect(() => {
    load();
  }, []);

  const onSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      const { data } = await api.post("/coordinator-applications", form);
      setApplication(data.application);
      toast.success("Application submitted");
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-4">
      <div>
        <h3 className="page-title">Coordinator Application</h3>
        <p className="text-sm text-muted">Apply to become an Event Coordinator.</p>
      </div>

      {application && (
        <div className="rounded-xl border border-line bg-surface-2 p-4">
          <p className="text-sm">
            Status:{" "}
            <span className="font-semibold">
              {application.status.toUpperCase()}
            </span>
          </p>
          {application.rejectionReason && (
            <p className="mt-2 text-sm text-danger">Reason: {application.rejectionReason}</p>
          )}
        </div>
      )}

      <form onSubmit={onSubmit} className="grid gap-4 md:grid-cols-2">
        <div>
          <label className="field-label">CGPA</label>
          <input
            value={form.cgpa}
            onChange={(e) => setForm((f) => ({ ...f, cgpa: e.target.value }))}
            className="input mt-1 w-full"
            required
          />
        </div>
        <div className="md:col-span-2">
          <label className="field-label">Achievements</label>
          <textarea
            value={form.achievements}
            onChange={(e) => setForm((f) => ({ ...f, achievements: e.target.value }))}
            className="input mt-1 w-full"
            rows={3}
            required
          />
        </div>
        <div className="md:col-span-2">
          <label className="field-label">Vision for event</label>
          <textarea
            value={form.visionForEvent}
            onChange={(e) => setForm((f) => ({ ...f, visionForEvent: e.target.value }))}
            className="input mt-1 w-full"
            rows={3}
            required
          />
        </div>

        <button
          disabled={loading}
          className="btn btn-primary md:col-span-2"
        >
          {loading ? "Submitting..." : "Submit Application"}
        </button>
      </form>
    </div>
  );
}

