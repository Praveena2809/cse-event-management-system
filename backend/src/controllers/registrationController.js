// import crypto from "crypto";
// import QRCode from "qrcode";
// import { asyncHandler } from "../utils/asyncHandler.js";
// import { Subevent } from "../models/Subevent.js";
// import { Registration } from "../models/Registration.js";
// import { Payment } from "../models/Payment.js";
// import { Attendance } from "../models/Attendance.js";
// import { Feedback } from "../models/Feedback.js";
// import { Certificate } from "../models/Certificate.js";
// import { razorpay } from "../config/razorpay.js";
// import { generateCertificatePdfBuffer } from "../utils/certificatePdf.js";

// const buildApiUrl = (path = "/") => {
//   const base = process.env.API_URL || `http://localhost:${process.env.PORT || 5000}`;
//   return `${base}${path}`;
// };

// export const registerForSubevent = asyncHandler(async (req, res) => {
//   const { subeventId } = req.params;
//   const subevent = await Subevent.findById(subeventId).populate("event", "name");
//   if (!subevent) {
//     res.status(404);
//     throw new Error("Subevent not found");
//   }
//   if (subevent.status !== "approved") {
//     res.status(400);
//     throw new Error("Registrations are allowed only for approved subevents");
//   }

//   const count = await Registration.countDocuments({ subevent: subeventId, status: { $ne: "cancelled" } });
//   if (subevent.maxParticipants && count >= subevent.maxParticipants) {
//     res.status(400);
//     throw new Error("Registrations closed: maximum participants reached");
//   }

//   const qrToken = crypto.randomBytes(16).toString("hex");
//   const qrText = JSON.stringify({ qrToken });
//   const qrPngDataUrl = await QRCode.toDataURL(qrText, { width: 240, margin: 1 });

//   const registration = await Registration.create({
//     participant: req.user._id,
//     subevent: subeventId,
//     qrToken,
//     qrPngDataUrl,
//     status: subevent.entryFee > 0 ? "payment_pending" : "registered",
//   });

//   // If paid event, create Razorpay order
//   let order;
//   if (subevent.entryFee > 0) {
//     const amount = Math.round(Number(subevent.entryFee) * 100); // paise
//     const instance = razorpay();
//     order = await instance.orders.create({
//       amount,
//       currency: "INR",
//       receipt: `reg_${registration._id}`,
//       notes: { subeventId: String(subeventId), participantId: String(req.user._id) },
//     });

//     const payment = await Payment.create({
//       registration: registration._id,
//       participant: req.user._id,
//       amount: Number(subevent.entryFee),
//       currency: "INR",
//       status: "created",
//       razorpayOrderId: order.id,
//     });
//     registration.payment = payment._id;
//     await registration.save();
//   }

//   res.status(201).json({
//     registration,
//     razorpay: order
//       ? { keyId: process.env.RAZORPAY_KEY_ID, orderId: order.id, amount: order.amount, currency: order.currency }
//       : null,
//   });
// });

// export const verifyRazorpayPayment = asyncHandler(async (req, res) => {
//   const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body;
//   if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
//     res.status(400);
//     throw new Error("Missing razorpay fields");
//   }

//   const payment = await Payment.findOne({ razorpayOrderId: razorpay_order_id });
//   if (!payment) {
//     res.status(404);
//     throw new Error("Payment record not found");
//   }

//   const secret = process.env.RAZORPAY_KEY_SECRET;
//   const body = `${razorpay_order_id}|${razorpay_payment_id}`;
//   const expected = crypto.createHmac("sha256", secret).update(body).digest("hex");

//   if (expected !== razorpay_signature) {
//     payment.status = "failed";
//     await payment.save();
//     res.status(400);
//     throw new Error("Payment verification failed");
//   }

//   payment.status = "paid";
//   payment.razorpayPaymentId = razorpay_payment_id;
//   payment.razorpaySignature = razorpay_signature;
//   await payment.save();

//   const registration = await Registration.findById(payment.registration);
//   if (registration) {
//     registration.status = "paid";
//     await registration.save();
//   }

//   res.json({ message: "Payment verified", registrationId: registration?._id });
// });

// export const myRegistrations = asyncHandler(async (req, res) => {
//   const regs = await Registration.find({ participant: req.user._id })
//     .populate({ path: "subevent", populate: [{ path: "event", select: "name date" }, { path: "venue" }] })
//     .sort({ createdAt: -1 });
//   res.json({ registrations: regs });
// });

// // Coordinator: QR scan -> mark attendance
// export const markAttendanceByQr = asyncHandler(async (req, res) => {
//   const { qrToken } = req.body;
//   if (!qrToken) {
//     res.status(400);
//     throw new Error("qrToken is required");
//   }

//   const registration = await Registration.findOne({ qrToken }).populate("subevent");
//   if (!registration) {
//     res.status(404);
//     throw new Error("Invalid QR");
//   }

//   if (registration.status === "attended") {
//     return res.json({ message: "Already marked", registration });
//   }

//   // For paid events, ensure payment done
//   if (registration.status === "payment_pending") {
//     res.status(400);
//     throw new Error("Payment pending");
//   }

//   registration.status = "attended";
//   registration.attendedAt = new Date();
//   registration.checkedInBy = req.user._id;
//   await registration.save();

//   await Attendance.findOneAndUpdate(
//     { registration: registration._id },
//     { registration: registration._id, markedBy: req.user._id, markedAt: new Date() },
//     { upsert: true, new: true }
//   );

//   res.json({ message: "Attendance marked", registration });
// });

// export const submitFeedback = asyncHandler(async (req, res) => {
//   const { registrationId } = req.params;
//   const { rating, comment } = req.body;
//   const reg = await Registration.findById(registrationId);
//   if (!reg) {
//     res.status(404);
//     throw new Error("Registration not found");
//   }
//   if (String(reg.participant) !== String(req.user._id)) {
//     res.status(403);
//     throw new Error("You can only submit feedback for your registrations");
//   }

//   const feedback = await Feedback.findOneAndUpdate(
//     { registration: registrationId },
//     { rating, comment },
//     { upsert: true, new: true }
//   );
//   res.json({ feedback });
// });

// export const downloadCertificate = asyncHandler(async (req, res) => {
//   const { registrationId } = req.params;
//   const reg = await Registration.findById(registrationId)
//     .populate("participant", "name")
//     .populate({
//       path: "subevent",
//       populate: [{ path: "event", select: "name date" }],
//     });
//   if (!reg) {
//     res.status(404);
//     throw new Error("Registration not found");
//   }
//   if (String(reg.participant?._id || reg.participant) !== String(req.user._id)) {
//     res.status(403);
//     throw new Error("You can only download your own certificate");
//   }

//   const sub = reg.subevent;
//   const isWorkshop = sub.type === "workshop";
//   const isCompetitive = sub.type === "competitive";

//   let certificateType = "attendee";
//   let position;

