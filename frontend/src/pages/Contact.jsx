import { EnvelopeIcon, MapPinIcon, PhoneIcon } from "@heroicons/react/24/outline";
import { Link } from "react-router-dom";
import PageHeader from "../components/ui/PageHeader";
import Reveal from "../components/ui/Reveal";
import RetroWindow from "../components/ui/RetroWindow";

const CHANNELS = [
  { icon: EnvelopeIcon, label: "Email", value: "cse-events@college.edu", href: "mailto:cse-events@college.edu" },
  { icon: PhoneIcon, label: "Phone", value: "+91 90000 00000", href: "tel:+919000000000" },
  { icon: MapPinIcon, label: "Office", value: "Department of CSE, College of Engineering Guindy, Anna University" },
];

export default function Contact() {
  return (
    <div className="space-y-12">
      <PageHeader
        index="//"
        eyebrow="Get in touch"
        title="Contact"
        description="For event-related queries, contact the department office or write to us. For a specific session, reach the coordinator listed on its event card."
      />

      <div className="grid gap-6 lg:grid-cols-[1.1fr_0.9fr]">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-1">
          {CHANNELS.map(({ icon: Icon, label, value, href }, i) => {
            const Inner = (
              <>
                <span className="grid h-12 w-12 shrink-0 place-items-center border border-line-strong transition-colors group-hover:border-accent group-hover:text-accent-text">
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </span>
                <span className="min-w-0">
                  <span className="eyebrow block">{label}</span>
                  <span className="mt-1 block break-words text-[17px] text-fg">{value}</span>
                </span>
              </>
            );
            return (
              <Reveal key={label} delay={i * 80}>
                {href ? (
                  <a href={href} className="card card-hover group flex items-center gap-5 p-6">
                    {Inner}
                  </a>
                ) : (
                  <div className="card group flex items-center gap-5 p-6">{Inner}</div>
                )}
              </Reveal>
            );
          })}
        </div>

        <Reveal delay={120}>
          <RetroWindow title="quick_links.txt" bodyClassName="p-6">
            <ul className="divide-y divide-line">
              {[
                ["/events", "Browse events & sessions"],
                ["/guest/access", "Guest access for other colleges"],
                ["/login", "Login to your dashboard"],
                ["/forgot-password", "Recover your account"],
              ].map(([to, label]) => (
                <li key={to}>
                  <Link to={to} className="group flex items-center justify-between py-3 text-[15px] text-fg-2 transition-colors hover:text-fg">
                    {label}
                    <span className="font-mono text-accent-text transition-transform group-hover:translate-x-1">→</span>
                  </Link>
                </li>
              ))}
            </ul>
            <p className="mt-6 text-sm text-muted">
              Registered for an event? Announcements for your sessions appear on your dashboard and by email.
            </p>
          </RetroWindow>
        </Reveal>
      </div>
    </div>
  );
}
