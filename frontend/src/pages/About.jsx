import { Link } from "react-router-dom";
import PageHeader from "../components/ui/PageHeader";
import Reveal from "../components/ui/Reveal";
import RetroWindow from "../components/ui/RetroWindow";

const MODULES = [
  ["Events & sessions", "Faculty and coordinators propose main events with workshops and competitions; the HOD reviews and approves them."],
  ["Registration & payment", "Students register in a couple of taps, paid sessions go through secure checkout, and guests from other colleges get temporary access."],
  ["Attendance", "Coordinators open attendance windows and scan QR codes at the venue, with a manual register as backup."],
  ["Tests & eligibility", "Workshop test marks decide certificate eligibility alongside attendance thresholds."],
  ["Certificates", "Certificates are generated from per-event templates and delivered as soon as a participant is eligible."],
  ["Announcements & feedback", "Targeted announcements reach the right audience, and post-event feedback flows back to coordinators and the HOD."],
];

const ROLES = [
  ["Student", "Registers, attends, collects certificates and climbs the leaderboard."],
  ["Coordinator / Faculty", "Runs events end to end — sessions, attendance, marks, certificates."],
  ["HOD", "Approves proposals and coordinators, follows analytics and feedback."],
  ["System Admin", "Manages users, venues and events across the platform."],
];

export default function About() {
  return (
    <div className="space-y-16">
      <PageHeader
        index="//"
        eyebrow="About the platform"
        title="About"
        description="CSE//EVENTS is the Department of Computer Science and Engineering's single platform for workshops, competitions, registrations, payments, attendance and certificates."
      />

      <section className="grid gap-10 lg:grid-cols-[1fr_1fr]">
        <Reveal>
          <p className="text-[clamp(1.3rem,1rem+1vw,1.9rem)] font-medium leading-snug text-fg">
            One terminal for the whole event lifecycle — from proposal to certificate.
          </p>
          <p className="mt-5 text-[16px] leading-relaxed text-muted">
            Every role gets its own control panel: students see what they can join, coordinators see what they run,
            and the HOD sees the department at a glance. Everything is driven by live data from the department&apos;s
            event records.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link to="/events" className="btn btn-primary">
              Browse events <span className="btn-arrow">→</span>
            </Link>
            <Link to="/contact" className="btn btn-ghost">
              Contact us
            </Link>
          </div>
        </Reveal>
        <Reveal delay={100}>
          <RetroWindow title="roles.cfg" bodyClassName="divide-y divide-line">
            {ROLES.map(([r, d], i) => (
              <div key={r} className="flex gap-4 p-5">
                <span className="font-mono text-[11px] text-accent-text">0{i + 1}</span>
                <div>
                  <p className="font-pixel text-lg tracking-[0.08em] text-fg">{r}</p>
                  <p className="mt-1 text-sm text-muted">{d}</p>
                </div>
              </div>
            ))}
          </RetroWindow>
        </Reveal>
      </section>

      <section>
        <Reveal>
          <p className="meta mb-3">Modules</p>
          <h2 className="section-title">What it does</h2>
        </Reveal>
        <div className="mt-10 grid border-l border-t border-line sm:grid-cols-2 lg:grid-cols-3">
          {MODULES.map(([t, d], i) => (
            <Reveal key={t} delay={(i % 3) * 80} className="group relative border-b border-r border-line p-7 transition-colors hover:bg-surface">
              <span className="absolute left-0 top-0 h-[2px] w-0 bg-accent transition-all duration-500 group-hover:w-full" />
              <p className="font-mono text-[11px] tracking-[0.2em] text-accent-text">{String(i + 1).padStart(2, "0")}</p>
              <h3 className="mt-6 text-xl tracking-[0.08em]">{t}</h3>
              <p className="mt-3 text-[15px] text-muted">{d}</p>
            </Reveal>
          ))}
        </div>
      </section>
    </div>
  );
}
