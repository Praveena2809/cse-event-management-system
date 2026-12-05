import express from "express";
import { getMyPortfolio, getPublicPortfolio, updateMyPortfolio } from "../controllers/portfolioController.js";
import { STUDENT_ROLES, protect, requireRole } from "../middleware/authMiddleware.js";

const router = express.Router();

router.get("/me", protect, requireRole(...STUDENT_ROLES), getMyPortfolio);
router.put("/me", protect, requireRole(...STUDENT_ROLES), updateMyPortfolio);
router.get("/:slug", getPublicPortfolio);

export default router;
