import { AcademicCapIcon, CheckBadgeIcon, ClockIcon, TrophyIcon } from "@heroicons/react/24/outline";
import Stat from "./ui/Stat";
import { fmtDate } from "../utils/format";

/** Read-only portfolio (public page and the owner's preview). No contact details. */
export default function PortfolioView({ p }) {
  return (
    <div className="space-y-6">
      <header className="border-b border-line pb-6">
        <p className="eyebrow-accent">// Student portfolio</p>
        <h1 className="mt-3 font-pixel text-[clamp(1.8rem,1.2rem+2vw,2.8rem)] tracking-[0.06em] text-fg">{p.name}</h1>
        <p className="mt-2 text-muted">
          {[p.yearLabel, p.department, p.collegeName].filter(Boolean).join(" · ")}
        </p>
        {p.headline && <p className="mt-3 max-w-2xl text-[17px] text-fg-2">{p.headline}</p>}
        {p.roles?.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {p.roles.map((r) => (
              <span key={r} className="badge badge-accent">
                {r}
              </span>
            ))}
          </div>
        )}
      </header>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Events" value={p.stats.eventsAttended} icon={AcademicCapIcon} />
        <Stat label="Awards" value={p.stats.awards} icon={TrophyIcon} tone="accent" />
        <Stat label="Certificates" value={p.stats.certificates} icon={CheckBadgeIcon} />
        <Stat label="Volunteer hours" value={p.stats.volunteerHours} icon={ClockIcon} />
      </div>

      <section className="card">
        <p className="eyebrow border-b border-line px-5 py-3">Events & achievements</p>
        {!p.participated.length ? (
          <p className="p-5 text-sm text-muted">No events attended yet.</p>
        ) : (
          <ul className="divide-y divide-line">
            {p.participated.map((x, i) => (
              <li key={i} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5">
                <div className="min-w-0">
                  <p className="font-medium text-fg">{x.session}</p>
                  <p className="text-[13px] text-muted">
                    {x.event} · {fmtDate(x.date)} {x.type && <span className="badge ml-1">{x.type}</span>}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {x.award && <span className="badge badge-solid">{x.award}</span>}
                  {x.certificate && (
                    <a href={x.certificate.verifyUrl} target="_blank" rel="noreferrer" className="btn btn-ghost btn-sm">
                      Verify certificate
                    </a>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {p.volunteering.length > 0 && (
        <section className="card">
          <p className="eyebrow border-b border-line px-5 py-3">Volunteering</p>
          <ul className="divide-y divide-line">
            {p.volunteering.map((v, i) => (
              <li key={i} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5">
                <div>
                  <p className="font-medium text-fg">{v.role}</p>
                  <p className="text-[13px] text-muted">
                    {v.event} · {fmtDate(v.date)} · {v.hours} h
                  </p>
                </div>
                {v.verifyUrl && (
                  <a href={v.verifyUrl} target="_blank" rel="noreferrer" className="btn btn-ghost btn-sm">
                    Verify
                  </a>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      {(p.stats.eventsOrganised > 0 || p.headCoordinatorTerms?.length > 0) && (
        <section className="card p-5">
          <p className="eyebrow mb-3">Leadership</p>
          {p.stats.eventsOrganised > 0 && <p className="text-fg-2">Organised {p.stats.eventsOrganised} department event(s).</p>}
          {p.headCoordinatorTerms?.map((t, i) => (
            <p key={i} className="mt-1 text-fg-2">
              Head coordinator · {fmtDate(t.from)} – {t.active ? "present" : fmtDate(t.to)}
            </p>
          ))}
        </section>
      )}
    </div>
  );
}
