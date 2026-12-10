import multer from "multer";
import path from "path";
import fs from "fs";
import crypto from "crypto";

/**
 * PRIVATE UPLOADS (e.g. coordinator applicants' proof documents)
 * Stored outside the public /uploads folder and never sent to Cloudinary:
 * they are served only through authorised API routes.
 */
export const PRIVATE_DIR = path.resolve("private-uploads");
const KINDS = {
  "application/pdf": ".pdf",
  "image/png": ".png",
  "image/jpeg": ".jpg",
};
export const MAX_PROOF_BYTES = 5 * 1024 * 1024;

const dirFor = (sub) => {
  const dir = path.join(PRIVATE_DIR, sub);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  return dir;
};

/** multer for PDF/PNG/JPG documents into private-uploads/<sub>. */
export const privateDocUpload = (sub) =>
  multer({
    storage: multer.diskStorage({
      destination: (req, file, cb) => cb(null, dirFor(sub)),
      filename: (req, file, cb) => cb(null, `${crypto.randomBytes(16).toString("hex")}${KINDS[file.mimetype] || ""}`),
    }),
    limits: { fileSize: MAX_PROOF_BYTES, files: 12 },
    fileFilter(req, file, cb) {
      const okType = Boolean(KINDS[file.mimetype]);
      const okExt = /\.(pdf|png|jpe?g)$/i.test(file.originalname || "");
      if (okType && okExt) return cb(null, true);
      const err = new Error("Proof files must be PDF, PNG or JPG");
      err.statusCode = 400;
      cb(err);
    },
  });

/** Wraps a multer middleware so its errors become clear 400s. */
export const friendlyUpload = (middleware) => (req, res, next) =>
  middleware(req, res, (err) => {
    if (!err) return next();
    if (err instanceof multer.MulterError) {
      res.status(400);
      const msg =
        err.code === "LIMIT_FILE_SIZE"
          ? "Each file must be 5 MB or smaller"
          : err.code === "LIMIT_FILE_COUNT" || err.code === "LIMIT_UNEXPECTED_FILE"
            ? "Too many files: up to 5 achievement proofs and 5 experience proofs"
            : err.message;
      return next(new Error(msg));
    }
    if (err.statusCode) res.status(err.statusCode);
    next(err);
  });

/** True when the file's first bytes match its declared type (not just its name). */
export const contentMatchesType = (filePath, mimeType) => {
  let head;
  try {
    const fd = fs.openSync(filePath, "r");
    head = Buffer.alloc(8);
    fs.readSync(fd, head, 0, 8, 0);
    fs.closeSync(fd);
  } catch {
    return false;
  }
  if (mimeType === "application/pdf") return head.subarray(0, 5).toString("latin1") === "%PDF-";
  if (mimeType === "image/png") return head.equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  if (mimeType === "image/jpeg") return head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff;
  return false;
};

export const removeFiles = (files = []) =>
  Promise.all(files.filter((f) => f?.path).map((f) => fs.promises.unlink(f.path).catch(() => {})));

/** Absolute path of a stored private file, or null if the name is unsafe. */
export const privatePath = (sub, storedName) => {
  if (!/^[a-f0-9]{32}\.(pdf|png|jpg)$/.test(String(storedName || ""))) return null;
  return path.join(PRIVATE_DIR, sub, storedName);
};
