import { useEffect, useState } from "react";
import { api } from "../services/api";
import { useAuth } from "../context/AuthContext";
import AnnouncementCard from "./AnnouncementCard";

// Latest announcements visible to the logged-in user.
// The backend decides visibility (role, managed events, registrations).
export default function AnnouncementBanner({ limit = 3, title = "Announcements" }) {
  const { user } = useAuth();
  const [announcements, setAnnouncements] = useState([]);

  useEffect(() => {
    if (!user) return;
    api
      .get("/announcements")
      .then((res) => setAnnouncements(res.data || []))
      .catch((err) => console.error(err));
  }, [user]);

  // nothing for logged-out visitors (e.g. on the home page)
  if (!user || announcements.length === 0) return null;

  return (
    <section aria-label={title} className="mb-6 space-y-3">
      <div className="flex items-center justify-between">
        <p className="eyebrow flex items-center gap-2">
          <span className="dot dot-live" /> {title}
        </p>
        <span className="meta">{String(announcements.length).padStart(2, "0")} total</span>
      </div>
      {announcements.slice(0, limit).map((a) => (
        <AnnouncementCard key={a._id} announcement={a} />
      ))}
    </section>
  );
}
