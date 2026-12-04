import { useEffect, useState } from "react";
import CodeVortex from "./CodeVortex";
import RetroWindow from "./RetroWindow";
import { ChromeShape } from "./Chrome";

const BOOT = [
  "> booting cse//events kernel ........ ok",
  "> mounting /events /registrations .... ok",
  "> attendance.qr service .............. ok",
  "> certificate.engine ................. ok",
  "> awaiting credentials_",
];

function BootLog() {
  const [n, setN] = useState(() =>
    window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ? BOOT.length : 0
  );
  useEffect(() => {
    if (n >= BOOT.length) return undefined;
    const t = setTimeout(() => setN((x) => x + 1), 380);
    return () => clearTimeout(t);
  }, [n]);
  return (
    <pre className="whitespace-pre-wrap font-mono text-[11.5px] leading-[22px] text-muted" aria-hidden="true">
      {BOOT.slice(0, n).map((l, i) => (
        <div key={l} className={i === BOOT.length - 1 ? "text-accent-text" : ""}>
          {l}
        </div>
      ))}
    </pre>
  );
}

// Two-column auth layout: 'singularity' CRT panel (code vortex) + form window.
export default function AuthShell({ eyebrow, title, subtitle, windowTitle = "auth.sys", children, footer, wide = false }) {
  return (
    <div className={`mx-auto grid w-full gap-6 ${wide ? "max-w-6xl" : "max-w-5xl"} lg:grid-cols-[0.9fr_1.1fr]`}>
      <aside className="hidden min-h-[580px] flex-col border border-line bg-bg-2 lg:flex">
        <div className="win-bar">
          <span className="truncate">singularity.sys</span>
          <span className="flex shrink-0 gap-1" aria-hidden="true">
            <span className="win-ctrl">_</span>
            <span className="win-ctrl">□</span>
            <span className="win-ctrl">×</span>
          </span>
        </div>

        {/* CRT screen: always dark so the glow reads in both themes */}
        <div className="relative m-3 flex-1 overflow-hidden border border-line bg-[#060606]">
          <CodeVortex className="absolute inset-0" />
          <div className="scanlines pointer-events-none absolute inset-0 opacity-60" aria-hidden="true" />
          <div className="pointer-events-none absolute inset-x-0 top-0 h-[45%] bg-gradient-to-b from-[#060606] via-[#060606]/75 to-transparent" aria-hidden="true" />
          {/* HUD corner brackets */}
          <div className="pointer-events-none absolute inset-3" aria-hidden="true">
            <span className="absolute left-0 top-0 h-3 w-3 border-l border-t border-white/40" />
            <span className="absolute right-0 top-0 h-3 w-3 border-r border-t border-white/40" />
            <span className="absolute bottom-0 left-0 h-3 w-3 border-b border-l border-white/40" />
            <span className="absolute bottom-0 right-0 h-3 w-3 border-b border-r border-white/40" />
          </div>
          <div className="pointer-events-none relative flex h-full flex-col justify-between p-7">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="font-mono text-[11px] uppercase tracking-[0.22em] text-accent">// Secure access</p>
                <p className="mt-4 font-pixel text-5xl leading-[0.9] tracking-[0.04em] text-[#f1f0ec]">
                  CSE
                  <br />
                  EVENTS
                </p>
              </div>
              <ChromeShape shape="orbit" size={56} className="spin-slow shrink-0 opacity-90" />
            </div>
            <dl className="ml-auto grid grid-cols-[auto_auto] gap-x-4 gap-y-1 border border-white/15 bg-black/70 px-3 py-2 text-right backdrop-blur-sm font-mono text-[10px] uppercase tracking-[0.16em] text-white/55">
              <dt>r_s</dt>
              <dd className="text-white/85">0x2A</dd>
              <dt>flux</dt>
              <dd className="text-white/85">∞ loc/s</dd>
              <dt>link</dt>
              <dd className="text-accent">encrypted</dd>
            </dl>
          </div>
        </div>

        <div className="mx-3 mb-3 grid grid-cols-[1fr_auto] border border-line bg-surface">
          <div className="p-4">
            <BootLog />
          </div>
          <div className="flex flex-col justify-between border-l border-line px-4 py-4 font-mono text-[10px] uppercase tracking-[0.18em] text-muted">
            <span>tls 1.3</span>
            <span>jwt</span>
            <span className="flex items-center gap-1.5 text-accent-text">
              <span className="h-1.5 w-1.5 animate-pulse bg-accent" />
              live
            </span>
          </div>
        </div>
      </aside>

      <RetroWindow title={windowTitle} className="animate-fade-up self-start" bodyClassName="p-6 sm:p-9">
        {eyebrow && <p className="eyebrow-accent">{eyebrow}</p>}
        <h1 className="mt-3 text-[clamp(1.8rem,1.3rem+1.6vw,2.6rem)] leading-none tracking-[0.05em]">{title}</h1>
        {subtitle && <p className="mt-3 text-[15px] text-muted">{subtitle}</p>}
        <div className="mt-8">{children}</div>
        {footer && <div className="mt-8 border-t border-line pt-5 text-sm text-muted">{footer}</div>}
      </RetroWindow>
    </div>
  );
}
