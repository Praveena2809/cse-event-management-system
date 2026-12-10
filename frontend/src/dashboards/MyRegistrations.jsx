// import { useEffect, useState } from "react";
// import toast from "react-hot-toast";
// import { api } from "../services/api";

// function downloadBlob(blob, filename) {
//   const url = window.URL.createObjectURL(blob);
//   const a = document.createElement("a");
//   a.href = url;
//   a.download = filename;
//   a.click();
//   window.URL.revokeObjectURL(url);
// }

// export default function MyRegistrations() {
//   const [items, setItems] = useState([]);
//   const [rating, setRating] =
//   useState(5);

// const [comment, setComment] =
//   useState("");

// const [
//   selectedRegistration,
//   setSelectedRegistration,
// ] = useState(null);
//   const load = async () => {
//     const { data } = await api.get("/registrations/me");
//     setItems(data.registrations || []);
//   };

//   useEffect(() => {
//     load();
//   }, []);

//   const downloadCertificate = async (registrationId) => {
//     try {
//       const res = await api.get(`/registrations/certificate/${registrationId}`, { responseType: "blob" });
//       downloadBlob(res.data, `certificate-${registrationId}.pdf`);
//     } catch (err) {
//       toast.error(err?.response?.data?.message || "Certificate not available yet");
//     }
//   };
//   const submitFeedback =
//   async () => {
//     try {
//       await api.post(
//         `/registrations/feedback/${selectedRegistration}`,
//         {
//           rating,
//           comment,
//         }
//       );

//       toast.success(
//         "Feedback submitted"
//       );

//       setSelectedRegistration(
//         null
//       );

//       setComment("");
//       setRating(5);

//       load();
//     } catch (err) {
//       toast.error(
//         err?.response?.data
//           ?.message ||
//           "Failed"
//       );
//     }
//   };

//   return (
//     <div className="space-y-4">
//       <div className="flex items-end justify-between">
//         <div>
//           <h3 className="text-xl text-fg">My Registered Events</h3>
//           <p className="text-sm text-muted">QR code is generated after registration.</p>
//         </div>
//         <button
//           onClick={load}
//           className="btn btn-ghost"
//         >
//           Refresh
//         </button>
//       </div>

//       <div className="space-y-3">
//         {items.map((r) => (
//           <div key={r._id} className="rounded-xl border border-line bg-surface p-4">
//             <div className="grid gap-4 md:grid-cols-[1fr_140px]">
//               <div>
//                 <p className="font-semibold text-fg">{r.subevent?.name}</p>
//                 <p className="text-sm text-muted">{r.subevent?.event?.name}</p>
//                 <p className="mt-2 text-xs text-muted">Status: {r.status}</p>
//                 {/* <div className="mt-3 flex flex-wrap gap-2">
//                   <button
//                     onClick={() => downloadCertificate(r._id)}
//                     className="btn btn-primary btn-sm"
//                   >
//                     Download Certificate
//                   </button>
//                 </div> */}
//                 <div className="mt-3 flex flex-wrap gap-2">
//   <button
//     onClick={() =>
//       downloadCertificate(
//         r._id
//       )
//     }
//     className="btn btn-primary btn-sm"
//   >
//     Download Certificate
//   </button>

//   {r.status ===
//     "attended" &&
//     !r.feedback && (
//       <button
//         onClick={() =>
//           setSelectedRegistration(
//             r._id
//           )
//         }
//         className="btn btn-success btn-sm"
//       >
//         Give Feedback
//       </button>
//     )}

//   {r.feedback && (
//     <span className="rounded-md bg-success-soft px-3 py-1.5 text-xs font-medium text-success">
//       Feedback Submitted ⭐
//       {r.feedback.rating}
//     </span>
//   )}
// </div>
                
//               </div>
//               <div className="rounded-lg bg-surface-2 p-2">
//                 {r.qrPngDataUrl ? (
//                   <img src={r.qrPngDataUrl} alt="QR" className="mx-auto h-28 w-28" />
//                 ) : (
//                   <div className="flex h-28 items-center justify-center text-xs text-muted">No QR</div>
//                 )}
//               </div>
//             </div>
//           </div>
//         ))}

//         {!items.length && <p className="text-sm text-muted">No registrations yet.</p>}
//       </div>
//       {/* {selectedRegistration && (
//   <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
//     <div className="w-full max-w-md rounded-xl bg-white p-6">
//       <h3 className="mb-4 text-lg">
//         Rate Event
//       </h3>

//       <label>
//         Rating
//       </label>

//       <select
//         value={rating}
//         onChange={(e) =>
//           setRating(
//             Number(
//               e.target.value
//             )
//           )
//         }
//         className="input mb-4 w-full"
//       >
//         {[1,2,3,4,5].map(
//           (n) => (
//             <option
//               key={n}
//               value={n}
//             >
//               {n} ⭐
//             </option>
//           )
//         )}
//       </select>

