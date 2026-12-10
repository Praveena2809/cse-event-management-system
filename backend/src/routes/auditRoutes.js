import express from "express";
import { listAuditLog } from "../controllers/auditController.js";
import { protect, requireRole } from "../middleware/authMiddleware.js";

const router = express.Router();
router.get("/", protect, requireRole("admin", "hod"), listAuditLog);
export default router;
