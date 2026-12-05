import useNow from "../../hooks/useNow";
import { pad2 } from "../../utils/format";

const split = (ms) => {
  const s = Math.max(0, Math.floor(ms / 1000));
  return { d: Math.floor(s / 86400), h: Math.floor((s % 86400) / 3600), m: Math.floor((s % 3600) / 60), s: s % 60 };
};

// Live DD:HH:MM:SS countdown in pixel digits.
export default function Countdown({ to, size = "md" }) {
  const now = useNow(1000);
  const { d, h, m, s } = split(new Date(to) - now);
  const cells = [
    [d, "Days"],
    [h, "Hrs"],
    [m, "Min"],
    [s, "Sec"],
  ];
  const big = size === "lg";
  return (
    <div className="grid grid-cols-4 gap-2" role="timer" aria-live="off" aria-label={`${d} days ${h} hours ${m} minutes`}>
      {cells.map(([v, l]) => (
        <div key={l} className="border border-line-strong bg-bg/40 px-1 py-2 text-center">
          <div className={`font-pixel leading-none text-fg tabular-nums ${big ? "text-3xl" : "text-2xl"}`}>
            {l === "Days" ? String(v).padStart(2, "0") : pad2(v)}
          </div>
          <div className="mt-1.5 font-mono text-[9.5px] uppercase tracking-[0.2em] text-muted">{l}</div>
        </div>
      ))}
    </div>
  );
}
