import { ChromeShape } from "./Chrome";

const DEFAULT_ITEMS = [
  "git commit -m \"register for events\"",
  "O(log n) queue to the HOD",
  "SELECT * FROM events WHERE status = 'live'",
  "while (alive) { learn(); }",
  "0x43 0x53 0x45",
  "npm run hackathon",
  "200 OK",
  "sudo attend --qr",
  "404: boredom not found",
  "ssh cse@events",
];

// Infinite terminal ticker with chrome sparkle separators. Pauses on hover.
export default function Ticker({ items = DEFAULT_ITEMS, className = "" }) {
  const row = (aria) => (
    <div className="flex shrink-0 items-center gap-8 pr-8" aria-hidden={aria}>
      {items.map((t, i) => (
        <span key={`${t}-${i}`} className="flex items-center gap-8 whitespace-nowrap">
          <span className="font-mono text-[12px] uppercase tracking-[0.18em] text-fg-2">
            <span className="text-accent-text">&gt;</span> {t}
          </span>
          <ChromeShape shape={i % 3 === 0 ? "sparkle6" : "sparkle"} size={18} />
        </span>
      ))}
    </div>
  );
  return (
    <div className={`ticker ticker-mask overflow-hidden border-y border-line bg-bg-2 py-3.5 ${className}`}>
      <div className="animate-marquee flex w-max">
        {row(false)}
        {row(true)}
      </div>
    </div>
  );
}
