# CSE Department Event Management System (MERN)

Full-stack MERN application for a Computer Science & Engineering Department Event Management System (Anna University affiliated college).

## Tech Stack

- **Frontend**: React + Vite + Tailwind CSS + React Router
- **Backend**: Node.js + Express
- **Database**: MongoDB + Mongoose
- **Auth**: JWT + Role-based access
- **Uploads**: Multer (local) + optional Cloudinary
- **QR**: `qrcode` (generate) + `html5-qrcode` (scan)
- **Payments**: Razorpay
- **Emails**: Nodemailer (SMTP)
- **Charts**: Chart.js
- **Calendar**: FullCalendar

## Roles

- `participant`
- `coordinator` (student coordinator, approved through a coordinator application)
- `faculty` (coordinator privileges by default; accounts are created by the admin; no application needed)
- `hod`
- `admin`

Each role has a separate dashboard and protected routes in the frontend.

---

## 1) Setup (Local Development)

### Prerequisites

- Node.js 18+ recommended
- MongoDB running locally (or MongoDB Atlas)

### Backend

```bash
cd backend
cp .env.example .env
npm install
npm run dev
```

Backend runs at: `http://localhost:5000`

### Frontend

```bash
cd frontend
cp .env.example .env
npm install
npm run dev
```

Frontend runs at: `http://localhost:5175`

---

## 2) Environment Variables

### Backend (`backend/.env`)

See: `backend/.env.example`

Minimum required:

- `MONGO_URI`
- `JWT_SECRET`

For full features:

- SMTP (`SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`)
- Razorpay (`RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`)
- Cloudinary (optional)
- Browser push notifications (optional): `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`. Generate a pair with `npm run push:keys` in `backend` and paste the three lines into `backend/.env`. Without them push is simply off.
- Behind a reverse proxy (Render, Nginx, Heroku…): `TRUST_PROXY=1` so the login rate limits see the real client address.

### Frontend (`frontend/.env`)

See: `frontend/.env.example`

- `VITE_API_BASE_URL=http://localhost:5000`

---

## 3) Project Structure

```
frontend/
  src/
    components/
    context/
    dashboards/
    layouts/
    pages/
    services/
backend/
  src/
    config/
    controllers/
    middleware/
    models/
    routes/
    utils/
```

---

## 4) Key Flows

### Participant

- Register/Login
- Browse events & subevents
- Register for subevents (QR generated)
- Pay via Razorpay if entry fee > 0
- Coordinator scans QR to mark attendance
- Download certificate (workshop: attendee only, competitive: winner/runner only)
- Apply to become coordinator

### Coordinator

- Create main events + subevents (pending approval)
- Venue availability check (conflict detection + suggestions)
- QR attendance scanning
- Set winners/runner for competitive subevents

### HOD

- Approve/reject events and subevents (with reason)
- Approve/reject coordinator applications
- Basic analytics dashboard (extendable)

### Admin

- Create users (hod/admin/coordinator) and email temporary credentials (SMTP required)
- Manage users and roles
- Manage venues

---

### Faculty proposals, guests, certificates and announcements

