// import { useEffect, useState } from "react";
// import { Link } from "react-router-dom";
// import toast from "react-hot-toast";
// import { api } from "../services/api";
// import { useAuth } from "../context/AuthContext";
// import { loadRazorpay } from "../services/razorpay";

// export default function Events() {
//   const [events, setEvents] = useState([]);
//   const [q, setQ] = useState("");
//   const { user } = useAuth();

//   useEffect(() => {
//     (async () => {
//       const { data } = await api.get("/events/public");
//       setEvents(data.events || []);
//     })();
//   }, []);

//   const filtered = events.filter((e) => e.name.toLowerCase().includes(q.toLowerCase()));

//   const register = async (subeventId) => {
//     try {
//       const { data } = await api.post(`/registrations/${subeventId}/register`);
//       toast.success("Registered. QR generated.");

//       if (!data.razorpay) return;

//       const ok = await loadRazorpay();
//       if (!ok) throw new Error("Failed to load Razorpay");

//       const options = {
//         key: data.razorpay.keyId,
//         amount: data.razorpay.amount,
//         currency: data.razorpay.currency,
//         order_id: data.razorpay.orderId,
//         name: "CSE Events",
//         description: "Event registration fee",
//         handler: async (response) => {
//           try {
//             await api.post("/registrations/razorpay/verify", response);
//             toast.success("Payment successful");
//           } catch (e) {
//             toast.error(e?.response?.data?.message || "Payment verification failed");
//           }
//         },
//       };

//       // eslint-disable-next-line no-undef
//       const rz = new Razorpay(options);
//       rz.open();
//     } catch (err) {
//       toast.error(err?.response?.data?.message || err.message || "Registration failed");
//     }
//   };

//   return (
//     <div className="space-y-6">
//       <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
//         <div>
//           <h2 className="text-2xl text-fg">Events</h2>
//           <p className="text-muted">Browse approved events & subevents.</p>
//         </div>
//         <input
//           value={q}
//           onChange={(e) => setQ(e.target.value)}
//           placeholder="Search events..."
//           className="input w-full md:w-80"
//         />
//       </div>

//       <div className="grid gap-5">
//         {filtered.map((e) => (
//           <div key={e._id} className="rounded-2xl border border-line bg-surface p-5">
//             <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
//               <div>
//                 <p className="text-xl font-semibold text-fg">{e.name}</p>
//                 <p className="mt-1 text-sm text-muted">{e.description}</p>
//                 <p className="mt-2 text-xs text-muted">
//                   Date: {new Date(e.date).toLocaleDateString("en-IN")}
//                 </p>
//               </div>
//               <div className="h-20 w-full rounded-xl bg-gradient-to-br from-indigo-500 to-fuchsia-500 md:w-48" />
//             </div>

//             <div className="mt-4 grid gap-3 md:grid-cols-2">
//               {(e.subevents || []).map((s) => (
//                 <div
//                   key={s._id}
//                   className="rounded-xl border border-line bg-surface-2 p-4"
//                 >
//                   <div className="flex items-start justify-between gap-3">
//                     <div className="min-w-0">
//                       <p className="truncate font-semibold text-fg">{s.name}</p>
//                       <p className="mt-1 text-sm text-muted">{s.description}</p>
//                       <p className="mt-2 text-xs text-muted">
//                         Venue: {s.venue?.name || "TBA"} • {new Date(s.startAt).toLocaleString("en-IN")}
//                       </p>
//                       <p className="text-xs text-muted">
//                         Eligibility: {s.eligibility || "Open"} • Fee: ₹{s.entryFee || 0}
//                       </p>
//                     </div>
//                     <span className="badge badge-accent">
//                       {s.type}
//                     </span>
//                   </div>
//                   <div className="mt-3">
//                     {!user ? (
//                       <Link
//                         to="/login"
//                         className="btn btn-primary btn-sm"
//                       >
//                         Register
//                       </Link>
//                     ) : user.role === "participant" ? (
//                       <button
//                         type="button"
//                         onClick={() => register(s._id)}
//                         className="btn btn-primary btn-sm"
//                       >
//                         Register Now
//                       </button>
//                     ) : (
//                       <span className="text-xs text-muted">Login as participant to register</span>
//                     )}
//                   </div>
//                 </div>
//               ))}
//             </div>
//           </div>
//         ))}