//   if (isWorkshop) {
//     if (reg.status !== "attended") {
//       res.status(400);
//       throw new Error("Workshop certificate is available only for attendees");
//     }
//   // } else if (isCompetitive) {
//   // Must have attended
//   if (reg.status !== "attended") {
//     res.status(400);
//     throw new Error(
//       "Certificate available only for attendees"
//     );
//   }

//   const isWinner =
//     String(sub.winnerRegistration || "") ===
//     String(reg._id);

//   const isRunner =
//     String(sub.runnerRegistration || "") ===
//     String(reg._id);

//   // Winner certificate
//   if (isWinner) {
//     certificateType = "winner";
//     position = "1st";
//   }

//   // Runner certificate
//   else if (isRunner) {
//     certificateType = "runner";
//     position = "2nd";
//   }

//   // Everyone else gets attendee certificate
//   else {
//     certificateType = "attendee";
//     position = undefined;
//   }
// }

//   let cert = await Certificate.findOne({ registration: reg._id });
//   if (!cert) {
//     cert = await Certificate.create({
//       registration: reg._id,
//       certificateType,
//       position,
//       verificationToken: crypto.randomBytes(16).toString("hex"),
//     });
//   }

//   const verificationUrl = buildApiUrl(`/api/registrations/certificates/verify/${cert.verificationToken}`);
//   const dateText = new Date(sub.event.date).toLocaleDateString("en-IN");

//   const pdfBuffer = await generateCertificatePdfBuffer({
//     participantName: reg.participant.name,
//     eventName: sub.event.name,
//     subeventName: sub.name,
//     certificateType,
//     position,
//     dateText,
//     verificationUrl,
//   });

//   res.setHeader("Content-Type", "application/pdf");
//   res.setHeader("Content-Disposition", `attachment; filename="certificate-${reg._id}.pdf"`);
//   res.end(pdfBuffer);
// });

// export const verifyCertificate = asyncHandler(async (req, res) => {
//   const { token } = req.params;
//   const cert = await Certificate.findOne({ verificationToken: token }).populate({
//     path: "registration",
//     populate: [
//       { path: "participant", select: "name email" },
//       { path: "subevent", populate: [{ path: "event", select: "name date" }] },
//     ],
//   });
//   if (!cert) {
//     res.status(404);
//     throw new Error("Invalid certificate");
//   }

//   res.json({
//     valid: true,
//     certificateType: cert.certificateType,
//     position: cert.position,
//     issuedAt: cert.issuedAt,
//     participant: cert.registration.participant,
//     event: cert.registration.subevent.event,
//     subevent: { name: cert.registration.subevent.name, type: cert.registration.subevent.type },
//   });
// });

import crypto from "crypto";
import QRCode from "qrcode";
import { asyncHandler } from "../utils/asyncHandler.js";
import { Subevent } from "../models/Subevent.js";
import { Registration } from "../models/Registration.js";
import { Payment } from "../models/Payment.js";
import { Attendance } from "../models/Attendance.js";
import { Feedback } from "../models/Feedback.js";
import { Certificate } from "../models/Certificate.js";
import { razorpay } from "../config/razorpay.js";
import { generateCertificatePdfBuffer } from "../utils/certificatePdf.js";
import { Event } from "../models/Event.js";
import { User } from "../models/User.js";
import { sendEmail } from "../utils/email.js";
import { Venue } from "../models/Venue.js";
import { getOrIssueCertificate, sendCertificatePdf } from "../utils/certificateService.js";
import { evaluateCertificateEligibility } from "../utils/certificateEligibility.js";
import { canManageSubevent, isValidId, loadManagedSubevent } from "../utils/eventAccess.js";
import { newQr, promoteFromWaitlist, seatsTaken, waitlistPosition } from "../utils/waitlist.js";
import { waitlistJoinedTemplate } from "../templates/emailTemplates.js";
import { audienceBlocker } from "../utils/eligibility.js";
const buildApiUrl = (path = "/") => {
  const base =
    process.env.API_URL ||
    `http://localhost:${process.env.PORT || 5000}`;

  return `${base}${path}`;
};


