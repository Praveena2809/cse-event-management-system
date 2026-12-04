import PDFDocument from "pdfkit";
import QRCode from "qrcode";
import fs from "fs/promises";
import path from "path";

/**
 * Beginner-friendly certificate generator.
 * Returns a Buffer containing the PDF file.
 */
export const generateCertificatePdfBuffer = async ({
  participantName,
  eventName,
  subeventName,
  certificateType,
  position,
  dateText,
  verificationUrl,
}) => {
  const doc = new PDFDocument({ size: "A4", margin: 50 });

  const chunks = [];
  doc.on("data", (c) => chunks.push(c));

  // Border
  doc
    .rect(20, 20, doc.page.width - 40, doc.page.height - 40)
    .lineWidth(2)
    .stroke("#0f172a");

  doc.fontSize(26).fillColor("#0f172a").text("CERTIFICATE", { align: "center" });
  doc.moveDown(0.5);

  doc.fontSize(14).fillColor("#334155").text("This is to certify that", { align: "center" });
  doc.moveDown(0.5);

  doc.fontSize(22).fillColor("#111827").text(participantName, { align: "center" });
  doc.moveDown(0.7);

  const lines = [
    `has successfully participated in "${subeventName}"`,
    `under the event "${eventName}".`,
  ];
  doc.fontSize(14).fillColor("#334155").text(lines.join("\n"), { align: "center" });
  doc.moveDown(0.7);

  const typeLine =
    certificateType === "winner"
      ? `Awarded: WINNER (${position || "1st"})`
      : certificateType === "runner"
        ? `Awarded: RUNNER (${position || "2nd"})`
        : "Awarded: ATTENDEE";
  doc.fontSize(14).fillColor("#0f172a").text(typeLine, { align: "center" });

  doc.moveDown(1);
  doc.fontSize(12).fillColor("#475569").text(`Date: ${dateText}`, { align: "center" });

  // QR for verification
  const qrDataUrl = await QRCode.toDataURL(verificationUrl, { margin: 1, width: 120 });
  const qrBase64 = qrDataUrl.replace(/^data:image\/png;base64,/, "");
  const qrBuffer = Buffer.from(qrBase64, "base64");
  doc.image(qrBuffer, doc.page.width / 2 - 60, doc.page.height - 220, { width: 120 });
  doc
    .fontSize(10)
    .fillColor("#64748b")
    .text("Scan to verify", 0, doc.page.height - 90, { align: "center" });

  doc.end();

  await new Promise((resolve) => doc.on("end", resolve));
  return Buffer.concat(chunks);
};

/* =========================================================
   CUSTOM (PER-EVENT) CERTIFICATE TEMPLATES
   ========================================================= */

export const CERTIFICATE_PLACEHOLDERS = [
  "participantName",
  "eventName",
  "subeventName",
  "certificateType",
  "position",
  "date",
  "certificateId",
];

// Starter layout offered to coordinators for a new template.
export const DEFAULT_TEMPLATE_LAYOUT = {
  orientation: "landscape",
  backgroundUrl: "",
  elements: [
    { text: "CERTIFICATE OF {certificateType}", x: 10, y: 14, width: 80, fontSize: 30, font: "Helvetica-Bold", color: "#0f172a", align: "center" },
    { text: "This is to certify that", x: 10, y: 30, width: 80, fontSize: 16, font: "Helvetica", color: "#334155", align: "center" },
    { text: "{participantName}", x: 10, y: 38, width: 80, fontSize: 32, font: "Times-Bold", color: "#111827", align: "center" },
    { text: "has successfully participated in \"{subeventName}\" under the event \"{eventName}\" {position}", x: 15, y: 52, width: 70, fontSize: 16, font: "Helvetica", color: "#334155", align: "center" },
    { text: "Date: {date}", x: 8, y: 84, width: 30, fontSize: 12, font: "Helvetica", color: "#475569", align: "left" },
    { text: "Certificate ID: {certificateId}", x: 8, y: 89, width: 50, fontSize: 10, font: "Helvetica", color: "#64748b", align: "left" },
  ],
  qr: { enabled: true, x: 84, y: 72, size: 11 },
};

