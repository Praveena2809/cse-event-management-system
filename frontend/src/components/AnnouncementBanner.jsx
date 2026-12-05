import { useCallback, useEffect, useState } from "react";
import { api } from "../services/api";
import { useAuth } from "../context/AuthContext";
import AnnouncementCard from "./AnnouncementCard";
import { ANNOUNCEMENTS_CHANGED } from "./NotificationBell";

// Latest announcements addressed to the logged-in user, unread first.
// The backend decides visibility (role, groups, managed events, registrations).
export default function AnnouncementBanner({ limit = 3, title = "Announcements" }) {
  const { user } = useAuth();
  const [state, setState] = useState({ announcements: [], unread: 0 });

  const load = useCallback(
    () =>
      api.get("/announcements/my", { params: { limit: 30 } }).then(
        ({ data }) => setState({ announcements: data.announcements || [], unread: data.unread || 0 }),
        (err) => console.error(err)
      ),
    []
  );

  useEffect(() => {
    if (!user) return undefined;
    load();
    window.addEventListener(ANNOUNCEMENTS_CHANGED, load);
    return () => window.removeEventListener(ANNOUNCEMENTS_CHANGED, load);
  }, [user, load]);

  const markRead = async (id) => {
    setState((s) => ({
      unread: Math.max(0, s.unread - 1),
      announcements: s.announcements.map((a) => (a._id === id ? { ...a, isRead: true } : a)),
    }));
    await api.patch(`/announcements/${id}/read`).catch(() => {});
    window.dispatchEvent(new Event(ANNOUNCEMENTS_CHANGED));
  };

  const { announcements, unread } = state;
  // nothing for logged-out visitors (e.g. on the home page)
  if (!user || announcements.length === 0) return null;

  // unread first, then newest
  const shown = [...announcements].sort((a, b) => Number(a.isRead) - Number(b.isRead)).slice(0, limit);

  return (
    <section aria-label={title} className="mb-6 space-y-3">
      <div className="flex items-center justify-between">
        <p className="eyebrow flex items-center gap-2">
          <span className="dot dot-live" /> {title}
        </p>
        <span className="meta">
          {unread > 0 ? `${String(unread).padStart(2, "0")} unread · ` : ""}
          {String(announcements.length).padStart(2, "0")} total
        </span>
      </div>
      {shown.map((a) => (
        <AnnouncementCard key={a._id} announcement={a} unread={!a.isRead}>
          {!a.isRead && (
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => markRead(a._id)}>
              Mark as read
            </button>
          )}
        </AnnouncementCard>
      ))}
    </section>
  );
}