export const registerForSubevent =
  asyncHandler(async (req, res) => {
    const { subeventId } =
      req.params;

    // const subevent =
    //   await Subevent.findById(
    //     subeventId
    //   ).populate(
    //     "event",
    //     "name"
    //   );
    const subevent =
    await Subevent.findById(
      subeventId
    )
      .populate(
        "event",
        "name date"
      )
     
    if (!subevent) {
      res.status(404);
      throw new Error(
        "Subevent not found"
      );
    }
    //
// Eligibility Check
//
// Eligibility Check

const participant =
  await User.findById(
    req.user._id
  );


// Prevent coordinators from registering
// for their own events

if (
  subevent.createdBy &&
  subevent.createdBy.toString() ===
    req.user._id.toString()
) {
  res.status(400);

  throw new Error(
    "You cannot register for an event you created"
  );
}

if (
  ["coordinator", "head_coordinator"].includes(participant.role) &&
  subevent.eventManager &&
  subevent.eventManager === participant.name
) {
  res.status(400);

  throw new Error(
    "Event managers cannot register for their own events"
  );
}
if (
  subevent.eligibility &&
  subevent.eligibility.length > 0 &&
  // external guests are not students: year limits do not apply to them
  // (whether they may register at all is decided by the event's audience)
  participant.participantType !== "external"
) {
  const studentYear =
    String(participant.year);

  if (
    !subevent.eligibility.includes(
      studentYear
    )
  ) {
    res.status(400);

    throw new Error(
      "You are not eligible for this event"
    );
  }
}


    if (subevent.team?.enabled) {
      res.status(400);
      throw new Error("This is a team event: the team leader registers the whole team");
    }

    // NEW: block registrations if coordinator closed it
    if (
      subevent
        .registrationsClosed
    ) {
      res.status(400);
      throw new Error(
        "Registrations closed by coordinator"
      );
    }

    // NEW: block registrations after event ends
    const now =
      new Date();

    if (
      new Date(
        subevent.endAt
      ) < now
    ) {
      res.status(400);
      throw new Error(
        "Event ended. Registrations closed."
      );
    }

    if (
      subevent.status !==
      "approved"
    ) {
      res.status(400);
      throw new Error(
        "Registrations are allowed only for approved subevents"
      );
    }
//
// NEW: block cancelled / unapproved events
//
const event =
  await Event.findById(
    subevent.event
  );

if (
  !event ||
  event.deletedAt ||
  subevent.deletedAt ||
  event.status !==
    "approved"
) {
  res.status(400);

  throw new Error(
    "Registrations unavailable for this event"
  );
}
// who may register (CSE only / CEG only / open to other colleges)
const audienceReason = audienceBlocker(participant, event);
if (audienceReason) {
  res.status(403);
  throw new Error(audienceReason);
}
    // prevent duplicate registration
    // one record per student per sub-event: a cancelled one is reactivated
    const existing = await Registration.findOne({ participant: req.user._id, subevent: subeventId });
    if (existing && existing.status !== "cancelled") {
      res.status(400);
      throw new Error(
        existing.status === "waitlisted" ? "You are already on the waitlist for this event" : "Already registered for this event"
      );
    }

    // Full? Offer the waitlist (the client re-sends with joinWaitlist: true)
    const full = subevent.maxParticipants && (await seatsTaken(subeventId)) >= subevent.maxParticipants;
    if (full && !req.body?.joinWaitlist) {
      res.status(409);
      return res.json({
        message: "This session is full. You can join the waitlist and we'll move you in if a place opens up.",
        code: "FULL",
        waitlist: true,
      });
    }

    const { qrToken, qrPngDataUrl } = await newQr();
    const fields = {
      participant: req.user._id,
      subevent: subeventId,
      qrToken,
      qrPngDataUrl,
      status: full ? "waitlisted" : subevent.entryFee > 0 ? "payment_pending" : "registered",
      waitlistedAt: full ? new Date() : null,
      promotedAt: null,
      cancelledAt: null,
      attendedAt: null,
      payment: undefined,
      // a reused record may carry an earlier team's link
      team: undefined,
    };
    let registration;
    if (existing) {
      existing.set(fields);
      registration = await existing.save();
    } else {
      registration = await Registration.create(fields);
    }

    if (full) {
      const position = await waitlistPosition(registration);
      const me = await User.findById(req.user._id).select("name email").lean();
      if (me?.email) {
        sendEmail({
          to: me.email,
          subject: `Waitlisted: ${subevent.name}`,
          html: waitlistJoinedTemplate({ name: me.name, subeventName: subevent.name, position }),
        }).catch(() => {});
      }
      return res.status(201).json({ registration, waitlisted: true, position });
    }
      // Send registration confirmation email
try {
  const participant =
    await User.findById(
      req.user._id
    );

  const eventDate =
    subevent.event?.date
      ? new Date(
          subevent.event.date
        ).toLocaleDateString(
          "en-IN",
          {
            weekday: "long",
            day: "numeric",
            month: "long",
            year: "numeric",
          }
        )
      : "TBA";

  const eventTime =
    subevent.startAt
      ? new Date(
          subevent.startAt
        ).toLocaleTimeString(
          "en-IN",
          {
            hour: "2-digit",
            minute:
              "2-digit",
          }
        )
      : "TBA";

  const venueName =
    subevent.venue
      ?.name || "TBA";

  const qrBase64 =
    qrPngDataUrl.replace(
      /^data:image\/png;base64,/,
      ""
    );
    await sendEmail({
      to: participant.email,
    
      subject: `🎉 Registration Confirmed - ${subevent.name}`,
    
      html: `
      <div style="
        font-family: Arial, sans-serif;
        background:#f4f6f9;
        padding:30px;
      ">
    
        <div style="
          max-width:650px;
          margin:auto;
          background:white;
          border-radius:16px;
          overflow:hidden;
          box-shadow:0 4px 15px rgba(0,0,0,0.1);
        ">
    
          <div style="
            background:#1e3a8a;
            color:white;
            padding:25px;
            text-align:center;
          ">
            <h1>
              🎉 Registration Successful
            </h1>
    
            <p>
              CSEA Event Management
            </p>
          </div>
    
          <div style="padding:30px;">
    
            <p>
              Hello
              <b>${participant.name}</b>,
            </p>
    
            <p>
              You have successfully
              registered for the event.
            </p>
    
            <div style="
              background:#f8fafc;
              border:1px solid #e5e7eb;
              border-radius:12px;
              padding:20px;
            ">
    
              <h2>
                ${subevent.name}
              </h2>
    
              <p>
                <b>📌 Main Event:</b>
                ${
                  subevent.event
                    ?.name
                }
              </p>
    
              <p>
                <b>📅 Date:</b>
                ${eventDate}
              </p>
    
              <p>
                <b>⏰ Time:</b>
                ${eventTime}
              </p>
    
              <p>
                <b>📍 Venue:</b>
                ${
                  subevent
                    .venue?.name ||
                  "TBA"
                }
              </p>
    
              <p>
                <b>🏢 Venue Details:</b>
                ${
                  subevent
                    .venue
                    ?.location ||
                  "Campus Venue"
                }
              </p>
    
              <p>
                <b>💰 Entry Fee:</b>
                ₹${
                  subevent.entryFee ||
                  0
                }
              </p>
    
              <p>
                <b>🆔 Registration ID:</b>
                ${
                  registration._id
                }
              </p>
            </div>
    
            <br>
    
            <div style="
              background:#eff6ff;
              border-left:4px solid #2563eb;
              padding:15px;
              border-radius:8px;
            ">
    
  <h3>
  👨‍💼 Event Manager Details
</h3>

<p>
  <b>Name:</b>
  ${
    subevent.eventManager ||
    "Event Manager"
  }
</p>

<p>
  <b>Phone:</b>
  ${
    subevent.managerPhone ||
    "N/A"
  }
</p>

            </div>
    
            <br>
    
            <h3>
              📲 Attendance QR
            </h3>
    
            <p>
              Please show this QR
              during attendance.
            </p>
    
            <div style="
              text-align:center;
            ">
              <img
                src="cid:eventqr"
                width="220"
              />
            </div>
    
            <br>
    
            <div style="
              background:#fff7ed;
              border:1px solid #fdba74;
              padding:18px;
              border-radius:10px;
            ">
    
              <h3>
                ⚠ Important Instructions
              </h3>
    
              <ul>
                <li>
                  Arrive
                  <b>
                    15 minutes early
                  </b>
                </li>
    
                <li>
                  Bring your
                  <b>
                    college ID card
                  </b>
                </li>
    
                <li>
                  Keep your QR ready
                  for attendance
                </li>
    
                <li>
                  Any reschedule or
                  cancellation will
                  be informed by email
                </li>
              </ul>
            </div>
    
            <br>
    
            <p>
              Regards,<br>
              <b>
                CSEA Event
                Management Team
              </b>
            </p>
    
          </div>
        </div>
      </div>
      `,
    
      attachments: [
        {
          filename:
            "event-qr.png",
          content:
            qrBase64,
          encoding:
            "base64",
          cid: "eventqr",
        },
      ],
    });

} catch (error) {
  console.log(
    "Registration email failed:",
    error.message
  );
}
      await User.findByIdAndUpdate(
        req.user._id,
        {
          $inc: { points: 2 },
        }
      );
    let order;

    if (
      subevent.entryFee >
      0
    ) {
      const amount =
        Math.round(
          Number(
            subevent.entryFee
          ) * 100
        );

      const instance =
        razorpay();

      order =
        await instance.orders.create(
          {
            amount,
            currency:
              "INR",
            receipt: `reg_${registration._id}`,
            notes: {
              subeventId:
                String(
                  subeventId
                ),
              participantId:
                String(
                  req.user
                    ._id
                ),
            },
          }
        );

      const payment =
        await Payment.create(
          {
            registration:
              registration._id,
            participant:
              req.user
                ._id,
            amount:
              Number(
                subevent.entryFee
              ),
            currency:
              "INR",
            status:
              "created",
            razorpayOrderId:
              order.id,
          }
        );

      registration.payment =
        payment._id;

      await registration.save();
    }

    res.status(201).json(
      {
        registration,
        razorpay:
          order
            ? {
                keyId:
                  process
                    .env
                    .RAZORPAY_KEY_ID,
                orderId:
                  order.id,
                amount:
                  order.amount,
                currency:
                  order.currency,
              }
            : null,
      }
    );
  });