- **Faculty**: log in at `/login/faculty` and use the coordinator dashboard. "Propose Event" sends the proposal to the HOD (`pending_review`); the HOD can approve, reject or request changes; the faculty member edits and resubmits. Only approved events are public.
- **Guest registration** (students of other colleges): enabled per sub-event from *My Events → Guest registration*, with an opening/closing window and optional extra questions. Free sub-events only. Guests get a confirmation email with their QR code and a private access link (`/guest/access?token=…`) for their registration, event announcements and certificate. No `User` account is created.
- **Guest data retention**: guest email, phone, extra answers, QR image and access link are anonymised `GUEST_DATA_RETENTION_DAYS` (default **180**) days after the sub-event ends (daily job, see `backend/src/utils/guestRetention.js`). Name, college, attendance, test marks and issued certificates are kept so certificates stay verifiable. Nothing is deleted outright.
- **Certificate templates**: *Certificate Templates* in the coordinator dashboard. Upload a PNG/JPG background, drag the text placeholders (`{participantName}`, `{eventName}`, `{subeventName}`, `{certificateType}`, `{position}`, `{date}`, `{certificateId}`) and the verification QR, then preview the real PDF before saving. Each save creates a new version; issued certificates keep the version they were issued with. Without a custom template the default certificate is used.
- **Workshop tests**: *My Events → Test & results* on a workshop. With no test, the attendance rules decide certificates. With a test, participants must also reach the pass mark, and pending results block new certificates. Already-issued certificates stay valid.
- **Announcements**: four audiences. *Event* (registered participants of an event or sub-event, including guests by email, plus its managers), *General* (all logged-in users), *Faculty & coordinators*, and *Faculty only*. Coordinators and faculty can post event announcements for events they manage; the HOD can post all four. Visibility is enforced by the backend.

### Department oversight, teams and reports

- **Team performance** (HOD; head coordinators read-only): *Insights → Team performance*. Per coordinator / faculty member for a period: events run, approval rate, revisions, registrations and fill rate, attendance, certificates issued, feedback rating, edits after approval, budget use, post-event reports. Click a name for a semester trend, their events, the lowest-rated written feedback and private HOD notes. CSV and PDF export.
- **Faculty advisor**: coordinators can name a faculty advisor when proposing an event. The advisor endorses it (or asks for changes) under *Advisor sign-off*; only then does it reach the HOD.
- **Post-event report**: after an approved event ends, its team files a summary, highlights, outcomes and photos from *My Events*. Reports appear in the department report (CSV/PDF) and in *All Events → Report*.
- **Copy event**: *My Events → Copy event* creates a new proposal on a new date with every session shifted.
- **Department calendar** and **venue clashes**: every session (including pending proposals) on a month calendar; overlapping bookings of a venue are refused when proposing or editing.
- **Team competitions**: tick *Team event* on a competitive session. The leader registers the team by members' email or register number and pays one entry fee; everyone gets their own QR code and certificate. Results (winner / runner-up) show on the Events page; changing a winner moves the leaderboard points instead of adding them twice.
- **Certificate verification**: the QR code on every certificate opens `/verify/<code>` in the web app.
- **Audit log** (admin and HOD): role and student-type changes, account creation/deletion, head coordinator appointments, event deletion/restore, event teams and homepage edits.
- **Student types** (HOD): correct a student's type (CEG CSE, other CEG department, other college, external).

### Database note

Guest registrations need the `registrations` unique index changed to partial indexes. The API does this automatically at startup (idempotent, no data is deleted). You can also run `npm run migrate:registration-indexes` in `backend`.

### Tests (backend)

The integration tests run the real API against throwaway databases named `cse_events_test_*`, which are dropped at the start of each suite. Never point them at production.

```bash
cd backend
TEST_MONGO_URI=mongodb://127.0.0.1:27017 npm test
```

GitHub Actions (`.github/workflows/ci.yml`) runs these tests against a MongoDB service, plus the frontend lint and build, on every pull request and on pushes to `main`.

---

## 5) Deployment (Beginner-Friendly)

### Backend (Render / Railway / VPS)

1. Create a MongoDB Atlas database (or use a managed MongoDB)
2. Set environment variables from `backend/.env.example`
3. Deploy backend with start command:
   ```bash
   npm install
   npm run start
   ```
4. Ensure CORS `CLIENT_URL` matches your deployed frontend URL

### Frontend (Vercel / Netlify)

1. Set `VITE_API_BASE_URL` to your deployed backend URL
2. Build:
   ```bash
   npm install
   npm run build
   ```
3. Deploy `dist/`

---

## Notes / Extensions

- Support tickets, backups, and detailed PDF reports can be added as additional modules.
- For production, consider using password reset links instead of emailing passwords.
 

## dev by teamm praveena 

and

## Deve by teammm PRAVEENA
 
