import { asyncHandler } from "../utils/asyncHandler.js";
import { CertificateTemplate } from "../models/CertificateTemplate.js";
import { Event } from "../models/Event.js";
import { loadManagedEvent } from "../utils/eventAccess.js";
import { uploadToCloudinaryIfConfigured } from "../utils/upload.js";
import {
  CERTIFICATE_PLACEHOLDERS,
  DEFAULT_TEMPLATE_LAYOUT,
  buildCertificateValues,
  generateTemplateCertificatePdfBuffer,
  isAllowedBackgroundUrl,
} from "../utils/certificatePdf.js";

/*
 * Per-event certificate templates.
 * Access: the event's team, HOD, and volunteers given the certificate task.
 * Every save creates a new immutable version, so certificates that were
 * already issued (pinned to an older version) never change.
 */

// the event team, or a volunteer given the certificate task for this event
// (checked by volunteerEventAccess, which sets req.volunteerAccess)
const loadTemplateEvent = async (req, res) =>
  req.volunteerAccess?.event || loadManagedEvent(req, res, req.params.id);

const FONTS = ["Helvetica", "Helvetica-Bold", "Times-Roman", "Times-Bold", "Courier"];
const ALIGNS = ["left", "center", "right"];

const num = (v, min, max, fallback) => {
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
};

const httpError = (res, status, message) => {
  res.status(status);
  return new Error(message);
};

/** Validates and normalises a template payload from the client. */
const sanitizeTemplate = (res, body = {}) => {
  const orientation = body.orientation === "portrait" ? "portrait" : "landscape";

  const backgroundUrl = typeof body.backgroundUrl === "string" ? body.backgroundUrl.trim() : "";
  if (!isAllowedBackgroundUrl(backgroundUrl)) {
    throw httpError(res, 400, "Background must be an image uploaded through the template editor");
  }

  if (!Array.isArray(body.elements) || body.elements.length === 0) {
    throw httpError(res, 400, "Add at least one text element to the template");
  }
  if (body.elements.length > 25) {
    throw httpError(res, 400, "A template can have at most 25 text elements");
  }

  const elements = body.elements.map((el, i) => {
    const text = typeof el?.text === "string" ? el.text.trim() : "";
    if (!text || text.length > 500) {
      throw httpError(res, 400, `Text element ${i + 1} must have 1-500 characters`);
    }
    return {
      text,
      x: num(el.x, 0, 100, 10),
      y: num(el.y, 0, 100, 10),
      width: num(el.width, 1, 100, 80),
      fontSize: num(el.fontSize, 6, 96, 18),
      font: FONTS.includes(el.font) ? el.font : "Helvetica",
      color: /^#[0-9a-fA-F]{6}$/.test(el.color || "") ? el.color : "#111827",
      align: ALIGNS.includes(el.align) ? el.align : "center",
    };
  });

  const hasName = elements.some((el) => el.text.includes("{participantName}"));
  if (!hasName) {
    throw httpError(res, 400, "The template must include the {participantName} placeholder");
  }

  const qr = {
    enabled: body.qr?.enabled !== false,
    x: num(body.qr?.x, 0, 100, 85),
    y: num(body.qr?.y, 0, 100, 75),
    size: num(body.qr?.size, 5, 40, 12),
  };

  return { orientation, backgroundUrl, elements, qr };
};

// GET /api/events/:id/certificate-template
export const getCertificateTemplate = asyncHandler(async (req, res) => {
  const event = await loadTemplateEvent(req, res);
  const active = event.certificateTemplate
    ? await CertificateTemplate.findById(event.certificateTemplate).lean()
    : null;
  const versions = await CertificateTemplate.countDocuments({ event: event._id });

  res.json({
    event: { _id: event._id, name: event.name, date: event.date },
    template: active,
    usingDefault: !active,
    versions,
    defaults: DEFAULT_TEMPLATE_LAYOUT,
    placeholders: CERTIFICATE_PLACEHOLDERS,
  });
});

// POST /api/events/:id/certificate-template/background  (multipart "background")
export const uploadCertificateBackground = asyncHandler(async (req, res) => {
  await loadTemplateEvent(req, res);
  if (!req.file?.path) {
    res.status(400);
    throw new Error("Choose a PNG or JPG image to upload");
  }
  const uploaded = await uploadToCloudinaryIfConfigured(req.file.path, "cse-events/certificate-templates");
  res.status(201).json({ url: uploaded.url || `/uploads/${req.file.filename}` });
});

// POST /api/events/:id/certificate-template/preview  -> PDF (nothing saved)
export const previewCertificateTemplate = asyncHandler(async (req, res) => {
  const event = await loadTemplateEvent(req, res);
  const template = sanitizeTemplate(res, req.body);

  const pdf = await generateTemplateCertificatePdfBuffer({
    template,
    verificationUrl: "https://example.com/verify/sample",
    values: buildCertificateValues({
      participantName: "Sample Participant",
      eventName: event.name,
      subeventName: "Sample Sub-event",
      certificateType: "winner",
      position: "1st",
      dateText: new Date(event.date).toLocaleDateString("en-IN"),
      certificateId: "SAMPLE-CERT-ID",
    }),
  });

  res.setHeader("Content-Type", "application/pdf");
  res.setHeader("Content-Disposition", 'inline; filename="certificate-preview.pdf"');
  res.end(pdf);
});

// PUT /api/events/:id/certificate-template  -> saves a new version and activates it
export const saveCertificateTemplate = asyncHandler(async (req, res) => {
  const event = await loadTemplateEvent(req, res);
  const data = sanitizeTemplate(res, req.body);

  const last = await CertificateTemplate.findOne({ event: event._id }).sort({ version: -1 }).select("version");
  const template = await CertificateTemplate.create({
    ...data,
    event: event._id,
    version: (last?.version || 0) + 1,
    createdBy: req.user._id,
  });

  // updateOne avoids re-validating legacy event documents
  await Event.updateOne({ _id: event._id }, { $set: { certificateTemplate: template._id } });

  res.json({ message: "Certificate template saved", template, usingDefault: false });
});

// DELETE /api/events/:id/certificate-template  -> revert to the default layout
// (old versions are kept so already-issued certificates still render the same)
export const resetCertificateTemplate = asyncHandler(async (req, res) => {
  const event = await loadTemplateEvent(req, res);
  await Event.updateOne({ _id: event._id }, { $set: { certificateTemplate: null } });
  res.json({ message: "Reverted to the default certificate template", template: null, usingDefault: true });
});
