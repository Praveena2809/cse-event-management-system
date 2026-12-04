import { useId } from "react";

// Chrome / Y2K objects drawn as SVG: metallic gradient body, dark rim,
// specular highlight and a halftone dot overlay for the retro-print feel.
// All shapes share a 100x100 viewBox.

const SHAPES = {
  sparkle: {
    fill: "M50 2 C53.5 35 65 46.5 98 50 C65 53.5 53.5 65 50 98 C46.5 65 35 53.5 2 50 C35 46.5 46.5 35 50 2Z",
  },
  sparkle6: {
    fill: "M50 4 L55 40 L88 26 L61 50 L88 74 L55 60 L50 96 L45 60 L12 74 L39 50 L12 26 L45 40Z",
  },
  orbit: {
    // ring (even-odd) + a sparkle riding on it
    fill:
      "M50 22 C78 22 98 34 98 50 C98 66 78 78 50 78 C22 78 2 66 2 50 C2 34 22 22 50 22Z M50 31 C26 31 12 40 12 50 C12 60 26 69 50 69 C74 69 88 60 88 50 C88 40 74 31 50 31Z M78 14 C79.5 24 82 26.5 92 28 C82 29.5 79.5 32 78 42 C76.5 32 74 29.5 64 28 C74 26.5 76.5 24 78 14Z",
    rotate: -18,
    evenodd: true,
  },
  globe: {
    stroke: [
      "M50 6 A44 44 0 1 0 50.01 6Z",
      "M50 6 C30 20 30 80 50 94 C70 80 70 20 50 6Z",
      "M50 6 L50 94",
      "M8 36 C30 42 70 42 92 36",
      "M6 52 L94 52",
      "M9 68 C30 62 70 62 91 68",
    ],
  },
  code: {
    stroke: ["M30 26 L8 50 L30 74", "M70 26 L92 50 L70 74", "M58 18 L42 82"],
    strokeWidth: 11,
  },
  chip: {
    fill:
      "M24 24 H76 V76 H24Z M36 36 V64 H64 V36Z M30 8 h6 v12 h-6Z M47 8 h6 v12 h-6Z M64 8 h6 v12 h-6Z M30 80 h6 v12 h-6Z M47 80 h6 v12 h-6Z M64 80 h6 v12 h-6Z M8 30 v6 h12 v-6Z M8 47 v6 h12 v-6Z M8 64 v6 h12 v-6Z M80 30 v6 h12 v-6Z M80 47 v6 h12 v-6Z M80 64 v6 h12 v-6Z",
    evenodd: true,
  },
  cursor: {
    fill: "M20 6 L80 58 L52 60 L68 90 L56 96 L40 66 L20 86Z",
  },
};

export function ChromeShape({ shape = "sparkle", size = 64, className = "", title }) {
  const raw = useId().replace(/:/g, "");
  const g = `cg${raw}`;
  const h = `ch${raw}`;
  const d = `cd${raw}`;
  const m = `cm${raw}`;
  const mg = `cmg${raw}`;
  const s = SHAPES[shape] || SHAPES.sparkle;
  const sw = s.strokeWidth || 7;
  const rot = s.rotate ? `rotate(${s.rotate} 50 50)` : undefined;

  const body = (paint, extra = {}) =>
    s.fill ? (
      <path d={s.fill} fill={paint} fillRule={s.evenodd ? "evenodd" : undefined} {...extra} />
    ) : (
      s.stroke.map((p, i) => (
        <path key={i} d={p} fill="none" stroke={paint} strokeWidth={sw} strokeLinecap="square" strokeLinejoin="miter" {...extra} />
      ))
    );

  return (
    <svg
      viewBox="-4 -4 108 108"
      width={size}
      height={size}
      className={className}
      role={title ? "img" : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : "true"}
    >
      <defs>
        <linearGradient id={g} x1="0" y1="0" x2="0.35" y2="1">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="0.22" stopColor="#d7d7d7" />
          <stop offset="0.42" stopColor="#6f6f6f" />
          <stop offset="0.5" stopColor="#f4f4f4" />
          <stop offset="0.6" stopColor="#3d3d3d" />
          <stop offset="0.82" stopColor="#b9b9b9" />
          <stop offset="1" stopColor="#ffffff" />
        </linearGradient>
        <radialGradient id={h} cx="0.32" cy="0.28" r="0.45">
          <stop offset="0" stopColor="#ffffff" stopOpacity="0.95" />
          <stop offset="1" stopColor="#ffffff" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={mg} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0.35" stopColor="#000" />
          <stop offset="1" stopColor="#fff" />
        </linearGradient>
        <mask id={m} maskUnits="userSpaceOnUse" x="-4" y="-4" width="108" height="108">
          <rect x="-4" y="-4" width="108" height="108" fill={`url(#${mg})`} />
        </mask>
        <pattern id={d} width="3.2" height="3.2" patternUnits="userSpaceOnUse">
          <circle cx="1.6" cy="1.6" r="0.75" fill="#000" fillOpacity="0.42" />
        </pattern>
      </defs>
      <g transform={rot}>
        {/* rim */}
        {body("#1b1b1b", s.fill ? { stroke: "#1b1b1b", strokeWidth: 3, strokeLinejoin: "round" } : { strokeWidth: sw + 3 })}
        {body(`url(#${g})`)}
        {/* halftone shading on the lower half */}
        <g mask={`url(#${m})`}>{body(`url(#${d})`)}</g>
        {body(`url(#${h})`)}
      </g>
    </svg>
  );
}

// Positioned floating chrome object with mouse parallax (reads --px/--py
// from an ancestor) and an idle float. Purely decorative.
export function FloatingChrome({ shape, size = 72, depth = 14, variant = "a", spin = false, className = "", style }) {
  return (
    <div
      className={`parallax pointer-events-none absolute select-none ${className}`}
      style={{ "--depth": `${depth}px`, ...style }}
      aria-hidden="true"
    >
      <div className={variant === "b" ? "float-b" : "float-a"}>
        <div className={`pointer-events-auto chrome-obj ${spin ? "spin-slow" : ""}`}>
          <ChromeShape shape={shape} size={size} />
        </div>
      </div>
    </div>
  );
}

export default ChromeShape;
