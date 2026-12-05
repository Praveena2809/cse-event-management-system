import multer from "multer";
import path from "path";
import fs from "fs";
import { initCloudinary } from "../config/cloudinary.js";

const uploadsDir = path.resolve("uploads");
if (!fs.existsSync(uploadsDir)) fs.mkdirSync(uploadsDir, { recursive: true });

const storage = multer.diskStorage({
  destination(req, file, cb) {
    cb(null, uploadsDir);
  },
  filename(req, file, cb) {
    const ext = path.extname(file.originalname);
    cb(null, `${Date.now()}-${Math.round(Math.random() * 1e9)}${ext}`);
  },
});

export const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 },
});

export const uploadToCloudinaryIfConfigured = async (localFilePath, folder = "cse-events") => {
  const cloudinary = initCloudinary();
  if (!cloudinary) return { url: null, provider: "local" };

  const result = await cloudinary.uploader.upload(localFilePath, {
    folder,
    resource_type: "image",
  });
  return { url: result.secure_url, provider: "cloudinary" };
};


// Image-only uploads (PNG/JPEG), e.g. certificate backgrounds.
export const imageUpload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter(req, file, cb) {
    const okType = ["image/png", "image/jpeg"].includes(file.mimetype);
    const okExt = /\.(png|jpe?g)$/i.test(file.originalname || "");
    if (okType && okExt) return cb(null, true);
    const err = new Error("Only PNG or JPG images are allowed");
    err.statusCode = 400;
    cb(err);
  },
});

// Announcement attachments: PDF or PNG/JPG, up to 5 MB.
export const attachmentUpload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter(req, file, cb) {
    const okType = ["application/pdf", "image/png", "image/jpeg"].includes(file.mimetype);
    const okExt = /\.(pdf|png|jpe?g)$/i.test(file.originalname || "");
    if (okType && okExt) return cb(null, true);
    const err = new Error("Attachments must be a PDF, PNG or JPG file");
    err.statusCode = 400;
    cb(err);
  },
});