// export const registerForSubevent =
//   asyncHandler(async (req, res) => {
//     const { subeventId } = req.params;

//     const subevent =
//       await Subevent.findById(
//         subeventId
//       ).populate("event", "name");

//     if (!subevent) {
//       res.status(404);
//       throw new Error(
//         "Subevent not found"
//       );
      
//     }
    

//     if (
//       subevent.status !==
//       "approved"
//     ) {
//       res.status(400);
//       throw new Error(
//         "Registrations are allowed only for approved subevents"
//       );
//     }

//     const count =
//       await Registration.countDocuments(
//         {
//           subevent: subeventId,
//           status: {
//             $ne: "cancelled",
//           },
//         }
//       );

//     if (
//       subevent.maxParticipants &&
//       count >=
//         subevent.maxParticipants
//     ) {
//       res.status(400);
//       throw new Error(
//         "Registrations closed: maximum participants reached"
//       );
//     }

//     const qrToken =
//       crypto
//         .randomBytes(16)
//         .toString("hex");

//     const qrText =
//       JSON.stringify({
//         qrToken,
//       });

//     const qrPngDataUrl =
//       await QRCode.toDataURL(
//         qrText,
//         {
//           width: 240,
//           margin: 1,
//         }
//       );

//     const registration =
//       await Registration.create({
//         participant:
//           req.user._id,
//         subevent:
//           subeventId,
//         qrToken,
//         qrPngDataUrl,
//         status:
//           subevent.entryFee > 0
//             ? "payment_pending"
//             : "registered",
//       });

//     let order;

//     if (
//       subevent.entryFee > 0
//     ) {
//       const amount =
//         Math.round(
//           Number(
//             subevent.entryFee
//           ) * 100
//         );

//       const instance =
//         razorpay();

//       order =
//         await instance.orders.create(
//           {
//             amount,
//             currency: "INR",
//             receipt: `reg_${registration._id}`,
//             notes: {
//               subeventId:
//                 String(
//                   subeventId
//                 ),
//               participantId:
//                 String(
//                   req.user._id
//                 ),
//             },
//           }
//         );

//       const payment =
//         await Payment.create({
//           registration:
//             registration._id,
//           participant:
//             req.user._id,
//           amount:
//             Number(
//               subevent.entryFee
//             ),
//           currency: "INR",
//           status: "created",
//           razorpayOrderId:
//             order.id,
//         });

//       registration.payment =
//         payment._id;

//       await registration.save();
//     }

//     res.status(201).json({
//       registration,
//       razorpay: order
//         ? {
  //           keyId:
  //             process.env
  //               .RAZORPAY_KEY_ID,
  //           orderId:
  //             order.id,
  //           amount:
  //             order.amount,
  //           currency:
  //             order.currency,
  //         }
  //       : null,
  //   });
  // });

/** Razorpay's checkout signature: HMAC-SHA256(order_id|payment_id, key secret). */
const validRazorpaySignature = (orderId, paymentId, signature) => {
  const secret = process.env.RAZORPAY_KEY_SECRET;
  if (!secret || typeof signature !== "string") return false;
  const expected = crypto.createHmac("sha256", secret).update(`${orderId}|${paymentId}`).digest("hex");
  const a = Buffer.from(expected);
  const b = Buffer.from(signature);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
};

export const verifyRazorpayPayment = asyncHandler(async (req, res) => {
  const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body || {};
  if (![razorpay_order_id, razorpay_payment_id, razorpay_signature].every((v) => typeof v === "string" && v)) {
    res.status(400);
    throw new Error("Incomplete payment details");
  }
  const payment = await Payment.findOne({ razorpayOrderId: razorpay_order_id });
  // unknown orders and other people's orders look the same
  if (!payment || String(payment.participant) !== String(req.user._id)) {
    res.status(404);
    throw new Error("Payment record not found");
  }
  if (!validRazorpaySignature(razorpay_order_id, razorpay_payment_id, razorpay_signature)) {
    payment.status = "failed";
    await payment.save();
    res.status(400);
    throw new Error("Payment could not be verified");
  }
  payment.status = "paid";
  payment.razorpayPaymentId = razorpay_payment_id;
  payment.razorpaySignature = razorpay_signature;
  await payment.save();

  const registration = await Registration.findById(payment.registration);
  if (registration && registration.status === "payment_pending") {
    registration.status = "paid";
    registration.payment = payment._id;
    await registration.save();
    await User.updateOne({ _id: req.user._id }, { $inc: { points: 2 } });
    // a team pays once: the leader's payment confirms every member
    if (registration.team?.isLeader) {
      const members = await Registration.find({
        "team.leaderRegistration": registration._id,
        _id: { $ne: registration._id },
        status: "payment_pending",
      }).select("participant");
      await Registration.updateMany(
        { _id: { $in: members.map((m) => m._id) } },
        { $set: { status: "paid", payment: payment._id } }
      );
      await User.updateMany({ _id: { $in: members.map((m) => m.participant).filter(Boolean) } }, { $inc: { points: 2 } });
    }
  }
  res.json({ message: "Payment verified" });
});

/**
 * Starts (or restarts) payment for one of the user's payment_pending
 * registrations, e.g. after a waitlist promotion or a closed checkout.
 */
export const payForRegistration = asyncHandler(async (req, res) => {
  if (!isValidId(req.params.id)) {
    res.status(404);
    throw new Error("Registration not found");
  }
  const registration = await Registration.findOne({ _id: req.params.id, participant: req.user._id }).populate("subevent");
  if (!registration) {
    res.status(404);
    throw new Error("Registration not found");
  }
  if (registration.status !== "payment_pending") {
    res.status(400);
    throw new Error("This registration does not need a payment");
  }
  if (registration.team && !registration.team.isLeader) {
    res.status(400);
    throw new Error("Your team leader pays the entry fee for the whole team");
  }
  const fee = Number(registration.subevent?.entryFee || 0);
  if (!(fee > 0)) {
    res.status(400);
    throw new Error("This event has no entry fee");
  }
  const amount = Math.round(fee * 100);
  const order = await razorpay().orders.create({
    amount,
    currency: "INR",
    receipt: `reg_${registration._id}_${Date.now().toString(36)}`.slice(0, 40),
    notes: { subeventId: String(registration.subevent._id), participantId: String(req.user._id) },
  });
  const payment = await Payment.create({
    registration: registration._id,
    participant: req.user._id,
    amount: fee,
    currency: "INR",
    status: "created",
    razorpayOrderId: order.id,
  });
  registration.payment = payment._id;
  await registration.save();
  res.json({
    razorpay: { keyId: process.env.RAZORPAY_KEY_ID, orderId: order.id, amount, currency: "INR" },
  });
});