//         {!filtered.length && (
//           <div className="rounded-xl border border-dashed border-line-strong p-10 text-center text-muted">
//             No events found.
//           </div>
//         )}
//       </div>
//     </div>
//   );
// }
// import { useEffect, useState } from "react";
// import { Link } from "react-router-dom";
// import toast from "react-hot-toast";
// import { api } from "../services/api";
// import { useAuth } from "../context/AuthContext";
// import { loadRazorpay } from "../services/razorpay";

// export default function Events() {
//   const [events, setEvents] = useState([]);
//   const [q, setQ] = useState("");
//   const { user } = useAuth();

//   useEffect(() => {
//     (async () => {
//       const { data } = await api.get("/events/public");
//       setEvents(data.events || []);
//     })();
//   }, []);

//   const filtered = events.filter((e) =>
//     e.name.toLowerCase().includes(q.toLowerCase())
//   );

//   const register = async (subeventId) => {
//     try {
//       const { data } = await api.post(
//         `/registrations/${subeventId}/register`
//       );

//       toast.success("Registered. QR generated.");

//       if (!data.razorpay) return;

//       const ok = await loadRazorpay();
//       if (!ok) throw new Error("Failed to load Razorpay");

//       const options = {
//         key: data.razorpay.keyId,
//         amount: data.razorpay.amount,
//         currency: data.razorpay.currency,
//         order_id: data.razorpay.orderId,
//         name: "CSE Events",
//         description: "Event registration fee",
//         handler: async (response) => {
//           try {
//             await api.post(
//               "/registrations/razorpay/verify",
//               response
//             );
//             toast.success("Payment successful");
//           } catch (e) {
//             toast.error(
//               e?.response?.data?.message ||
//                 "Payment verification failed"
//             );
//           }
//         },
//       };

//       // eslint-disable-next-line no-undef
//       const rz = new Razorpay(options);
//       rz.open();
//     } catch (err) {
//       toast.error(
//         err?.response?.data?.message ||
//           err.message ||
//           "Registration failed"
//       );
//     }
//   };

//   return (
//     <div className="space-y-6">
//       <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
//         <div>
//           <h2 className="text-2xl text-fg">
//             Events
//           </h2>
//           <p className="text-muted">
//             Browse approved events & subevents.
//           </p>
//         </div>

//         <input
//           value={q}
//           onChange={(e) => setQ(e.target.value)}
//           placeholder="Search events..."
//           className="input w-full md:w-80"
//         />
//       </div>

//       <div className="grid gap-5">
//         {filtered.map((e) => (
//           <div
//             key={e._id}
//             className="rounded-2xl border border-line bg-surface p-5 shadow-sm"
//           >
//             {/* Event Header */}
//             <div className="flex flex-col gap-4 md:flex-row">
//               {/* Event Poster */}
//               <div className="md:w-64 shrink-0">
//                 {e.posterUrl ? (
//                   <img
//                   src={
//                     e.posterUrl?.startsWith("http")
//                       ? e.posterUrl
//                       : `http://localhost:8000${e.posterUrl}`
//                   }
//                   alt={e.name}
//                   className="h-48 w-full rounded-xl object-cover border border-line"
//                 />
//                 ) : (
//                   <div className="flex h-48 w-full items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-fuchsia-500 text-fg text-sm font-medium">
//                     No Poster
//                   </div>
//                 )}
//               </div>

//               {/* Event Details */}
//               <div className="flex-1">
//                 <p className="text-2xl font-bold text-fg">
//                   {e.name}
//                 </p>

//                 <p className="mt-2 text-sm text-muted">
//                   {e.description}
//                 </p>

//                 <p className="mt-3 text-sm text-muted">
//                   📅{" "}
//                   {new Date(e.date).toLocaleDateString("en-IN")}
//                 </p>
//               </div>
//             </div>

