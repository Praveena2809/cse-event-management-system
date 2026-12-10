import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "../services/api";
import toast from "react-hot-toast";
import { fmtDateTime } from "../utils/format";

// Sub-events that are running and can take attendance
const LIVE = ["approved", "cancel_requested"];

export default function CoordinatorAttendance() {
  const [events, setEvents] = useState(null);
  const navigate = useNavigate();

  useEffect(() => {
    api.get("/events/me/list").then(
      ({ data }) => setEvents(data.events || []),
      () => {
        setEvents([]);
        toast.error("Failed to load events");
      }
    );
  }, []);

  const withSessions = (events || [])
    .map((event) => ({
      ...event,
      live: (event.subevents || []).filter((sub) => LIVE.includes(sub.status) && !sub.deletedAt),
    }))
    .filter((event) => event.live.length > 0);

  return (
    <div className="space-y-6">
      <div>
        <h2 className="page-title">Attendance Management</h2>
        <p className="mt-1 text-sm text-muted">
          Open the participant list to tick people present by hand, or scan their QR codes.
        </p>
      </div>

      {events === null ? (
        <p className="text-sm text-muted">Loading events…</p>
      ) : withSessions.length === 0 ? (
        <p className="text-sm text-muted">No approved sub-events yet.</p>
      ) : (
        withSessions.map((event) => (
          <div key={event._id} className="rounded-xl border p-4">
            <h3 className="text-lg">{event.name}</h3>

            <div className="mt-4 space-y-4">
              {event.live.map((sub) => {
                const sessions = Array.from({ length: sub.totalSessions || 1 }, (_, i) => i + 1);
                return (
                  <div key={sub._id} className="rounded-lg border p-3">
                    <p className="font-medium">{sub.name}</p>
                    <p className="text-xs text-muted">{fmtDateTime(sub.startAt)}</p>

                    <div className="mt-3 space-y-2">
                      {sessions.map((session) => (
                        <div key={session} className="flex flex-wrap items-center gap-2">
                          {sessions.length > 1 && <span className="meta w-20">Session {session}</span>}
                          <button
                            onClick={() =>
                              navigate(`/dashboard/coordinator/attendance/${sub._id}?session=${session}`)
                            }
                            className="btn btn-primary btn-sm"
                          >
                            Participant list
                          </button>
                          <button
                            onClick={() =>
                              navigate("/dashboard/coordinator/qr-attendance", {
                                state: { subeventId: sub._id, sessionNumber: session },
                              })
                            }
                            className="btn btn-ghost btn-sm"
                          >
                            Scan QR
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ))
      )}
    </div>
  );
}
