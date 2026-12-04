import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import { api } from "../services/api";

export default function CoordinatorApplications() {
  const [apps, setApps] = useState([]);
  const [reason, setReason] = useState({});

  const load = async () => {
    const { data } = await api.get("/coordinator-applications");
    setApps(data.applications || []);
  };

  useEffect(() => {
    load();
  }, []);

  const approve = async (id) => {
    await api.post(`/coordinator-applications/${id}/approve`);
    toast.success("Approved");
    load();
  };
  const reject = async (id) => {
    await api.post(`/coordinator-applications/${id}/reject`, { reason: reason[id] || "Not specified" });
    toast.success("Rejected");
    load();
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="page-title">Coordinator Applications</h3>
        <button
          onClick={load}
          className="btn btn-ghost"
        >
          Refresh
        </button>
      </div>

      <div className="space-y-3">
        {apps.map((a) => (
          <div key={a._id} className="rounded-xl border border-line bg-surface p-4">
            <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
              <div>
                <p className="font-semibold text-fg">{a.name}</p>
                <p className="text-sm text-muted">
                  Reg No: {a.registerNumber} • CGPA: {a.cgpa} • {a.department} {a.year}
                </p>
                <p className="mt-2 text-sm text-muted">Achievements: {a.achievements}</p>
                <p className="mt-1 text-sm text-muted">Vision: {a.visionForEvent}</p>
                <p className="mt-2 text-xs text-muted">Status: {a.status}</p>
                {a.rejectionReason && <p className="mt-1 text-xs text-danger">Reason: {a.rejectionReason}</p>}
              </div>
              <div className="w-full md:w-80">
                <input
                  placeholder="Rejection reason"
                  value={reason[a._id] || ""}
                  onChange={(e) => setReason((r) => ({ ...r, [a._id]: e.target.value }))}
                  className="input w-full"
                />
                <div className="mt-2 flex gap-2">
                  <button onClick={() => approve(a._id)} className="btn btn-success flex-1">
                    Approve
                  </button>
                  <button onClick={() => reject(a._id)} className="btn btn-danger flex-1">
                    Reject
                  </button>
                </div>
              </div>
            </div>
          </div>
        ))}
        {!apps.length && <p className="text-sm text-muted">No applications.</p>}
      </div>
    </div>
  );
}

