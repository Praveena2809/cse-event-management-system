import crypto from "crypto";
import { Registration } from "../models/Registration.js";
import { Attendance } from "../models/Attendance.js";
import { Certificate } from "../models/Certificate.js";
import { CertificateTemplate } from "../models/CertificateTemplate.js";
import { evaluateCertificateEligibility } from "./certificateEligibility.js";
import {
  buildCertificateValues,
  generateCertificatePdfBuffer,
  generateTemplateCertificatePdfBuffer,
} from "./certificatePdf.js";
import { HttpError } from "./httpError.js";

const buildApiUrl = (path = "/") => {
  const base = process.env.API_URL || `http://localhost:${process.env.PORT || 5000}`;
  return `${base}${path}`;
};

export const registrantName = (reg) =>
  reg.isGuest ? reg.guest?.name || "Guest" : reg.participant?.name || "";

const loadRegistration = (registrationId) =>
  Registration.findById(registrationId)
    .populate("participant", "name")
    .populate({
      path: "subevent",
      populate: [{ path: "event", select: "name date certificateTemplate" }],
    });

const buildSnapshot = (reg) => ({
  participantName: registrantName(reg),
  eventName: reg.subevent.event?.name || "",
  subeventName: reg.subevent.name,
  dateText: reg.subevent.event?.date
    ? new Date(reg.subevent.event.date).toLocaleDateString("en-IN")
    : "",
});

/**
 * Returns the registration's certificate, issuing it if needed.
 *
 *  - Already-issued certificates stay valid and are always re-downloadable,
 *    rendered from their pinned template + frozen snapshot, even if the
 *    eligibility settings change later.
 *  - Generating a new certificate (first issue, or a type change such as
 *    attendee -> winner) always re-checks eligibility first.
 */
export const getOrIssueCertificate = async (registrationId) => {
  const reg = await loadRegistration(registrationId);
  if (!reg || !reg.subevent) throw new HttpError(404, "Registration not found");

  const attendanceCount = await Attendance.countDocuments({ registration: reg._id });
  const eligibility = evaluateCertificateEligibility({
    registration: reg,
    subevent: reg.subevent,
    attendanceCount,
  });

  let cert = await Certificate.findOne({ registration: reg._id });

  if (cert) {
    const typeChanged =
      eligibility.eligible &&
      (eligibility.certificateType !== cert.certificateType ||
        (eligibility.position || undefined) !== (cert.position || undefined));

    if (typeChanged) {
      // A new certificate is generated -> it was re-checked above.
      cert.certificateType = eligibility.certificateType;
      cert.position = eligibility.position;
      cert.template = reg.subevent.event?.certificateTemplate || null;
      cert.snapshot = buildSnapshot(reg);
      cert.issuedAt = new Date();
      await cert.save();
    } else if (!cert.snapshot?.participantName) {
      // Certificate issued before snapshots existed: freeze current values.
      cert.snapshot = buildSnapshot(reg);
      await cert.save();
    }
    return { cert, registration: reg, eligibility };
  }

  if (!eligibility.eligible) throw new HttpError(403, eligibility.reason);

  cert = await Certificate.create({
    registration: reg._id,
    certificateType: eligibility.certificateType,
    position: eligibility.position,
    verificationToken: crypto.randomBytes(16).toString("hex"),
    template: reg.subevent.event?.certificateTemplate || null,
    snapshot: buildSnapshot(reg),
  });

  await Registration.updateOne({ _id: reg._id }, { $set: { certificate: cert._id } });

  return { cert, registration: reg, eligibility };
};

export const certificateVerificationUrl = (cert) =>
  buildApiUrl(`/api/registrations/certificates/verify/${cert.verificationToken}`);

/** Renders an issued certificate with the template version it was pinned to. */
export const renderCertificatePdf = async (cert) => {
  const verificationUrl = certificateVerificationUrl(cert);
  const snap = cert.snapshot || {};

  const template = cert.template ? await CertificateTemplate.findById(cert.template).lean() : null;

  if (!template) {
    return generateCertificatePdfBuffer({
      participantName: snap.participantName,
      eventName: snap.eventName,
      subeventName: snap.subeventName,
      certificateType: cert.certificateType,
      position: cert.position,
      dateText: snap.dateText,
      verificationUrl,
    });
  }

  return generateTemplateCertificatePdfBuffer({
    template,
    verificationUrl,
    values: buildCertificateValues({
      participantName: snap.participantName,
      eventName: snap.eventName,
      subeventName: snap.subeventName,
      certificateType: cert.certificateType,
      position: cert.position,
      dateText: snap.dateText,
      certificateId: cert._id,
    }),
  });
};

/** Sends a certificate PDF as a download. */
export const sendCertificatePdf = async (res, cert, registrationId) => {
  const pdfBuffer = await renderCertificatePdf(cert);
  res.setHeader("Content-Type", "application/pdf");
  res.setHeader("Content-Disposition", `attachment; filename="certificate-${registrationId}.pdf"`);
  res.end(pdfBuffer);
};
