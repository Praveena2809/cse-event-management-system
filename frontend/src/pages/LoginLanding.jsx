import { Link } from "react-router-dom";
import {
  AcademicCapIcon,
  BriefcaseIcon,
  BuildingLibraryIcon,
  CpuChipIcon,
} from "@heroicons/react/24/outline";
import PageHeader from "../components/ui/PageHeader";
import Reveal from "../components/ui/Reveal";

const SAMPLE_PASSWORD = "Password123!";
const sample = {
  student: "participant@example.com",
  faculty: "faculty@example.com",
  hod: "hod@example.com",
  admin: "admin@example.com",
};

const ROLES = [
  { key: "student", title: "Student", desc: "Register for events, track attendance and download certificates. Student coordinators sign in here too.", icon: AcademicCapIcon },
  { key: "faculty", title: "Faculty", desc: "Propose events, manage sessions, attendance, marks and certificate templates.", icon: BriefcaseIcon },
  { key: "hod", title: "HOD", desc: "Review proposals, approve coordinators and follow department-wide analytics.", icon: BuildingLibraryIcon },
  { key: "admin", title: "System Admin", desc: "Manage users, venues and events across the platform.", icon: CpuChipIcon },
];

function Card({ role, index }) {
  const Icon = role.icon;
  return (
    <Reveal delay={index * 70}>
      <Link
        to={`/login/${role.key}`}
        className="card card-hover group flex h-full flex-col p-6 focus-visible:outline-offset-4"
      >
        <div className="flex items-start justify-between">
          <span className="grid h-12 w-12 place-items-center border border-line-strong text-fg transition-colors group-hover:border-accent group-hover:text-accent-text">
            <Icon className="h-6 w-6" aria-hidden="true" />
          </span>
          <span className="font-mono text-[11px] text-faint">0{index + 1}</span>
        </div>
        <p className="mt-8 font-pixel text-2xl tracking-[0.08em] text-fg">{role.title}</p>
        <p className="mt-2 flex-1 text-sm text-muted">{role.desc}</p>
        <span className="mt-6 inline-flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.18em] text-fg">
          Continue <span className="transition-transform group-hover:translate-x-1">→</span>
        </span>
      </Link>
    </Reveal>
  );
}

export default function LoginLanding() {
  return (
    <div className="space-y-10">
      <PageHeader
        index="//"
        eyebrow="Access terminal"
        title="Login"
        description="Choose your role to continue. Every role gets its own control panel."
        actions={
          <Link to="/guest/access" className="btn btn-ghost btn-sm">
            Guest access
          </Link>
        }
      />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {ROLES.map((r, i) => (
          <Card key={r.key} role={r} index={i} />
        ))}
      </div>

      <details className="card group p-5">
        <summary className="flex cursor-pointer list-none items-center justify-between font-mono text-[11px] uppercase tracking-[0.18em] text-muted">
          <span>Sample accounts (local testing)</span>
          <span className="transition-transform group-open:rotate-180">▾</span>
        </summary>
        <p className="mt-3 text-sm text-muted">
          Run <code className="kbd">npm run seed</code> in <code>backend/</code> to create these accounts.
        </p>
        <ul className="mt-4 grid gap-2 font-mono text-[12.5px] text-fg-2 sm:grid-cols-2">
          {Object.entries(sample).map(([k, email]) => (
            <li key={k} className="flex flex-wrap justify-between gap-2 border border-line px-3 py-2">
              <span className="uppercase text-faint">{k}</span>
              <span>
                {email} / {SAMPLE_PASSWORD}
              </span>
            </li>
          ))}
        </ul>
      </details>
    </div>
  );
}