//       <textarea
//         placeholder="Comment"
//         value={comment}
//         onChange={(e) =>
//           setComment(
//             e.target.value
//           )
//         }
//         className="input mb-4 w-full"
//       />

//       <div className="flex gap-2">
//         <button
//           onClick={
//             submitFeedback
//           }
//           className="btn btn-primary"
//         >
//           Submit
//         </button>

//         <button
//           onClick={() =>
//             setSelectedRegistration(
//               null
//             )
//           }
//           className="btn btn-ghost"
//         >
//           Cancel
//         </button>
//       </div>
//     </div>
//   </div>
// )} */}
// {selectedRegistration && (
//   <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
//     <div className="w-full max-w-lg rounded-2xl bg-surface border border-line p-6 shadow-2xl">
//       <h2 className="mb-4 text-2xl text-fg">
//         Event Feedback
//       </h2>

//       <p className="mb-3 text-muted">
//         Rate your experience
//       </p>

//       {/* Stars */}
//       <div className="mb-6 flex gap-2">
//         {[1, 2, 3, 4, 5].map((star) => (
//           <button
//             key={star}
//             type="button"
//             onClick={() =>
//               setRating(star)
//             }
//             className="text-4xl transition hover:scale-110"
//           >
//             {star <= rating
//               ? "⭐"
//               : "☆"}
//           </button>
//         ))}
//       </div>

//       {/* Feedback box */}
//       <label className="field-label mb-2">
//         Share your feedback
//       </label>

//       <textarea
//         rows={5}
//         value={comment}
//         onChange={(e) =>
//           setComment(
//             e.target.value
//           )
//         }
//         placeholder="Tell us about your experience..."
//         className="input w-full"
//       />

//       <div className="mt-6 flex gap-3">
//         <button
//           onClick={
//             submitFeedback
//           }
//           className="btn btn-primary"
//         >
//           Submit Feedback
//         </button>

//         <button
//           onClick={() =>
//             setSelectedRegistration(
//               null
//             )
//           }
//           className="btn btn-ghost text-muted"
//         >
//           Cancel
//         </button>
//       </div>
//     </div>
//   </div>
// )}
//     </div>
//   );
// }
import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import { api, getErrorMessage } from "../services/api";
import CertificateStatus from "../components/CertificateStatus";
import StatusBadge from "../components/ui/StatusBadge";
import CalendarSync from "../components/CalendarSync";
import { openCheckout } from "../services/razorpay";
import { confirmDialog } from "../utils/confirm";

function downloadBlob(blob, filename) {
  const url =
    window.URL.createObjectURL(
      blob
    );

  const a =
    document.createElement(
      "a"
    );

  a.href = url;
  a.download = filename;
  a.click();

  window.URL.revokeObjectURL(
    url
  );
}

const CANCELLABLE = ["registered", "payment_pending", "waitlisted"];

