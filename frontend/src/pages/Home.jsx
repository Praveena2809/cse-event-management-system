import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../services/api";
import { useAuth } from "../context/AuthContext";
import { dashboardPathFor } from "../utils/roles";
import { fmtDate, fmtTime, pad2 } from "../utils/format";
import AnnouncementBanner from "../components/AnnouncementBanner";
import HandsField from "../components/ui/HandsField";
import { ChromeShape, FloatingChrome } from "../components/ui/Chrome";
import Ticker from "../components/ui/Ticker";
import ScrambleText from "../components/ui/ScrambleText";
import RetroWindow from "../components/ui/RetroWindow";
import Countdown from "../components/ui/Countdown";
import CountUp from "../components/ui/CountUp";
import NoiseCanvas from "../components/ui/NoiseCanvas";
import EventCalendar from "../components/ui/EventCalendar";
import EventPoster from "../components/ui/EventPoster";
import Reveal from "../components/ui/Reveal";
import { Skeleton } from "../components/ui/Skeleton";
import useNow from "../hooks/useNow";

const WEEK = 7 * 24 * 3600 * 1000;

function SectionHead({ index, title, aside }) {
  return (
    <Reveal className="mb-10 flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
      <div>
        <p className="meta mb-3">{index}</p>
        <ScrambleText as="h2" text={title} className="section-title" />
      </div>
      {aside && <p className="eyebrow max-w-md md:text-right">{aside}</p>}
    </Reveal>
  );
}

function StatCell({ label, value, note, noteAccent, dim, loading }) {
  return (
    <div className="flex flex-col justify-between gap-6 border-line p-6 sm:p-8 md:border-l">
      <p className="eyebrow">{label}</p>
      <div className="flex items-end justify-between gap-4">
        {loading ? (
          <Skeleton className="h-16 w-28" />
        ) : (
          <CountUp
            value={value}
            className={`font-pixel text-[64px] leading-[0.8] tabular-nums sm:text-[76px] ${dim ? "text-faint" : "text-fg"}`}
          />
        )}
        <span className={`font-mono text-[11px] uppercase tracking-[0.2em] ${noteAccent ? "text-accent-text" : "text-muted"}`}>{note}</span>
      </div>
    </div>
  );
}

function UpcomingItem({ s, parent, user }) {
  return (
    <li className="group flex gap-4 py-5 first:pt-0 last:pb-0">
      <EventPoster
        src={s.posterUrl || parent?.posterUrl}
        seed={s._id}
        alt=""
        className="h-[92px] w-[92px] shrink-0 border border-line transition-transform duration-300 group-hover:-translate-y-0.5"
        size={56}
      />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="badge badge-accent">{s.type || "event"}</span>
          <span className="meta">
            {fmtDate(s.startAt)} · {fmtTime(s.startAt)}
          </span>
        </div>
        <p className="mt-1.5 truncate text-[17px] font-medium text-fg">{s.name}</p>
        <p className="line-clamp-1 text-sm text-muted">{s.description}</p>
        <Link
          to={user ? `/events#event-${parent?._id || ""}` : "/login"}
          className="btn btn-primary btn-sm mt-3"
        >
          {user ? "Register now" : "Login to register"} <span className="btn-arrow">→</span>
        </Link>
      </div>
    </li>
  );
}

