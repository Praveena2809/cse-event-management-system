import express from "express";
import { getPushKey, pushStatus, subscribe, testPush, unsubscribe } from "../controllers/pushController.js";
import { protect, rateLimit } from "../middleware/authMiddleware.js";

const router = express.Router();
const limiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 30, key: (req) => `push:${req.user?._id || req.ip}` });

router.get("/key", getPushKey);
router.get("/status", protect, pushStatus);
router.post("/subscribe", protect, limiter, subscribe);
router.post("/unsubscribe", protect, unsubscribe);
router.post("/test", protect, limiter, testPush);

export default router;
