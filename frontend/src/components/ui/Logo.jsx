import { Link } from "react-router-dom";

export default function Logo({ to = "/", compact = false, className = "" }) {
  return (
    <Link
      to={to}
      aria-label="CSE Events — home"
      className={`group inline-flex items-center gap-3 text-fg ${className}`}
    >
      <span className="relative inline-block h-3.5 w-3.5 bg-accent shadow-[0_0_14px_var(--accent)] transition-transform duration-300 group-hover:rotate-90" />
      {!compact && (
        <span className="font-pixel text-[17px] leading-none tracking-[0.18em]">
          CSE<span className="text-accent-text">//</span>EVENTS
        </span>
      )}
    </Link>
  );
}