export default function Home() {
  const { user } = useAuth();
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const now = useNow(30000);

  // flagship chosen by a head coordinator / HOD / admin (else automatic)
  const [featured, setFeatured] = useState(null);
  useEffect(() => {
    let alive = true;
    api.get("/site/flagship").then(
      ({ data }) => alive && setFeatured(data.flagship),
      () => {}
    );
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    let alive = true;
    api
      .get("/events/public")
      .then((res) => alive && setEvents(res.data?.events || []))
      .catch(() => alive && setFailed(true))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, []);

  const subevents = useMemo(
    () => events.flatMap((e) => (e.subevents || []).map((s) => ({ ...s, _parent: e }))),
    [events]
  );

  const live = subevents.filter((s) => new Date(s.startAt) <= now && new Date(s.endAt) >= now);
  const upcomingAll = subevents
    .filter((s) => new Date(s.startAt) > now)
    .sort((a, b) => new Date(a.startAt) - new Date(b.startAt));
  const upcoming = upcomingAll.slice(0, 4);
  const thisWeek = upcomingAll.filter((s) => new Date(s.startAt) - now < WEEK).length;
  const next = upcomingAll[0];

  // flagship: the chosen event, else the next main event with the most
  // sessions, else the most recent one
  const flagship = useMemo(() => {
    const chosen = featured?.eventId && events.find((e) => String(e._id) === String(featured.eventId));
    if (chosen) return chosen;
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const future = events.filter((e) => new Date(e.date) >= today);
    const pool = future.length ? future : [...events].reverse();
    return [...pool].sort((a, b) => (b.subevents?.length || 0) - (a.subevents?.length || 0))[0];
  }, [events, featured]);
  const flagshipTitle = featured?.title || flagship?.name;
  const flagshipBlurb = featured?.blurb || flagship?.description;
  const flagshipCta = featured?.ctaLabel || "Register";
  const canEditFlagship = ["head_coordinator", "hod", "admin"].includes(user?.role);
  const flagshipEditPath =
    user?.role === "admin" ? "/dashboard/admin/flagship" : user?.role === "hod" ? "/dashboard/hod/flagship" : "/dashboard/head-coordinator/flagship";

  // the main event has no type of its own: describe it by its sub-event types
  const flagshipFormat = (() => {
    const types = new Set((flagship?.subevents || []).map((s) => s.type).filter(Boolean));
    if (types.size === 0) return "Event";
    if (types.size > 1) return "Mixed";
    return types.has("competitive") ? "Competitive" : "Workshop";
  })();

  const flagshipVenue =
    flagship?.venue || flagship?.subevents?.find((s) => s.venue?.name)?.venue?.name || "TBA";

  const calendarEvents = subevents.map((s) => ({
    id: s._id,
    title: s.name,
    start: s.startAt,
    end: s.endAt,
    venue: s.venue?.name,
    description: s.description,
    parent: s._parent?.name,
    live: new Date(s.startAt) <= now && new Date(s.endAt) >= now,
    to: `/events#event-${s._parent?._id}`,
  }));

  const loginCta = user ? dashboardPathFor(user.role) || "/" : "/login";

  return (
    <div>
      {/* ───────────────────────────── HERO */}
      <section className="relative isolate overflow-hidden border-b border-line">
        <div className="pointer-events-none absolute inset-0 -z-10 scanlines" />

        {/* chrome objects drifting with the cursor */}
        <FloatingChrome shape="orbit" size={112} depth={18} variant="b" className="left-[36%] top-[92px] hidden lg:block" />
        <FloatingChrome shape="code" size={52} depth={-14} className="left-[53%] top-[128px] hidden lg:block" />
        <FloatingChrome shape="sparkle" size={72} depth={-26} className="right-[2.5%] top-[285px] hidden xl:block" />
        <FloatingChrome shape="globe" size={62} depth={-20} spin className="left-[2%] top-[300px] hidden xl:block" />
        <FloatingChrome shape="chip" size={50} depth={22} variant="b" className="left-[46%] bottom-[7%] hidden xl:block" />
        <FloatingChrome shape="sparkle6" size={38} depth={30} className="left-[2%] bottom-[24%] hidden lg:block" />

        <div className="mx-auto max-w-[1400px] px-4 pt-6 sm:px-6 lg:px-10">
          {/* institution bar */}
          <div className="relative z-10 grid grid-cols-1 items-end gap-4 border-b border-line-strong pb-4 sm:grid-cols-[1fr_auto] lg:grid-cols-[1fr_auto_1fr]">
            <div className="animate-fade-up">
              <p className="text-[17px] font-extrabold uppercase leading-tight tracking-[0.08em] text-fg sm:text-[19px]">
                College of Engineering Guindy
              </p>
              <p className="mt-1 font-mono text-[11.5px] font-bold uppercase tracking-[0.3em] text-fg/80">Anna University</p>
            </div>
            <div className="animate-fade-up [animation-delay:80ms] lg:text-center">
              <p className="inline-flex items-center gap-2 border border-accent/60 bg-accent-soft px-3 py-1.5 text-[13px] font-bold uppercase tracking-[0.12em] text-accent-text sm:text-[14px]">
                <span className="h-1.5 w-1.5 bg-accent" aria-hidden="true" />
                Department of Computer Science &amp; Engineering
              </p>
            </div>
            <span className="hidden animate-fade-up text-right font-mono text-[11px] font-semibold uppercase tracking-[0.24em] text-muted tabular-nums [animation-delay:160ms] lg:block">
              {fmtDate(now)}
            </span>
          </div>

          <div className="relative z-10 mt-10 grid gap-10 sm:mt-12 xl:grid-cols-[1fr_380px] xl:items-start">
          {/* wordmark */}
          <div className="pointer-events-none">
            <h1 className="sr-only">CSE Events — Department of Computer Science and Engineering, College of Engineering Guindy, Anna University</h1>
            <p
              aria-hidden="true"
              data-text="CSE"
              className="chrome-text chrome-sheen w-fit animate-fade-up font-pixel text-[24vw] leading-[0.82] tracking-[0.04em] sm:text-[19vw] lg:text-[13vw] 2xl:text-[190px]"
            >
              CSE
            </p>
            <p
              aria-hidden="true"
              data-text="EVENTS"
              className="chrome-text chrome-sheen w-fit animate-fade-up font-pixel text-[15vw] leading-[0.82] tracking-[0.04em] [animation-delay:120ms] sm:ml-[14%] lg:text-[11vw] 2xl:text-[160px]"
            >
              EVENTS
            </p>
          </div>

          <div className="animate-fade-up [animation-delay:220ms] xl:pt-6">
            <p className="text-[clamp(1.45rem,1.1rem+1.2vw,2.1rem)] font-medium leading-[1.15] tracking-[-0.01em] text-fg">
              Workshops, competitions and flagship department events — in one terminal.
            </p>
            <div className="mt-7 flex flex-wrap gap-3">
              <Link to="/events" className="btn btn-primary btn-lg">
                Browse events <span className="btn-arrow">→</span>
              </Link>
              <Link to={loginCta} className="btn btn-ghost btn-lg bg-bg/60 backdrop-blur-sm">
                {user ? "Open dashboard" : "Participant login"}
              </Link>
            </div>
          </div>
          </div>
        </div>

        {/* the artwork: full-bleed band tucked under the wordmark */}
        <div className="relative mt-4 aspect-[5/4] w-full md:-mt-[5vw] md:aspect-[1080/430] 2xl:-mt-[70px]">
          <HandsField cell={3} anchor={0.5} />
          <p className="pointer-events-none absolute bottom-[8%] right-4 hidden animate-fade-in font-mono text-[11px] uppercase tracking-[0.2em] text-muted [animation-delay:1.4s] sm:right-6 md:block lg:right-10">
            <span className="text-accent-text">&gt;</span> point between the hands<span className="caret" />
          </p>
        </div>

        <div className="relative mx-auto max-w-[1400px] px-4 pb-14 sm:px-6 lg:px-10">
          {/* bottom row: pitch + next event */}
          <div className="relative grid items-end gap-10 lg:grid-cols-[1.1fr_0.9fr]">
            <div className="max-w-xl animate-fade-up [animation-delay:220ms]">
              <p className="eyebrow-accent">// Event management system</p>
              <p className="mt-4 max-w-lg text-[16px] leading-relaxed text-muted">
                Discover live and upcoming events, register in seconds, pay securely and collect your certificate the
                moment it ends.
              </p>
              <pre className="mt-6 border-l-2 border-accent pl-4 font-mono text-[12px] leading-7 text-fg-2" aria-label="System status">
{`> events.loaded ........ ${loading ? "··" : pad2(events.length)}
> sessions.live ........ ${loading ? "··" : pad2(live.length)}
> sessions.upcoming .... ${loading ? "··" : pad2(upcomingAll.length)}
> status ............... `}<span className={failed ? "text-danger" : "text-success"}>{failed ? "OFFLINE" : "ONLINE"}</span>
              </pre>
            </div>

            <RetroWindow title="Next_event.exe" className="w-full animate-fade-up [animation-delay:340ms] lg:ml-auto lg:max-w-[460px]" bodyClassName="p-5">
              {loading ? (
                <div className="space-y-3">
                  <Skeleton className="h-3 w-24" />
                  <Skeleton className="h-6 w-3/4" />
                  <Skeleton className="h-16 w-full" />
                </div>
              ) : next ? (
                <>
                  <p className="eyebrow">Starts in</p>
                  <p className="mt-2 truncate font-pixel text-[22px] tracking-[0.08em] text-fg">{next.name}</p>
                  <div className="mt-4">
                    <Countdown to={next.startAt} />
                  </div>
                  <div className="mt-4 flex items-center justify-between gap-3 border-t border-line pt-3 font-mono text-[11px] uppercase tracking-[0.16em] text-muted">
                    <span className="truncate">{next.venue?.name || "Venue TBA"}</span>
                    <span className="shrink-0 tabular-nums">
                      {fmtDate(next.startAt).slice(0, 5)} · {fmtTime(next.startAt)}
                    </span>
                  </div>
                  {Number(next.maxParticipants) > 0 && (
                    <p className="mt-2 font-mono text-[11px] uppercase tracking-[0.16em] text-faint">
                      Capacity {next.maxParticipants} seats · {Number(next.entryFee) > 0 ? `₹${next.entryFee}` : "Free"}
                    </p>
                  )}
                </>
              ) : (
                <div>
                  <div className="relative h-24 border border-line">
                    <NoiseCanvas />
                    <span className="absolute inset-0 m-auto h-fit w-fit border border-line-strong bg-bg px-3 py-1.5 font-mono text-[11px] uppercase tracking-[0.2em]">
                      {failed ? "Signal lost" : "No upcoming events"}
                    </span>
                  </div>
                  <p className="mt-3 text-sm text-muted">New sessions appear here as soon as the HOD approves them.</p>
                </div>
              )}
            </RetroWindow>
          </div>
        </div>
      </section>

      <Ticker />

      <div className="mx-auto max-w-[1400px] px-4 sm:px-6 lg:px-10">
        {user && (
          <div className="pt-10">
            <AnnouncementBanner />
          </div>
        )}

        {/* ───────────────────────────── 00 QUICK STATS */}
        <section aria-labelledby="stats-title" className="mt-14 border border-line bg-surface/40">
          <div className="grid md:grid-cols-[1.25fr_1fr_1fr_1fr]">
            <div className="flex flex-col justify-between gap-6 p-6 sm:p-8">
              <p id="stats-title" className="eyebrow-accent">
                00 / Quick stats
              </p>
              <p className="max-w-xs text-[15px] text-muted">
                A live read-out of everything the department is running this semester.
              </p>
            </div>
            <div className="border-t border-line md:border-t-0">
              <StatCell label="Main events" value={events.length} note="Total" loading={loading} />
            </div>
            <div className="border-t border-line md:border-t-0">
              <StatCell
                label="Live now"
                value={live.length}
                note={live.length ? "On air" : "No signal"}
                noteAccent={live.length > 0}
                dim={!live.length}
                loading={loading}
              />
            </div>
            <div className="border-t border-line md:border-t-0">
              <StatCell
                label="Upcoming"
                value={upcomingAll.length}
                note={`${pad2(thisWeek)} this week`}
                noteAccent={thisWeek > 0}
                loading={loading}
              />
            </div>
          </div>
          {failed && (
            <p className="border-t border-line px-6 py-3 font-mono text-[11px] uppercase tracking-[0.16em] text-danger">
              Could not reach the events service — figures may be incomplete.
            </p>
          )}
        </section>

        {/* ───────────────────────────── 01 CALENDAR */}
        <section className="py-24" aria-label="Event calendar">
          <SectionHead index="01" title="Event calendar" aside="Hover an event for venue, timing & details" />
          <div className="grid gap-6 xl:grid-cols-[1fr_400px]">
            <Reveal>
              {loading ? <Skeleton className="h-[640px] w-full" /> : <EventCalendar events={calendarEvents} initialDate={next?.startAt} />}
            </Reveal>

            <div className="space-y-6">
              <Reveal delay={80} className="card p-6">
                <div className="mb-4 flex items-center justify-between">
                  <h3 className="font-pixel text-xl tracking-[0.1em]">Live events</h3>
                  <span className="flex items-center gap-2 font-mono text-[11px] text-muted">
                    <span className={`dot ${live.length ? "dot-live" : "text-faint"}`} /> {pad2(live.length)}
                  </span>
                </div>
                {live.length === 0 ? (
                  <div className="relative h-40 border border-line">
                    <NoiseCanvas />
                    <span className="absolute inset-0 m-auto h-fit w-fit border border-line-strong bg-bg px-3 py-1.5 font-mono text-[11px] uppercase tracking-[0.2em] text-fg">
                      No live events right now
                    </span>
                  </div>
                ) : (
                  <ul className="divide-y divide-line">
                    {live.slice(0, 4).map((s) => (
                      <li key={s._id} className="flex items-center justify-between gap-3 py-3">
                        <div className="min-w-0">
                          <p className="truncate font-medium text-fg">{s.name}</p>
                          <p className="meta">
                            {s.venue?.name || "TBA"} · until {fmtTime(s.endAt)}
                          </p>
                        </div>
                        <span className="badge badge-success">
                          <span className="dot dot-live" /> Live
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </Reveal>

              <Reveal delay={160} className="card frame-corners p-6">
                <div className="mb-5 flex items-center justify-between border-b border-line pb-4">
                  <h3 className="font-pixel text-xl tracking-[0.1em]">Upcoming</h3>
                  <span className="font-mono text-[12px] text-accent-text">{pad2(upcomingAll.length)}</span>
                </div>
                {loading ? (
                  <div className="space-y-4">
                    <Skeleton className="h-20 w-full" />
                    <Skeleton className="h-20 w-full" />
                  </div>
                ) : upcoming.length === 0 ? (
                  <p className="text-sm text-muted">No upcoming sessions yet — check back soon.</p>
                ) : (
                  <ul className="divide-y divide-line">
                    {upcoming.map((s) => (
                      <UpcomingItem key={s._id} s={s} parent={s._parent} user={user} />
                    ))}
                  </ul>
                )}
                {upcomingAll.length > upcoming.length && (
                  <Link to="/events" className="btn btn-ghost btn-sm mt-5 w-full">
                    View all {upcomingAll.length} sessions <span className="btn-arrow">→</span>
                  </Link>
                )}
              </Reveal>
            </div>
          </div>
        </section>
      </div>

      {/* ───────────────────────────── 02 FLAGSHIP */}
      {flagship && (
        <section className="border-y border-line" aria-label="Featured event">
          <div className="grid lg:grid-cols-2">
            <div className="relative min-h-[420px] overflow-hidden border-b border-line bg-black lg:min-h-[640px] lg:border-b-0 lg:border-r">
              <EventPoster
                src={flagship.posterUrl}
                seed={`${flagship._id}-flagship`}
                alt={`${flagship.name} poster`}
                className="absolute inset-0 h-full w-full"
                imgClassName="transition-transform duration-[1.6s] hover:scale-[1.04]"
                size={160}
              />
              <div className="pointer-events-none absolute inset-0 scanlines" />
              <div className="absolute inset-x-0 top-0 flex justify-between bg-gradient-to-b from-black/70 to-transparent p-6 font-mono text-[11px] uppercase tracking-[0.22em] text-white/80">
                <span>Featured</span>
                <span className="tabular-nums">
                  {fmtDate(flagship.date)}
                  {flagship.time ? ` · ${flagship.time}` : ""}
                </span>
              </div>
            </div>

            <div className="flex flex-col justify-center px-4 py-16 sm:px-10 lg:px-16">
              <Reveal>
                <p className="eyebrow-accent flex flex-wrap items-center gap-3">
                  02 / Flagship
                  {canEditFlagship && (
                    <Link to={flagshipEditPath} className="badge hover:border-accent hover:text-accent-text">
                      Edit flagship
                    </Link>
                  )}
                </p>
                <h2 className="mt-6 font-pixel text-[clamp(2.6rem,1.6rem+4vw,6rem)] leading-[0.92] tracking-[0.04em]">{flagshipTitle}</h2>
                <p className="mt-8 max-w-xl whitespace-pre-line text-[17px] leading-relaxed text-muted">{flagshipBlurb}</p>
                <div className="mt-10 flex flex-wrap gap-3">
                  <Link to={`/events#event-${flagship._id}`} className="btn btn-primary btn-lg">
                    {flagshipCta} <span className="btn-arrow">→</span>
                  </Link>
                  <Link to={`/events#event-${flagship._id}`} className="btn btn-ghost btn-lg">
                    View schedule
                  </Link>
                </div>
              </Reveal>
              <Reveal delay={120} className="mt-14 grid grid-cols-1 border-t border-line sm:grid-cols-3">
                {[
                  ["Format", flagshipFormat],
                  ["Venue", flagshipVenue],
                  ["Sessions", pad2(flagship.subevents?.length || 0)],
                ].map(([k, v], i) => (
                  <div key={k} className={`py-6 sm:px-6 ${i ? "border-t border-line sm:border-l sm:border-t-0" : "sm:pl-0"}`}>
                    <p className="eyebrow">{k}</p>
                    <p className="mt-3 truncate font-pixel text-2xl tracking-[0.08em] text-fg">{v}</p>
                  </div>
                ))}
              </Reveal>
            </div>
          </div>
        </section>
      )}

      {/* ───────────────────────────── 03 HOW IT WORKS */}
      <section className="mx-auto max-w-[1400px] px-4 py-24 sm:px-6 lg:px-10" aria-label="How it works">
        <SectionHead index="03" title="How it works" aside="Register → Pay → Attend → Certify" />
        <div className="grid border border-line md:grid-cols-3">
          {[
            ["01", "Register", "Pick an event or sub-event and sign up with your college ID in a couple of taps. Guests from other colleges can register too.", "cursor"],
            ["02", "Attend", "Scan the QR at the venue — your attendance is logged straight to the coordinator.", "chip"],
            ["03", "Certify", "Certificates are generated from the event template and land in your inbox once you are eligible.", "sparkle"],
          ].map(([n, t, d, shape], i) => (
            <Reveal
              key={n}
              delay={i * 100}
              className={`group relative p-8 transition-colors duration-300 hover:bg-surface sm:p-10 ${i ? "border-t border-line md:border-l md:border-t-0" : ""}`}
            >
              <span className="absolute left-0 top-0 h-[2px] w-0 bg-accent transition-all duration-500 group-hover:w-full" />
              <div className="flex items-start justify-between">
                <p className="font-mono text-[12px] tracking-[0.2em] text-accent-text">{n}</p>
                <span className="chrome-obj float-a" style={{ animationDelay: `${i * -2}s` }}>
                  <ChromeShape shape={shape} size={64} />
                </span>
              </div>
              <h3 className="mt-6 font-pixel text-[28px] tracking-[0.1em]">{t}</h3>
              <p className="mt-4 max-w-sm text-[15px] leading-relaxed text-muted">{d}</p>
            </Reveal>
          ))}
        </div>

        {/* leaderboard strip */}
        <Reveal className="mt-10">
          <Link
            to="/leaderboard"
            className="group flex flex-col items-start justify-between gap-4 border border-line bg-surface p-6 transition-colors hover:border-accent sm:flex-row sm:items-center sm:p-8"
          >
            <div>
              <p className="eyebrow-accent">// Top participants</p>
              <p className="mt-2 text-[19px] font-medium text-fg">Attend sessions, win competitions and climb the leaderboard.</p>
            </div>
            <span className="btn btn-primary">
              View leaderboard <span className="btn-arrow">→</span>
            </span>
          </Link>
        </Reveal>
      </section>
    </div>
  );
}
