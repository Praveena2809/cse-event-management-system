export const registrationEmailTemplate = ({
    name,
    eventName,
    date,
    time,
    venue,
  }) => {
    return `
    <div style="font-family: Arial; padding:20px;">
      <h2>🎉 Event Registration Successful</h2>
  
      <p>Hello <b>${name}</b>,</p>
  
      <p>You have successfully registered for:</p>
  
      <div style="
        border:1px solid #ddd;
        padding:15px;
        border-radius:10px;
        background:#f9f9f9;
      ">
        <h3>${eventName}</h3>
  
        <p><b>📅 Date:</b> ${date}</p>
        <p><b>⏰ Time:</b> ${time}</p>
        <p><b>📍 Venue:</b> ${venue}</p>
      </div>
  
      <p>
        Please use the attached QR image for attendance.
      </p>
  
      <br>
  
      <p>
        Regards,<br>
        <b>CSEA Event Management Team</b>
      </p>
    </div>
    `;
  };
  // ---- Coordinator applications -------------------------------------------
  const esc = (v) =>
    String(v ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");

  const box = (inner, bg = "#f9f9f9") => `
      <div style="border:1px solid #ddd; padding:15px; border-radius:10px; background:${bg};">
        ${inner}
      </div>`;

  const signoff = `
      <br/>
      <p>
        Regards,<br/>
        <b>CSEA Event Management Team</b><br/>
        Department of CSE, College of Engineering Guindy, Anna University
      </p>`;

  export const coordinatorApplicationSubmittedTemplate = ({ name, position, appliedAt, statusUrl }) => `
    <div style="font-family: Arial; padding:20px;">
      <h2>📨 Coordinator Application Received</h2>
      <p>Hello <b>${esc(name)}</b>,</p>
      <p>We have received your application to become a coordinator. The HOD will review it shortly.</p>
      ${box(`
        <p><b>Position:</b> ${esc(position)}</p>
        <p><b>Submitted:</b> ${esc(appliedAt)}</p>
        <p><b>Status:</b> Pending approval</p>`)}
      ${statusUrl ? `<p>You can track the status any time: <a href="${esc(statusUrl)}">${esc(statusUrl)}</a></p>` : ""}
      ${signoff}
    </div>`;

  export const coordinatorApprovalTemplate = ({ name, position, dashboardUrl, remarks }) => `
    <div style="font-family: Arial; padding:20px;">
      <h2>✅ Coordinator Application Approved</h2>
      <p>Hello <b>${esc(name)}</b>,</p>
      <p>
        Congratulations! Your application${position ? ` for <b>${esc(position)}</b>` : ""} has been
        approved by the HOD and you have been granted <b>coordinator access</b>.
      </p>
      ${box(`
        <p>Sign in with your existing student credentials to open the <b>Coordinator Dashboard</b>,
        where you can propose events, manage sessions, take attendance and issue certificates.</p>
        ${dashboardUrl ? `<p><a href="${esc(dashboardUrl)}">Open the Coordinator Dashboard</a></p>` : ""}
        ${remarks ? `<p><b>HOD remarks:</b> ${esc(remarks)}</p>` : ""}`)}
      ${signoff}
    </div>`;

  export const coordinatorRejectionTemplate = ({ name, reason, position }) => `
    <div style="font-family: Arial; padding:20px;">
      <h2>Coordinator Application Update</h2>
      <p>Hello <b>${esc(name)}</b>,</p>
      <p>
        Your coordinator application${position ? ` for <b>${esc(position)}</b>` : ""} has been reviewed
        by the HOD and was not approved this time.
      </p>
      ${box(`<p><b>HOD remarks:</b> ${esc(reason)}</p>`, "#fff3f3")}
      <p>You may address the remarks above and apply again from your dashboard.</p>
      ${signoff}
    </div>`;

  export const eventApprovalTemplate = ({
    coordinatorName,
    eventName,
    eventType,
    date,
    venue,
  }) => {
    return `
    <div style="font-family: Arial; padding:20px;">
      <h2>✅ Event Proposal Approved</h2>
  
      <p>Hello <b>${coordinatorName}</b>,</p>
  
      <p>
        Your event proposal has been
        <b>approved by the HOD</b>.
      </p>
  
      <div style="
        border:1px solid #ddd;
        padding:15px;
        border-radius:10px;
        background:#f9f9f9;
      ">
        <h3>${eventName}</h3>
  
        <p>
          <b>Type:</b> ${eventType}
        </p>
  
        <p>
          <b>Date:</b> ${date}
        </p>
  
        <p>
          <b>Venue:</b> ${venue}
        </p>
      </div>
  
      <br/>
  
      <p>
        You may now begin managing registrations
        and participants for the event.
      </p>
  
      <br/>
  
      <p>
        Regards,<br/>
        <b>CSEA Event Management Team</b>
      </p>
    </div>
    `;
  };
  
  export const eventRejectionTemplate = ({
    coordinatorName,
    eventName,
    reason,
  }) => {
    return `
    <div style="font-family: Arial; padding:20px;">
      <h2>❌ Event Proposal Rejected</h2>
  
      <p>Hello <b>${coordinatorName}</b>,</p>
  
      <p>
        Your event proposal for
        <b>${eventName}</b>
        was not approved by the HOD.
      </p>
  
      <div style="
        border:1px solid #ddd;
        padding:15px;
        border-radius:10px;
        background:#fff3f3;
      ">
        <p>
          <b>Reason:</b> ${reason}
        </p>
      </div>
  
      <br/>
  
      <p>
        Please review the feedback and
        resubmit if necessary.
      </p>
  
      <br/>
  
      <p>
        Regards,<br/>
        <b>CSEA Event Management Team</b>
      </p>
    </div>
    `;
  };
/* =========================================================
   GUEST REGISTRATION / ANNOUNCEMENT EMAILS
   (all user-supplied values are HTML-escaped)
   ========================================================= */

export const escapeHtml = (value) =>
  String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

const guestShell = (title, body) => `
  <div style="font-family: Arial, sans-serif; background:#f4f6f9; padding:30px;">
    <div style="max-width:650px; margin:auto; background:white; border-radius:16px; overflow:hidden; box-shadow:0 4px 15px rgba(0,0,0,0.1);">
      <div style="background:#1e3a8a; color:white; padding:25px; text-align:center;">
        <h1 style="margin:0;">${title}</h1>
        <p style="margin:6px 0 0;">CSEA Event Management</p>
      </div>
      <div style="padding:30px;">
        ${body}
        <br>
        <p>Regards,<br><b>CSEA Event Management Team</b></p>
      </div>
    </div>
  </div>`;

export const guestRegistrationTemplate = ({
  name,
  collegeName,
  subeventName,
  eventName,
  dateText,
  timeText,
  venueName,
  registrationId,
  accessUrl,
}) =>
  guestShell(
    "🎉 Guest Registration Successful",
    `
    <p>Hello <b>${escapeHtml(name)}</b> (${escapeHtml(collegeName)}),</p>
    <p>You have been registered as a <b>guest participant</b> for:</p>
    <div style="background:#f8fafc; border:1px solid #e5e7eb; border-radius:12px; padding:20px;">
      <h2 style="margin-top:0;">${escapeHtml(subeventName)}</h2>
      <p><b>📌 Main Event:</b> ${escapeHtml(eventName)}</p>
      <p><b>📅 Date:</b> ${escapeHtml(dateText)}</p>
      <p><b>⏰ Time:</b> ${escapeHtml(timeText)}</p>
      <p><b>📍 Venue:</b> ${escapeHtml(venueName)}</p>
      <p><b>🆔 Registration ID:</b> ${escapeHtml(registrationId)}</p>
    </div>
    <h3>📲 Attendance QR</h3>
    <p>Please show this QR code during attendance.</p>
    <div style="text-align:center;"><img src="cid:eventqr" width="220" /></div>
    <div style="background:#eff6ff; border-left:4px solid #2563eb; padding:15px; border-radius:8px; margin-top:16px;">
      <p style="margin-top:0;"><b>🔐 Your private guest access link</b></p>
      <p>Use this link to view your registration, QR code, announcements and certificate. You do not need an account. Do not share it.</p>
      <p><a href="${escapeHtml(accessUrl)}">${escapeHtml(accessUrl)}</a></p>
    </div>
    <div style="background:#fff7ed; border:1px solid #fdba74; padding:18px; border-radius:10px; margin-top:16px;">
      <h3 style="margin-top:0;">⚠ Important</h3>
      <ul>
        <li>Arrive <b>15 minutes early</b> and bring your <b>college ID card</b></li>
        <li>Your guest details are kept only for a limited period after the event</li>
      </ul>
    </div>`
  );

export const guestAccessLinkTemplate = ({ name, subeventName, accessUrl }) =>
  guestShell(
    "🔐 Your Guest Access Link",
    `
    <p>Hello <b>${escapeHtml(name)}</b>,</p>
    <p>Here is a new access link for your guest registration for <b>${escapeHtml(subeventName)}</b>. Any previous link no longer works.</p>
    <p><a href="${escapeHtml(accessUrl)}">${escapeHtml(accessUrl)}</a></p>
    <p>If you did not request this, you can ignore this email.</p>`
  );

export const guestAnnouncementTemplate = ({ title, message, scopeName, senderName }) =>
  guestShell(
    "📢 Event Announcement",
    `
    <p>A new announcement was posted for <b>${escapeHtml(scopeName)}</b>:</p>
    <div style="background:#fffbeb; border:1px solid #fcd34d; border-radius:12px; padding:20px;">
      <h2 style="margin-top:0;">${escapeHtml(title)}</h2>
      <p style="white-space:pre-line;">${escapeHtml(message)}</p>
      <p style="color:#64748b; font-size:13px;">— ${escapeHtml(senderName)}</p>
    </div>
    <p>You can also see all announcements using the guest access link from your registration email.</p>`
  );

/* ------------------------------------------------------------------ */
/* Head coordinator appointments and department announcements          */
/* ------------------------------------------------------------------ */

const fmtDay = (d) =>
  d ? new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" }) : "";

const hcBox = (inner, bg = "#f9f9f9") =>
  `<div style="border:1px solid #ddd; padding:15px; border-radius:10px; background:${bg};">${inner}</div>`;

const hcSignoff = `
  <p style="margin-top:24px;">Regards,<br><b>Head of Department</b><br>
  Department of Computer Science &amp; Engineering<br>
  College of Engineering Guindy, Anna University</p>`;

export const headCoordinatorAppointedTemplate = ({ name, appointedBy, termEnd, remarks, dashboardUrl }) => `
  <div style="font-family: Arial, sans-serif; padding:20px; color:#111;">
    <h2>You have been appointed Head Coordinator</h2>
    <p>Hello <b>${escapeHtml(name)}</b>,</p>
    <p>The HOD${appointedBy ? ` (${escapeHtml(appointedBy)})` : ""} has appointed you as a
    <b>Head Coordinator</b> of the CSE department events.</p>
    ${hcBox(`
      <p style="margin:0 0 6px;">As a head coordinator you can oversee all department events,
      edit or archive any event, monitor registrations and attendance, view all coordinators
      and send announcements.</p>
      <p style="margin:0;"><b>Term:</b> from today${termEnd ? ` until ${escapeHtml(fmtDay(termEnd))}` : " until further notice"}</p>
      ${remarks ? `<p style="margin:6px 0 0;"><b>Remarks:</b> ${escapeHtml(remarks)}</p>` : ""}
    `)}
    ${dashboardUrl ? `<p><a href="${escapeHtml(dashboardUrl)}">Open the head coordinator dashboard</a></p>` : ""}
    ${hcSignoff}
  </div>`;

export const headCoordinatorEndedTemplate = ({ name, reason, remarks, dashboardUrl }) => `
  <div style="font-family: Arial, sans-serif; padding:20px; color:#111;">
    <h2>Head Coordinator appointment ${reason === "completed" ? "completed" : "ended"}</h2>
    <p>Hello <b>${escapeHtml(name)}</b>,</p>
    <p>${
      reason === "completed"
        ? "Your term as a Head Coordinator has ended."
        : "The HOD has revoked your Head Coordinator appointment."
    } You remain a <b>Coordinator</b>: your events, registrations and coordinator
    history are unchanged.</p>
    ${remarks ? hcBox(`<p style="margin:0;"><b>Remarks:</b> ${escapeHtml(remarks)}</p>`) : ""}
    ${dashboardUrl ? `<p><a href="${escapeHtml(dashboardUrl)}">Open the coordinator dashboard</a></p>` : ""}
    <p>Thank you for your service to the department.</p>
    ${hcSignoff}
  </div>`;

export const departmentAnnouncementTemplate = ({ title, message, senderName, senderRole, audienceLabel, url }) => `
  <div style="font-family: Arial, sans-serif; padding:20px; color:#111;">
    <p style="margin:0; color:#666; font-size:12px; text-transform:uppercase; letter-spacing:1px;">
      CSE department announcement${audienceLabel ? ` · ${escapeHtml(audienceLabel)}` : ""}
    </p>
    <h2 style="margin-top:8px;">${escapeHtml(title)}</h2>
    ${hcBox(`<p style="margin:0; white-space:pre-line;">${escapeHtml(message)}</p>`)}
    <p style="color:#555;">From <b>${escapeHtml(senderName)}</b>${senderRole ? ` (${escapeHtml(senderRole)})` : ""}</p>
    ${url ? `<p><a href="${escapeHtml(url)}">View it in your dashboard</a></p>` : ""}
    <p style="color:#888; font-size:12px;">College of Engineering Guindy, Anna University</p>
  </div>`;

export const eventChangedTemplate = ({ eventName, lines, editorName }) => `
  <div style="font-family: Arial, sans-serif; padding:20px; color:#111;">
    <h2>Event update: ${escapeHtml(eventName)}</h2>
    <p>You are registered for this event. The following details have changed:</p>
    ${hcBox(`<ul style="margin:0; padding-left:18px;">${lines.map((l) => `<li style="margin:4px 0;">${escapeHtml(l)}</li>`).join("")}</ul>`)}
    <p>Your registration is still valid. Please plan accordingly.</p>
    <p style="color:#555;">Updated by ${escapeHtml(editorName || "the organisers")}.</p>
    <p style="color:#888; font-size:12px;">CSE Department · College of Engineering Guindy, Anna University</p>
  </div>`;

export const coCoordinatorAssignedTemplate = ({ name, eventName, assignedBy, dashboardUrl }) => `
  <div style="font-family: Arial, sans-serif; padding:20px; color:#111;">
    <h2>You are now a co-coordinator of ${escapeHtml(eventName)}</h2>
    <p>Hello <b>${escapeHtml(name)}</b>,</p>
    <p>${escapeHtml(assignedBy)} has added you to the coordinating team for <b>${escapeHtml(eventName)}</b>.
    You can now manage its sub-events, registrations, attendance, winners and certificates from your coordinator dashboard.</p>
    ${dashboardUrl ? `<p><a href="${escapeHtml(dashboardUrl)}">Open My Events</a></p>` : ""}
    <p style="color:#888; font-size:12px;">CSE Department · College of Engineering Guindy, Anna University</p>
  </div>`;

export const waitlistPromotedTemplate = ({ name, subeventName, eventName, startAt, needsPayment, entryFee, url }) => `
  <div style="font-family: Arial, sans-serif; padding:20px; color:#111;">
    <h2>Good news — a spot opened up!</h2>
    <p>Hello <b>${escapeHtml(name)}</b>,</p>
    <p>You were on the waitlist for <b>${escapeHtml(subeventName)}</b>${eventName ? ` (${escapeHtml(eventName)})` : ""}
    and you now have a place.</p>
    ${hcBox(`
      <p style="margin:0;"><b>Starts:</b> ${escapeHtml(fmtDay(startAt))} ${startAt ? escapeHtml(new Date(startAt).toLocaleTimeString("en-IN", { timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit" })) : ""}</p>
      ${
        needsPayment
          ? `<p style="margin:8px 0 0;"><b>Action needed:</b> pay the entry fee of ₹${escapeHtml(entryFee)} from My Registrations to confirm your place.</p>`
          : `<p style="margin:8px 0 0;">Your registration is confirmed. Your attendance QR code is attached.</p><img src="cid:eventqr" alt="Attendance QR" width="180" height="180" style="margin-top:10px;" />`
      }
    `)}
    ${url ? `<p><a href="${escapeHtml(url)}">Open My Registrations</a></p>` : ""}
    <p style="color:#888; font-size:12px;">CSE Department · College of Engineering Guindy, Anna University</p>
  </div>`;

export const waitlistJoinedTemplate = ({ name, subeventName, position }) => `
  <div style="font-family: Arial, sans-serif; padding:20px; color:#111;">
    <h2>You're on the waitlist</h2>
    <p>Hello <b>${escapeHtml(name)}</b>,</p>
    <p><b>${escapeHtml(subeventName)}</b> is full, so you have joined its waitlist at position <b>#${escapeHtml(position)}</b>.</p>
    <p>If a place opens up you'll be moved in automatically and we'll email you. You can leave the waitlist any time from My Registrations.</p>
    <p style="color:#888; font-size:12px;">CSE Department · College of Engineering Guindy, Anna University</p>
  </div>`;

export const sessionReminderTemplate = ({ name, subeventName, eventName, startAt, venue, soon, url }) => `
  <div style="font-family: Arial, sans-serif; padding:20px; color:#111;">
    <h2>${soon ? "Starting in about an hour" : "Reminder: tomorrow"} — ${escapeHtml(subeventName)}</h2>
    <p>Hello <b>${escapeHtml(name || "there")}</b>,</p>
    <p>This is a reminder that <b>${escapeHtml(subeventName)}</b>${eventName ? ` (${escapeHtml(eventName)})` : ""} starts
    <b>${escapeHtml(new Date(startAt).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" }))}</b>.</p>
    ${hcBox(`<p style="margin:0;"><b>Venue:</b> ${escapeHtml(venue || "TBA")}</p>
      <p style="margin:6px 0 0;">Keep your attendance QR code ready${soon ? " and arrive a few minutes early" : ""}.</p>`)}
    ${url ? `<p><a href="${escapeHtml(url)}">View your registration</a></p>` : ""}
    <p style="color:#888; font-size:12px;">CSE Department · College of Engineering Guindy, Anna University</p>
  </div>`;

const FOOT = `<p style="color:#888; font-size:12px;">CSE Department · College of Engineering Guindy, Anna University</p>`;

export const advisorRequestTemplate = ({ advisorName, eventName, coordinatorName, url, resubmitted }) => `
  <div style="font-family: Arial, sans-serif; padding:20px; color:#111;">
    <h2>${resubmitted ? "Proposal resubmitted" : "Sign-off requested"}: ${escapeHtml(eventName)}</h2>
    <p>Hello <b>${escapeHtml(advisorName)}</b>,</p>
    <p>${escapeHtml(coordinatorName)} has named you as the faculty advisor for <b>${escapeHtml(eventName)}</b>.
    Please review the proposal and endorse it or ask for changes. It reaches the HOD once you endorse it.</p>
    ${url ? `<p><a href="${escapeHtml(url)}">Review the proposal</a></p>` : ""}
    ${FOOT}
  </div>`;

export const advisorDecisionTemplate = ({ name, eventName, advisorName, endorsed, remarks, url }) => `
  <div style="font-family: Arial, sans-serif; padding:20px; color:#111;">
    <h2>${endorsed ? "Endorsed" : "Changes requested"}: ${escapeHtml(eventName)}</h2>
    <p>Hello <b>${escapeHtml(name)}</b>,</p>
    <p>${escapeHtml(advisorName)} ${endorsed ? "endorsed your proposal. It is now with the HOD for approval." : "asked for changes before the proposal goes to the HOD."}</p>
    ${remarks ? hcBox(`<p style="margin:0;"><b>Remarks:</b> ${escapeHtml(remarks)}</p>`) : ""}
    ${url ? `<p><a href="${escapeHtml(url)}">Open My Events</a></p>` : ""}
    ${FOOT}
  </div>`;

export const teamRegistrationTemplate = ({ name, leaderName, teamName, subeventName, eventName, needsPayment, url }) => `
  <div style="font-family: Arial, sans-serif; padding:20px; color:#111;">
    <h2>You're on team ${escapeHtml(teamName)}</h2>
    <p>Hello <b>${escapeHtml(name)}</b>,</p>
    <p>${escapeHtml(leaderName)} registered team <b>${escapeHtml(teamName)}</b> for <b>${escapeHtml(subeventName)}</b>${eventName ? ` (${escapeHtml(eventName)})` : ""} and added you as a member.</p>
    ${needsPayment ? hcBox(`<p style="margin:0;">The entry fee is paid once by the team leader. Your place is confirmed when they pay.</p>`) : hcBox(`<p style="margin:0;">Your place is confirmed. Your attendance QR code is in My Registrations.</p>`)}
    ${url ? `<p><a href="${escapeHtml(url)}">Open My Registrations</a></p>` : ""}
    ${FOOT}
  </div>`;

export const volunteerDecisionTemplate = ({ name, slotTitle, eventName, accepted, url }) => `
  <div style="font-family: Arial, sans-serif; padding:20px; color:#111;">
    <h2>${accepted ? "Your volunteer request was accepted" : "Update on your volunteer request"}</h2>
    <p>Hello <b>${escapeHtml(name)}</b>,</p>
    <p>${
      accepted
        ? `You're volunteering as <b>${escapeHtml(slotTitle)}</b> at <b>${escapeHtml(eventName)}</b>. Any tasks the event team gives you will appear on your Volunteer page.`
        : `The event team couldn't take you on as <b>${escapeHtml(slotTitle)}</b> at <b>${escapeHtml(eventName)}</b> this time. Thank you for offering to help.`
    }</p>
    ${url ? `<p><a href="${escapeHtml(url)}">Open your Volunteer page</a></p>` : ""}
    ${FOOT}
  </div>`;

export const volunteerTasksTemplate = ({ name, eventName, tasks, url }) => `
  <div style="font-family: Arial, sans-serif; padding:20px; color:#111;">
    <h2>Your volunteer tasks for ${escapeHtml(eventName)}</h2>
    <p>Hello <b>${escapeHtml(name)}</b>,</p>
    <p>${
      tasks.length
        ? `The event team has asked you to help with: <b>${tasks.map(escapeHtml).join(" and ")}</b>. You can do this from your Volunteer page.`
        : "The event team has removed your volunteer tasks for this event."
    }</p>
    ${url ? `<p><a href="${escapeHtml(url)}">Open your Volunteer page</a></p>` : ""}
    ${FOOT}
  </div>`;

export const emailOtpTemplate = ({ name, code, minutes }) => `
  <div style="font-family: Arial, sans-serif; padding:20px; color:#111;">
    <h2>Your verification code</h2>
    <p>Hello <b>${escapeHtml(name)}</b>,</p>
    <p>Enter this code on the sign-up page to verify your email:</p>
    <p style="font-size:30px; letter-spacing:8px; font-weight:bold; font-family: 'Courier New', monospace; margin:18px 0;">${escapeHtml(code)}</p>
    <p>It expires in ${Number(minutes)} minutes. If you did not create an account, you can ignore this email.</p>
    <p style="color:#666; font-size:12px;">Never share this code with anyone.</p>
    ${FOOT}
  </div>`;
