# Project Rules: CSE Event Management System
- **Stack**: React + Vite + Tailwind CSS (`frontend/`) and Node.js + Express + MongoDB/Mongoose (`backend/`).
- **Architecture**: Follow existing folders (`controllers/`, `models/`, `routes/`, `middleware/` in backend; `components/`, `dashboards/`, `pages/`, `services/` in frontend).
- **Roles & Auth**: Preserve JWT authentication and strict role-based access (`participant`, `coordinator`, `hod`, `admin`).
- **Workflow**: Always inspect existing models and routes before proposing edits. Never alter `.env` files.