//             {/* Subevents */}
//             <div className="mt-6 grid gap-4 md:grid-cols-2">
//               {(e.subevents || []).map((s) => (
//                 <div
//                   key={s._id}
//                   className="overflow-hidden rounded-xl border border-line bg-surface-2"
//                 >
//                   {/* Subevent Poster */}
//                   {s.posterUrl ? (
//                    <img
//                    src={
//                      s.posterUrl?.startsWith("http")
//                        ? s.posterUrl
//                        : `http://localhost:8000${s.posterUrl}`
//                    }
//                    alt={s.name}
//                    className="h-full w-full object-cover"
//                   />
//                   ) : (
//                     <div className="flex h-40 items-center justify-center bg-surface-3 text-sm text-muted">
//                       No Poster
//                     </div>
//                   )}

//                   <div className="p-4">
//                     <div className="flex items-start justify-between gap-3">
//                       <div className="min-w-0">
//                         <p className="truncate text-lg font-semibold text-fg">
//                           {s.name}
//                         </p>

//                         <p className="mt-1 text-sm text-muted">
//                           {s.description}
//                         </p>

//                         <p className="mt-2 text-xs text-muted">
//                           📍 {s.venue?.name || "TBA"}
//                         </p>

//                         <p className="text-xs text-muted">
//                           🕒{" "}
//                           {new Date(
//                             s.startAt
//                           ).toLocaleString("en-IN")}
//                         </p>

//                         <p className="text-xs text-muted">
//                           Eligibility:{" "}
//                           {s.eligibility || "Open"}
//                         </p>

//                         <p className="text-xs text-muted">
//                           Fee: ₹{s.entryFee || 0}
//                         </p>
//                       </div>

//                       <span className="badge badge-accent">
//                         {s.type}
//                       </span>
//                     </div>

//                     <div className="mt-4">
//                       {!user ? (
//                         <Link
//                           to="/login"
//                           className="btn btn-primary"
//                         >
//                           Login to Register
//                         </Link>
//                       ) : user.role === "participant" ? (
//                         <button
//                           type="button"
//                           onClick={() => register(s._id)}
//                           className="btn btn-primary"
//                         >
//                           Register Now
//                         </button>
//                       ) : (
//                         <span className="text-sm text-muted">
//                           Login as participant to register
//                         </span>
//                       )}
//                     </div>
//                   </div>
//                 </div>
//               ))}
//             </div>
//           </div>
//         ))}

//         {!filtered.length && (
//           <div className="rounded-xl border border-dashed border-line-strong p-10 text-center text-muted">
//             No events found.
//           </div>
//         )}
//       </div>
//     </div>
//   );
// }
//----------latest
// import { useEffect, useState } from "react";
// import { Link } from "react-router-dom";
// import toast from "react-hot-toast";
// import { api } from "../services/api";
// import { useAuth } from "../context/AuthContext";
// import { loadRazorpay } from "../services/razorpay";

// export default function Events() {
//   const [events, setEvents] =
//     useState([]);
//   const [q, setQ] =
//     useState("");

//   const { user } =
//     useAuth();

//   useEffect(() => {
//     (async () => {
//       const { data } =
//         await api.get(
//           "/events/public"
//         );

//       setEvents(
//         data.events || []
//       );
//     })();
//   }, []);

//   const filtered =
//     events.filter((e) =>
//       e.name
//         .toLowerCase()
//         .includes(
//           q.toLowerCase()
//         )
//     );

//   const register =
//     async (
//       subeventId
//     ) => {
//       try {
//         const { data } =
//           await api.post(
//             `/registrations/${subeventId}/register`
//           );

//         toast.success(
//           "Registered successfully"
//         );

//         if (
//           !data.razorpay
//         )
//           return;

//         const ok =
//           await loadRazorpay();

//         if (!ok)
//           throw new Error(
//             "Failed to load Razorpay"
//           );

//         const options =
//           {
//             key: data
//               .razorpay
//               .keyId,
//             amount:
//               data
//                 .razorpay
//                 .amount,
//             currency:
//               data
//                 .razorpay
//                 .currency,
//             order_id:
//               data
//                 .razorpay
//                 .orderId,
//             name:
//               "CSE Events",
//             description:
//               "Event Registration Fee",