export default function MyRegistrations() {
  const [items, setItems] =
    useState([]);
  const [busyId, setBusyId] = useState(null);
  const [now] = useState(() => Date.now());
  const started = (r) => r.subevent?.startAt && new Date(r.subevent.startAt).getTime() <= now;

  const payNow = async (r) => {
    setBusyId(r._id);
    try {
      const { data } = await api.post(`/registrations/${r._id}/pay`);
      const paid = await openCheckout(data.razorpay, api);
      toast[paid ? "success" : "error"](paid ? "Payment successful — your place is confirmed" : "Payment not completed");
      if (paid) await load();
    } catch (err) {
      toast.error(err?.response?.data?.message || err.message || "Payment failed");
    } finally {
      setBusyId(null);
    }
  };

  const [roster, setRoster] = useState({});
  const showTeam = async (r) => {
    if (roster[r._id]) {
      setRoster((x) => ({ ...x, [r._id]: null }));
      return;
    }
    try {
      const { data } = await api.get(`/registrations/team/${r._id}`);
      setRoster((x) => ({ ...x, [r._id]: data }));
    } catch (err) {
      toast.error(err?.response?.data?.message || "Could not load the team");
    }
  };

  const cancelTeam = async (r) => {
    const ok = await confirmDialog(`Cancel team ${r.team.name} for ${r.subevent?.name}? Every member loses their place.`, {
      title: "Cancel team",
      confirmLabel: "Cancel team",
      tone: "danger",
    });
    if (!ok) return;
    setBusyId(r._id);
    try {
      const { data } = await api.patch(`/registrations/team/${r._id}/cancel`);
      toast.success(data.message);
      await load();
    } catch (err) {
      toast.error(err?.response?.data?.message || "Could not cancel the team");
    } finally {
      setBusyId(null);
    }
  };

  const cancel = async (r) => {
    const waitlisted = r.status === "waitlisted";
    const ok = await confirmDialog(
      waitlisted
        ? `Leave the waitlist for ${r.subevent?.name}?`
        : `Cancel your registration for ${r.subevent?.name}? Your place goes to the next person on the waitlist.`,
      { title: waitlisted ? "Leave waitlist" : "Cancel registration", confirmLabel: waitlisted ? "Leave" : "Cancel registration", tone: "danger" }
    );
    if (!ok) return;
    setBusyId(r._id);
    try {
      const { data } = await api.patch(`/registrations/${r._id}/cancel`);
      toast.success(data.message);
      await load();
    } catch (err) {
      toast.error(err?.response?.data?.message || "Could not cancel");
    } finally {
      setBusyId(null);
    }
  };

  const [rating, setRating] =
    useState(5);

  const [comment, setComment] =
    useState("");

  const [
    likedMost,
    setLikedMost,
  ] = useState("");

  const [
    suggestions,
    setSuggestions,
  ] = useState("");

  const [
    selectedRegistration,
    setSelectedRegistration,
  ] = useState(null);

  const load = () =>
    api.get("/registrations/me").then(({ data }) => setItems(data.registrations || []));

  useEffect(() => {
    load();
  }, []);

  const downloadCertificate =
    async (
      registrationId
    ) => {
      try {
        const res =
          await api.get(
            `/registrations/certificate/${registrationId}`,
            {
              responseType:
                "blob",
            }
          );

        downloadBlob(
          res.data,
          `certificate-${registrationId}.pdf`
        );
        load(); // refresh issued status
      } catch (err) {
        // the error body is a Blob for file downloads
        toast.error(
          await getErrorMessage(
            err,
            "Certificate not available yet"
          )
        );
      }
    };

  const resetForm =
    () => {
      setRating(5);
      setComment("");
      setLikedMost("");
      setSuggestions("");
      setSelectedRegistration(
        null
      );
    };

  const submitFeedback =
    async () => {
      try {
        await api.post(
          `/registrations/feedback/${selectedRegistration}`,
          {
            rating,
            comment,
            likedMost,
            suggestions,
          }
        );

        toast.success(
          "Feedback submitted"
        );

        resetForm();

        load();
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
          <h3 className="page-title">
            My Registered Events
          </h3>

          <p className="text-sm text-muted">
            QR code is
            generated after
            registration.
          </p>
        </div>

        <button
          onClick={load}
          className="btn btn-ghost"
        >
          Refresh
        </button>
      </div>

      <CalendarSync />

      <div className="space-y-3">
        {items.map((r) => (
          <div
            key={r._id}
            className="rounded-xl border border-line bg-surface p-4"
          >
            <div className="grid gap-4 md:grid-cols-[1fr_140px]">
              <div>
                <p className="font-semibold text-fg">
                  {
                    r
                      .subevent
                      ?.name
                  }
                </p>

                <p className="text-sm text-muted">
                  {
                    r
                      .subevent
                      ?.event
                      ?.name
                  }
                </p>

                <p className="mt-2 flex flex-wrap items-center gap-2 text-xs text-muted">
                  <StatusBadge status={r.status} />
                  {r.status === "waitlisted" && r.waitlistPosition && (
                    <span>
                      Position #{r.waitlistPosition} — you'll be moved in automatically if a place opens up
                    </span>
                  )}
                  {r.status === "payment_pending" && (
                    <span>{r.team && !r.team.isLeader ? "Waiting for your team leader to pay" : "Pay the entry fee to confirm your place"}</span>
                  )}
                  {r.team?.name && (
                    <button type="button" className="badge badge-accent" onClick={() => showTeam(r)} aria-expanded={!!roster[r._id]}>
                      Team {r.team.name}
                      {r.team.isLeader ? " · leader" : ""} ▾
                    </button>
                  )}
                </p>
                {roster[r._id] && (
                  <ul className="mt-2 border border-line p-2 text-[13px]">
                    {roster[r._id].members.map((m, i) => (
                      <li key={i} className="flex justify-between gap-3 py-0.5">
                        <span className="text-fg">
                          {m.name}
                          {m.leader ? " (leader)" : ""}
                        </span>
                        <span className="font-mono text-[11.5px] text-muted">{m.registerNumber || m.status.replace(/_/g, " ")}</span>
                      </li>
                    ))}
                  </ul>
                )}

                {/* Certificate & workshop test eligibility */}
                <div className="mt-2">
                  <CertificateStatus
                    status={r.certificateStatus}
                  />
                </div>

                <div className="mt-3 flex flex-wrap gap-2">
                  {r.status === "payment_pending" && (!r.team || r.team.isLeader) && (
                    <button type="button" onClick={() => payNow(r)} disabled={busyId === r._id} className="btn btn-primary btn-sm">
                      Pay now{r.team ? " (whole team)" : ""}
                    </button>
                  )}
                  {r.team?.isLeader && ["registered", "payment_pending"].includes(r.status) && !started(r) && (
                    <button type="button" onClick={() => cancelTeam(r)} disabled={busyId === r._id} className="btn btn-ghost btn-sm text-danger">
                      Cancel team
                    </button>
                  )}
                  {!r.team && CANCELLABLE.includes(r.status) && !started(r) && (
                    <button type="button" onClick={() => cancel(r)} disabled={busyId === r._id} className="btn btn-ghost btn-sm text-danger">
                      {r.status === "waitlisted" ? "Leave waitlist" : "Cancel registration"}
                    </button>
                  )}
                  {!["waitlisted", "cancelled"].includes(r.status) && (
                  <button
                    onClick={() =>
                      downloadCertificate(
                        r._id
                      )
                    }
                    disabled={
                      r.certificateStatus &&
                      !r.certificateStatus.canDownload
                    }
                    title={
                      r.certificateStatus?.reason ||
                      ""
                    }
                    className="btn btn-primary btn-sm"
                  >
                    Download
                    Certificate
                  </button>
                  )}

                  {r.status ===
                    "attended" &&
                    !r.feedback && (
                      <button
                        onClick={() =>
                          setSelectedRegistration(
                            r._id
                          )
                        }
                        className="btn btn-success btn-sm"
                      >
                        Give
                        Feedback
                      </button>
                    )}

                  {r.feedback && (
                    <span className="rounded-md bg-success-soft px-3 py-1.5 text-xs font-medium text-success">
                      Feedback
                      Submitted
                      ⭐
                      {
                        r
                          .feedback
                          .rating
                      }
                    </span>
                  )}
                </div>
              </div>

              <div className="rounded-lg bg-surface-2 p-2">
                {["waitlisted", "cancelled"].includes(r.status) ? (
                  <div className="flex h-28 items-center justify-center px-2 text-center text-xs text-muted">
                    {r.status === "waitlisted" ? "QR issued when you get a place" : "Cancelled"}
                  </div>
                ) : r.qrPngDataUrl ? (
                  <img
                    src={
                      r.qrPngDataUrl
                    }
                    alt="QR"
                    className="mx-auto h-28 w-28"
                  />
                ) : (
                  <div className="flex h-28 items-center justify-center text-xs text-muted">
                    No QR
                  </div>
                )}
              </div>
            </div>
          </div>
        ))}

        {!items.length && (
          <p className="text-sm text-muted">
            No
            registrations
            yet.
          </p>
        )}
      </div>

      {selectedRegistration && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-xl rounded-2xl border border-line bg-surface p-6 shadow-2xl">
            <h2 className="mb-4 text-2xl text-fg">
              Event
              Feedback
            </h2>

            <p className="mb-3 text-muted">
              Rate your
              experience
            </p>

            {/* Stars */}
            <div className="mb-6 flex gap-2">
              {[1, 2, 3, 4, 5].map(
                (
                  star
                ) => (
                  <button
                    key={
                      star
                    }
                    type="button"
                    onClick={() =>
                      setRating(
                        star
                      )
                    }
                    className="text-4xl transition hover:scale-110"
                  >
                    {star <=
                    rating
                      ? "⭐"
                      : "☆"}
                  </button>
                )
              )}
            </div>

            {/* Feedback */}
            <label className="field-label mb-2">
              Share your
              feedback
            </label>

            <textarea
              rows={4}
              value={comment}
              onChange={(
                e
              ) =>
                setComment(
                  e
                    .target
                    .value
                )
              }
              placeholder="Tell us about your experience..."
              className="input w-full"
            />

            {/* Liked Most */}
            <input
              type="text"
              placeholder="What did you like most?"
              value={
                likedMost
              }
              onChange={(
                e
              ) =>
                setLikedMost(
                  e
                    .target
                    .value
                )
              }
              className="input mt-4 w-full"
            />

            {/* Suggestions */}
            <textarea
              rows={3}
              placeholder="Suggestions for improvement"
              value={
                suggestions
              }
              onChange={(
                e
              ) =>
                setSuggestions(
                  e
                    .target
                    .value
                )
              }
              className="input mt-4 w-full"
            />

            <div className="mt-6 flex gap-3">
              <button
                onClick={
                  submitFeedback
                }
                className="btn btn-primary"
              >
                Submit
                Feedback
              </button>

              <button
                onClick={
                  resetForm
                }
                className="btn btn-ghost text-muted"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
