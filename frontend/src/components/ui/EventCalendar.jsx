import { useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { fmtDateTime, fmtShortTime, pad2 } from "../../utils/format";

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

const dayKey = (d) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
const sameDay = (a, b) => dayKey(a) === dayKey(b);

// Month grid calendar with event chips, hover/focus previews and a
// day-detail list (used on touch screens where hover is unavailable).
// optional: onMonthChange(firstOfMonth) to load a month's data;
// ev.tone "danger" | "warn" colours an event's marker, ev.badge labels it.
const dotTone = (ev) => (ev.tone === "danger" ? "bg-danger" : ev.tone === "warn" ? "bg-warn" : ev.live ? "bg-success" : "bg-accent");

export default function EventCalendar({ events = [], initialDate, onMonthChange }) {
  const today = new Date();
  const [cursor, setCursor] = useState(() => {
    const d = initialDate ? new Date(initialDate) : today;
    return new Date(d.getFullYear(), d.getMonth(), 1);
  });
  const [selected, setSelected] = useState(null);
  const [preview, setPreview] = useState(null);
  const gridRef = useRef(null);

  // bucket events by every day they span
  const byDay = useMemo(() => {
    const map = new Map();
    for (const ev of events) {
      const start = new Date(ev.start);
      const end = ev.end ? new Date(ev.end) : start;
      if (Number.isNaN(start.getTime())) continue;
      const d = new Date(start.getFullYear(), start.getMonth(), start.getDate());
      let guard = 0;
      while (d <= end && guard < 62) {
        const k = dayKey(d);
        if (!map.has(k)) map.set(k, []);
        map.get(k).push(ev);
        d.setDate(d.getDate() + 1);
        guard++;
      }
    }
    for (const list of map.values()) list.sort((a, b) => new Date(a.start) - new Date(b.start));
    return map;
  }, [events]);

  const cells = useMemo(() => {
    const first = new Date(cursor);
    const start = new Date(first);
    start.setDate(1 - first.getDay());
    const lastOfMonth = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 0);
    const span = first.getDay() + lastOfMonth.getDate();
    const weeks = Math.ceil(span / 7);
    return Array.from({ length: weeks * 7 }, (_, i) => {
      const d = new Date(start);
      d.setDate(start.getDate() + i);
      return d;
    });
  }, [cursor]);

  const shift = (n) => {
    const next = new Date(cursor.getFullYear(), cursor.getMonth() + n, 1);
    setCursor(next);
    onMonthChange?.(next);
    setSelected(null);
    setPreview(null);
  };

  const showPreview = (ev, el) => {
    const grid = gridRef.current?.getBoundingClientRect();
    const r = el.getBoundingClientRect();
    if (!grid) return;
    const left = Math.min(Math.max(r.left - grid.left, 8), grid.width - 296);
    setPreview({ ev, left, top: r.bottom - grid.top + 8 });
  };

  const selectedEvents = selected ? byDay.get(dayKey(selected)) || [] : [];
  const monthCount = events.filter((e) => {
    const d = new Date(e.start);
    return d.getMonth() === cursor.getMonth() && d.getFullYear() === cursor.getFullYear();
  }).length;

  return (
    <div className="card frame-corners p-4 sm:p-6">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-pixel text-2xl tracking-[0.08em] sm:text-3xl" aria-live="polite">
            {MONTHS[cursor.getMonth()]} {cursor.getFullYear()}
          </h3>
          <p className="meta mt-1">
            {pad2(monthCount)} session{monthCount === 1 ? "" : "s"} scheduled
          </p>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => {
              const first = new Date(today.getFullYear(), today.getMonth(), 1);
              setCursor(first);
              onMonthChange?.(first);
              setSelected(today);
            }}
          >
            Today
          </button>
          <button type="button" className="btn btn-ghost btn-sm btn-icon w-9" onClick={() => shift(-1)} aria-label="Previous month">
            ‹
          </button>
          <button type="button" className="btn btn-ghost btn-sm btn-icon w-9" onClick={() => shift(1)} aria-label="Next month">
            ›
          </button>
        </div>
      </div>

      <div ref={gridRef} className="relative" onMouseLeave={() => setPreview(null)}>
        <div className="grid grid-cols-7 border-l border-t border-line" role="grid" aria-label="Event calendar">
          {DAYS.map((d) => (
            <div key={d} role="columnheader" className="border-b border-r border-line px-2 py-2 font-mono text-[10.5px] uppercase tracking-[0.18em] text-muted sm:px-3">
              <span className="sm:hidden">{d[0]}</span>
              <span className="hidden sm:inline">{d}</span>
            </div>
          ))}
          {cells.map((d) => {
            const inMonth = d.getMonth() === cursor.getMonth();
            const isToday = sameDay(d, today);
            const isSel = selected && sameDay(d, selected);
            const list = byDay.get(dayKey(d)) || [];
            return (
              <div
                key={dayKey(d)}
                role="gridcell"
                aria-selected={!!isSel}
                className={`group relative min-h-[64px] border-b border-r border-line p-1.5 transition-colors sm:min-h-[112px] sm:p-2.5 ${
                  isToday ? "hatch outline outline-1 -outline-offset-1 outline-accent" : ""
                } ${isSel && !isToday ? "bg-surface-2" : ""} ${inMonth ? "" : "opacity-35"}`}
              >
                <button
                  type="button"
                  onClick={() => setSelected(d)}
                  className={`font-mono text-xs tabular-nums transition-colors hover:text-accent-text ${
                    isToday ? "text-accent-text" : "text-fg-2"
                  }`}
                  aria-label={`${d.toDateString()}${list.length ? `, ${list.length} event${list.length > 1 ? "s" : ""}` : ""}`}
                >
                  {pad2(d.getDate())}
                </button>

                {/* chips on larger screens */}
                <div className="mt-1.5 hidden space-y-1 sm:block">
                  {list.slice(0, 2).map((ev) => (
                    <button
                      key={ev.id}
                      type="button"
                      onMouseEnter={(e) => showPreview(ev, e.currentTarget)}
                      onFocus={(e) => showPreview(ev, e.currentTarget)}
                      onBlur={() => setPreview(null)}
                      onClick={() => setSelected(d)}
                      className="flex w-full items-center gap-1.5 truncate border border-line-strong bg-bg px-1.5 py-1 text-left font-mono text-[10.5px] uppercase tracking-[0.06em] text-fg transition-colors hover:border-accent hover:text-accent-text"
                    >
                      <span className={`h-1.5 w-1.5 shrink-0 ${dotTone(ev)}`} />
                      <span className="truncate">
                        {fmtShortTime(ev.start)} {ev.title}
                      </span>
                    </button>
                  ))}
                  {list.length > 2 && (
                    <button type="button" onClick={() => setSelected(d)} className="font-mono text-[10px] uppercase tracking-[0.1em] text-muted hover:text-fg">
                      +{list.length - 2} more
                    </button>
                  )}
                </div>

                {/* dots on phones */}
                {list.length > 0 && (
                  <div className="mt-1.5 flex flex-wrap gap-1 sm:hidden" aria-hidden="true">
                    {list.slice(0, 4).map((ev) => (
                      <span key={ev.id} className={`h-1.5 w-1.5 ${dotTone(ev)}`} />
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {preview && (
          <div
            role="tooltip"
            className="win animate-pop-in pointer-events-none absolute z-20 hidden w-72 sm:block"
            style={{ left: preview.left, top: preview.top }}
          >
            <div className="win-bar">
              <span className="truncate">EVENT.INFO</span>
            </div>
            <div className="space-y-2 p-3">
              <p className="font-semibold leading-snug text-fg">{preview.ev.title}</p>
              {preview.ev.parent && <p className="meta">{preview.ev.parent}</p>}
              <dl className="space-y-1 font-mono text-[11px] text-muted">
                <div className="flex gap-2">
                  <dt className="w-12 shrink-0 text-faint">VENUE</dt>
                  <dd className="text-fg-2">{preview.ev.venue || "TBA"}</dd>
                </div>
                <div className="flex gap-2">
                  <dt className="w-12 shrink-0 text-faint">START</dt>
                  <dd className="text-fg-2">{fmtDateTime(preview.ev.start)}</dd>
                </div>
                {preview.ev.end && (
                  <div className="flex gap-2">
                    <dt className="w-12 shrink-0 text-faint">END</dt>
                    <dd className="text-fg-2">{fmtDateTime(preview.ev.end)}</dd>
                  </div>
                )}
              </dl>
              {preview.ev.description && <p className="line-clamp-3 text-xs text-muted">{preview.ev.description}</p>}
            </div>
          </div>
        )}
      </div>

      {/* selected-day detail panel */}
      {selected && (
        <div className="animate-fade-up mt-5 border border-line bg-surface-2 p-4">
          <div className="mb-3 flex items-center justify-between">
            <p className="eyebrow">
              <span className="text-accent-text">▸</span> {selected.toDateString()}
            </p>
            <button type="button" className="btn btn-quiet btn-sm" onClick={() => setSelected(null)} aria-label="Close day details">
              ×
            </button>
          </div>
          {selectedEvents.length === 0 ? (
            <p className="text-sm text-muted">No sessions scheduled on this day.</p>
          ) : (
            <ul className="divide-y divide-line">
              {selectedEvents.map((ev) => (
                <li key={ev.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <div className="min-w-0">
                    <p className="font-medium text-fg">
                      {ev.title}
                      {ev.badge && <span className={`badge ml-2 ${ev.tone === "danger" ? "badge-danger" : "badge-warn"}`}>{ev.badge}</span>}
                    </p>
                    <p className="meta">
                      {fmtShortTime(ev.start)}
                      {ev.end ? ` – ${fmtShortTime(ev.end)}` : ""} · {ev.venue || "TBA"}
                      {ev.parent ? ` · ${ev.parent}` : ""}
                    </p>
                  </div>
                  {ev.to && (
                    <Link to={ev.to} className="btn btn-ghost btn-sm">
                      Details <span className="btn-arrow">→</span>
                    </Link>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
