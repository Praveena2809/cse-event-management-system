import { useParams, useNavigate } from "react-router-dom";
import {
    useEffect,
    useState,
  } from "react";
  import toast from "react-hot-toast";
import { EVENT_AUDIENCES } from "../utils/participantTypes";
  import { api } from "../services/api";
  
  export default function CreateMainEvent() {
    const [form, setForm] = useState({
      name: "",
      description: "",
      date: "",
      budgetEstimate: "",
      numberOfSubevents: "",
      miscNotesForHod: "",
      audience: "open",
    
     
    });
  
    const [poster, setPoster] = useState(null);
    const [loading, setLoading] = useState(false);
    const { id } = useParams();
    // approved events (edited directly by head coordinators/HOD) are saved, not resubmitted
    const [eventStatus, setEventStatus] = useState("");
    const directEdit = ["approved", "cancel_requested"].includes(eventStatus);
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
          setForm({
            name: data.event.name || "",
            description: data.event.description || "",
            date: data.event.date
              ? data.event.date.split("T")[0]
              : "",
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
          
                startAt: s.startAt
                  ? new Date(s.startAt)
                      .toISOString()
                      .slice(0, 16)
                  : "",
          
                endAt: s.endAt
                  ? new Date(s.endAt)
                      .toISOString()
                      .slice(0, 16)
                  : "",
          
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
        eligibility: ["1", "2", "3", "4"],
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
    const onChange = (e) => {
      setForm((f) => ({
        ...f,
        [e.target.name]: e.target.value,
      }));
    };
    const addSubevent = () => {
      setSubevents((prev) => [
        ...prev,
        {
          type: "workshop",
          name: "",
          description: "",
          venue: "",
          startAt: "",
          endAt: "",
          eligibility: ["1", "2", "3", "4"],
          maxParticipants: "",
          entryFee: "",
          eventManager: "",
          managerPhone: "",
          prizePool: "",
          poster: null,
          totalSessions: 1,
  
  certificateSettings: {
    mode: "attendance_once",
    minimumPercentage: 80,
  },
        },
      ]);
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
    
    const removeSubevent =
      (index) => {
        setSubevents((prev) =>
          prev.filter(
            (_, i) =>
              i !== index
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
                s.startAt
              )}&endAt=${encodeURIComponent(
                s.endAt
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
      setLoading(true);
  
      try {
        const fd = new FormData();
  
        Object.entries(form).forEach(([k, v]) => {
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
          poster: s.poster
            ? `subeventPoster-${index}`
            : null,
        }));
      
      fd.append(
        "subevents",
        JSON.stringify(cleanedSubevents)
      );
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
            editedEvent?.status === "approved"
              ? notified
                ? `Event updated — ${notified} registered participant(s) notified`
                : "Event updated"
              : "Event resubmitted for approval"
          );

          navigate(
            inHead ? "/dashboard/head-coordinator/events" : "/dashboard/coordinator/my-events"
          );
  
        setForm({
          name: "",
          description: "",
          date: "",
          budgetEstimate: "",
          numberOfSubevents: "",
          miscNotesForHod: "",
          audience: "open",
        });
  
        setPoster(null);
      } catch (err) {
        toast.error(
          err?.response?.data?.message ||
            "Failed to create event"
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
            This event is approved. Your changes apply immediately and it stays approved.
          </p>
        )}
  
        <form
          onSubmit={onSubmit}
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

  

          {/* Date */}
          <div>
            <label className="field-label">
              Date
            </label>
  
            <input
              type="date"
              name="date"
              value={form.date}
              onChange={onChange}
              className="input mt-1 w-full"
              required
            />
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
              name="numberOfSubevents"
              value={form.numberOfSubevents}
              onChange={onChange}
              className="input mt-1 w-full"
            />
          </div>
  
  
  
          {/* Poster Upload */}
          <div>
            <label className="field-label">
              Poster
            </label>
            {form.posterUrl && (
  <div className="mb-2">
    <img
      src={`http://localhost:8000${form.posterUrl}`}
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
  
      <button
        type="button"
        onClick={addSubevent}
        className="btn btn-success"
      >
        + Add Subevent
      </button>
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
  
              {subevents.length >
                1 && (
                <button
                  type="button"
                  onClick={() =>
                    removeSubevent(
                      index
                    )
                  }
                  className="text-danger"
                >
                  Remove
                </button>
              )}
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
      type="datetime-local"
      value={s.endAt}
      onChange={(e) =>
        updateSubevent(
          index,
          "endAt",
          e.target.value
        )
      }
      className="input mt-1 w-full"
    />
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
  
    {["1", "2", "3", "4"].map((year) => (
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
      Year {year}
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
        src={`http://localhost:8000${s.posterUrl}`}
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
  