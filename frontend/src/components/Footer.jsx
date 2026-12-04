import { Link } from "react-router-dom";

export default function Footer() {
  return (
    <footer className="relative overflow-hidden border-t border-line bg-bg">
      <div className="mx-auto max-w-[1400px] px-4 pt-14 sm:px-6 lg:px-10">
        <div className="grid gap-10 md:grid-cols-[1.4fr_1fr_1fr_1fr]">
          <div>
            <p className="eyebrow-accent">// Department of CSE</p>
            <p className="mt-3 text-[15px] font-extrabold uppercase leading-snug tracking-[0.08em] text-fg">
              College of Engineering Guindy
              <span className="block font-mono text-[11px] font-bold tracking-[0.3em] text-fg/80">Anna University</span>
            </p>
            <p className="mt-3 max-w-sm text-sm text-muted">
              The official event platform for workshops, competitions and flagship department events — registration,
              attendance and certificates in one terminal.
            </p>
          </div>
          <div>
            <p className="eyebrow mb-3">Navigate</p>
            <ul className="space-y-2 text-sm">
              {[
                ["/events", "Events"],
                ["/leaderboard", "Leaderboard"],
                ["/about", "About"],
                ["/contact", "Contact"],
              ].map(([to, label]) => (
                <li key={to}>
                  <Link to={to} className="text-fg-2 transition-colors hover:text-accent-text">
                    {label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <p className="eyebrow mb-3">Access</p>
            <ul className="space-y-2 text-sm">
              {[
                ["/login", "Login"],
                ["/register", "Student sign up"],
                ["/guest/access", "Guest access"],
              ].map(([to, label]) => (
                <li key={to}>
                  <Link to={to} className="text-fg-2 transition-colors hover:text-accent-text">
                    {label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <p className="eyebrow mb-3">Contact</p>
            <ul className="space-y-2 font-mono text-[12.5px] text-fg-2">
              <li>cse-events@college.edu</li>
              <li>+91 90000 00000</li>
            </ul>
          </div>
        </div>

        <div className="mt-16 flex flex-col gap-6 border-t border-line py-8 lg:flex-row lg:items-end lg:justify-between">
          <p
            aria-hidden="true"
            data-text="CSE//EVENTS"
            className="chrome-text chrome-sheen w-fit select-none font-pixel text-[13.5vw] leading-[0.82] tracking-[0.02em] lg:text-[8.2vw] 2xl:text-[118px]"
          >
            CSE//EVENTS
          </p>
          <div className="space-y-1.5 text-left font-mono text-[11px] uppercase tracking-[0.22em] text-muted lg:text-right">
            <p className="font-bold text-fg">Department of Computer Science &amp; Engineering</p>
            <p className="font-bold text-fg">College of Engineering Guindy, Anna University</p>
            <p>© {new Date().getFullYear()}</p>
          </div>
        </div>
      </div>
    </footer>
  );
}
