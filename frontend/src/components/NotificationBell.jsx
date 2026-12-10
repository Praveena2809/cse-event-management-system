import { useCallback, useEffect, useState } from "react";
import { Popover, PopoverButton, PopoverPanel } from "@headlessui/react";
import { BellIcon } from "@heroicons/react/24/outline";
import { api } from "../services/api";
import { useAuth } from "../context/AuthContext";
import { AudienceBadge, Attachment } from "./AnnouncementCard";
import { disablePush, enablePush, pushState } from "../services/push";

/** Browser notifications on/off for this device. */
function PushToggle() {
  const [s, setS] = useState({ loading: true });
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let alive = true;
    pushState().then(
      (x) => alive && setS(x),
      () => alive && setS({ available: false })
    );
    return () => {
      alive = false;
    };
  }, []);
  if (s.loading) return null;
  const toggle = async () => {
    setBusy(true);
    try {
      if (s.enabled) await disablePush();
      else await enablePush(s.publicKey);
      setS(await pushState());
    } catch (err) {
      setS((x) => ({ ...x, error: err?.response?.data?.message || err.message }));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="flex items-center justify-between gap-3 border-t border-line px-4 py-2.5">
      <span className="text-[12px] text-muted">{s.available ? (s.error || "Browser notifications on this device") : s.reason}</span>
      {s.available && (
        <button type="button" role="switch" aria-checked={!!s.enabled} disabled={busy} onClick={toggle} className={`btn btn-sm ${s.enabled ? "btn-ghost" : "btn-primary"}`}>
          {busy ? "…" : s.enabled ? "Turn off" : "Turn on"}
        </button>
      )}
    </div>
  );
}

const POLL_MS = 60000;
export const ANNOUNCEMENTS_CHANGED = "announcements:changed";

const when = (d) => new Date(d).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" });

/**
 * In-app notifications: announcements addressed to the user (the backend
 * decides which), newest first, with unread state. Polls every minute and
 * refreshes when another component marks announcements read.
 */
export default function NotificationBell() {
  const { user } = useAuth();
  const [state, setState] = useState({ announcements: [], unread: 0 });
  const [openId, setOpenId] = useState(null);

  const load = useCallback(
    () =>
      api.get("/announcements/my", { params: { limit: 15 } }).then(
        ({ data }) => setState({ announcements: data.announcements || [], unread: data.unread || 0 }),
        () => {}
      ),
    []
  );

  useEffect(() => {
    if (!user) return undefined;
    load();
    const t = setInterval(load, POLL_MS);
    window.addEventListener(ANNOUNCEMENTS_CHANGED, load);
    return () => {
      clearInterval(t);
      window.removeEventListener(ANNOUNCEMENTS_CHANGED, load);
    };
  }, [user, load]);

  const markRead = async (a) => {
    setOpenId((id) => (id === a._id ? null : a._id));
    if (a.isRead) return;
    setState((s) => ({
      unread: Math.max(0, s.unread - 1),
      announcements: s.announcements.map((x) => (x._id === a._id ? { ...x, isRead: true } : x)),
    }));
    await api.patch(`/announcements/${a._id}/read`).catch(() => {});
    window.dispatchEvent(new Event(ANNOUNCEMENTS_CHANGED));
  };

  const markAll = async () => {
    setState((s) => ({ unread: 0, announcements: s.announcements.map((x) => ({ ...x, isRead: true })) }));
    await api.patch("/announcements/read-all").catch(() => {});
    window.dispatchEvent(new Event(ANNOUNCEMENTS_CHANGED));
  };

  if (!user) return null;
  const { announcements, unread } = state;

  return (
    <Popover className="relative">
      <PopoverButton
        className="relative grid h-10 w-10 place-items-center border border-line-strong text-fg transition-colors hover:border-fg data-[open]:border-accent"
        aria-label={unread ? `Notifications, ${unread} unread` : "Notifications"}
      >
        <BellIcon className="h-5 w-5" aria-hidden="true" />
        {unread > 0 && (
          <span className="absolute -right-1.5 -top-1.5 grid h-5 min-w-5 place-items-center bg-accent px-1 font-mono text-[10px] font-bold text-accent-ink">
            {unread > 99 ? "99+" : unread}
          </span>
        )}
      </PopoverButton>
      <PopoverPanel
        anchor="bottom end"
        transition
        className="win z-[70] mt-2 flex max-h-[70vh] w-[min(92vw,400px)] flex-col transition duration-150 ease-out [--anchor-gap:8px] focus:outline-none data-[closed]:scale-95 data-[closed]:opacity-0"
      >
        <div className="win-bar">
          <span>INBOX.SYS</span>
          {unread > 0 && (
            <button type="button" onClick={markAll} className="font-mono text-[10px] uppercase tracking-[0.14em] hover:text-accent-text">
              Mark all read
            </button>
          )}
        </div>
        <div className="overflow-y-auto">
          {announcements.length === 0 ? (
            <p className="p-5 text-sm text-muted">No announcements yet.</p>
          ) : (
            <ul className="divide-y divide-line">
              {announcements.map((a) => {
                const open = openId === a._id;
                return (
                  <li key={a._id}>
                    <button
                      type="button"
                      onClick={() => markRead(a)}
                      aria-expanded={open}
                      className="flex w-full items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-surface-2"
                    >
                      <span
                        className={`mt-1.5 h-2 w-2 shrink-0 ${a.isRead ? "bg-transparent" : "bg-accent"}`}
                        aria-label={a.isRead ? undefined : "Unread"}
                      />
                      <span className="min-w-0 flex-1">
                        <span className="flex items-start justify-between gap-2">
                          <span className={`text-sm ${a.isRead ? "text-fg-2" : "font-semibold text-fg"}`}>{a.title}</span>
                          <AudienceBadge announcement={a} />
                        </span>
                        <span className={`mt-1 block whitespace-pre-line text-[13px] text-muted ${open ? "" : "line-clamp-2"}`}>{a.message}</span>
                        <span className="mt-1.5 block font-mono text-[10.5px] uppercase tracking-[0.12em] text-faint">
                          {a.createdBy?.name || "Department"} · {when(a.createdAt)}
                        </span>
                      </span>
                    </button>
                    {open && a.attachment?.url && (
                      <div className="px-4 pb-3 pl-9">
                        <Attachment attachment={a.attachment} />
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
        <PushToggle />
      </PopoverPanel>
    </Popover>
  );
}