/**
 * The student cancels their own registration or leaves the waitlist (before
 * the session starts). Paid registrations need the coordinator (refunds).
 * A freed seat goes to the next person on the waitlist.
 */
export const cancelMyRegistration = asyncHandler(async (req, res) => {
  if (!isValidId(req.params.id)) {
    res.status(404);
    throw new Error("Registration not found");
  }
  const registration = await Registration.findOne({ _id: req.params.id, participant: req.user._id }).populate(
    "subevent",
    "name startAt"
  );
  if (!registration) {
    res.status(404);
    throw new Error("Registration not found");
  }
  if (registration.team?.leaderRegistration) {
    res.status(400);
    throw new Error(
      registration.team.isLeader
        ? "Cancel the whole team from My Registrations (team leader)"
        : "Ask your team leader to cancel the team registration"
    );
  }
  if (!["registered", "payment_pending", "waitlisted"].includes(registration.status)) {
    res.status(400);
    throw new Error(
      registration.status === "paid"
        ? "Paid registrations can only be cancelled by the event coordinator (for the refund)"
        : `A ${registration.status.replace(/_/g, " ")} registration cannot be cancelled`
    );
  }
  if (registration.subevent?.startAt && new Date(registration.subevent.startAt) <= new Date()) {
    res.status(400);
    throw new Error("This session has already started");
  }
  const heldSeat = registration.status !== "waitlisted";
  const updated = await Registration.findOneAndUpdate(
    { _id: registration._id, status: registration.status },
    { $set: { status: "cancelled", cancelledAt: new Date() } },
    { returnDocument: "after" }
  );
  if (!updated) {
    res.status(409);
    throw new Error("The registration changed. Refresh and try again.");
  }
  if (heldSeat && registration.status === "registered") {
    await User.updateOne({ _id: req.user._id, points: { $gte: 2 } }, { $inc: { points: -2 } });
  }
  const promoted = heldSeat ? await promoteFromWaitlist(registration.subevent._id) : [];
  res.json({
    message: heldSeat ? "Registration cancelled" : "You left the waitlist",
    promoted: promoted.length,
  });
});

  export const myRegistrations =
  asyncHandler(
    async (req, res) => {
      const regs =
        await Registration.find(
          {
            participant:
              req.user._id,
          }
        )
          .populate({
            path:
              "subevent",
            populate: [
              {
                path:
                  "event",
                select:
                  "name date",
              },
              {
                path:
                  "venue",
              },
            ],
          })
          .sort({
            createdAt: -1,
          })
          .lean();

      for (const reg of regs) {
        const feedback =
          await Feedback.findOne(
            {
              registration:
                reg._id,
            }
          );

        reg.feedback =
          feedback || null;

        // Certificate eligibility summary (backend re-checks on download)
        if (reg.subevent) {
          const attendanceCount =
            await Attendance.countDocuments({
              registration: reg._id,
            });
          const eligibility =
            evaluateCertificateEligibility({
              registration: reg,
              subevent: reg.subevent,
              attendanceCount,
            });
          reg.certificateStatus = {
            issued: !!reg.certificate,
            // already-issued certificates always remain downloadable
            canDownload: !!reg.certificate || eligibility.eligible,
            reason: eligibility.eligible ? "" : eligibility.reason,
            attendancePercentage: eligibility.attendancePercentage,
            test: eligibility.test,
          };
        }
      }

      for (const reg of regs) {
        if (reg.status === "waitlisted") reg.waitlistPosition = await waitlistPosition(reg);
      }
      res.json({
        registrations:
          regs,
      });
    }
  );
// export const myRegistrations =
//   asyncHandler(async (req, res) => {
//     const regs =
//       await Registration.find({
//         participant:
//           req.user._id,
//       })
//         .populate({
//           path: "subevent",
//           populate: [
//             {
//               path: "event",
//               select:
//                 "name date",
//             },
//             {
//               path: "venue",
//             },
//           ],
//         })
//         .sort({
//           createdAt: -1,
//         });

  //   res.json({
  //     registrations: regs,
  //   });
  // });

/* NEW: Coordinator gets registrations
for a subevent to choose winner/runner */
export const getSubeventRegistrations =
  asyncHandler(async (req, res) => {
    const {
      subeventId,
    } = req.params;

    // Only the event's managers, HOD and admin may see participant data
    await loadManagedSubevent(req, res, subeventId, {
      allowAdmin: true,
    });

    const filter = {
      subevent:
        subeventId,
      status: {
        $in: [
          "registered",
          "paid",
          "attended",
        ],
      },
    };

    // ?type=guest | student
    if (req.query.type === "guest") filter.isGuest = true;
    if (req.query.type === "student") filter.isGuest = { $ne: true };

    const registrations =
      await Registration.find(filter)
        .select("-guestAccessTokenHash")
        .populate(
          "participant",
          "name email registerNumber"
        );

    res.json({
      registrations,
    });
  });

// export const markAttendanceByQr =
//   asyncHandler(async (req, res) => {
//     const { qrToken } =
//       req.body;

//     const registration =
//       await Registration.findOne(
//         { qrToken }
//       ).populate(
//         "subevent"
//       );

//     if (!registration) {
//       res.status(404);
//       throw new Error(
//         "Invalid QR"
//       );
//     }

//     registration.status =
//       "attended";

//     registration.attendedAt =
//       new Date();

//     registration.checkedInBy =
//       req.user._id;

//     await registration.save();
// // Get parent event
// const event =
//   await Event.findById(
//     registration.event
//   );

// const now =
//   new Date();

// // Attendance manually closed
// if (
//   !event?.attendanceEnabled
// ) {
//   res.status(400);

//   throw new Error(
//     "Attendance is closed by coordinator"
//   );
// }

// // Attendance expired
// if (
//   event.attendanceEnd &&
//   now >
//     new Date(
//       event.attendanceEnd
//     )
// ) {
//   res.status(400);

//   throw new Error(
//     "Attendance window closed"
//   );
// }

