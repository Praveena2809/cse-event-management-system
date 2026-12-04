
import {
  useEffect,
  useState,
} from "react";
import toast from "react-hot-toast";
// import { api } from "../../services/api";
import { api } from "../services/api";
import { confirmDialog } from "../utils/confirm";

export default function ManageEvents() {
  const [events, setEvents] =
    useState([]);

  const [loading, setLoading] =
    useState(true);

  const fetchEvents =
    async () => {
      try {
        const { data } =
          await api.get(
            "/events/public"
          );

        setEvents(
          data.events || []
        );
      } catch {
        toast.error(
          "Failed to load events"
        );
      } finally {
        setLoading(false);
      }
    };

  useEffect(() => {
    fetchEvents();
  }, []);

  const deleteEvent =
    async (id) => {
      const ok =
        (await confirmDialog(
          "Delete this event?"
        , { tone: "danger" }));

      if (!ok) return;

      try {
        await api.delete(
          `/events/${id}`
        );

        toast.success(
          "Event deleted"
        );

        fetchEvents();
      } catch (err) {
        toast.error(
          err?.response
            ?.data
            ?.message ||
            "Delete failed"
        );
      }
    };

  if (loading) {
    return (
      <p>
        Loading events...
      </p>
    );
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="page-title">
          Manage Events
        </h1>

        <p className="text-muted">
          Edit or delete
          events
        </p>
      </div>

      {!events.length ? (
        <div className="rounded-xl border border-dashed border-line-strong p-8 text-center text-muted">
          No events found
        </div>
      ) : (
        <div className="grid gap-4">
          {events.map(
            (event) => (
              <div
                key={
                  event._id
                }
                className="rounded-xl border border-line bg-surface p-5 shadow-sm"
              >
                <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
                  <div>
                    <h3 className="text-xl text-fg">
                      {
                        event.name
                      }
                    </h3>

                    <p className="text-sm text-muted">
                      {
                        event.description
                      }
                    </p>

                    <p className="mt-2 text-sm text-muted">
                      Status:{" "}
                      {
                        event.status
                      }
                    </p>
                  </div>

                  {/* <div className="flex gap-3">
                    <button
                      onClick={() =>
                        window.location.href =
                          `/dashboard/admin/edit-event/${event._id}`
                      }
                      className="btn btn-primary"
                    >
                      Edit
                    </button>

                    <button
                      onClick={() =>
                        deleteEvent(
                          event._id
                        )
                      }
                      className="btn btn-danger"
                    >
                      Delete
                    </button>
                  </div> */ }
                 <div className="flex justify-end">
  <button
    onClick={() =>
      deleteEvent(event._id)
    }
    className="btn btn-danger"
  >
    Delete Event
  </button>
</div>
                </div>
              </div>
            )
          )}
        </div>
      )}
    </div>
  );
}