//             handler:
//               async (
//                 response
//               ) => {
//                 try {
//                   await api.post(
//                     "/registrations/razorpay/verify",
//                     response
//                   );

//                   toast.success(
//                     "Payment successful"
//                   );
//                 } catch (
//                   err
//                 ) {
//                   toast.error(
//                     err
//                       ?.response
//                       ?.data
//                       ?.message ||
//                       "Payment verification failed"
//                   );
//                 }
//               },
//           };

//         // eslint-disable-next-line no-undef
//         const rz =
//           new Razorpay(
//             options
//           );

//         rz.open();
//       } catch (err) {
//         toast.error(
//           err
//             ?.response
//             ?.data
//             ?.message ||
//             err.message ||
//             "Registration failed"
//         );
//       }
//     };

//   return (
//     <div className="space-y-6">
//       <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
//         <div>
//           <h2 className="text-2xl text-fg">
//             Events
//           </h2>

//           <p className="text-muted">
//             Browse approved
//             events &
//             subevents.
//           </p>
//         </div>

//         <input
//           value={q}
//           onChange={(e) =>
//             setQ(
//               e.target.value
//             )
//           }
//           placeholder="Search events..."
//           className="input w-full md:w-80"
//         />
//       </div>

//       <div className="grid gap-5">
//         {filtered.map(
//           (e) => (
//             <div
//               key={e._id}
//               className="rounded-2xl border border-line bg-surface p-5 shadow-sm"
//             >
//               {/* Event */}
//               <div className="flex flex-col gap-4 md:flex-row">
//                 <div className="shrink-0 md:w-64">
//                   {e.posterUrl ? (
//                     <img
//                       src={
//                         e.posterUrl?.startsWith(
//                           "http"
//                         )
//                           ? e.posterUrl
//                           : `http://localhost:8000${e.posterUrl}`
//                       }
//                       alt={
//                         e.name
//                       }
//                       className="h-48 w-full rounded-xl border border-line object-cover"
//                     />
//                   ) : (
//                     <div className="flex h-48 w-full items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-fuchsia-500 text-sm font-medium text-fg">
//                       No
//                       Poster
//                     </div>
//                   )}
//                 </div>

//                 <div className="flex-1">
//                   <h3 className="text-2xl text-fg">
//                     {e.name}
//                   </h3>

//                   <p className="mt-2 text-sm text-muted">
//                     {
//                       e.description
//                     }
//                   </p>

//                   <p className="mt-3 text-sm text-muted">
//                     📅{" "}
//                     {new Date(
//                       e.date
//                     ).toLocaleDateString(
//                       "en-IN"
//                     )}
//                   </p>
//                 </div>
//               </div>

//               {/* Subevents */}
//               <div className="mt-6 grid gap-4 md:grid-cols-2">
//                 {(
//                   e.subevents ||
//                   []
//                 ).map((s) => {
//                   const hasEnded =
//                     new Date(
//                       s.endAt
//                     ) <
//                     new Date();

//                   return (
//                     <div
//                       key={
//                         s._id
//                       }
//                       className="rounded-xl border border-line bg-surface-2"
//                     >
//                       {/* FIXED IMAGE */}
//                       {s.posterUrl ? (
//                         <img
//                           src={
//                             s.posterUrl?.startsWith(
//                               "http"
//                             )
//                               ? s.posterUrl
//                               : `http://localhost:8000${s.posterUrl}`
//                           }
//                           alt={
//                             s.name
//                           }
//                           className="h-48 w-full rounded-t-xl object-cover"
//                         />
//                       ) : (
//                         <div className="flex h-48 items-center justify-center rounded-t-xl bg-surface-3 text-sm text-muted">
//                           No
//                           Poster
//                         </div>
//                       )}

//                       <div className="p-4">
//                         <div className="flex items-start justify-between">
//                           <div>
//                             <h4 className="text-lg font-semibold text-fg">
//                               {
//                                 s.name
//                               }
//                             </h4>

//                             <p className="text-sm text-muted">
//                               {
//                                 s.description
//                               }
//                             </p>

//                             <p className="mt-2 text-xs text-muted">
//                               📍{" "}
//                               {s
//                                 .venue
//                                 ?.name ||
//                                 "TBA"}
//                             </p>

