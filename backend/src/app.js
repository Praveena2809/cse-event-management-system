// import express from "express";
// import cors from "cors";
// import helmet from "helmet";
// import morgan from "morgan";

// import { notFound, errorHandler } from "./middleware/errorMiddleware.js";
// import authRoutes from "./routes/authRoutes.js";
// import eventRoutes from "./routes/eventRoutes.js";
// import venueRoutes from "./routes/venueRoutes.js";
// import registrationRoutes from "./routes/registrationRoutes.js";
// import coordinatorApplicationRoutes from "./routes/coordinatorApplicationRoutes.js";
// import adminRoutes from "./routes/adminRoutes.js";
// import announcementRoutes from "./routes/announcementRoutes.js";
// import leaderboardRoutes
// from "./routes/leaderboardRoutes.js";
// export const app = express();

// //app.use(helmet());
// app.use(
//   helmet({
//     crossOriginResourcePolicy: false,
//   })
// );
// app.use(
//   cors({
//     origin: process.env.CLIENT_URL || "http://localhost:5173",
//     credentials: true,
//   })
// );
// app.use(express.json({ limit: "10mb" }));
// app.use(express.urlencoded({ extended: true }));
// app.use(morgan("dev"));

// // Local static files (used when Cloudinary is not configured)
// app.use("/uploads", express.static("uploads"));

// app.get("/api/health", (req, res) => res.json({ ok: true }));

// app.use("/api/auth", authRoutes);
// app.use("/api/events", eventRoutes);
// app.use("/api/venues", venueRoutes);
// app.use("/api/registrations", registrationRoutes);
// app.use("/api/coordinator-applications", coordinatorApplicationRoutes);
// app.use("/api/admin", adminRoutes);
// app.use(
//   "/api/announcements",
//   announcementRoutes);
//   app.use(
//     "/api/leaderboard",
//     leaderboardRoutes);
//   );
// );
// app.use(notFound);
// app.use(errorHandler);
import express from "express";
import cors from "cors";
import helmet from "helmet";
import morgan from "morgan";

import {
  notFound,
  errorHandler,
} from "./middleware/errorMiddleware.js";

import authRoutes from "./routes/authRoutes.js";
import eventRoutes from "./routes/eventRoutes.js";
import venueRoutes from "./routes/venueRoutes.js";
import registrationRoutes from "./routes/registrationRoutes.js";
import coordinatorApplicationRoutes from "./routes/coordinatorApplicationRoutes.js";
import adminRoutes from "./routes/adminRoutes.js";
import announcementRoutes from "./routes/announcementRoutes.js";
import leaderboardRoutes from "./routes/leaderboardRoutes.js";
import guestRoutes from "./routes/guestRoutes.js";
import headCoordinatorRoutes from "./routes/headCoordinatorRoutes.js";
import volunteerRoutes from "./routes/volunteerRoutes.js";
import budgetRoutes from "./routes/budgetRoutes.js";
import reportRoutes from "./routes/reportRoutes.js";
import calendarRoutes from "./routes/calendarRoutes.js";
import portfolioRoutes from "./routes/portfolioRoutes.js";
import siteRoutes from "./routes/siteRoutes.js";
import auditRoutes from "./routes/auditRoutes.js";
import performanceRoutes from "./routes/performanceRoutes.js";
import pushRoutes from "./routes/pushRoutes.js";

export const app = express();

// Behind a reverse proxy / load balancer (Render, Nginx, Heroku…) set
// TRUST_PROXY (e.g. "1" for one proxy hop) so req.ip is the real client
// address — the login and sign-up rate limits count per address.
if (process.env.TRUST_PROXY) {
  const v = process.env.TRUST_PROXY;
  app.set("trust proxy", /^\d+$/.test(v) ? Number(v) : v === "true" ? true : v);
}

// app.use(helmet());
app.use(
  helmet({
    crossOriginResourcePolicy: false,
  })
);

app.use(
  cors({
    origin:
      process.env.CLIENT_URL ||
      "http://localhost:5175",
    credentials: true,
  })
);

app.use(
  express.json({
    limit: "10mb",
  })
);

app.use(
  express.urlencoded({
    extended: true,
  })
);

// request logs (silent under the test runner)
if (process.env.NODE_ENV !== "test") app.use(morgan("dev"));

// Local static files
app.use(
  "/uploads",
  express.static("uploads")
);

app.get(
  "/api/health",
  (req, res) =>
    res.json({ ok: true })
);

// Routes
app.use(
  "/api/auth",
  authRoutes
);

app.use(
  "/api/events",
  eventRoutes
);

app.use(
  "/api/venues",
  venueRoutes
);

app.use(
  "/api/registrations",
  registrationRoutes
);

app.use(
  "/api/coordinator-applications",
  coordinatorApplicationRoutes
);

app.use(
  "/api/admin",
  adminRoutes
);

app.use(
  "/api/announcements",
  announcementRoutes
);

app.use(
  "/api/leaderboard",
  leaderboardRoutes
);

// Public guest (other-college) registration & token-based access
app.use(
  "/api/guest",
  guestRoutes
);

// Head coordinator appointments and department oversight
app.use("/api/head-coordinators", headCoordinatorRoutes);
app.use("/api/volunteers", volunteerRoutes);
app.use("/api/budgets", budgetRoutes);
app.use("/api/reports", reportRoutes);
app.use("/api/calendar", calendarRoutes);
app.use("/api/portfolio", portfolioRoutes);
app.use("/api/site", siteRoutes);
app.use("/api/audit", auditRoutes);
app.use("/api/performance", performanceRoutes);
app.use("/api/push", pushRoutes);

// Error handlers
app.use(notFound);
app.use(errorHandler);