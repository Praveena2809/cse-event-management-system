import { useState } from "react";
import toast from "react-hot-toast";
import { CalendarDaysIcon } from "@heroicons/react/24/outline";
import { api } from "../services/api";
import { confirmDialog } from "../utils/confirm";

/**
 * Personal calendar subscription: every registration and volunteer slot,
 * kept up to date automatically in Google Calendar / Outlook / Apple.
 */
export default function CalendarSync() {
  const [feed, setFeed] = useState(null);
  const [busy, setBusy] = useState(false);

  const show = async () => {
    setBusy(true);
    try {
      const { data } = await api.get("/calendar/feed");
      setFeed(data);
    } catch {
      toast.error("Could not create your calendar link");
    } finally {
      setBusy(false);
    }
  };

  const reset = async () => {
    if (!(await confirmDialog("Create a new link? Calendars subscribed to the old link stop updating.", { title: "Reset calendar link", confirmLabel: "Reset", tone: "danger" })))
      return;
    const { data } = await api.post("/calendar/feed/reset");
    setFeed(data);
    toast.success("New calendar link created");
  };

  return (
    <section className="card p-4" aria-label="Calendar sync">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="flex items-center gap-2 text-sm text-fg">
          <CalendarDaysIcon className="h-5 w-5 text-accent-text" aria-hidden="true" />
          Sync your registrations to your phone's calendar. We also email you 24 hours and 1 hour before each session.
        </p>
        {!feed && (
          <button type="button" className="btn btn-ghost btn-sm" onClick={show} disabled={busy}>
            {busy ? "…" : "Get calendar link"}
          </button>
        )}
      </div>
      {feed && (
        <div className="mt-3 space-y-2">
          <code className="input block truncate font-mono text-[12.5px]">{feed.url}</code>
          <div className="flex flex-wrap gap-2">
            <a
              className="btn btn-primary btn-sm"
              href={`https://calendar.google.com/calendar/r?cid=${encodeURIComponent(feed.webcal)}`}
              target="_blank"
              rel="noreferrer"
            >
              Add to Google Calendar
            </a>
            <a className="btn btn-ghost btn-sm" href={feed.webcal}>
              Apple / Outlook
            </a>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => navigator.clipboard.writeText(feed.url).then(() => toast.success("Link copied"))}>
              Copy link
            </button>
            <button type="button" className="btn btn-ghost btn-sm text-danger" onClick={reset}>
              Reset link
            </button>
          </div>
          <p className="text-xs text-muted">Keep this link private — anyone with it can see your schedule.</p>
        </div>
      )}
    </section>
  );
}
