// import { useState } from "react";
// import toast from "react-hot-toast";
// import { api } from "../services/api";

// export default function CreateMainEvent() {
//   const [form, setForm] = useState({
//     name: "",
//     description: "",
//     date: "",
//     budgetEstimate: "",
//     numberOfSubevents: "",
//     miscNotesForHod: "",
//   });
//   const [poster, setPoster] = useState(null);
//   const [loading, setLoading] = useState(false);

//   const onChange = (e) => setForm((f) => ({ ...f, [e.target.name]: e.target.value }));

//   const onSubmit = async (e) => {
//     e.preventDefault();
//     setLoading(true);
//     try {
//       const fd = new FormData();
//       Object.entries(form).forEach(([k, v]) => fd.append(k, v));
//       if (poster) fd.append("poster", poster);
//       await api.post("/events", fd, { headers: { "Content-Type": "multipart/form-data" } });
//       toast.success("Event created (sent for HOD approval)");
//       setForm({ name: "", description: "", date: "", budgetEstimate: "", numberOfSubevents: "", miscNotesForHod: "" });
//       setPoster(null);
//     } catch (err) {
//       toast.error(err?.response?.data?.message || "Failed");
//     } finally {
//       setLoading(false);
//     }
//   };

//   return (
//     <div className="space-y-4">
//       <h3 className="text-xl text-fg">Create Main Event</h3>
//       <form onSubmit={onSubmit} className="grid gap-4 md:grid-cols-2">
//         <div className="md:col-span-2">
//           <label className="field-label">Event Name</label>
//           <input
//             name="name"
//             value={form.name}
//             onChange={onChange}
//             className="input mt-1 w-full"
//             required
//           />
//         </div>
//         <div className="md:col-span-2">
//           <label className="field-label">Description</label>
//           <textarea
//             name="description"
//             value={form.description}
//             onChange={onChange}
//             rows={3}
//             className="input mt-1 w-full"
//             required
//           />
//         </div>
//         <div>
//           <label className="field-label">Date</label>
//           <input
//             type="date"
//             name="date"
//             value={form.date}
//             onChange={onChange}
//             className="input mt-1 w-full"
//             required
//           />
//         </div>
//         <div>
//           <label className="field-label">Budget Estimate</label>
//           <input
//             name="budgetEstimate"
//             value={form.budgetEstimate}
//             onChange={onChange}
//             className="input mt-1 w-full"
//           />
//         </div>
//         <div>
//           <label className="field-label">No. of subevents</label>
//           <input
//             name="numberOfSubevents"
//             value={form.numberOfSubevents}
//             onChange={onChange}
//             className="input mt-1 w-full"
//           />
//         </div>
//         <div>
//           <label className="field-label">Poster</label>
//           <input
//             type="file"
//             accept="image/*"
//             onChange={(e) => setPoster(e.target.files?.[0] || null)}
//             className="mt-1 w-full rounded-md border border-line bg-surface px-3 py-2 text-sm"
//           />
//         </div>
//         <div className="md:col-span-2">
//           <label className="field-label">Notes for HOD</label>
//           <textarea
//             name="miscNotesForHod"
//             value={form.miscNotesForHod}
//             onChange={onChange}
//             rows={2}
//             className="input mt-1 w-full"
//           />
//         </div>

//         <button
//           disabled={loading}
//           className="btn btn-primary md:col-span-2"
//         >
//           {loading ? "Creating..." : "Create Event"}
//         </button>
//       </form>
//     </div>
//   );
// }
import { useEffect, useMemo, useState } from "react";
import { blockEnterSubmit } from "../utils/forms";
import { STUDENT_YEARS, eligibilityLabel } from "../utils/year";
import toast from "react-hot-toast";
import { api } from "../services/api";
import { EVENT_AUDIENCES } from "../utils/participantTypes";
import { useAuth } from "../context/AuthContext";
import AdvisorPicker from "../components/AdvisorPicker";
import TeamSettings from "../components/TeamSettings";

const MAX_DAYS = 30;
const MAX_SUBEVENTS = 20;

let cardSeq = 0;
const blankSubevent = () => ({
  _key: `card-${(cardSeq += 1)}`, // stable React key (never sent)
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
  poster: null,
  totalSessions: 1,
  certificateSettings: { mode: "attendance_once", minimumPercentage: 80 },
});

const blankForm = () => ({
  name: "",
  description: "",
  budgetEstimate: "",
  numberOfDays: "1",
  eventDays: [""],
  numberOfSubevents: "1",
  miscNotesForHod: "",
  audience: "open",
  facultyAdvisor: "",
});