//     await Attendance.findOneAndUpdate(
//       {
//         registration:
//           registration._id,
//       },
//       {
//         registration:
//           registration._id,
//         markedBy:
//           req.user._id,
//         markedAt:
//           new Date(),
//       },
//       {
//         upsert: true,
//         new: true,
//       }
//     );

  //   res.json({
  //     message:
  //       "Attendance marked",
  //     registration,
  //   });
  // });
  export const markAttendanceByQr =
  asyncHandler(async (req, res) => {
    const {
      qrToken,
      sessionNumber,
    } = req.body;
    if (
      !sessionNumber ||
      Number(sessionNumber) < 1
    ) {
      res.status(400);
    
      throw new Error(
        "Valid session number is required"
      );
    }
    // const registration =
    //   await Registration.findOne(
    //     { qrToken }
    //   ).populate(
    //     "subevent"
    //   );
    const registration =
  await Registration.findOne(
    { qrToken }
  ).populate({
    path: "subevent",
    populate: {
      path: "event",
    },
  });

    if (!registration) {
      res.status(404);
      throw new Error(
        "Invalid QR"
      );
    }
    // Only the event's team (creator, co-coordinators, sub-event creator)
    // or a head coordinator may check people in.
    // event team, or a volunteer given the attendance task for this
    // registration's event (checked by volunteerQrAccess)
    const volunteerOk =
      req.volunteerAccess && String(req.volunteerAccess.subevent?._id) === String(registration.subevent?._id);
    if (!volunteerOk && !canManageSubevent(req.user, registration.subevent, registration.subevent?.event)) {
      res.status(403);
      throw new Error("You can only mark attendance for events you manage");
    }
    if (registration.status === "payment_pending") {
      res.status(400);
      throw new Error("Payment pending");
    }
    if (!["registered", "paid", "attended"].includes(registration.status)) {
      res.status(400);
      throw new Error("This registration is not active");
    }
    if (
      Number(sessionNumber) >
      registration.subevent.totalSessions
    ) {
      res.status(400);
    
      throw new Error(
        "Invalid session number"
      );
    }
    // if (
    //   registration.status ===
    //   "attended"
    // ) {
    //   return res.status(400).json({
    //     message:
    //       "Attendance already marked",
    //   });
    // }
    // Get parent event
    // const event =
    //   await Event.findById(
    //     registration.event
    //   );
    const event =
  registration.subevent
    .event;

    const now =
      new Date();

    // Attendance closed
    if (
      !event?.attendanceEnabled
    ) {
      res.status(400);

      throw new Error(
        "Attendance is closed by coordinator"
      );
    }

    // Attendance expired
    // if (
    //   event.attendanceEnd &&
    //   now >
    //     new Date(
    //       event.attendanceEnd
    //     )
    // ) {
    //   res.status(400);

    //   throw new Error(
    //     "Attendance window closed"
    //   );
    // }

    // Mark registration attended
    // registration.status =
    //   "attended";

    // registration.attendedAt =
    //   new Date();

    // registration.checkedInBy =
    //   req.user._id;

    // await registration.save();
    // await User.findByIdAndUpdate(
    //   registration.participant,
    //   {
    //     $inc: { points: 5 },
    //   }
    // );
    // Save attendance record
    // await Attendance.findOneAndUpdate(
    //   {
    //     registration:
    //       registration._id,
    //   },
    //   {
    //     registration:
    //       registration._id,
    //     markedBy:
    //       req.user._id,
    //     markedAt:
    //       new Date(),
    //   },
    //   {
    //     upsert: true,
    //     new: true,
    //   }
    // );
    const existingAttendance =
  await Attendance.findOne({
    registration:
      registration._id,

    sessionNumber,
  });

if (existingAttendance) {
  return res.status(400).json({
    message:
      `Attendance already marked for Session ${sessionNumber}`,
  });
}
    const attendance =
    await Attendance.findOneAndUpdate(
  {
    registration:
      registration._id,
  
    sessionNumber,
  },
  {
    registration:
      registration._id,
  
    sessionNumber,
  
    markedBy:
      req.user._id,
  
    markedAt:
      new Date(),
  },
  {
    upsert: true,
    new: true,
  }
  );
  // Guests are temporary participants: no leaderboard points
  if (registration.participant) {
    await User.findByIdAndUpdate(
      registration.participant,
      {
        $inc: { points: 5 },
      }
    );
  }
  registration.status = "attended";

if (!registration.attendedAt) {
  registration.attendedAt = new Date();
}

await registration.save();
  res.json({
    message:
      `Attendance marked for Session ${sessionNumber}`,
  
    attendance,
  });
  });
// export const submitFeedback =
//   asyncHandler(async (req, res) => {
//     const {
//       registrationId,
//     } = req.params;

//     const {
//       rating,
//       comment,
//     } = req.body;

//     const feedback =
//       await Feedback.findOneAndUpdate(
//         {
//           registration:
//             registrationId,
//         },
//         {
//           rating,
//           comment,
//         },
//         {
//           upsert: true,
//           new: true,
//         }
//       );

  //   res.json({
  //     feedback,
  //   });
  // });
  // export const submitFeedback =
  // asyncHandler(async (req, res) => {
  //   const { registrationId } =
  //     req.params;

  //   const {
  //     rating,
  //     organizationRating,
  //     contentRating,
  //     venueRating,
  //     likedMost,
  //     suggestions,
  //     comment,
  //   } = req.body;
  //   const cleanComment =
  //   comment?.trim();
  //   const registration =
  //     await Registration.findById(
  //       registrationId
  //     ).populate("subevent");

  //   if (!registration) {
  //     res.status(404);
  //     throw new Error(
  //       "Registration not found"
  //     );
  //   }

  //   // only own registration
  //   if (
  //     String(
  //       registration.participant
  //     ) !==
  //     String(req.user._id)
  //   ) {
  //     res.status(403);
  //     throw new Error(
  //       "Unauthorized"
  //     );
  //   }

  //   // must attend event
  //   if (
  //     registration.status !==
  //     "attended"
  //   ) {
  //     res.status(400);
  //     throw new Error(
  //       "You can only give feedback after attending"
  //     );
  //   }

  //   // already submitted
  //   const existing =
  //     await Feedback.findOne({
  //       registration:
  //         registrationId,
  //     });

  //   if (existing) {
  //     res.status(400);
  //     throw new Error(
  //       "Feedback already submitted"
  //     );
  //   }
    // if (!rating) {
    //   res.status(400);
    //   throw new Error(
    //     "Rating required"
    //   );
    // }
    // const feedback =
    //   await Feedback.create({
    //     registration:
    //       registrationId,

    //     participant:
    //       req.user._id,

    //     subevent:
    //       registration.subevent
    //         ._id,

    //     rating,
    //     organizationRating,
  //       contentRating,
  //       venueRating,
  //       likedMost,
  //       suggestions,
  //       comment: cleanComment,
  //     });

  //   res.json({
  //     message:
  //       "Feedback submitted",
  //     feedback,
  //   });
  // });
  
