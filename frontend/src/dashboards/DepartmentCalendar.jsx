import { useCallback, useEffect, useMemo, useState } from "react";
import { api } from "../services/api";
import PageHeader from "../components/ui/PageHeader";
import EventCalendar from "../components/ui/EventCalendar";
import { Skeleton } from "../components/ui/Skeleton";
import { fmtDateTime, fmtShortTime } from "../utils/format";

// a month plus the days of the neighbouring weeks shown in the grid
const windowFor = (first) => ({
  from: new Date(first.getFullYear(), first.getMonth(), -6).toISOString(),
  to: new Date(first.getFullYear(), first.getMonth() + 1, 7).toISOString(),
});

// Staff: every scheduled session in the department, with venue clashes flagged.
export default function DepartmentCalendar() {
  const [month, setMonth] = useState(() => {
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth(), 1);
  });
  const [state, setState] = useState({ loading: true, sessions: [] });

  const load = useCallback(
    (first) =>
      api.get("/calendar/department", { params: windowFor(first) }).then(
        ({ data }) => setState({ loading: false, sessions: data.sessions || [] }),
        (err) => setState({ loading: false, sessions: [], error: err?.response?.data?.message || "Could not load the calendar" })
      ),
    []
  );
  useEffect(() => {
    load(month);
  }, [load, month]);

  const events = useMemo(
    () =>
      state.sessions.map((s) => ({
        id: s._id,
        title: s.name,
        parent: `${s.event}${s.organiser ? ` · ${s.organiser}` : ""}`,
        start: s.startAt,
        end: s.endAt,
        venue: s.venue,
        tone: s.clash ? "danger" : s.status !== "approved" ? "warn" : undefined,
        badge: s.clash ? "Venue clash" : s.status !== "approved" ? "Not approved yet" : undefined,
      })),
    [state.sessions]
  );
  const clashes = state.sessions.filter((s) => s.clash);

  return (
    <div className="space-y-6">
      <PageHeader
        index="//"
        eyebrow="Planning"
        title="Department calendar"
        description="Every session across the department, including proposals still waiting for approval. Red markers are venue clashes; amber ones are not approved yet."
      />
      {clashes.length > 0 && (
        <div className="card border-danger p-4" role="alert">
          <p className="eyebrow text-danger">Venue clashes this month</p>
          <ul className="mt-2 space-y-1 text-sm">
            {clashes.map((s) => (
              <li key={s._id}>
                <span className="text-fg">{s.venue}</span> · {fmtDateTime(s.startAt)}–{fmtShortTime(s.endAt)} · {s.event} / {s.name}
              </li>
            ))}
          </ul>
        </div>
      )}
      {state.error && <p className="text-sm text-danger">{state.error}</p>}
      {state.loading && !state.sessions.length ? (
        <Skeleton className="h-[640px] w-full" />
      ) : (
        <EventCalendar
          events={events}
          initialDate={month}
          onMonthChange={(first) => {
            setState((s) => ({ ...s, loading: true }));
            setMonth(first);
          }}
        />
      )}
    </div>
  );
}
