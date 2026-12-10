import { useEffect, useState } from "react";
import { blockEnterSubmit } from "../utils/forms";
import { STUDENT_YEARS, eligibilityLabel } from "../utils/year";
import toast from "react-hot-toast";
import { api } from "../services/api";
import { useNavigate } from "react-router-dom";
import SubeventManagement from "../components/SubeventManagement";
import { useAuth } from "../context/AuthContext";
import CloneEventModal from "../components/CloneEventModal";
import EventReportModal from "../components/EventReportModal";
import StatusBadge from "../components/ui/StatusBadge";

// approved events whose sessions have all ended can be reported on
const eventOver = (e) => {
  const ends = (e.subevents || []).filter((s) => s.status === "approved").map((s) => new Date(s.endAt));
  const last = ends.length ? Math.max(...ends) : new Date(e.date).getTime();
  return last < Date.now();
};

// scope="all": head coordinators manage every department event here
export default function MyEvents({ scope }) {
  const allEvents = scope === "all";
  const { user } = useAuth();
  const myId = String(user?._id || user?.id || "");
  const editBase = allEvents ? "/dashboard/head-coordinator" : "/dashboard/coordinator";
  const [events, setEvents] = useState([]);
  const [cloning, setCloning] = useState(null);
  const [reporting, setReporting] = useState(null);
  const [, setEditPoster] = useState(null);
  const [
    editingSubevent,
    setEditingSubevent,
  ] = useState(null);
  const navigate =
  useNavigate();
  const [venues, setVenues] = useState([]);
  const [creatingFor, setCreatingFor] = useState(null);
  const [subForm, setSubForm] = useState({
    type: "workshop",
    name: "",
    description: "",
    venue: "",
    startAt: "",
    endAt: "",
    eligibility: [...STUDENT_YEARS],
    maxParticipants: "",
    entryFee: "",
    eventManager: "",
    managerPhone: "",
    prizePool: "",
  
    totalSessions: 1,
  
    certificateSettings: {
      mode: "attendance_once",
      minimumPercentage: 80,
    },
  });
  const [subPoster, setSubPoster] = useState(null);
  const [availability, setAvailability] = useState(null);
  //added next 3 lines as new
  const [registrationsMap, setRegistrationsMap] = useState({});
  const [winnerSelections, setWinnerSelections] = useState({});
  const [runnerSelections, setRunnerSelections] = useState({});
  const load = () =>
    Promise.all([api.get("/events/me/list", { params: allEvents ? { scope: "all" } : {} }), api.get("/venues")]).then(
      ([{ data: e }, { data: v }]) => {
        setEvents(e.events || []);
        setVenues(v.venues || []);
      }
    );
  // const openEditSubevent =
  // (subevent) => {
  //   setEditingSubevent({
  //     ...subevent,
  //   });
  // };
  const openEditSubevent = (subevent) => {
    setEditingSubevent({
      ...subevent,
  
      venue: subevent.venue?._id || subevent.venue,
  
      startAt: subevent.startAt?.slice(0, 16),
  
      endAt: subevent.endAt?.slice(0, 16),
  
      eligibility: subevent.eligibility || [...STUDENT_YEARS],
  
      totalSessions: subevent.totalSessions || 1,
  
      certificateSettings:
        subevent.certificateSettings || {
          mode: "attendance_once",
          minimumPercentage: 80,
        },
    });
  };
  const openAttendance =
  async (eventId) => {
    try {
      const { data } =
        await api.patch(
          `/events/${eventId}/open-attendance`
        );

      toast.success(
        data.message
      );

      load(); // refresh events
    } catch (err) {
      toast.error(
        err?.response?.data
          ?.message ||
          "Failed to open attendance"
      );
    }
  };

const closeAttendance =
  async (eventId) => {
    try {
      const { data } =
        await api.patch(
          `/events/${eventId}/close-attendance`
        );

      toast.success(
        data.message
      );

      load(); // refresh events
    } catch (err) {
      toast.error(
        err?.response?.data
          ?.message ||
          "Failed to close attendance"
      );
    }
  };
  const requestCancel =
  async (eventId) => {
    const reason = prompt(
      "Reason for cancellation?"
    );

    if (!reason) return;

    try {
      const { data } =
        await api.patch(
          `/events/${eventId}/request-cancel`,
          { reason }
        );

      toast.success(
        data.message
      );

      load();
    } catch (err) {
      toast.error(
        err?.response?.data
          ?.message ||
          "Failed to request cancellation"
      );
    }
  };
  const requestReschedule =
  async (event) => {
    const newDate =
      prompt(
        "Enter new date (YYYY-MM-DD)"
      );

    if (!newDate) return;

    const newTime =
      prompt(
        "Enter new time"
      );

    const newVenue =
      prompt(
        "Enter new venue"
      );

    const reason =
      prompt(
        "Reason for rescheduling?"
      );

    if (!reason) return;

    try {
      const { data } =
        await api.patch(
          `/events/${event._id}/request-reschedule`,
          {
            newDate,
            newTime,
            newVenue,
            reason,
          }
        );

      toast.success(
        data.message
      );

      load();
    } catch (err) {
      toast.error(
        err?.response?.data
          ?.message ||
          "Failed to request reschedule"
      );
    }
  };
  // each route mounts its own instance, so the scope never changes here
  useEffect(() => {
    load();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const checkAvailability = async () => {
    if (!subForm.venue || !subForm.startAt || !subForm.endAt) {
      return;
    }
  
    try {
      const { data } = await api.get(
        `/venues/availability?venueId=${subForm.venue}&startAt=${encodeURIComponent(
          subForm.startAt
        )}&endAt=${encodeURIComponent(subForm.endAt)}`
      );
  
      setAvailability(data);
    } catch (err) {
      setAvailability({
        error:
          err?.response?.data?.message ||
          "Failed to check venue",
      });
    }
  };
  //     const checkEditAvailability =
  // async () => {
  //   if (
  //     !editingSubevent
  //       ?.venue ||
  //     !editingSubevent
  //       ?.startAt ||
  //     !editingSubevent
  //       ?.endAt
  //   )
  //     return;

  //   try {
  //     const {
  //       data,
  //     } =
  //       await api.get(
  //         `/venues/availability?venueId=${editingSubevent.venue}&startAt=${encodeURIComponent(
  //           editingSubevent.startAt
  //         )}&endAt=${encodeURIComponent(
  //           editingSubevent.endAt
  //         )}`
  //       );

  //     setEditAvailability(
  //       data
  //     );
  //   } catch (err) {
  //     setEditAvailability(
  //       {
  //         error:
  //           err
  //             ?.response
  //             ?.data
  //             ?.message ||
  //           "Failed",
  //       }
  //     );
  //   }
  // };
  //     setAvailability(data);
  //   } catch (err) {
  //     setAvailability({ error: err?.response?.data?.message || "Failed" });
  //   }
  // };
  // const checkEditAvailability =
  // async () => {
  //   if (
  //     !editingSubevent
  //       ?.venue ||
  //     !editingSubevent
  //       ?.startAt ||
  //     !editingSubevent
  //       ?.endAt
  //   ) {
  //     toast.error(
  //       "Select venue, start and end time first"
  //     );
  //     return;
  //   }

  //   try {
  //     const {
  //       data,
  //     } =
  //       await api.get(
  //         `/venues/availability?venueId=${editingSubevent.venue}&startAt=${encodeURIComponent(
  //           editingSubevent.startAt
  //         )}&endAt=${encodeURIComponent(
  //           editingSubevent.endAt
  //         )}`
  //       );

  //     setEditAvailability(
  //       data
  //     );

  //     if (
  //       data
  //         ?.conflicts
  //         ?.length
  //     ) {
  //       toast.error(
  //         "Venue conflict found"
  //       );
  //     } else {
  //       toast.success(
  //         "Venue available"
  //       );
  //     }
  //   } catch (err) {
  //     toast.error(
  //       err?.response
  //         ?.data
  //         ?.message ||
  //         "Failed to check venue"
  //     );
  //   }
  // };
  const loadRegistrations = async (
    subeventId
  ) => {
    try {
      const { data } =
        await api.get(
          `/registrations/subevent/${subeventId}`
        );
  
      setRegistrationsMap(
        (prev) => ({
          ...prev,
          [subeventId]:
            data.registrations ||
            [],
        })
      );
    } catch (err) {
      console.error(err);
    }
  };
  
  const saveResults = async (
    subeventId
  ) => {
    try {
      await api.patch(
        `/events/subevents/${subeventId}/winners`,
        {
          winnerRegistrationId:
            winnerSelections[
              subeventId
            ] || null,
  
          runnerRegistrationId:
            runnerSelections[
              subeventId
            ] || null,
        }
      );
  
      toast.success(
        "Results saved"
      );
    } catch (err) {
      toast.error(
        err?.response?.data
          ?.message ||
          "Failed to save results"
      );
    }
  };
  
  const canDeclareResults = (
    subevent
  ) => {
    return (
      subevent.type ===
        "competitive" &&
      subevent.status ===
        "approved" &&
      new Date() >
        new Date(
          subevent.endAt
        )
    );
  };
  const onCreateSubevent = async (e) => {
    e.preventDefault();
    if (!creatingFor) return;
    try {
      const fd = new FormData();
      Object.entries(subForm).forEach(([k, v]) => {
        if (typeof v === "object") {
          fd.append(k, JSON.stringify(v));
        } else {
          fd.append(k, v);
        }
      });
      if (subPoster) fd.append("poster", subPoster);
      await api.post(`/events/${creatingFor}/subevents`, fd, { headers: { "Content-Type": "multipart/form-data" } });
      toast.success("Subevent created (pending HOD approval)");
      setCreatingFor(null);
      setSubPoster(null);
      setSubForm({
        type: "workshop",
        name: "",
        description: "",
        venue: "",
        startAt: "",
        endAt: "",
        eligibility: [...STUDENT_YEARS],
        maxParticipants: "",
        entryFee: "",
        eventManager: "",
        managerPhone: "",
        prizePool: "",
        totalSessions: 1,

certificateSettings: {
  mode: "attendance_once",
  minimumPercentage: 80,
},
      });
      setAvailability(null);
      await load();
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed");
    }
  };
  const resubmitSubevent =
  async () => {
    try {
      // await api.put(
      //   `/subevents/${editingSubevent._id}`,
      await api.put(
        `/events/subevents/${editingSubevent._id}`,
        {
          ...editingSubevent,
          status: "pending_review",
        }
      );

      toast.success(
        "Subevent resubmitted to HOD"
      );

      setEditingSubevent(
        null
      );

      await load();
    } catch (err) {
      toast.error(
        err?.response?.data
          ?.message ||
          "Failed"
      );
    }
  };
  return (
    <div className="space-y-4">
      <div className="flex items-end justify-between">
        <div>
          <h3 className="page-title">{allEvents ? "Event operations" : "My Events"}</h3>
          <p className="text-sm text-muted">
            {allEvents
              ? "Every department event: sub-events, registrations, attendance, winners and requests."
              : "Pending / approved / rejected events."}
          </p>
        </div>
        <button
          onClick={load}
          className="btn btn-ghost"
        >
          Refresh
        </button>
      </div>

      {/* <div className="space-y-3">
        {events.map((e) => (
          <div key={e._id} className="rounded-xl border border-line bg-surface p-4">
            <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
              <div>
                <p className="font-semibold text-fg">{e.name}</p>
                <p className="text-sm text-muted">{e.description}</p>
                <p className="mt-2 text-xs text-muted">
                  Status: <span className="font-semibold">{e.status}</span>
                  {e.rejectionReason ? ` • Reason: ${e.rejectionReason}` : ""}
                </p>
              </div>
              <button
                onClick={() => setCreatingFor(e._id)}
                className="btn btn-primary"
              >
                Add Subevent
              </button>
            </div>
          </div>
        ))}

        {!events.length && <p className="text-sm text-muted">No events created yet.</p>}
      </div> */}
      <div className="space-y-3">
  {events.map((e) => (
    <div
      key={e._id}
      className="rounded-xl border border-line bg-surface p-4"
    >
      <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">

{/* Left Side */}
<div>
  <p className="font-semibold text-fg">
    {e.name}
  </p>
  {allEvents && e.createdBy?.name && (
    <p className="meta mt-0.5">Organised by {e.createdBy.name}</p>
  )}
  {!allEvents && myId && String(e.createdBy?._id || e.createdBy) !== myId && (
    <p className="mt-1">
      <span className="badge badge-accent">Co-coordinator</span>
      <span className="meta ml-2">organised by {e.createdBy?.name || "another coordinator"}</span>
    </p>
  )}
  {e.coCoordinators?.length > 0 && (
    <p className="meta mt-0.5">Team: {e.coCoordinators.map((c) => c.name).join(", ")}</p>
  )}

  <p className="text-sm text-muted">
    {e.description}
  </p>

  <p className="mt-2 text-xs text-muted">
    Status:
    <span className="ml-1 font-semibold">
      {e.status}
    </span>

    {e.rejectionReason
      ? ` • Reason: ${e.rejectionReason}`
      : ""}
  </p>
  {e.advisorReview?.status && e.advisorReview.status !== "none" && (
    <p className="mt-2 flex flex-wrap items-center gap-2 text-xs text-muted">
      Faculty advisor{e.facultyAdvisor?.name ? ` (${e.facultyAdvisor.name})` : ""}:
      {e.advisorReview.status === "pending" && e.status === "pending_review" ? (
        <span className="badge badge-warn">Waiting for sign-off</span>
      ) : (
        <StatusBadge status={e.advisorReview.status} />
      )}
    </p>
  )}
  {e.report?.submittedAt && (
    <p className="mt-2">
      <span className="badge badge-success">Completed · report filed</span>
    </p>
  )}
  {e.hodFeedback && (
  <div className="mt-3 rounded-md border border-warn/40 bg-warn-soft p-3">
    <p className="font-semibold text-warn">
      HOD Feedback
    </p>

    <p className="text-sm text-muted">
      {
        e.hodFeedback
      }
    </p>
  </div>
)}

  <div className="mt-3">
  <span
    className={`badge ${
      e.attendanceEnabled
        ? "badge-success"
        : "badge-danger"
    }`}
  >
    {e.attendanceEnabled
      ? "Attendance Open"
      : "Attendance Closed"}
  </span>
</div>
</div>

{/* Right Side Buttons */}
<div className="flex flex-wrap justify-start gap-3 md:justify-end">
  {e.status === "approved" && eventOver(e) && (
    <button type="button" onClick={() => setReporting(e)} className={e.report?.submittedAt ? "btn btn-ghost" : "btn btn-primary"}>
      {e.report?.submittedAt ? "Edit report" : "File post-event report"}
    </button>
  )}
  <button type="button" onClick={() => setCloning(e)} className="btn btn-ghost">
    Copy event
  </button>
{[
  "rejected",
  "revision_requested",
].includes(e.status) && (
<button
  onClick={() =>
    navigate(
      `${editBase}/edit-event/${e._id}`
    )
  }
  className="btn btn-warn"
>
  Edit & Resubmit Event
</button>
)}
  {e.status ===
    "approved" && (
    <>
      <button
        onClick={() =>
          setCreatingFor(
            e._id
          )
        }
        className="btn btn-primary"
      >
        Add Subevent
      </button>

      <button
        onClick={() =>
          openAttendance(
            e._id
          )
        }
        disabled={
          e.attendanceEnabled
        }
        className="btn btn-success"
      >
        Open Attendance
      </button>

      <button
        onClick={() =>
          closeAttendance(
            e._id
          )
        }
        disabled={
          !e.attendanceEnabled
        }
        className="btn btn-danger"
      >
        Close Attendance
      </button>

      <button
        onClick={() =>
          requestCancel(
            e._id
          )
        }
        className="btn btn-danger"
      >
        Request Cancel
      </button>

      <button
        onClick={() =>
          requestReschedule(
            e
          )
        }
        className="btn btn-warn"
      >
        Request Reschedule
      </button>
    </>
  )}

  {e.status ===
    "cancel_requested" && (
    <div className="rounded-md bg-warn-soft px-4 py-2 text-sm font-medium text-warn">
      Cancellation Request Sent to HOD
    </div>
    
  )}

  {e.status ===
    "reschedule_requested" && (
    <div className="rounded-md bg-warn-soft px-4 py-2 text-sm font-medium text-warn">
      Reschedule Request Sent to HOD
    </div>
  )}

  {e.status ===
    "cancelled" && (
    <div className="rounded-md bg-danger-soft px-4 py-2 text-sm font-medium text-danger">
      Event Cancelled
    </div>
  )}
</div>
{/* {editingEvent?._id === e._id && (
  <div className="mt-4 grid gap-4">

    <input
      value={editingEvent.name || ""}
      onChange={(ev) =>
        setEditingEvent({
          ...editingEvent,
          name: ev.target.value,
        })
      }
      className="input"
    />

    <textarea
      value={
        editingEvent.description || ""
      }
      onChange={(ev) =>
        setEditingEvent({
          ...editingEvent,
          description:
            ev.target.value,
        })
      }
      className="input"
    />

    <input
      value={
        editingEvent.budgetEstimate || ""
      }
      onChange={(ev) =>
        setEditingEvent({
          ...editingEvent,
          budgetEstimate:
            ev.target.value,
        })
      }
      className="input"
    />

    <button
      onClick={resubmitEvent}
      className="btn btn-warn"
    >
      Resubmit Event
    </button>
  </div>
)} */}
      </div>
      {creatingFor ===
  e._id && (
        <div className="rounded-2xl border border-line bg-surface-2 p-5">
          <div className="flex items-center justify-between">
            <p className="font-semibold text-fg">Create Subevent</p>
            <button className="text-sm text-muted hover:underline" onClick={() => setCreatingFor(null)}>
              Close
            </button>
          </div>

          <form onSubmit={onCreateSubevent} onKeyDown={blockEnterSubmit} className="mt-4 grid gap-4 md:grid-cols-2">
            <div>
              <label className="field-label">Type</label>
              <select
                value={subForm.type}
                onChange={(e) => setSubForm((f) => ({ ...f, type: e.target.value }))}
                className="input mt-1 w-full"
              >
                <option value="workshop">Workshop</option>
                <option value="competitive">Competitive</option>
              </select>
            </div>
            <div>
              <label className="field-label">Venue</label>
              <select
                value={subForm.venue}
                onChange={(e) => setSubForm((f) => ({ ...f, venue: e.target.value }))}
                className="input mt-1 w-full"
              >
                <option value="">Select venue</option>
                {venues.map((v) => (
                  <option key={v._id} value={v._id}>
                    {v.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-2">
              <label className="field-label">Subevent Name</label>
              <input
                value={subForm.name}
                onChange={(e) => setSubForm((f) => ({ ...f, name: e.target.value }))}
                className="input mt-1 w-full"
                required
              />
            </div>
            <div className="md:col-span-2">
              <label className="field-label">Description</label>
              <textarea
                value={subForm.description}
                onChange={(e) => setSubForm((f) => ({ ...f, description: e.target.value }))}
                rows={3}
                className="input mt-1 w-full"
                required
              />
            </div>
            <div>
              <label className="field-label">Start</label>
              <input
                type="datetime-local"
                value={subForm.startAt}
                onChange={(e) => setSubForm((f) => ({ ...f, startAt: e.target.value }))}
                onBlur={checkAvailability}
                className="input mt-1 w-full"
                required
              />
            </div>
            <div>
              <label className="field-label">End</label>
              <input
                type="datetime-local"
                value={subForm.endAt}
                onChange={(e) => setSubForm((f) => ({ ...f, endAt: e.target.value }))}
                onBlur={checkAvailability}
                className="input mt-1 w-full"
                required
              />
            </div>

            <div className="md:col-span-2">
              <button
                type="button"
                // onClick={checkAvailability}
                onClick={() => {}}
                className="btn btn-ghost"
              >
                Check venue availability
              </button>
              {availability?.conflicts?.length ? (
                <p className="mt-2 text-sm text-danger">
                  Conflict! This slot is already booked. Try another venue/time.
                </p>
              ) : availability && !availability.error ? (
                <p className="mt-2 text-sm text-success">No conflicts for selected venue.</p>
              ) : null}
              {availability?.suggestedAlternateVenues?.length ? (
                <p className="mt-1 text-xs text-muted">
                  Suggested alternate venues: {availability.suggestedAlternateVenues.map((v) => v.name).join(", ")}
                </p>
              ) : null}
              {availability?.error ? <p className="mt-2 text-sm text-danger">{availability.error}</p> : null}
            </div>

            <div>
            <div>
  <label className="field-label">
    Eligibility
  </label>

  <div className="mt-2 space-y-2">
    {STUDENT_YEARS.map((year) => (
      <label
        key={year}
        className="flex items-center gap-2"
      >
        <input
          type="checkbox"
          checked={subForm.eligibility.includes(
            year
          )}
          onChange={(e) => {
            if (e.target.checked) {
              setSubForm((f) => ({
                ...f,
                eligibility: [
                  ...f.eligibility,
                  year,
                ],
              }));
            } else {
              setSubForm((f) => ({
                ...f,
                eligibility:
                  f.eligibility.filter(
                    (y) => y !== year
                  ),
              }));
            }
          }}
        />

        {eligibilityLabel(year)}
      </label>
    ))}
  </div>
</div>
            </div>
            <div>
              <label className="field-label">Max participants</label>
              <input
                value={subForm.maxParticipants}
                onChange={(e) => setSubForm((f) => ({ ...f, maxParticipants: e.target.value }))}
                className="input mt-1 w-full"
              />
            </div>
            <div>
              <label className="field-label">Entry fee (₹)</label>
              <input
                value={subForm.entryFee}
                onChange={(e) => setSubForm((f) => ({ ...f, entryFee: e.target.value }))}
                className="input mt-1 w-full"
              />
            </div>
            <div>
              <label className="field-label">Poster</label>
              <input
                type="file"
                accept="image/*"
                onChange={(e) => setSubPoster(e.target.files?.[0] || null)}
                className="mt-1 w-full rounded-md border border-line bg-surface px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="field-label">Event manager</label>
              <input
                value={subForm.eventManager}
                onChange={(e) => setSubForm((f) => ({ ...f, eventManager: e.target.value }))}
                className="input mt-1 w-full"
              />
            </div>
            <div>
              <label className="field-label">Manager phone</label>
              <input
                value={subForm.managerPhone}
                onChange={(e) => setSubForm((f) => ({ ...f, managerPhone: e.target.value }))}
                className="input mt-1 w-full"
              />
            </div>
            <div className="md:col-span-2">
              <label className="field-label">Prize pool</label>
              <input
                value={subForm.prizePool}
                onChange={(e) => setSubForm((f) => ({ ...f, prizePool: e.target.value }))}
                className="input mt-1 w-full"
              />
            </div>
            <div>
  <label className="field-label">
    Number of Sessions
  </label>

  <input
    type="number"
    min="1"
    value={subForm.totalSessions}
    onChange={(e) =>
      setSubForm((f) => ({
        ...f,
        totalSessions: e.target.value,
      }))
    }
    className="input mt-1 w-full"
  />
</div>

<div>
  <label className="field-label">
    Certificate Rule
  </label>

  <select
    value={subForm.certificateSettings.mode}
    onChange={(e) =>
      setSubForm((f) => ({
        ...f,
        certificateSettings: {
          ...f.certificateSettings,
          mode: e.target.value,
        },
      }))
    }
    className="input mt-1 w-full"
  >
    <option value="attendance_once">
      One Attendance Required
    </option>

    <option value="attendance_percentage">
      Minimum Attendance Percentage
    </option>
  </select>
</div>

{subForm.certificateSettings.mode ===
  "attendance_percentage" && (
  <div>
    <label className="field-label">
      Minimum Attendance %
    </label>

    <input
      type="number"
      min="1"
      max="100"
      value={
        subForm.certificateSettings
          .minimumPercentage
      }
      onChange={(e) =>
        setSubForm((f) => ({
          ...f,
          certificateSettings: {
            ...f.certificateSettings,
            minimumPercentage:
              e.target.value,
          },
        }))
      }
      className="input mt-1 w-full"
    />
  </div>
)}
/////
            <button
              className="btn btn-primary md:col-span-2"
            >
              Create Subevent
            </button>
          </form>
        </div>
      )}
      {/* Subevents */}
      <div className="mt-4 space-y-3">
        {e.subevents?.map(
          (sub) => (
            <div
              key={sub._id}
              className="rounded-lg border border-line bg-surface-2 p-4"
            >
              <p className="font-medium text-fg">
                {sub.name}
              </p>

              {/* <p className="text-sm text-muted">
                {sub.type} •{" "}
                {sub.status}
              </p>
               */}
               <p className="text-sm text-muted">
  {sub.type} •{" "}

  <span
    className={`font-semibold ${
      sub.status ===
      "approved"
        ? "text-success"
        : sub.status ===
          "revision_requested"
        ? "text-danger"
        : sub.status ===
          "pending_review"
        ? "text-warn"
        : "text-muted"
    }`}
  >
    {sub.status}
  </span>
</p>
{/* <div className="mt-4 flex flex-wrap items-center gap-3">

  <button
    onClick={() =>
      navigate(
        `/coordinator/feedbacks/${sub._id}`
      )
    }
    className="btn btn-warn"
  >
    View Feedback
  </button>

  <button
    onClick={() =>
      loadParticipants(
        sub._id
      )
    }
    className="btn btn-success"
  >
    Load Participants
  </button>

  <div className="relative">

    <select
      className="input appearance-none pr-12 font-semibold"
      defaultValue=""
      onChange={async (e) => {
        const type =
          e.target.value;

        if (!type) return;

        try {
          const response =
            await api.get(
              `/events/export-participants/${sub._id}?type=${type}`,
              {
                responseType:
                  "blob",
              }
            );

          const url =
            window.URL.createObjectURL(
              new Blob([
                response.data,
              ])
            );

          const link =
            document.createElement(
              "a"
            );

          link.href = url;

          link.setAttribute(
            "download",
            `${type}-participants.csv`
          );

          document.body.appendChild(
            link
          );

          link.click();

          link.remove();

          toast.success(
            "Sheet exported"
          );
        } catch {
          toast.error(
            "Export failed"
          );
        }

        e.target.value = "";
      }}
    >
      <option value="">
        📄 Export Sheet
      </option>

      <option value="all">
        👥 All Registered
      </option>

      <option value="attended">
        ✅ Attended Only
      </option> */}

      {/* <option value="winners">
        🏆 Winners Only
      </option>
    </select>

    <div className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-muted">
      ▼
    </div>

  </div>

</div> */}
{sub.status ===
  "revision_requested" &&
//   sub.rejectionReason && (
//     <div className="mb-4 rounded-md border border-danger/40 bg-danger-soft p-3">
//       <p className="font-semibold text-danger">
//         HOD Revision Reason
//       </p>

//       <p className="text-sm text-muted">
//         {
//           sub.rejectionReason
//         }
//       </p>
//     </div>
// )
<div className="space-y-2">
  <p className="font-semibold text-danger">
    HOD Revision Message
  </p>

  <p className="text-sm text-muted">
  {sub.hodFeedback ||
 sub.rejectionReason ||
 "No feedback"}
  </p>
  <button
  onClick={() => openEditSubevent(sub)}
  className="btn btn-warn"
>
  Edit & Resubmit
</button>
  {e.hodFeedback && (
    <div className="rounded-md border border-warn/40 bg-warn-soft p-3">
      <p className="font-semibold text-warn">
        Event Feedback
      </p>

      <p className="text-sm text-muted">
        {e.hodFeedback}
      </p>
    </div>
  )}
</div>}
{editingSubevent?._id === sub._id && (
  <div className="mt-4 grid gap-4 md:grid-cols-2">
 <div>
 <label className="field-label">Type</label>
 <select
   value={editingSubevent.type}
   onChange={(e) => setEditingSubevent((f) => ({ ...f, type: e.target.value }))}
   className="input mt-1 w-full"
 >
   <option value="workshop">Workshop</option>
   <option value="competitive">Competitive</option>
 </select>
</div>
<div>
 <label className="field-label">Venue</label>
 <select
   value={editingSubevent.venue}
   onChange={(e) => setEditingSubevent((f) => ({ ...f, venue: e.target.value }))}
   className="input mt-1 w-full"
 >
   <option value="">Select venue</option>
   {venues.map((v) => (
     <option key={v._id} value={v._id}>
       {v.name}
     </option>
   ))}
 </select>
</div>

<div className="md:col-span-2">
 <label className="field-label">Subevent Name</label>
 <input
   value={editingSubevent.name}
   onChange={(e) => setEditingSubevent((f) => ({ ...f, name: e.target.value }))}
   className="input mt-1 w-full"
   required
 />
</div>
<div className="md:col-span-2">
 <label className="field-label">Description</label>
 <textarea
   value={editingSubevent.description}
   onChange={(e) => setEditingSubevent((f) => ({ ...f, description: e.target.value }))}
   rows={3}
   className="input mt-1 w-full"
   required
 />
</div>
<div>
 <label className="field-label">Start</label>
 <input
   type="datetime-local"
   value={editingSubevent.startAt}
   onChange={(e) => setEditingSubevent((f) => ({ ...f, startAt: e.target.value }))}
   onBlur={checkAvailability}
   className="input mt-1 w-full"
   required
 />
</div>
<div>
 <label className="field-label">End</label>
 <input
   type="datetime-local"
   value={editingSubevent.endAt}
   onChange={(e) => setEditingSubevent((f) => ({ ...f, endAt: e.target.value }))}
   onBlur={checkAvailability}
   className="input mt-1 w-full"
   required
 />
</div>

<div className="md:col-span-2">
 <button
   type="button"
   // onClick={checkAvailability}
   onClick={() => {}}
   className="btn btn-ghost"
 >
   Check venue availability
 </button>
 {availability?.conflicts?.length ? (
   <p className="mt-2 text-sm text-danger">
     Conflict! This slot is already booked. Try another venue/time.
   </p>
 ) : availability && !availability.error ? (
   <p className="mt-2 text-sm text-success">No conflicts for selected venue.</p>
 ) : null}
 {availability?.suggestedAlternateVenues?.length ? (
   <p className="mt-1 text-xs text-muted">
     Suggested alternate venues: {availability.suggestedAlternateVenues.map((v) => v.name).join(", ")}
   </p>
 ) : null}
 {availability?.error ? <p className="mt-2 text-sm text-danger">{availability.error}</p> : null}
</div>

<div>
<div>
<label className="field-label">
Eligibility
</label>

<div className="mt-2 space-y-2">
{STUDENT_YEARS.map((year) => (
<label
key={year}
className="flex items-center gap-2"
>
<input
type="checkbox"
checked={editingSubevent.eligibility.includes(
year
)}
onChange={(e) => {
if (e.target.checked) {
  setEditingSubevent((f) => ({
   ...f,
   eligibility: [
     ...f.eligibility,
     year,
   ],
 }));
} else {
  setEditingSubevent((f) => ({
   ...f,
   eligibility:
     f.eligibility.filter(
       (y) => y !== year
     ),
 }));
}
}}
/>

{eligibilityLabel(year)}
</label>
))}
</div>
</div>
</div>
<div>
 <label className="field-label">Max participants</label>
 <input
   value={editingSubevent.maxParticipants}
   onChange={(e) => setEditingSubevent((f) => ({ ...f, maxParticipants: e.target.value }))}
   className="input mt-1 w-full"
 />
</div>
<div>
 <label className="field-label">Entry fee (₹)</label>
 <input
   value={editingSubevent.entryFee}
   onChange={(e) => setEditingSubevent((f) => ({ ...f, entryFee: e.target.value }))}
   className="input mt-1 w-full"
 />
</div>
<div>
 <label className="field-label">Poster</label>
 <input
   type="file"
   accept="image/*"
   onChange={(e) => setEditPoster(e.target.files?.[0] || null)}
   className="mt-1 w-full rounded-md border border-line bg-surface px-3 py-2 text-sm"
 />
</div>
<div>
 <label className="field-label">Event manager</label>
 <input
   value={editingSubevent.eventManager}
   onChange={(e) => setEditingSubevent((f) => ({ ...f, eventManager: e.target.value }))}
   className="input mt-1 w-full"
 />
</div>
<div>
 <label className="field-label">Manager phone</label>
 <input
   value={editingSubevent.managerPhone}
   onChange={(e) => setEditingSubevent((f) => ({ ...f, managerPhone: e.target.value }))}
   className="input mt-1 w-full"
 />
</div>
<div className="md:col-span-2">
 <label className="field-label">Prize pool</label>
 <input
   value={editingSubevent.prizePool}
   onChange={(e) =>
    setEditingSubevent((f) => ({
      ...f,
      prizePool: e.target.value,
    }))
  }
   className="input mt-1 w-full"
 />
</div>
<div>
<label className="field-label">
Number of Sessions
</label>

<input
type="number"
min="1"
value={editingSubevent.totalSessions}
onChange={(e) =>
  setEditingSubevent((f) => ({
    ...f,
    totalSessions: e.target.value,
  }))
}
className="input mt-1 w-full"
/>
</div>

<div>
<label className="field-label">
Certificate Rule
</label>

<select
value={editingSubevent.certificateSettings.mode}
onChange={(e) =>
  setEditingSubevent((f) => ({
...f,
certificateSettings: {
...f.certificateSettings,
mode: e.target.value,
},
}))
}
className="input mt-1 w-full"
>
<option value="attendance_once">
One Attendance Required
</option>

<option value="attendance_percentage">
Minimum Attendance Percentage
</option>
</select>
</div>

{editingSubevent.certificateSettings.mode ===
"attendance_percentage" && (
  <div>
    <label className="field-label">
      Minimum Attendance %
    </label>

    <input
      type="number"
      min="1"
      max="100"
      value={editingSubevent.certificateSettings.minimumPercentage}
      onChange={(e) =>
        setEditingSubevent((f) => ({
          ...f,
          certificateSettings: {
            ...f.certificateSettings,
            minimumPercentage: e.target.value,
          },
        }))
      }
      className="input mt-1 w-full"
    />
  </div>
)}

<div className="md:col-span-2 flex gap-3 mt-4">
  <button
    type="button"
    onClick={resubmitSubevent}
    className="btn btn-warn"
  >
    Resubmit Subevent
  </button>

  <button
    type="button"
    onClick={() => setEditingSubevent(null)}
    className="btn btn-ghost"
  >
    Cancel
  </button>
</div>

</div>
)}


<div className="mt-4 flex flex-wrap items-center gap-3">

{/* View Feedback */}
<button
  onClick={() =>
    navigate(
      `/coordinator/feedbacks/${sub._id}`
    )
  }
  className="btn btn-warn"
>
  View Feedback
</button>

  

{/* Load Participants */}
<button
  onClick={() =>
    loadRegistrations(
      sub._id
    )
  }
  className="btn btn-success"
>
  Load Participants
</button>

{/* Export Sheet */}
<div className="relative">
  <select
    className="input appearance-none pr-12 font-semibold"
    defaultValue=""
    onChange={async (e) => {
      const type =
        e.target.value;

      if (!type) return;

      try {
        const response =
          await api.get(
            `/events/export-participants/${sub._id}?type=${type}`,
            {
              responseType:
                "blob",
            }
          );

        const url =
          window.URL.createObjectURL(
            new Blob([
              response.data,
            ])
          );

        const link =
          document.createElement(
            "a"
          );

        link.href = url;

        link.setAttribute(
          "download",
          `${type}-participants.csv`
        );

        document.body.appendChild(
          link
        );

        link.click();
        link.remove();

        toast.success(
          "Sheet exported"
        );
      } catch {
        toast.error(
          "Export failed"
        );
      }

      e.target.value = "";
    }}
  >
    <option value="">
      📄 Export Sheet
    </option>

    <option value="all">
      👥 All Registered
    </option>

    <option value="attended">
      ✅ Attended Only
    </option>

    <option value="winners">
      🏆 Winners Only
    </option>
  </select>

  <div className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-muted">
    ▼
  </div>
</div>

</div>
              {/* Guest registration, workshop test & participant list */}
              <SubeventManagement
                sub={sub}
                registrations={registrationsMap[sub._id]}
                onUpdated={load}
              />

              {canDeclareResults(
                sub
              ) && (
                <div className="mt-4 space-y-3">
                  {/* {!registrationsMap[
                    sub._id
                  ] && (
                    <button
                      onClick={() =>
                        loadRegistrations(
                          sub._id
                        )
                      }
                      className="btn btn-success"
                    >
                      Load Participants
                    </button>
                    
                  )} */}

                  {registrationsMap[
                    sub._id
                  ] && (
                    <>
                      <div>
                        <label className="field-label">
                          Winner
                        </label>

                        <select
                          value={
                            winnerSelections[
                              sub._id
                            ] || ""
                          }
                          onChange={(
                            e
                          ) =>
                            setWinnerSelections(
                              (
                                prev
                              ) => ({
                                ...prev,
                                [sub._id]:
                                  e
                                    .target
                                    .value,
                              })
                            )
                          }
                          className="input mt-1 w-full"
                        >
                          <option value="">
                            Select Winner
                          </option>

                          {registrationsMap[
                            sub._id
                          ]?.map(
                            (
                              r
                            ) => (
                              <option
                                key={
                                  r._id
                                }
                                value={
                                  r._id
                                }
                              >
                                {r.team?.name
                                  ? `Team ${r.team.name} (${r.isGuest ? r.guest?.name : r.participant?.name})`
                                  : r.isGuest
                                    ? `${r.guest?.name} (Guest)`
                                    : r.participant?.name}
                              </option>
                            )
                          )}
                        </select>
                      </div>

                      <div>
                        <label className="field-label">
                          Runner
                        </label>

                        <select
                          value={
                            runnerSelections[
                              sub._id
                            ] || ""
                          }
                          onChange={(
                            e
                          ) =>
                            setRunnerSelections(
                              (
                                prev
                              ) => ({
                                ...prev,
                                [sub._id]:
                                  e
                                    .target
                                    .value,
                              })
                            )
                          }
                          className="input mt-1 w-full"
                        >
                          <option value="">
                            Select Runner
                          </option>

                          {registrationsMap[
                            sub._id
                          ]?.map(
                            (
                              r
                            ) => (
                              <option
                                key={
                                  r._id
                                }
                                value={
                                  r._id
                                }
                              >
                                {r.team?.name
                                  ? `Team ${r.team.name} (${r.isGuest ? r.guest?.name : r.participant?.name})`
                                  : r.isGuest
                                    ? `${r.guest?.name} (Guest)`
                                    : r.participant?.name}
                              </option>
                            )
                          )}
                        </select>
                      </div>

                      <button
                        onClick={() =>
                          saveResults(
                            sub._id
                          )
                        }
                        className="btn btn-primary"
                      >
                        Save Results
                      </button>
                    </>
                  )}
                </div>
              )}
            </div>
          )
        )}
      </div>
    </div>
  ))}

  {!events.length && (
    <p className="text-sm text-muted">
      No events created yet.
    </p>
  )}
</div>

      {cloning && <CloneEventModal event={cloning} onClose={() => setCloning(null)} onDone={() => load()} />}
      {reporting && (
        <EventReportModal eventId={reporting._id} eventName={reporting.name} onClose={() => setReporting(null)} onSaved={() => load()} />
      )}
    </div>
  );
}

