import CountUp from "./CountUp";
import { Skeleton } from "./Skeleton";

const TONES = {
  default: "text-fg",
  accent: "text-accent-text",
  success: "text-success",
  danger: "text-danger",
  warn: "text-warn",
  dim: "text-faint",
};

// Dashboard stat tile: mono label, big pixel numeral that counts up.
export default function Stat({ label, value, note, tone = "default", icon: Icon, loading, className = "" }) {
  return (
    <div className={`card group relative overflow-hidden p-5 ${className}`}>
      <span className="absolute left-0 top-0 h-[2px] w-0 bg-accent transition-all duration-500 group-hover:w-full" aria-hidden="true" />
      <div className="flex items-start justify-between gap-3">
        <p className="eyebrow">{label}</p>
        {Icon && <Icon className="h-4 w-4 text-faint" aria-hidden="true" />}
      </div>
      <div className="mt-5 flex items-end justify-between gap-3">
        {loading ? (
          <Skeleton className="h-10 w-16" />
        ) : (
          <CountUp value={value} className={`font-pixel text-[44px] leading-[0.85] tabular-nums ${TONES[tone] || TONES.default}`} />
        )}
        {note && <span className="pb-0.5 text-right font-mono text-[10.5px] uppercase tracking-[0.16em] text-muted">{note}</span>}
      </div>
    </div>
  );
}