//                             <p className="text-xs text-muted">
//                               🕒{" "}
//                               {new Date(
//                                 s.startAt
//                               ).toLocaleString(
//                                 "en-IN"
//                               )}
//                             </p>

//                             <p className="text-xs text-muted">
//                               Fee:
//                               ₹
//                               {s.entryFee ||
//                                 0}
//                             </p>
//                           </div>

//                           <span className="badge badge-accent">
//                             {
//                               s.type
//                             }
//                           </span>
//                         </div>

//                         <div className="mt-4">
//                           {!user ? (
//                             <Link
//                               to="/login"
//                               className="btn btn-primary"
//                             >
//                               Login
//                               to
//                               Register
//                             </Link>
//                           ) : hasEnded ? (
//                             <button
//                               disabled
//                               className="btn btn-danger opacity-80"
//                             >
//                               Registration
//                               Closed
//                             </button>
//                           ) : s.registrationsClosed ? (
//                             <button
//                               disabled
//                               className="btn btn-danger opacity-80"
//                             >
//                               Closed
//                               by
//                               Coordinator
//                             </button>
//                           ) : user.role ===
//                             "participant" ? (
//                             <button
//                               onClick={() =>
//                                 register(
//                                   s._id
//                                 )
//                               }
//                               className="btn btn-primary"
//                             >
//                               Register
//                               Now
//                             </button>
//                           ) : (
//                             <span className="text-sm text-muted">
//                               Login
//                               as
//                               participant
//                               to
//                               register
//                             </span>
//                           )}
//                         </div>
//                       </div>
//                     </div>
//                   );
//                 })}
//               </div>
//             </div>
//           )
//         )}

//         {!filtered.length && (
//           <div className="rounded-xl border border-dashed border-line-strong p-10 text-center text-muted">
//             No events
//             found.
//           </div>
//         )}
//       </div>
//     </div>
//   );
// }

