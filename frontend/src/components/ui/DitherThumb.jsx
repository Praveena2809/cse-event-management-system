import { useEffect, useRef } from "react";

// Deterministic, seeded dither artwork — a stand-in "poster" for events that
// have no uploaded image. Same seed always renders the same picture.

const BAYER4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);

const hash = (str = "") => {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
};

const rng = (seed) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

const css = (name, fb) => getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fb;

export default function DitherThumb({ seed = "x", size = 64, className = "", accent = true }) {
  const ref = useRef(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return undefined;

    const render = () => {
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext("2d");
      const img = ctx.createImageData(size, size);
      const d = img.data;
      const r = rng(hash(String(seed)));
      const mode = Math.floor(r() * 3);
      const cx = 0.2 + r() * 0.6;
      const cy = 0.2 + r() * 0.6;
      const freq = 3 + r() * 9;
      const ang = r() * Math.PI;
      const fg = css("--fg", "#f1f0ec");
      const ac = css("--accent", "#ff6b1f");
      const toRgb = (hex) => {
        const n = parseInt(hex.replace("#", ""), 16);
        return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
      };
      const A = toRgb(fg);
      const B = toRgb(ac);
      for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
          const u = x / size;
          const v = y / size;
          const dx = u - cx;
          const dy = v - cy;
          const dist = Math.sqrt(dx * dx + dy * dy);
          let val;
          if (mode === 0) {
            // radial burst
            val = Math.max(0, 1 - dist * 1.9) + 0.25 * Math.sin(Math.atan2(dy, dx) * freq);
          } else if (mode === 1) {
            // diagonal wave bands
            const p = u * Math.cos(ang) + v * Math.sin(ang);
            val = 0.5 + 0.5 * Math.sin(p * freq * 2 + dist * 6) - dist * 0.6;
          } else {
            // swirl
            const a = Math.atan2(dy, dx) + dist * freq;
            val = 0.55 + 0.45 * Math.sin(a * 3) - dist * 0.9;
          }
          const i = (y * size + x) * 4;
          if (val > BAYER4[(y & 3) * 4 + (x & 3)]) {
            const hot = accent && dist < 0.16 && val > 0.75;
            const c = hot ? B : A;
            d[i] = c[0];
            d[i + 1] = c[1];
            d[i + 2] = c[2];
            d[i + 3] = 255;
          }
        }
      }
      ctx.putImageData(img, 0, 0);
    };

    render();
    const onTheme = () => requestAnimationFrame(render);
    window.addEventListener("themechange", onTheme);
    return () => window.removeEventListener("themechange", onTheme);
  }, [seed, size, accent]);

  return <canvas ref={ref} aria-hidden="true" className={`pixelated block h-full w-full ${className}`} />;
}
