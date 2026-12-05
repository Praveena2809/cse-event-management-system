import express from "express";
import { addExpense, deleteExpense, listBudgets, listExpenses } from "../controllers/budgetController.js";
import { COORDINATOR_ROLES, protect, requireRole } from "../middleware/authMiddleware.js";
import { attachmentUpload } from "../utils/upload.js";

const router = express.Router();
const TEAM = requireRole(...COORDINATOR_ROLES, "hod");

router.get("/", protect, TEAM, listBudgets);
router.get("/events/:id/expenses", protect, TEAM, listExpenses);
router.post("/events/:id/expenses", protect, TEAM, attachmentUpload.single("receipt"), addExpense);
router.delete("/expenses/:id", protect, TEAM, deleteExpense);

export default router;