import { useEffect, useMemo, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import toast from "react-hot-toast";
import { api } from "../services/api";
import { useAuth } from "../context/AuthContext";
import { openCheckout } from "../services/razorpay";
import { confirmDialog } from "../utils/confirm";
import { assetUrl } from "../utils/media";
import { AUDIENCE_SHORT, audienceBlocker } from "../utils/participantTypes";
import PageHeader from "../components/ui/PageHeader";
import EventPoster from "../components/ui/EventPoster";
import EmptyState from "../components/ui/EmptyState";
import { SkeletonList } from "../components/ui/Skeleton";
import { fmtDateTime, fmtEventDays, fmtTime, pad2 } from "../utils/format";
import { eligibilityText } from "../utils/year";
import TeamRegisterModal from "../components/TeamRegisterModal";

const STATUS_TABS = [
  ["all", "All"],
  ["live", "Live"],
  ["upcoming", "Upcoming"],
  ["past", "Past"],
];
const TYPE_TABS = [
  ["all", "Any type"],
  ["workshop", "Workshop"],
  ["competitive", "Competitive"],
];

const phaseOf = (s, now) => {
  const start = new Date(s.startAt);
  const end = new Date(s.endAt);
  if (start <= now && end >= now) return "live";
  if (start > now) return "upcoming";
  return "past";
};

function Fact({ label, children }) {
  return (
    <div className="min-w-0">
      <dt className="font-mono text-[10px] uppercase tracking-[0.18em] text-faint">{label}</dt>
      <dd className="mt-0.5 truncate text-sm text-fg-2">{children}</dd>
    </div>
  );
}

function Results({ results }) {
  const show = (r) => (r.team ? `${r.team}` : r.name) + (r.college && !r.team ? ` · ${r.college}` : "");
  return (
    <div className="mt-4 border border-line bg-surface-2 p-3">
      <p className="eyebrow mb-1">Results</p>
      {results.winner && <p className="text-sm text-fg">🏆 {show(results.winner)}</p>}
      {results.runner && <p className="text-sm text-fg-2">🥈 {show(results.runner)}</p>}
    </div>
  );
}

function SubeventCard({ s, user, onRegister, onRegisterTeam, busy, audience = "open" }) {
  const notForYou = audienceBlocker(user, audience);
  const now = new Date();
  const phase = phaseOf(s, now);
  const endDate = new Date(s.endAt);
  // same rule as before: registration closes once the end day has passed
  const hasEnded = now.toDateString() !== endDate.toDateString() && now > endDate;

  let action;
  if (!user) {
    action = (
      <Link to="/login" className="btn btn-primary btn-sm">
        Login to register <span className="btn-arrow">→</span>
      </Link>
    );
  } else if (s.status === "cancelled") {
    action = <button disabled className="btn btn-danger btn-sm">Event cancelled</button>;
  } else if (s.status !== "approved") {
    action = <button disabled className="btn btn-ghost btn-sm">Awaiting approval</button>;
  } else if (hasEnded) {
    action = <button disabled className="btn btn-ghost btn-sm">Registration closed</button>;
  } else if (s.registrationsClosed) {
    action = <button disabled className="btn btn-ghost btn-sm">Closed by coordinator</button>;
  } else if (notForYou) {
    action = (
      <button disabled className="btn btn-ghost btn-sm" title="Who can register is set by the event's coordinators">
        {notForYou}
      </button>
    );
  } else if (s.team?.enabled) {
    action = (
      <button type="button" onClick={() => onRegisterTeam(s)} className="btn btn-primary btn-sm">
        Register a team <span className="btn-arrow">→</span>
      </button>
    );
  } else {
    action = (
      <button type="button" onClick={() => onRegister(s._id)} disabled={busy} className="btn btn-primary btn-sm">
        {busy ? "Registering…" : "Register now"} {!busy && <span className="btn-arrow">→</span>}
      </button>
    );
  }

  return (
    <article className="card card-hover flex flex-col overflow-hidden">
      <EventPoster src={s.posterUrl} seed={s._id} alt={`${s.name} poster`} className="aspect-[16/9] border-b border-line" size={96} />
      <div className="flex flex-1 flex-col p-5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="badge badge-accent">{s.type}</span>
          {phase === "live" && (
            <span className="badge badge-success">
              <span className="dot dot-live" /> Live
            </span>
          )}
          {phase === "past" && <span className="badge">Ended</span>}
          {Number(s.entryFee) > 0 ? <span className="badge">₹{s.entryFee}{s.team?.enabled ? " / team" : ""}</span> : <span className="badge">Free</span>}
          {s.team?.enabled && (
            <span className="badge badge-warn">
              Teams of {s.team.minSize === s.team.maxSize ? s.team.minSize : `${s.team.minSize}–${s.team.maxSize}`}
            </span>
          )}
        </div>
        <h4 className="mt-3 text-lg font-semibold leading-snug text-fg">{s.name}</h4>
        {s.description && <p className="mt-1 line-clamp-3 text-sm text-muted">{s.description}</p>}

        <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 border-t border-line pt-4">
          <Fact label="Venue">{s.venue?.name || "TBA"}</Fact>
          <Fact label="Starts">{fmtDateTime(s.startAt)}</Fact>
          {Number(s.maxParticipants) > 0 && <Fact label="Capacity">{s.maxParticipants} seats</Fact>}
          <Fact label="Ends">{fmtTime(s.endAt) || "—"}</Fact>
          {(Array.isArray(s.eligibility) ? s.eligibility.length > 0 : s.eligibility) && (
            <Fact label="Eligibility">
              {eligibilityText(s.eligibility)}
            </Fact>
          )}
          {s.prizePool && <Fact label="Prize pool">{s.prizePool}</Fact>}
          {s.eventManager && (
            <Fact label="Contact">
              {s.eventManager}
              {s.managerPhone ? ` · ${s.managerPhone}` : ""}
            </Fact>
          )}
        </dl>
        {s.results && <Results results={s.results} />}

        <div className="mt-auto flex flex-wrap gap-2 pt-5">
          {action}
          {s.status === "approved" && !hasEnded && (
            <a
              href={assetUrl(`/api/calendar/subevents/${s._id}.ics`)}
              className="btn btn-ghost btn-sm"
              title="Download a calendar file with a 1-hour reminder"
            >
              Add to calendar
            </a>
          )}
          {/* Students from other colleges register as temporary guests */}
          {!user && audience === "open" && !s.team?.enabled && isGuestRegistrationOpen(s) && (
            <Link to={`/guest/register/${s._id}`} className="btn btn-ghost btn-sm">
              Other college? Register as guest
            </Link>
          )}
        </div>
      </div>
    </article>
  );
}

export default function Events() {
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState("");
  const [phase, setPhase] = useState("all");
  const [type, setType] = useState("all");
  const [open, setOpen] = useState({});
  const [busyId, setBusyId] = useState(null);
  const [teamFor, setTeamFor] = useState(null);
  const { user } = useAuth();
  const { hash } = useLocation();

  useEffect(() => {
    (async () => {
      try {
        const { data } = await api.get("/events/public");
        setEvents(data.events || []);
      } catch {
        toast.error("Failed to load events");
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  // deep links from the landing page: /events#event-<id>
  const linkedId = hash.startsWith("#event-") ? hash.slice(7) : null;
  useEffect(() => {
    if (loading || !linkedId) return;
    requestAnimationFrame(() => document.getElementById(`event-${linkedId}`)?.scrollIntoView({ behavior: "smooth", block: "start" }));
  }, [linkedId, loading]);

  const filtered = useMemo(() => {
    const now = new Date();
    const term = q.trim().toLowerCase();
    return events
      .map((e) => {
        const subs = (e.subevents || []).filter(
          (s) => (phase === "all" || phaseOf(s, now) === phase) && (type === "all" || s.type === type)
        );
        const nameHit = !term || e.name.toLowerCase().includes(term);
        const subHits = term ? subs.filter((s) => s.name?.toLowerCase().includes(term)) : subs;
        return { ...e, _subs: nameHit ? subs : subHits, _match: nameHit || subHits.length > 0 };
      })
      .filter((e) => e._match && (phase === "all" && type === "all" ? true : e._subs.length > 0));
  }, [events, q, phase, type]);

  const register = async (subeventId, joinWaitlist = false) => {
    setBusyId(subeventId);
    try {
      const { data } = await api.post(`/registrations/${subeventId}/register`, joinWaitlist ? { joinWaitlist: true } : {});

      if (data.waitlisted) {
        toast.success(`You're on the waitlist (position #${data.position}). We'll email you if a place opens up.`);
        return;
      }
      toast.success("Registered successfully");
      if (!data.razorpay) return;

      const paid = await openCheckout(data.razorpay, api);
      toast[paid ? "success" : "error"](
        paid ? "Payment successful" : "Payment not completed. You can pay later from My Registrations."
      );
    } catch (err) {
      // full session: offer the waitlist
      if (err?.response?.status === 409 && err.response.data?.code === "FULL") {
        setBusyId(null);
        const ok = await confirmDialog(err.response.data.message, {
          title: "Session full",
          confirmLabel: "Join waitlist",
          tone: "primary",
        });
        if (ok) await register(subeventId, true);
        return;
      }
      toast.error(err?.response?.data?.message || err.message || "Registration failed");
    } finally {
      setBusyId(null);
    }
  };

  const totalSessions = events.reduce((n, e) => n + (e.subevents?.length || 0), 0);

  return (
    <div className="space-y-8">
      <PageHeader
        index="//"
        eyebrow="Directory"
        title="Events"
        description="Browse approved department events and their sessions. Expand an event to see venues, timings and registration."
        actions={
          <span className="meta">
            {pad2(events.length)} events · {pad2(totalSessions)} sessions
          </span>
        }
      />

      {/* filters */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap gap-3">
          <div className="tabs" role="tablist" aria-label="Filter by status">
            {STATUS_TABS.map(([k, l]) => (
              <button key={k} type="button" role="tab" aria-selected={phase === k} className="tab" onClick={() => setPhase(k)}>
                {l}
              </button>
            ))}
          </div>
          <div className="tabs" role="tablist" aria-label="Filter by type">
            {TYPE_TABS.map(([k, l]) => (
              <button key={k} type="button" role="tab" aria-selected={type === k} className="tab" onClick={() => setType(k)}>
                {l}
              </button>
            ))}
          </div>
        </div>
        <div className="relative w-full lg:w-80">
          <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 font-mono text-xs text-accent-text">&gt;_</span>
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search events or sessions…"
            aria-label="Search events"
            className="input pl-10"
          />
        </div>
      </div>

      {loading ? (
        <SkeletonList rows={3} />
      ) : filtered.length === 0 ? (
        <EmptyState
          title="No matching events"
          description={events.length ? "Try a different search term or filter." : "There are no approved events yet. Check back soon."}
          action={
            (q || phase !== "all" || type !== "all") && (
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => {
                  setQ("");
                  setPhase("all");
                  setType("all");
                }}
              >
                Clear filters
              </button>
            )
          }
        />
      ) : (
        <div className="space-y-6">
          {filtered.map((e, idx) => {
            const isOpen = (open[e._id] ?? e._id === linkedId) || !!q;
            const subs = e._subs;
            return (
              <section
                key={e._id}
                id={`event-${e._id}`}
                className="card frame-corners scroll-mt-28 animate-fade-up"
                style={{ animationDelay: `${Math.min(idx, 6) * 60}ms` }}
              >
                <div className="grid gap-0 md:grid-cols-[300px_1fr]">
                  <EventPoster
                    src={e.posterUrl}
                    seed={e._id}
                    alt={`${e.name} poster`}
                    className="aspect-[4/3] border-b border-line md:aspect-auto md:min-h-[220px] md:border-b-0 md:border-r"
                    size={120}
                  />
                  <div className="flex flex-col p-6">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="meta text-accent-text">{pad2(idx + 1)}</span>
                      <span className="badge">{fmtEventDays(e)}</span>
                      <span className={`badge ${e.audience && e.audience !== "open" ? "badge-warn" : ""}`}>
                        {AUDIENCE_SHORT[e.audience || "open"]}
                      </span>
                      {e.venue && <span className="badge">{e.venue}</span>}
                    </div>
                    <h2 className="mt-4 text-[clamp(1.4rem,1rem+1.4vw,2.1rem)] leading-tight">{e.name}</h2>
                    <p className="mt-3 max-w-3xl text-[15px] text-muted">{e.description}</p>
                    <div className="mt-auto flex flex-wrap items-center justify-between gap-3 pt-6">
                      <span className="meta">
                        {pad2(subs.length)} session{subs.length === 1 ? "" : "s"}
                        {e.time ? ` · ${e.time}` : ""}
                      </span>
                      {subs.length > 0 && (
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          aria-expanded={isOpen}
                          aria-controls={`subs-${e._id}`}
                          onClick={() => setOpen((o) => ({ ...o, [e._id]: !isOpen }))}
                        >
                          {isOpen ? "Hide sessions" : "View sessions"}
                          <span className={`transition-transform duration-300 ${isOpen ? "rotate-180" : ""}`}>▾</span>
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                <div
                  id={`subs-${e._id}`}
                  className={`grid transition-[grid-template-rows] duration-500 ease-out ${isOpen ? "grid-rows-[1fr]" : "grid-rows-[0fr]"}`}
                >
                  <div className="overflow-hidden">
                    <div className="grid gap-4 border-t border-line bg-bg-2 p-4 sm:p-6 md:grid-cols-2 xl:grid-cols-3">
                      {subs.map((s) => (
                        <SubeventCard key={s._id} s={s} user={user} onRegister={register} onRegisterTeam={setTeamFor} busy={busyId === s._id} audience={e.audience} />
                      ))}
                    </div>
                  </div>
                </div>
              </section>
            );
          })}
        </div>
      )}
      {teamFor && <TeamRegisterModal subevent={teamFor} onClose={() => setTeamFor(null)} />}
    </div>
  );
}

function isGuestRegistrationOpen(s) {
  const g = s.guestRegistration;
  if (!g?.enabled || Number(s.entryFee) > 0) return false;
  if (s.status !== "approved" || s.registrationsClosed) return false;
  const now = new Date();
  if (g.opensAt && now < new Date(g.opensAt)) return false;
  if (g.closesAt && now > new Date(g.closesAt)) return false;
  return new Date(s.endAt) > now;
}