export const submitFeedback =
  asyncHandler(
    async (req, res) => {
      const {
        registrationId,
      } = req.params;

      const {
        rating,
        comment,
        likedMost,
        suggestions,
      } = req.body;

      const registration =
        await Registration.findById(
          registrationId
        );

      if (
        !registration
      ) {
        res.status(404);
        throw new Error(
          "Registration not found"
        );
      }

      if (
        registration.participant.toString() !==
        req.user._id.toString()
      ) {
        res.status(403);
        throw new Error(
          "Not authorized"
        );
      }

      if (
        registration.status !==
        "attended"
      ) {
        res.status(400);
        throw new Error(
          "You can only give feedback after attending"
        );
      }

      // prevent duplicate feedback
      const existing =
        await Feedback.findOne(
          {
            registration:
              registrationId,
          }
        );

      if (
        existing
      ) {
        res.status(400);
        throw new Error(
          "Feedback already submitted"
        );
      }

      const feedback =
        await Feedback.create(
          {
            participant:
              req.user
                ._id,

            registration:
              registrationId,

            subevent:
              registration.subevent,

            rating,

            comment:
              comment ||
              "",

            likedMost:
              likedMost ||
              "",

            suggestions:
              suggestions ||
              "",
          }
        );

      registration.feedback =
        feedback._id;

      await registration.save();

      res.status(201).json({
        message:
          "Feedback submitted successfully",
        feedback,
      });
    }
  );


export const downloadCertificate =
  asyncHandler(async (req, res) => {
    const { registrationId } = req.params;

    if (!isValidId(registrationId)) {
      res.status(400);
      throw new Error("Invalid registration id");
    }

    const reg = await Registration.findById(registrationId).select("participant isGuest");

    if (!reg) {
      res.status(404);
      throw new Error("Registration not found");
    }

    // Users may only download their own certificates
    if (reg.isGuest || String(reg.participant) !== String(req.user._id)) {
      res.status(403);
      throw new Error("You can only download your own certificates");
    }

    // Eligibility (attendance, workshop test, winner/runner) is checked
    // by the certificate service before any new certificate is generated.
    const { cert } = await getOrIssueCertificate(registrationId);

    await sendCertificatePdf(res, cert, registrationId);
  });

export const verifyCertificate =
  asyncHandler(async (req, res) => {
    const { token } =
      req.params;

    const cert =
      typeof token === "string" && /^[a-f0-9]{16,64}$/i.test(token)
        ? await Certificate.findOne({ verificationToken: token }).lean()
        : null;

    if (!cert) return res.json({ valid: false });
    // only what is printed on the certificate
    res.json({
      valid: true,
      type: "participation",
      certificateType: cert.certificateType,
      position: cert.position || "",
      issuedAt: cert.issuedAt,
      name: cert.snapshot?.participantName || "",
      event: cert.snapshot?.eventName || "",
      subevent: cert.snapshot?.subeventName || "",
      dateText: cert.snapshot?.dateText || "",
      // same shape as before, without internal ids
      certificate: {
        certificateType: cert.certificateType,
        position: cert.position || "",
        issuedAt: cert.issuedAt,
        snapshot: cert.snapshot || {},
      },
    });
  });
  // export const getEventFeedbacks =
  // asyncHandler(
  //   async (req, res) => {
  //     const { subeventId } =
  //       req.params;

  //     const subevent =
  //       await Subevent.findById(
  //         subeventId
  //       );

  //     if (!subevent) {
  //       res.status(404);
  //       throw new Error(
  //         "Event not found"
  //       );
  //     }

  //     // coordinator only
  //     const isCoordinator =
  //       String(
  //         subevent.coordinator
  //       ) ===
  //       String(req.user._id);

  //     const isHod =
  //       req.user.role ===
  //       "hod";

  //     if (
  //       !isCoordinator &&
  //       !isHod
  //     ) {
  //       res.status(403);
  //       throw new Error(
  //         "Unauthorized"
  //       );
  //     }

  //     const feedbacks =
  //       await Feedback.find({
  //         subevent:
  //           subeventId,
  //       })
  //         .populate(
  //           "participant",
  //           "name email"
  //         )
  //         .sort({
  //           createdAt: -1,
  //         });

  //     const average =
  //       feedbacks.length
  //         ? (
  //             feedbacks.reduce(
  //               (a, b) =>
  //                 a +
  //                 b.rating,
  //               0
  //             ) /
  //             feedbacks.length
  //           ).toFixed(1)
  //         : 0;

  //     res.json({
  //       averageRating:
  //         average,
  //       total:
  //         feedbacks.length,
  //       feedbacks,
  //     });
  //   }
  // );
  // export const getEventFeedbacks =
  // asyncHandler(
  //   async (req, res) => {
  //     const { subeventId } =
  //       req.params;

  //     const feedbacks =
  //       await Feedback.find({
  //         subevent:
  //           subeventId,
  //       })
  //         .populate(
  //           "participant",
  //           "name email"
  //         )
  //         .sort({
  //           createdAt: -1,
  //         });

  //     const average =
  //       feedbacks.length
  //         ? (
  //             feedbacks.reduce(
  //               (sum, f) =>
  //                 sum +
  //                 f.rating,
  //               0
  //             ) /
  //             feedbacks.length
  //           ).toFixed(1)
  //         : 0;

  //     res.json({
  //       averageRating:
  //         average,
  //       total:
  //         feedbacks.length,
  //       feedbacks,
  //     });
  //   }
  // );
  export const getEventFeedbacks =
  asyncHandler(
    async (req, res) => {
      const { subeventId } =
        req.params;

      const feedbacks =
        await Feedback.find({
          subevent:
            subeventId,
        })
          .populate(
            "participant",
            "name email"
          )
          .lean();

      const averageRating =
        feedbacks.length
          ? (
              feedbacks.reduce(
                (
                  sum,
                  f
                ) =>
                  sum +
                  (f.rating ||
                    0),
                0
              ) /
              feedbacks.length
            ).toFixed(1)
          : 0;

      res.json({
        averageRating,
        total:
          feedbacks.length,
        feedbacks,
      });
    }
  );
/* ===========================
   MANUAL ATTENDANCE (roll call)
=========================== */

// Registrations that hold a seat and can be marked present
// (same set the QR scanner accepts).
const MARKABLE_STATUSES = ["registered", "paid", "attended"];
// Sub-events that are running (a cancellation request keeps it running).
const LIVE_SUBEVENT_STATUSES = ["approved", "cancel_requested"];
const ATTENDANCE_POINTS = 5;

const parseSessionNumber = (raw, subevent, res) => {
  const n = Number(raw);
  const total = Math.max(1, Number(subevent.totalSessions) || 1);
  if (!Number.isInteger(n) || n < 1 || n > total) {
    res.status(400);
    throw new Error(`Session must be a whole number from 1 to ${total}`);
  }
  return n;
};

// One participant row with the details a coordinator needs at the door.
const attendanceRow = (reg, marks) => {
  const p = reg.participant || {};
  const g = reg.guest || {};
  const sessions = {};
  for (const m of marks) {
    sessions[m.sessionNumber] = {
      markedAt: m.markedAt,
      markedBy: m.markedBy?.name || null,
    };
  }
  return {
    _id: reg._id,
    status: reg.status,
    isGuest: !!reg.isGuest,
    name: (reg.isGuest ? g.name : p.name) || (reg.guestPurgedAt ? "(guest details removed)" : "Unknown"),
    email: (reg.isGuest ? g.email : p.email) || null,
    phone: (reg.isGuest ? g.phone : p.phone) || null,
    registerNumber: reg.isGuest ? null : p.registerNumber || null,
    department: reg.isGuest ? null : p.department || null,
    year: reg.isGuest ? null : p.year ?? null,
    section: reg.isGuest ? null : p.section || null,
    collegeName: (reg.isGuest ? g.collegeName : p.collegeName) || null,
    teamName: reg.team?.name || null,
    isTeamLeader: !!reg.team?.isLeader,
    registeredAt: reg.createdAt,
    certificateIssued: !!reg.certificate,
    sessions,
  };
};