const CERTIFICATE_TYPE_LABELS = {
  attendee: "Participation",
  winner: "Winner",
  runner: "Runner-up",
};

/** Builds the placeholder values printed on a certificate. */
export const buildCertificateValues = ({
  participantName,
  eventName,
  subeventName,
  certificateType,
  position,
  dateText,
  certificateId,
}) => ({
  participantName: participantName || "",
  eventName: eventName || "",
  subeventName: subeventName || "",
  certificateType: CERTIFICATE_TYPE_LABELS[certificateType] || "Participation",
  position: position ? `(${position} place)` : "",
  date: dateText || "",
  certificateId: certificateId ? String(certificateId) : "",
});

export const fillPlaceholders = (text, values) =>
  String(text || "")
    .replace(/\{(\w+)\}/g, (match, key) =>
      Object.prototype.hasOwnProperty.call(values, key) ? values[key] : match
    )
    .trim();

/**
 * Background images may only come from this server's uploads folder or
 * Cloudinary (where our own uploads go) - never arbitrary URLs.
 */
export const isAllowedBackgroundUrl = (url) =>
  !url ||
  /^\/uploads\/[\w.-]+\.(png|jpe?g)$/i.test(url) ||
  /^https:\/\/res\.cloudinary\.com\/[\w./%-]+$/i.test(url);

const loadBackgroundImage = async (url) => {
  if (!url || !isAllowedBackgroundUrl(url)) return null;
  try {
    if (url.startsWith("/uploads/")) {
      return await fs.readFile(path.resolve("uploads", path.basename(url)));
    }
    const response = await fetch(url);
    if (!response.ok) return null;
    return Buffer.from(await response.arrayBuffer());
  } catch (err) {
    console.log("Certificate background could not be loaded:", err.message);
    return null;
  }
};

/**
 * Renders a certificate using a template ({orientation, backgroundUrl,
 * elements[], qr}). Coordinates are percentages of the page.
 */
export const generateTemplateCertificatePdfBuffer = async ({
  template,
  values,
  verificationUrl,
}) => {
  const doc = new PDFDocument({
    size: "A4",
    layout: template.orientation === "portrait" ? "portrait" : "landscape",
    margin: 0,
    autoFirstPage: true,
  });

  const chunks = [];
  doc.on("data", (c) => chunks.push(c));
  const ended = new Promise((resolve) => doc.on("end", resolve));

  const W = doc.page.width;
  const H = doc.page.height;

  const background = await loadBackgroundImage(template.backgroundUrl);
  if (background) {
    try {
      doc.image(background, 0, 0, { width: W, height: H });
    } catch (err) {
      console.log("Certificate background is not a valid image:", err.message);
    }
  } else {
    doc.rect(20, 20, W - 40, H - 40).lineWidth(2).stroke("#0f172a");
  }

  for (const el of template.elements || []) {
    const x = (el.x / 100) * W;
    const y = (el.y / 100) * H;
    const width = ((el.width || 80) / 100) * W;
    doc
      .font(el.font || "Helvetica")
      .fontSize(el.fontSize || 18)
      .fillColor(el.color || "#111827")
      .text(fillPlaceholders(el.text, values), x, y, {
        width,
        height: Math.max(H - y, 1),
        align: el.align || "center",
        ellipsis: true,
      });
  }

  if (template.qr?.enabled !== false && verificationUrl) {
    const size = ((template.qr?.size ?? 12) / 100) * W;
    const qrDataUrl = await QRCode.toDataURL(verificationUrl, { margin: 1, width: 240 });
    const qrBuffer = Buffer.from(qrDataUrl.replace(/^data:image\/png;base64,/, ""), "base64");
    doc.image(qrBuffer, ((template.qr?.x ?? 85) / 100) * W, ((template.qr?.y ?? 75) / 100) * H, {
      width: size,
    });
  }

  doc.end();
  await ended;
  return Buffer.concat(chunks);
};