const wholeNumber = (v) => (/^\d+$/.test(String(v).trim()) ? Number(v) : NaN);
const nextDay = (ymd) => {
  if (!ymd) return undefined;
  const d = new Date(`${ymd}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
};
const fmtDay = (ymd) =>
  new Date(`${ymd}T00:00:00`).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", year: "numeric" });
// datetime-local values are the coordinator's local time; send them with their zone
const toIso = (local) => (local ? new Date(local).toISOString() : "");

/**
 * Every problem with the proposal: { key: message }. `key` names the field
 * the message is shown under. `live` problems (wrong order, wrong day) show
 * while typing; the rest ("required") only after a submit attempt.
 */
const findProblems = (form, subevents) => {
  const live = {};
  const required = {};

  if (!form.name.trim()) required.name = "Enter the event name";
  if (!form.description.trim()) required.description = "Enter a description";

  const nDays = wholeNumber(form.numberOfDays);
  if (!(nDays >= 1 && nDays <= MAX_DAYS)) live.numberOfDays = `Enter a number of days from 1 to ${MAX_DAYS}`;
  form.eventDays.forEach((d, i) => {
    if (!d) required[`day-${i}`] = `Choose day ${i + 1}`;
    else if (i > 0 && form.eventDays[i - 1] && d <= form.eventDays[i - 1]) {
      live[`day-${i}`] = `Day ${i + 1} must come after day ${i}`;
    }
  });
  const days = new Set(form.eventDays.filter(Boolean));

  const nSubs = wholeNumber(form.numberOfSubevents);
  if (!(nSubs >= 1 && nSubs <= MAX_SUBEVENTS)) {
    live.numberOfSubevents = `Enter a number of sub-events from 1 to ${MAX_SUBEVENTS}`;
  } else if (nSubs !== subevents.length) {
    live.numberOfSubevents =
      nSubs > subevents.length
        ? `You said ${nSubs} sub-events — add ${nSubs - subevents.length} more below`
        : `You said ${nSubs} sub-events but filled in ${subevents.length} — remove ${subevents.length - nSubs} below or change the number`;
  }

  subevents.forEach((s, i) => {
    const k = (f) => `sub-${i}-${f}`;
    if (!s.name.trim()) required[k("name")] = "Enter a name";
    if (!s.description.trim()) required[k("description")] = "Enter a description";
    if (!s.startAt) required[k("startAt")] = "Choose the start time";
    if (!s.endAt) required[k("endAt")] = "Choose the end time";
    if (s.startAt && days.size && !days.has(s.startAt.slice(0, 10))) {
      live[k("startAt")] = "This is not one of the event days above";
    }
    if (s.startAt && s.endAt) {
      if (new Date(s.endAt) <= new Date(s.startAt)) live[k("endAt")] = "The end time must be after the start time";
      else if (days.size && !days.has(s.endAt.slice(0, 10))) live[k("endAt")] = "This is not one of the event days above";
    }
    if (s.type === "competitive" && s.team?.enabled && Number(s.team.minSize) > Number(s.team.maxSize)) {
      live[k("team")] = "Min members cannot be more than max members";
    }
  });
  return { live, all: { ...required, ...live } };
};

function FieldError({ k, problems }) {
  return problems[k] ? (
    <p className="field-error" role="alert">
      {problems[k]}
    </p>
  ) : null;
}

export default function CreateMainEvent() {
  const { user } = useAuth();
  const [form, setForm] = useState(blankForm);
  const [subevents, setSubevents] = useState(() => [blankSubevent()]);
  const [poster, setPoster] = useState(null);
  const [fileKey, setFileKey] = useState(0); // remounts file inputs so a reset really clears them
  const [loading, setLoading] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const [venues, setVenues] = useState([]);
  const [availabilityMap, setAvailabilityMap] = useState({});

  useEffect(() => {
    let alive = true;
    api.get("/venues").then(
      ({ data }) => alive && setVenues(data.venues || []),
      (err) => console.error(err)
    );
    return () => {
      alive = false;
    };
  }, []);

  const posterPreview = useMemo(() => (poster ? URL.createObjectURL(poster) : ""), [poster]);
  useEffect(() => () => posterPreview && URL.revokeObjectURL(posterPreview), [posterPreview]);

  const { live, all } = useMemo(() => findProblems(form, subevents), [form, subevents]);
  const problems = showAll ? all : live;

  const onChange = (e) => setForm((f) => ({ ...f, [e.target.name]: e.target.value }));

  // the number of days drives the list of day pickers (picked days are kept)
  const setNumberOfDays = (value) => {
    const n = wholeNumber(value);
    setForm((f) => {
      if (!(n >= 1 && n <= MAX_DAYS)) return { ...f, numberOfDays: value };
      const eventDays = Array.from({ length: n }, (_, i) => f.eventDays[i] || "");
      return { ...f, numberOfDays: value, eventDays };
    });
  };
  const setDay = (i, value) =>
    setForm((f) => ({ ...f, eventDays: f.eventDays.map((d, j) => (j === i ? value : d)) }));

  // the number of sub-events adds empty cards; filled ones are never dropped
  const setNumberOfSubevents = (value) => {
    setForm((f) => ({ ...f, numberOfSubevents: value }));
    const n = wholeNumber(value);
    if (n >= 1 && n <= MAX_SUBEVENTS) {
      setSubevents((prev) => (n > prev.length ? [...prev, ...Array.from({ length: n - prev.length }, blankSubevent)] : prev));
    }
  };
  const addSubevent = () => {
    if (subevents.length >= MAX_SUBEVENTS) return;
    setSubevents((prev) => [...prev, blankSubevent()]);
    setForm((f) => ({ ...f, numberOfSubevents: String(subevents.length + 1) }));
  };
  const removeSubevent = (index) => {
    setSubevents((prev) => prev.filter((_, i) => i !== index));
    setForm((f) => ({ ...f, numberOfSubevents: String(Math.max(1, subevents.length - 1)) }));
    setAvailabilityMap({});
  };
  const updateSubevent = (index, field, value) =>
    setSubevents((prev) => prev.map((s, i) => (i === index ? { ...s, [field]: value } : s)));

  const checkAvailability = async (index) => {
    const s = subevents[index];
    if (!s.venue || !s.startAt || !s.endAt) {
      setAvailabilityMap((prev) => ({ ...prev, [index]: { error: "Choose a venue, start time and end time first" } }));
      return;
    }
    try {
      const { data } = await api.get("/venues/availability", {
        params: { venueId: s.venue, startAt: toIso(s.startAt), endAt: toIso(s.endAt) },
      });
      setAvailabilityMap((prev) => ({ ...prev, [index]: data }));
    } catch (err) {
      setAvailabilityMap((prev) => ({ ...prev, [index]: { error: err?.response?.data?.message || "Failed" } }));
    }
  };

  const onSubmit = async (e) => {
    e.preventDefault();
    const keys = Object.keys(all);
    if (keys.length) {
      // keep everything that was entered; point at the first problem
      setShowAll(true);
      toast.error(all[keys[0]]);
      const el = document.getElementById(`f-${keys[0]}`);
      if (el) {
        el.scrollIntoView({ behavior: "smooth", block: "center" });
        el.focus({ preventScroll: true });
      }
      return;
    }

    setLoading(true);
    try {
      const fd = new FormData();
      fd.append("name", form.name.trim());
      fd.append("description", form.description.trim());
      fd.append("budgetEstimate", form.budgetEstimate);
      fd.append("numberOfDays", form.numberOfDays);
      fd.append("eventDays", JSON.stringify(form.eventDays));
      fd.append("date", form.eventDays[0]);
      fd.append("numberOfSubevents", form.numberOfSubevents);
      fd.append("miscNotesForHod", form.miscNotesForHod);
      fd.append("audience", form.audience);
      fd.append("facultyAdvisor", user?.role === "faculty" ? "" : form.facultyAdvisor);
      fd.append(
        "subevents",
        JSON.stringify(
          subevents.map((card, index) => {
            const s = { ...card };
            delete s._key;
            return {
              ...s,
              startAt: toIso(s.startAt),
              endAt: toIso(s.endAt),
              poster: s.poster ? `subeventPoster-${index}` : null,
              team: s.type === "competitive" ? s.team : undefined,
            };
          })
        )
      );
      subevents.forEach((s, index) => {
        if (s.poster) fd.append(`subeventPoster-${index}`, s.poster);
      });
      if (poster) fd.append("poster", poster);

      await api.post("/events", fd, { headers: { "Content-Type": "multipart/form-data" } });
      toast.success(form.facultyAdvisor && user?.role !== "faculty" ? "Proposal sent to your faculty advisor" : "Event created (sent for HOD approval)");

      setForm(blankForm());
      setSubevents([blankSubevent()]);
      setPoster(null);
      setFileKey((k) => k + 1);
      setAvailabilityMap({});
      setShowAll(false);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err) {
      // the form keeps everything; the server's reason is shown
      toast.error(err?.response?.data?.message || "Failed to create event");
    } finally {
      setLoading(false);
    }
  };

  const firstDay = form.eventDays.filter(Boolean).sort()[0];
  const lastDay = form.eventDays.filter(Boolean).sort().slice(-1)[0];

  return (
    <div className="space-y-4">
      <h3 className="page-title">Create Main Event</h3>

      <form onSubmit={onSubmit} onKeyDown={blockEnterSubmit} noValidate className="grid gap-4 md:grid-cols-2">
        <div className="md:col-span-2">
          <label htmlFor="f-name" className="field-label">
            Event Name
          </label>
          <input id="f-name" name="name" value={form.name} onChange={onChange} className="input mt-1 w-full" maxLength={150} />
          <FieldError k="name" problems={problems} />
        </div>

        <div className="md:col-span-2">
          <label htmlFor="f-description" className="field-label">
            Description
          </label>
          <textarea id="f-description" name="description" value={form.description} onChange={onChange} rows={3} className="input mt-1 w-full" />
          <FieldError k="description" problems={problems} />
        </div>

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
                <input type="radio" name="audience" value={a.value} checked={form.audience === a.value} onChange={onChange} className="mr-2" />
                <span className="font-semibold text-fg">{a.label}</span>
                <span className="mt-1 block text-xs text-muted">{a.help}</span>
              </label>
            ))}
          </div>
        </div>

        {user?.role !== "faculty" && (
          <AdvisorPicker value={form.facultyAdvisor} onChange={(v) => setForm((f) => ({ ...f, facultyAdvisor: v }))} />
        )}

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
              <p className="field-hint">How many days the event runs. The days do not have to be one after another.</p>
              <FieldError k="numberOfDays" problems={problems} />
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
                      onChange={(e) => setDay(i, e.target.value)}
                      className="input mt-1 w-full"
                    />
                    {d && <p className="field-hint">{fmtDay(d)}</p>}
                    <FieldError k={`day-${i}`} problems={problems} />
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        <div>
          <label htmlFor="f-budgetEstimate" className="field-label">
            Budget Estimate
          </label>
          <input id="f-budgetEstimate" type="number" min={0} name="budgetEstimate" value={form.budgetEstimate} onChange={onChange} className="input mt-1 w-full" />
        </div>

        <div>
          <label htmlFor="f-numberOfSubevents" className="field-label">
            No. of Subevents
          </label>
          <input
            id="f-numberOfSubevents"
            type="number"
            min={1}
            max={MAX_SUBEVENTS}
            value={form.numberOfSubevents}
            onChange={(e) => setNumberOfSubevents(e.target.value)}
            className="input mt-1 w-full"
          />
          <FieldError k="numberOfSubevents" problems={problems} />
        </div>

        <div className="md:col-span-2">
          <label htmlFor="f-poster" className="field-label">
            Event poster <span className="normal-case text-faint">(the main poster the HOD and students see)</span>
          </label>
          <div className="mt-1 flex flex-wrap items-center gap-3">
            <input
              key={`poster-${fileKey}`}
              id="f-poster"
              type="file"
              accept="image/*"
              onChange={(e) => setPoster(e.target.files?.[0] || null)}
              className="w-full max-w-md rounded-md border border-line-strong bg-surface px-3 py-2 text-sm text-fg"
            />
            {posterPreview && <img src={posterPreview} alt="Event poster preview" className="h-20 w-28 border border-line object-cover" />}
          </div>
        </div>

        <div className="md:col-span-2">
          <label htmlFor="f-miscNotesForHod" className="field-label">
            Notes for HOD
          </label>
          <textarea id="f-miscNotesForHod" name="miscNotesForHod" value={form.miscNotesForHod} onChange={onChange} rows={2} className="input mt-1 w-full" />
        </div>

        {/* INITIAL SUBEVENTS */}
        <div className="mt-6 md:col-span-2">
          <div className="flex items-center justify-between">
            <h4 className="text-lg font-semibold">
              Initial Subevents <span className="font-mono text-sm text-muted">({subevents.length})</span>
            </h4>
            <button type="button" onClick={addSubevent} className="btn btn-success" disabled={subevents.length >= MAX_SUBEVENTS}>
              + Add Subevent
            </button>
          </div>

          <div className="mt-4 space-y-4">
            {subevents.map((s, index) => {
              const id = (f) => `f-sub-${index}-${f}`;
              const k = (f) => `sub-${index}-${f}`;
              const avail = availabilityMap[index];
              return (
                <div key={s._key} className="grid gap-4 rounded-xl border border-line-strong p-4 md:grid-cols-2">
                  <div className="flex justify-between md:col-span-2">
                    <h5 className="font-semibold">Subevent {index + 1}</h5>
                    {subevents.length > 1 && (
                      <button type="button" onClick={() => removeSubevent(index)} className="text-danger">
                        Remove
                      </button>
                    )}
                  </div>

                  <div className="md:col-span-2">
                    <label htmlFor={id("name")} className="field-label">
                      Subevent Name
                    </label>
                    <input id={id("name")} value={s.name} onChange={(e) => updateSubevent(index, "name", e.target.value)} className="input mt-1 w-full" />
                    <FieldError k={k("name")} problems={problems} />
                  </div>

                  <div>
                    <label htmlFor={id("type")} className="field-label">
                      Type
                    </label>
                    <select id={id("type")} value={s.type} onChange={(e) => updateSubevent(index, "type", e.target.value)} className="input mt-1 w-full">
                      <option value="workshop">Workshop</option>
                      <option value="competitive">Competitive</option>
                    </select>
                  </div>

                  <div>
                    <label htmlFor={id("venue")} className="field-label">
                      Venue
                    </label>
                    <select id={id("venue")} value={s.venue} onChange={(e) => updateSubevent(index, "venue", e.target.value)} className="input mt-1 w-full">
                      <option value="">Select Venue</option>
                      {venues.map((v) => (
                        <option key={v._id} value={v._id}>
                          {v.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="md:col-span-2">
                    <label htmlFor={id("description")} className="field-label">
                      Description
                    </label>
                    <textarea
                      id={id("description")}
                      rows={3}
                      value={s.description}
                      onChange={(e) => updateSubevent(index, "description", e.target.value)}
                      className="input mt-1 w-full"
                    />
                    <FieldError k={k("description")} problems={problems} />
                  </div>

                  <div>
                    <label htmlFor={id("startAt")} className="field-label">
                      Start Time
                    </label>
                    <input
                      id={id("startAt")}
                      type="datetime-local"
                      value={s.startAt}
                      min={firstDay ? `${firstDay}T00:00` : undefined}
                      max={lastDay ? `${lastDay}T23:59` : undefined}
                      onChange={(e) => updateSubevent(index, "startAt", e.target.value)}
                      className="input mt-1 w-full"
                    />
                    <FieldError k={k("startAt")} problems={problems} />
                  </div>

                  <div>
                    <label htmlFor={id("endAt")} className="field-label">
                      End Time
                    </label>
                    <input
                      id={id("endAt")}
                      type="datetime-local"
                      value={s.endAt}
                      min={s.startAt || (firstDay ? `${firstDay}T00:00` : undefined)}
                      max={lastDay ? `${lastDay}T23:59` : undefined}
                      onChange={(e) => updateSubevent(index, "endAt", e.target.value)}
                      className="input mt-1 w-full"
                    />
                    <FieldError k={k("endAt")} problems={problems} />
                  </div>

                  <div className="md:col-span-2">
                    <button type="button" onClick={() => checkAvailability(index)} className="btn btn-ghost">
                      Check Venue Availability
                    </button>
                    {avail?.conflicts?.length ? (
                      <p className="mt-2 text-sm text-danger">Conflict! This slot is already booked. Try another venue or time.</p>
                    ) : avail && !avail.error ? (
                      <p className="mt-2 text-sm text-success">No conflicts for selected venue.</p>
                    ) : null}
                    {avail?.suggestedAlternateVenues?.length ? (
                      <p className="mt-1 text-xs text-muted">Suggested alternate venues: {avail.suggestedAlternateVenues.map((v) => v.name).join(", ")}</p>
                    ) : null}
                    {avail?.error ? <p className="mt-2 text-sm text-danger">{avail.error}</p> : null}
                  </div>

                  <div>
                    <p className="field-label">Eligible Years</p>
                    {STUDENT_YEARS.map((year) => (
                      <label key={year} className="flex gap-2">
                        <input
                          type="checkbox"
                          checked={s.eligibility?.includes(year)}
                          onChange={(e) =>
                            updateSubevent(
                              index,
                              "eligibility",
                              e.target.checked ? [...(s.eligibility || []), year] : (s.eligibility || []).filter((y) => y !== year)
                            )
                          }
                        />
                        {eligibilityLabel(year)}
                      </label>
                    ))}
                  </div>

                  <div>
                    <label htmlFor={id("maxParticipants")} className="field-label">
                      Max Participants
                    </label>
                    <input
                      id={id("maxParticipants")}
                      type="number"
                      min={0}
                      value={s.maxParticipants}
                      onChange={(e) => updateSubevent(index, "maxParticipants", e.target.value)}
                      className="input mt-1 w-full"
                    />
                  </div>

                  <div>
                    <label htmlFor={id("entryFee")} className="field-label">
                      Entry Fee (₹)
                    </label>
                    <input
                      id={id("entryFee")}
                      type="number"
                      min={0}
                      value={s.entryFee}
                      onChange={(e) => updateSubevent(index, "entryFee", e.target.value)}
                      className="input mt-1 w-full"
                    />
                  </div>

                  <div>
                    <label htmlFor={id("totalSessions")} className="field-label">
                      Total Sessions / Days
                    </label>
                    <input
                      id={id("totalSessions")}
                      type="number"
                      min="1"
                      value={s.totalSessions}
                      onChange={(e) => updateSubevent(index, "totalSessions", Number(e.target.value))}
                      className="input mt-1 w-full"
                    />
                  </div>

                  <div>
                    <label htmlFor={id("certMode")} className="field-label">
                      Certificate Eligibility
                    </label>
                    <select
                      id={id("certMode")}
                      value={s.certificateSettings.mode}
                      onChange={(e) => updateSubevent(index, "certificateSettings", { ...s.certificateSettings, mode: e.target.value })}
                      className="input mt-1 w-full"
                    >
                      <option value="attendance_once">Attend at least one session</option>
                      <option value="attendance_percentage">Minimum attendance percentage</option>
                    </select>
                  </div>

                  {s.certificateSettings.mode === "attendance_percentage" && (
                    <div>
                      <label htmlFor={id("certPct")} className="field-label">
                        Required Attendance %
                      </label>
                      <input
                        id={id("certPct")}
                        type="number"
                        min="1"
                        max="100"
                        value={s.certificateSettings.minimumPercentage}
                        onChange={(e) =>
                          updateSubevent(index, "certificateSettings", { ...s.certificateSettings, minimumPercentage: Number(e.target.value) })
                        }
                        className="input mt-1 w-full"
                      />
                    </div>
                  )}

                  <div>
                    <label htmlFor={id("eventManager")} className="field-label">
                      Event Manager
                    </label>
                    <input id={id("eventManager")} value={s.eventManager} onChange={(e) => updateSubevent(index, "eventManager", e.target.value)} className="input mt-1 w-full" />
                  </div>

                  <div>
                    <label htmlFor={id("managerPhone")} className="field-label">
                      Manager Phone
                    </label>
                    <input id={id("managerPhone")} value={s.managerPhone} onChange={(e) => updateSubevent(index, "managerPhone", e.target.value)} className="input mt-1 w-full" />
                  </div>

                  {s.type === "competitive" && (
                    <div id={id("team")} className="md:col-span-2">
                      <TeamSettings idPrefix={`team-${index}`} value={s.team} onChange={(t) => updateSubevent(index, "team", t)} />
                      <FieldError k={k("team")} problems={problems} />
                    </div>
                  )}

                  <div className="md:col-span-2">
                    <label htmlFor={id("prizePool")} className="field-label">
                      Prize Pool
                    </label>
                    <input id={id("prizePool")} value={s.prizePool} onChange={(e) => updateSubevent(index, "prizePool", e.target.value)} className="input mt-1 w-full" />
                  </div>

                  <div className="md:col-span-2">
                    <label htmlFor={id("poster")} className="field-label">
                      Sub-event poster <span className="normal-case text-faint">(optional, for this sub-event only)</span>
                    </label>
                    <input
                      key={`sub-poster-${fileKey}`}
                      id={id("poster")}
                      type="file"
                      accept="image/*"
                      onChange={(e) => updateSubevent(index, "poster", e.target.files?.[0] || null)}
                      className="mt-1 w-full rounded-md border border-line-strong bg-surface px-3 py-2 text-fg"
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <button type="submit" disabled={loading} className="btn btn-primary md:col-span-2">
          {loading ? "Creating..." : "Create Event"}
        </button>
      </form>
    </div>
  );
}
