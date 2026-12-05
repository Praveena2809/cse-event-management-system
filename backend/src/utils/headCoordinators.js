import { HeadCoordinatorAppointment } from "../models/HeadCoordinatorAppointment.js";
import { User } from "../models/User.js";
import { sendEmail } from "./email.js";
import { headCoordinatorEndedTemplate } from "../templates/emailTemplates.js";

/**
 * HEAD COORDINATOR ROLE TRANSITIONS
 * ---------------------------------
 *   coordinator      → head_coordinator   HOD appoints (appointHeadCoordinator)
 *   head_coordinator → coordinator        HOD revokes, or the term ends
 *
 * The appointment document is the source of truth and is never deleted, so
 * the history survives revocation. Role updates are conditional on the
 * current role, so a concurrent change can never promote/demote the wrong
 * user.
 */

const HOUR_MS = 60 * 60 * 1000;

export const clientUrl = (path) =>
  `${(process.env.CLIENT_URL || "http://localhost:5173").replace(/\/+$/, "")}${path}`;

// Emails never block or fail the request (sendEmail already logs failures).
export const notify = (mail) => {
  Promise.resolve()
    .then(() => sendEmail(mail))
    .catch(() => {});
};

/**
 * Ends an active appointment (revoked by the HOD or completed at term end)
 * and returns the user to the coordinator role. Returns the updated
 * appointment, or null if it was not active any more.
 */
export const endAppointment = async ({ appointmentId, status, by = null, remarks = "", now = new Date() }) => {
  const appointment = await HeadCoordinatorAppointment.findOneAndUpdate(
    { _id: appointmentId, status: "active" },
    { $set: { status, endedAt: now, endedBy: by, endRemarks: remarks } },
    { returnDocument: "after" }
  );
  if (!appointment) return null;

  // back to a regular coordinator: events, registrations and the coordinator
  // application are untouched
  await User.updateOne({ _id: appointment.user, role: "head_coordinator" }, { $set: { role: "coordinator" } });

  const user = await User.findById(appointment.user).select("name email").lean();
  if (user?.email) {
    notify({
      to: user.email,
      subject:
        status === "completed"
          ? "Your Head Coordinator term has ended - CSE Events"
          : "Head Coordinator appointment revoked - CSE Events",
      html: headCoordinatorEndedTemplate({
        name: user.name,
        reason: status,
        remarks,
        dashboardUrl: clientUrl("/dashboard/coordinator"),
      }),
    });
  }
  return appointment;
};

/** Completes every active appointment whose term has ended. */
export const expireHeadCoordinatorTerms = async (now = new Date()) => {
  const due = await HeadCoordinatorAppointment.find({
    status: "active",
    termEnd: { $ne: null, $lte: now },
  })
    .select("_id")
    .lean();
  let ended = 0;
  for (const a of due) {
    const r = await endAppointment({
      appointmentId: a._id,
      status: "completed",
      remarks: "Term ended",
      now,
    });
    if (r) ended += 1;
  }
  if (ended) console.log(`Head coordinator terms completed: ${ended}`);
  return ended;
};

/** Runs the term check at startup and then every hour. */
export const startHeadCoordinatorJob = () => {
  const run = () =>
    expireHeadCoordinatorTerms().catch((err) => console.error("Head coordinator job failed:", err.message));
  run();
  const timer = setInterval(run, HOUR_MS);
  timer.unref();
  return timer;
};
