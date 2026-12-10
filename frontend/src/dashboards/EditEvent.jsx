import { useParams, useNavigate } from "react-router-dom";
import { blockEnterSubmit } from "../utils/forms";
import { STUDENT_YEARS, eligibilityLabel } from "../utils/year";
import {
    useEffect,
    useState,
  } from "react";
  import toast from "react-hot-toast";
import { EVENT_AUDIENCES } from "../utils/participantTypes";
import TeamSettings from "../components/TeamSettings";
import { assetUrl } from "../utils/media";
  import { api } from "../services/api";

// datetime-local wants the local wall-clock time (toISOString would give UTC
// and shift every session by the time-zone offset on each save)
const pad = (n) => String(n).padStart(2, "0");
const toLocalInput = (d) => {
  if (!d) return "";
  const x = new Date(d);
  if (Number.isNaN(x.getTime())) return "";
  return `${x.getFullYear()}-${pad(x.getMonth() + 1)}-${pad(x.getDate())}T${pad(x.getHours())}:${pad(x.getMinutes())}`;
};
const toIso = (local) => (local ? new Date(local).toISOString() : "");
const utcDay = (d) => new Date(d).toISOString().slice(0, 10);
const MAX_DAYS = 30;
const nextDay = (ymd) => {
  if (!ymd) return undefined;
  const d = new Date(`${ymd}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
};

/** Problems that stop a save: { key: message }. */
const findProblems = (form, subevents) => {
  const out = {};
  const n = /^\d+$/.test(String(form.numberOfDays)) ? Number(form.numberOfDays) : NaN;
  if (!(n >= 1 && n <= MAX_DAYS)) out.numberOfDays = `Enter a number of days from 1 to ${MAX_DAYS}`;
  form.eventDays.forEach((d, i) => {
    if (!d) out[`day-${i}`] = `Choose day ${i + 1}`;
    else if (i > 0 && form.eventDays[i - 1] && d <= form.eventDays[i - 1]) out[`day-${i}`] = `Day ${i + 1} must come after day ${i}`;
  });
  const days = new Set(form.eventDays.filter(Boolean));
  subevents.forEach((s, i) => {
    if (["rejected", "cancelled"].includes(s.status)) return;
    if (!s.startAt || !s.endAt) out[`sub-${i}-endAt`] = "Choose the start and end time";
    else if (new Date(s.endAt) <= new Date(s.startAt)) out[`sub-${i}-endAt`] = "The end time must be after the start time";
    else if (days.size && (!days.has(s.startAt.slice(0, 10)) || !days.has(s.endAt.slice(0, 10)))) {
      out[`sub-${i}-endAt`] = "This sub-event is not on one of the event days";
    }
  });
  return out;
};

  export default function CreateMainEvent() {
    const [form, setForm] = useState({
      name: "",
      description: "",
      numberOfDays: "1",
      eventDays: [""],
      budgetEstimate: "",
      numberOfSubevents: "",
      miscNotesForHod: "",
      audience: "open",
    });
    const [showErrors, setShowErrors] = useState(false);
  
    const [poster, setPoster] = useState(null);
    const [loading, setLoading] = useState(false);
    const { id } = useParams();
    // approved events (edited directly by head coordinators/HOD) are saved, not resubmitted;
    // the admin corrects any event in place (the server decides, this only sets the wording)
    const [eventStatus, setEventStatus] = useState("");
    const inAdmin = window.location.pathname.startsWith("/dashboard/admin");
    const directEdit = inAdmin || ["approved", "cancel_requested"].includes(eventStatus);
const navigate = useNavigate();
    const [venues, setVenues] =
    useState([]);
  
  const [availabilityMap,
    setAvailabilityMap] =
    useState({});
    useEffect(() => {
      const loadVenues =
        async () => {
          try {
            const {
              data,
            } =
              await api.get(
                "/venues"
              );
    
            setVenues(
              data.venues ||
                []
            );
          } catch (err) {
            console.error(
              err
            );
          }
        };
    
      loadVenues();
    }, []);
    // reload when the route's event id changes
    useEffect(() => {
        loadEvent();
      }, [id]); // eslint-disable-line react-hooks/exhaustive-deps
      
      const loadEvent = async () => {
        try {
          const { data } = await api.get(
            `/events/${id}/edit`
          );
      
          setEventStatus(data.event.status || "");
          // older events have no day list: start from their date plus the
          // days their sessions are on, so nothing already planned is lost
          const liveSubs = (data.subevents || []).filter((x) => !["rejected", "cancelled"].includes(x.status));
          const eventDays = data.event.eventDays?.length
            ? data.event.eventDays.map(utcDay)
            : [
                ...new Set([
                  ...(data.event.date ? [utcDay(data.event.date)] : []),
                  ...liveSubs.flatMap((x) => [toLocalInput(x.startAt).slice(0, 10), toLocalInput(x.endAt).slice(0, 10)]).filter(Boolean),
                ]),
              ].sort();
          setForm({
            name: data.event.name || "",
            description: data.event.description || "",
            numberOfDays: String(eventDays.length || 1),
            eventDays: eventDays.length ? eventDays : [""],
            budgetEstimate:
              data.event.budgetEstimate || "",
            numberOfSubevents:
              data.event.numberOfSubevents || "",
            miscNotesForHod:
              data.event.miscNotesForHod || "",
            audience: data.event.audience || "open",
              posterUrl: data.event.posterUrl || "",
          });
      
          if (data.subevents?.length) {
            setSubevents(
              data.subevents.map((s) => ({
                // optional fields may be missing on older sub-events: keep inputs controlled
                description: "",
                eventManager: "",
                managerPhone: "",
                prizePool: "",
                maxParticipants: 0,
                entryFee: 0,
                totalSessions: 1,
                ...Object.fromEntries(Object.entries(s).filter(([, v]) => v !== null && v !== undefined)),
          
                startAt: toLocalInput(s.startAt),
                endAt: toLocalInput(s.endAt),
          
                certificateSettings:
                  s.certificateSettings || {
                    mode: "attendance_once",
                    minimumPercentage: 80,
                  },
              }))
            );
          }
        } catch (err) {
          console.error(err);
        }
      };
    const [subevents, setSubevents] =
    useState([
      {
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
        poster:null,
        totalSessions: 1,
  
  certificateSettings: {
    mode: "attendance_once",
    minimumPercentage: 80,
  },
      },
    ]);
    const problems = findProblems(form, subevents);
    const setNumberOfDays = (value) =>
      setForm((f) => {
        const n = /^\d+$/.test(String(value)) ? Number(value) : NaN;
        if (!(n >= 1 && n <= MAX_DAYS)) return { ...f, numberOfDays: value };
        return { ...f, numberOfDays: value, eventDays: Array.from({ length: n }, (_, i) => f.eventDays[i] || "") };
      });
    const onChange = (e) => {
      setForm((f) => ({
        ...f,
        [e.target.name]: e.target.value,
      }));
    };
    const updateSubevent =
      (
        index,
        field,
        value
      ) => {
        setSubevents((prev) =>
          prev.map((s, i) =>
            i === index
              ? {
                  ...s,
                  [field]:
                    value,
                }
              : s
          )
        );
      };
    
      const checkAvailability =
      async (
        index
      ) => {
        const s =
          subevents[
            index
          ];
    
        if (
          !s.venue ||
          !s.startAt ||
          !s.endAt
        )
          return;
    
        try {
          const {
            data,
          } =
            await api.get(
              `/venues/availability?venueId=${s.venue}&startAt=${encodeURIComponent(
                toIso(s.startAt)
              )}&endAt=${encodeURIComponent(
                toIso(s.endAt)
              )}`
            );
    
          setAvailabilityMap(
            (
              prev
            ) => ({
              ...prev,
              [index]:
                data,
            })
          );
        } catch (err) {
          setAvailabilityMap(
            (
              prev
            ) => ({
              ...prev,
              [index]:
                {
                  error:
                    err
                      ?.response
                      ?.data
                      ?.message ||
                    "Failed",
                },
            })
          );
        }
      };
    const onSubmit = async (e) => {
      e.preventDefault();
      const problems = findProblems(form, subevents);
      const keys = Object.keys(problems);
      if (keys.length) {
        // nothing is cleared: show what to fix
        setShowErrors(true);
        toast.error(problems[keys[0]]);
        document.getElementById(`f-${keys[0]}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
        return;
      }
      setLoading(true);
  
      try {
        const fd = new FormData();
  
        Object.entries(form).forEach(([k, v]) => {
          // the day list is sent as JSON; the sub-event count follows the sessions
          if (["eventDays", "numberOfSubevents", "posterUrl", "date"].includes(k)) return;
          if (k === "certificateSettings") {
            fd.append(
              "certificateSettings",
              JSON.stringify(v)
            );
          } else {
            fd.append(k, v);
          }
        });
        const cleanedSubevents =
        subevents.map((s, index) => ({
          ...s,
          startAt: toIso(s.startAt),
          endAt: toIso(s.endAt),
          poster: s.poster
            ? `subeventPoster-${index}`
            : null,
          team: s.type === "competitive" ? s.team : { enabled: false },
        }));
      
      fd.append(
        "subevents",
        JSON.stringify(cleanedSubevents)
      );
      fd.append("eventDays", JSON.stringify(form.eventDays));
      subevents.forEach((s, index) => {
        if (s.poster) {
          fd.append(
            `subeventPoster-${index}`,
            s.poster
          );
        }
      });
        // fd.append(
        //   "subevents",
        //   JSON.stringify(
        //     subevents
        //   )
        // );
  
        if (poster) {
          fd.append("poster", poster);
        }
        const { data: { event: editedEvent, notified = 0 } = {} } = await api.put(
            `/events/${id}`,
            fd,
            {
              headers: {
                "Content-Type": "multipart/form-data",
              },
            }
          );
  
          // head coordinators edit any event from their own workspace;
          // approved events stay approved after a direct edit
          const inHead = window.location.pathname.startsWith("/dashboard/head-coordinator");
          toast.success(
            inAdmin || editedEvent?.status === "approved"
              ? notified
                ? `Event updated — ${notified} registered participant(s) notified`
                : "Event updated"
              : "Event resubmitted for approval"
          );

          navigate(
            inAdmin
              ? "/dashboard/admin/manage-events"
              : inHead
                ? "/dashboard/head-coordinator/events"
                : "/dashboard/coordinator/my-events"
          );
  
        setForm({
          name: "",
          description: "",
          numberOfDays: "1",
          eventDays: [""],
          budgetEstimate: "",
          numberOfSubevents: "",
          miscNotesForHod: "",
          audience: "open",
        });
  
        setPoster(null);
      } catch (err) {
        toast.error(
          err?.response?.data?.message ||
            "Failed to save the event"
        );
      } finally {
        setLoading(false);
      }
    };
  
    return (
      <div className="space-y-4">
        <h3 className="page-title">
        {directEdit ? "Edit Event" : "Edit & Resubmit Event"}
        </h3>
        {directEdit && (
          <p className="text-sm text-muted">
            {inAdmin
              ? "Your changes apply immediately. The event keeps its current status."
              : "This event is approved. Your changes apply immediately and it stays approved."}
          </p>
        )}
  
        <form
          onSubmit={onSubmit}
          onKeyDown={blockEnterSubmit}
          className="grid gap-4 md:grid-cols-2"
        >
          {/* Event Name */}
          <div className="md:col-span-2">
            <label className="field-label">
              Event Name
            </label>
  
            <input
              name="name"
              value={form.name}
              onChange={onChange}
              className="input mt-1 w-full"
              required
            />
          </div>
  
          {/* Description */}
          <div className="md:col-span-2">
            <label className="field-label">
              Description
            </label>
  
            <textarea
              name="description"
              value={form.description}
              onChange={onChange}
              rows={3}
              className="input mt-1 w-full"
              required
            />
          </div>
  

          {/* Who can register */}
  

          <div className="md:col-span-2">
  

            <p className="field-label">Who can register</p>
  

            <div className="mt-1 grid gap-2 sm:grid-cols-3">
  

              {EVENT_AUDIENCES.map((a) => (
  

                <label
  

                  key={a.value}
  

                  className={`cursor-pointer border p-3 text-sm transition-colors ${
  

                    form.audience === a.value ? "border-accent bg-accent-soft" : "border-line bg-surface-2 hover:border-line-strong"
  

                  }`}
  

                >
  

                  <input
  

                    type="radio"
  

                    name="audience"
  

                    value={a.value}
  

                    checked={form.audience === a.value}
  

                    onChange={onChange}
  

                    className="mr-2"
  

                  />
  

                  <span className="font-semibold text-fg">{a.label}</span>
  

                  <span className="mt-1 block text-xs text-muted">{a.help}</span>
  

                </label>
  

              ))}
  

            </div>
  

          </div>

  

          {/* Days */}
          <div className="border border-line p-4 md:col-span-2">
            <div className="grid gap-4 md:grid-cols-[220px_1fr]">
              <div>
                <label htmlFor="f-numberOfDays" className="field-label">
                  Number of days
                </label>
                <input
                  id="f-numberOfDays"
                  type="number"
                  min={1}
                  max={MAX_DAYS}
                  value={form.numberOfDays}
                  onChange={(e) => setNumberOfDays(e.target.value)}
                  className="input mt-1 w-full"
                />
                {showErrors && problems.numberOfDays && <p className="field-error">{problems.numberOfDays}</p>}
              </div>
              <div>
                <p className="field-label">Exact days</p>
                <div className="mt-1 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {form.eventDays.map((d, i) => (
                    <div key={i}>
                      <label htmlFor={`f-day-${i}`} className="font-mono text-[11px] uppercase tracking-[0.14em] text-muted">
                        Day {i + 1}
                      </label>
                      <input
                        id={`f-day-${i}`}
                        type="date"
                        value={d}
                        min={i > 0 ? nextDay(form.eventDays[i - 1]) : undefined}
                        onChange={(e) => setForm((f) => ({ ...f, eventDays: f.eventDays.map((x, j) => (j === i ? e.target.value : x)) }))}
                        className="input mt-1 w-full"
                      />
                      {(showErrors || (d && i > 0)) && problems[`day-${i}`] && <p className="field-error">{problems[`day-${i}`]}</p>}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
  
          {/* Budget */}
          <div>
            <label className="field-label">
              Budget Estimate
            </label>
  
            <input
              type="number"
              name="budgetEstimate"
              value={form.budgetEstimate}
              onChange={onChange}
              className="input mt-1 w-full"
            />
          </div>
  
          {/* Subevents */}
          <div>
            <label className="field-label">
              No. of Subevents
            </label>
  
            <input
              type="number"
              value={subevents.filter((x) => !["rejected", "cancelled"].includes(x.status)).length}
              readOnly
              className="input mt-1 w-full opacity-70"
            />
            <p className="field-hint">Add more sub-events from My Events after saving.</p>
          </div>
  
  
  
          {/* Poster Upload */}
          <div>
            <label className="field-label">
              Poster
            </label>
            {form.posterUrl && (
  <div className="mb-2">
    <img
      src={assetUrl(form.posterUrl)}
      alt="Poster"
      className="h-32 rounded"
    />
  </div>
)}

            <input
              type="file"
              accept="image/*"
              onChange={(e) =>
                setPoster(
                  e.target.files?.[0] || null
                )
              }
              className="mt-1 w-full rounded-md border border-line-strong bg-surface px-3 py-2 text-sm text-fg"
            />
          </div>
  
          {/* Notes for HOD */}
          <div className="md:col-span-2">
            <label className="field-label">
              Notes for HOD
            </label>
  
            <textarea
              name="miscNotesForHod"
              value={form.miscNotesForHod}
              onChange={onChange}
              rows={2}
              className="input mt-1 w-full"
            />
          </div>
  {/* INITIAL SUBEVENTS */}
  
  <div className="md:col-span-2 mt-6">
    <div className="flex items-center justify-between">
      <h4 className="text-lg font-semibold">
        Initial Subevents
      </h4>
  
      <span className="text-xs text-muted">To add a sub-event, use “Add sub-event” on My Events.</span>
    </div>
  
    <div className="mt-4 space-y-4">
      {subevents.map(
        (s, index) => (
          <div
            key={index}
            className="rounded-xl border border-line-strong p-4"
          >
            <div className="flex justify-between">
              <h5 className="font-semibold">
                Subevent{" "}
                {index + 1}
              </h5>
  
            </div>
  {/* 
            <input
              placeholder="Subevent Name"
              value={s.name}
              onChange={(e) =>
                updateSubevent(
                  index,
                  "name",
                  e.target.value
                )
              }
              className="input mt-3 w-full"
            /> */}
  <div className="md:col-span-2">
    <label className="field-label">
      Subevent Name
    </label>
  
    <input
      value={s.name}
      onChange={(e) =>
        updateSubevent(
          index,
          "name",
          e.target.value
        )
      }
      className="input mt-1 w-full"
    />
  </div>
  <div>
    <label className="field-label">
      Type
    </label>
  
    <select
      value={s.type}
      onChange={(e) =>
        updateSubevent(
          index,
          "type",
          e.target.value
        )
      }
      className="input mt-1 w-full"
    >
      <option value="workshop">
        Workshop
      </option>
  
      <option value="competitive">
        Competitive
      </option>
    </select>
  </div>
            {/* <textarea
              placeholder="Description"
              value={
                s.description
              }
              onChange={(e) =>
                updateSubevent(
                  index,
                  "description",
                  e.target.value
                )
              }
              className="input mt-3 w-full"
            /> */}
            <div className="md:col-span-2">
    <label className="field-label">
      Description
    </label>
  
    <textarea
      rows={3}
      value={s.description}
      onChange={(e) =>
        updateSubevent(
          index,
          "description",
          e.target.value
        )
      }
      className="input mt-1 w-full"
    />
  </div>
  <div>
    <label className="field-label">
      Venue
    </label>
  
    <select
      value={s.venue}
      onChange={(e) =>
        updateSubevent(
          index,
          "venue",
          e.target.value
        )
      }
      className="input mt-1 w-full"
    >
      <option value="">
        Select Venue
      </option>
  
      {venues.map(
        (v) => (
          <option
            key={v._id}
            value={v._id}
          >
            {v.name}
          </option>
        )
      )}
    </select>
  </div>
            {/* <input
            
              type="datetime-local"
              value={
                s.startAt
              }
              onChange={(e) =>
                updateSubevent(
                  index,
                  "startAt",
                  e.target.value
                )
              }
              className="input mt-3 w-full"
            /> */}
            <div>
    <label className="field-label">
      Start Time
    </label>
  
    <input
      type="datetime-local"
      value={s.startAt}
      onChange={(e) =>
        updateSubevent(
          index,
          "startAt",
          e.target.value
        )
      }
      className="input mt-1 w-full"
    />
  </div>
  
            {/* <input
              type="datetime-local"
              value={s.endAt}
              onChange={(e) =>
                updateSubevent(
                  index,
                  "endAt",
                  e.target.value
                )
              }
              className="input mt-3 w-full"
            /> */}
            <div>
    <label className="field-label">
      End Time
    </label>
  
    <input
      id={`f-sub-${index}-endAt`}
      type="datetime-local"
      value={s.endAt}
      min={s.startAt || undefined}
      onChange={(e) =>
        updateSubevent(
          index,
          "endAt",
          e.target.value
        )
      }
      className="input mt-1 w-full"
    />
    {problems[`sub-${index}-endAt`] && (showErrors || (s.startAt && s.endAt)) && (
      <p className="field-error">{problems[`sub-${index}-endAt`]}</p>
    )}
  </div>
  {/* <div className="md:col-span-2">
    <button
      type="button"
      onClick={() =>
        checkAvailability(
          index
        )
      }
      className="btn btn-ghost"
    >
      Check Venue
      Availability
    </button>
  
    <div className="md:col-span-2">
    <button
      type="button"
      onClick={() =>
        checkAvailability(
          index
        )
      }
      className="btn btn-ghost"
    >
      Check Venue
      Availability
    </button>
  
    {availabilityMap[
      index
    ]?.conflicts
      ?.length ? (
      <p className="mt-2 text-sm text-danger">
        Conflict! This
        slot is already
        booked. Try
        another
        venue/time.
      </p>
    ) : availabilityMap[
        index
      ] &&
      !availabilityMap[
        index
      ]?.error ? (
      <p className="mt-2 text-sm text-success">
        No conflicts
        for selected
        venue.
      </p>
    ) : null}
  
    {availabilityMap[
      index
    ]
      ?.suggestedAlternateVenues
      ?.length ? (
      <p className="mt-1 text-xs text-muted">
        Suggested
        alternate
        venues:
        {" "}
        {availabilityMap[
          index
        ]
          .suggestedAlternateVenues
          .map(
            (
              v
            ) =>
              v.name
          )
          .join(
            ", "
          )}
      </p>
    ) : null}
  
    {availabilityMap[
      index
    ]?.error ? (
      <p className="mt-2 text-sm text-danger">
        {
          availabilityMap[
            index
          ].error
        }
      </p>
    ) : null}
  </div>
  
    {availabilityMap[
      index
    ]?.available ===
      true && (
      <div className="mt-3 text-success">
        Venue Available
      </div>
    )}
      
  </div> */}
  <div className="md:col-span-2">
    <button
      type="button"
      onClick={() =>
        checkAvailability(
          index
        )
      }
      className="btn btn-ghost"
    >
      Check Venue Availability
    </button>
  
    {availabilityMap[
      index
    ]?.conflicts?.length ? (
      <p className="mt-2 text-sm text-danger">
        Conflict! This slot is already booked.
        Try another venue or time.
      </p>
    ) : availabilityMap[
        index
      ] &&
      !availabilityMap[
        index
      ]?.error ? (
      <p className="mt-2 text-sm text-success">
        No conflicts for selected venue.
      </p>
    ) : null}
  
    {availabilityMap[
      index
    ]
      ?.suggestedAlternateVenues
      ?.length ? (
      <p className="mt-1 text-xs text-muted">
        Suggested alternate venues:
        {" "}
        {availabilityMap[
          index
        ]
          .suggestedAlternateVenues
          .map(
            (
              v
            ) => v.name
          )
          .join(", ")}
      </p>
    ) : null}
  
    {availabilityMap[
      index
    ]?.error ? (
      <p className="mt-2 text-sm text-danger">
        {
          availabilityMap[
            index
          ].error
        }
      </p>
    ) : null}
  </div>
  <div>
   
    <div>
   
  
    <div>
    <label className="field-label">
      Eligible Years
    </label>
  
    {STUDENT_YEARS.map((year) => (
    <label key={year} className="flex gap-2">
      <input
        type="checkbox"
        checked={s.eligibility?.includes(year)}
        onChange={(e) => {
          if (e.target.checked) {
            updateSubevent(
              index,
              "eligibility",
              [...(s.eligibility || []), year]
            );
          } else {
            updateSubevent(
              index,
              "eligibility",
              s.eligibility.filter(
                (y) => y !== year
              )
            );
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
    <label className="field-label">
      Max Participants
    </label>
  
    <input
      type="number"
      value={
        s.maxParticipants
      }
      onChange={(e) =>
        updateSubevent(
          index,
          "maxParticipants",
          e.target.value
        )
      }
      className="input mt-1 w-full"
    />
  </div>
  <div>
    <label className="field-label">
      Entry Fee (₹)
    </label>
  
    <input
      type="number"
      value={s.entryFee}
      onChange={(e) =>
        updateSubevent(
          index,
          "entryFee",
          e.target.value
        )
      }
      className="input mt-1 w-full"
    />
  </div>
  <div>
    <label className="field-label">
      Total Sessions / Days
    </label>
  
    <input
      type="number"
      min="1"
      value={s.totalSessions}
      onChange={(e) =>
        updateSubevent(
          index,
          "totalSessions",
          Number(e.target.value)
        )
      }
      className="input mt-1 w-full"
    />
  </div>
  
  <div>
    <label className="field-label">
      Certificate Eligibility
    </label>
  
    <select
      value={s.certificateSettings.mode}
      onChange={(e) =>
        updateSubevent(
          index,
          "certificateSettings",
          {
            ...s.certificateSettings,
            mode: e.target.value,
          }
        )
      }
      className="input mt-1 w-full"
    >
      <option value="attendance_once">
        Attend at least one session
      </option>
  
      <option value="attendance_percentage">
        Minimum attendance percentage
      </option>
    </select>
  </div>
  
  {s.certificateSettings.mode ===
    "attendance_percentage" && (
    <div>
      <label className="field-label">
        Required Attendance %
      </label>
  
      <input
        type="number"
        min="1"
        max="100"
        value={
          s.certificateSettings
            .minimumPercentage
        }
        onChange={(e) =>
          updateSubevent(
            index,
            "certificateSettings",
            {
              ...s.certificateSettings,
              minimumPercentage:
                Number(e.target.value),
            }
          )
        }
        className="input mt-1 w-full"
      />
    </div>
  )}
            {/* <input
              placeholder="Event Manager"
              value={
                s.eventManager
              }
              onChange={(e) =>
                updateSubevent(
                  index,
                  "eventManager",
                  e.target.value
                )
              }
              className="input mt-3 w-full"
            /> */}
  <div>
    <label className="field-label">
      Event Manager
    </label>
  
    <input
      value={
        s.eventManager
      }
      onChange={(e) =>
        updateSubevent(
          index,
          "eventManager",
          e.target.value
        )
      }
      className="input mt-1 w-full"
    />
  </div>
            {/* <input
              placeholder="Manager Phone"
              value={
                s.managerPhone
              }
              onChange={(e) =>
                updateSubevent(
                  index,
                  "managerPhone",
                  e.target.value
                )
              }
              className="input mt-3 w-full"
            /> */}
            <div>
    <label className="field-label">
      Manager Phone
    </label>
  
    <input
      value={
        s.managerPhone
      }
      onChange={(e) =>
        updateSubevent(
          index,
          "managerPhone",
          e.target.value
        )
      }
      className="input mt-1 w-full"
    />
  </div>
  {s.type === "competitive" && (
    <TeamSettings idPrefix={`edit-team-${index}`} value={s.team} onChange={(t) => updateSubevent(index, "team", t)} />
  )}
  <div className="md:col-span-2">
    <label className="field-label">
      Prize Pool
    </label>
  
    <input
      value={s.prizePool}
      onChange={(e) =>
        updateSubevent(
          index,
          "prizePool",
          e.target.value
        )
      }
      className="input mt-1 w-full"
    />
  </div>
  <div className="md:col-span-2">
  <label className="field-label">
    Poster
  </label>

  {s.posterUrl && (
    <div className="mb-2">
      <img
        src={assetUrl(s.posterUrl)}
        alt="Subevent Poster"
        className="h-24 rounded"
      />
    </div>
  )}

  <input
    type="file"
    accept="image/*"
    onChange={(e) =>
      updateSubevent(
        index,
        "poster",
        e.target.files[0]
      )
    }
    className="mt-1 w-full rounded-md border border-line-strong bg-surface px-3 py-2 text-fg"
  />
</div>
          </div>
        )
      )}
    </div>
  </div>
          {/* Submit */}
          <button
            type="submit"
            disabled={loading}
            className="btn btn-primary md:col-span-2"
          >
            {loading
              ? "Saving..."
              : directEdit
                ? "Save changes"
                : "Resubmit Event"}
          </button>
        </form>
      </div>
    );
  }
  