/**
 * GET /registrations/subevent/:subeventId/attendance
 * Everyone holding a seat in the sub-event, with their details and which
 * sessions they were marked present for. Managers, HOD and admin may view.
 */
export const getAttendanceSheet = asyncHandler(async (req, res) => {
  // a volunteer given the attendance task (checked by volunteerSubeventAccess)
  const { subevent, event } =
    req.volunteerAccess ||
    (await loadManagedSubevent(req, res, req.params.subeventId, {
      allowAdmin: true,
    }));

  const regs = await Registration.find({
    subevent: subevent._id,
    status: { $in: MARKABLE_STATUSES },
  })
    .select("participant status isGuest guest guestPurgedAt team certificate createdAt")
    .populate("participant", "name email phone registerNumber department year section collegeName")
    .lean();

  const marks = await Attendance.find({ registration: { $in: regs.map((r) => r._id) } })
    .select("registration sessionNumber markedAt markedBy")
    .populate("markedBy", "name")
    .lean();
  const byReg = new Map();
  for (const m of marks) {
    const key = String(m.registration);
    if (!byReg.has(key)) byReg.set(key, []);
    byReg.get(key).push(m);
  }

  const participants = regs
    .map((r) => ({
      ...attendanceRow(r, byReg.get(String(r._id)) || []),
      // nobody ticks themselves present (the server refuses it for volunteers)
      isSelf: !!r.participant?._id && String(r.participant._id) === String(req.user._id),
    }))
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: "base" }));

  const canMark =
    !subevent.deletedAt &&
    LIVE_SUBEVENT_STATUSES.includes(subevent.status) &&
    req.user.role !== "admin" &&
    req.user.role !== "hod";

  res.json({
    subevent: {
      _id: subevent._id,
      name: subevent.name,
      status: subevent.status,
      startAt: subevent.startAt,
      endAt: subevent.endAt,
      venue: subevent.venue
        ? (await Venue.findById(subevent.venue).select("name").lean())?.name || null
        : null,
      totalSessions: Math.max(1, Number(subevent.totalSessions) || 1),
      isTeamEvent: !!subevent.team?.enabled,
    },
    event: event ? { _id: event._id, name: event.name } : null,
    canMark,
    participants,
  });
});

/**
 * PUT /registrations/:id/attendance  { sessionNumber, present }
 * Ticks a registered participant present (or clears a mistaken tick) for
 * one session. Same rules and points as the QR scanner; repeating the same
 * request changes nothing.
 */
export const setManualAttendance = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!isValidId(id)) {
    res.status(400);
    throw new Error("Invalid registration id");
  }
  if (typeof req.body?.present !== "boolean") {
    res.status(400);
    throw new Error("present must be true or false");
  }
  const present = req.body.present;

  const registration = await Registration.findById(id);
  if (!registration) {
    res.status(404);
    throw new Error("Registration not found");
  }
  const { subevent } = req.volunteerAccess || (await loadManagedSubevent(req, res, registration.subevent));
  if (String(subevent._id) !== String(registration.subevent)) {
    res.status(403);
    throw new Error("You can only mark attendance for events you manage");
  }
  if (subevent.deletedAt || !LIVE_SUBEVENT_STATUSES.includes(subevent.status)) {
    res.status(400);
    throw new Error("Attendance can only be taken for an approved sub-event");
  }
  const sessionNumber = parseSessionNumber(req.body.sessionNumber, subevent, res);

  if (registration.status === "payment_pending") {
    res.status(400);
    throw new Error("Payment pending");
  }
  if (!MARKABLE_STATUSES.includes(registration.status)) {
    res.status(400);
    throw new Error("This registration is not active");
  }

  let changed = false;

  if (present) {
    try {
      // Checked first so a repeat never double-counts, even before the
      // unique index exists; the index still catches two clicks racing.
      if (await Attendance.exists({ registration: registration._id, sessionNumber })) {
        const dup = new Error("already marked");
        dup.code = 11000;
        throw dup;
      }
      await Attendance.create({
        registration: registration._id,
        sessionNumber,
        markedBy: req.user._id,
        markedAt: new Date(),
      });
      changed = true;
    } catch (err) {
      // Already marked (another tab or the QR scanner got there first)
      if (err?.code !== 11000) throw err;
    }
    if (changed) {
      if (registration.participant) {
        await User.updateOne({ _id: registration.participant }, { $inc: { points: ATTENDANCE_POINTS } });
      }
      registration.status = "attended";
      if (!registration.attendedAt) registration.attendedAt = new Date();
      registration.checkedInBy = req.user._id;
      await registration.save();
    }
  } else {
    if (registration.certificate || (await Certificate.exists({ registration: registration._id }))) {
      res.status(400);
      throw new Error("A certificate was already issued for this participant, so attendance can't be removed");
    }
    const removed = await Attendance.findOneAndDelete({ registration: registration._id, sessionNumber });
    if (removed) {
      changed = true;
      if (registration.participant) {
        // take back the points, never below zero
        const took = await User.updateOne(
          { _id: registration.participant, points: { $gte: ATTENDANCE_POINTS } },
          { $inc: { points: -ATTENDANCE_POINTS } }
        );
        if (!took.modifiedCount) {
          await User.updateOne({ _id: registration.participant, points: { $gt: 0 } }, { $set: { points: 0 } });
        }
      }
      const remaining = await Attendance.countDocuments({ registration: registration._id });
      if (remaining === 0 && registration.status === "attended") {
        const paid =
          registration.payment && (await Payment.exists({ _id: registration.payment, status: "paid" }));
        registration.status = paid ? "paid" : "registered";
        registration.attendedAt = undefined;
        registration.checkedInBy = undefined;
        await registration.save();
      }
    }
  }

  const mark = present
    ? await Attendance.findOne({ registration: registration._id, sessionNumber }).populate("markedBy", "name").lean()
    : null;

  res.json({
    message: present
      ? changed
        ? `Marked present for session ${sessionNumber}`
        : `Already marked present for session ${sessionNumber}`
      : changed
        ? `Attendance removed for session ${sessionNumber}`
        : `Not marked for session ${sessionNumber}`,
    changed,
    registrationId: registration._id,
    status: registration.status,
    sessionNumber,
    present,
    mark: mark ? { markedAt: mark.markedAt, markedBy: mark.markedBy?.name || null } : null,
  });
});
