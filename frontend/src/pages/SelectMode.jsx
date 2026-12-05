import { useNavigate } from "react-router-dom";
import { AcademicCapIcon, CommandLineIcon, ShieldCheckIcon } from "@heroicons/react/24/outline";
import RetroWindow from "../components/ui/RetroWindow";
import { useAuth } from "../context/AuthContext";

const MODE_PATHS = {
  participant: "/dashboard/participant",
  coordinator: "/dashboard/coordinator",
  head_coordinator: "/dashboard/head-coordinator",
};

export default function SelectMode() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const isHead = user?.role === "head_coordinator";

  const selectMode = (mode) => {
    localStorage.setItem("dashboardMode", mode);
    navigate(MODE_PATHS[mode] || MODE_PATHS.participant);
  };

  const options = [
    ...(isHead
      ? [
          {
            mode: "head_coordinator",
            title: "Head Coordinator",
            desc: "Oversee every department event, coordinators, registrations and announcements.",
            icon: ShieldCheckIcon,
          },
        ]
      : []),
    { mode: "participant", title: "Participant", desc: "Browse and register for events, see your registrations and certificates.", icon: AcademicCapIcon },
    { mode: "coordinator", title: "Coordinator", desc: "Manage your events, attendance, marks, announcements and certificates.", icon: CommandLineIcon },
  ];

  return (
    <div className="grid min-h-[60vh] place-items-center">
      <RetroWindow title="select_mode.exe" className={`w-full ${isHead ? "max-w-4xl" : "max-w-2xl"} animate-fade-up`} bodyClassName="p-6 sm:p-9">
        <p className="eyebrow-accent">// Choose workspace</p>
        <h1 className="mt-3 text-[clamp(1.8rem,1.3rem+1.6vw,2.5rem)] tracking-[0.05em]">Choose dashboard</h1>
        <p className="mt-2 text-muted">You can switch at any time from the account menu.</p>
        <div className={`mt-8 grid gap-4 ${isHead ? "sm:grid-cols-3" : "sm:grid-cols-2"}`}>
          {options.map(({ mode, title, desc, icon: Icon }, i) => (
            <button
              key={mode}
              type="button"
              onClick={() => selectMode(mode)}
              className="card card-hover group flex flex-col items-start p-6 text-left"
            >
              <span className="flex w-full items-center justify-between">
                <Icon className="h-7 w-7 text-fg transition-colors group-hover:text-accent-text" aria-hidden="true" />
                <span className="font-mono text-[11px] text-faint">0{i + 1}</span>
              </span>
              <span className="mt-6 font-pixel text-2xl tracking-[0.08em] text-fg">{title}</span>
              <span className="mt-2 text-sm text-muted">{desc}</span>
              <span className="mt-5 font-mono text-[11px] uppercase tracking-[0.18em] text-fg">
                Enter <span className="inline-block transition-transform group-hover:translate-x-1">→</span>
              </span>
            </button>
          ))}
        </div>
      </RetroWindow>
    </div>
  );
}
