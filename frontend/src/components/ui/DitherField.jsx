import { useEffect, useRef } from "react";

// Animated, ordered-dither "terrain" used behind the landing hero.
// Rendered at low resolution into an ImageData buffer and scaled up with
// pixelated sampling, so it stays cheap. Pauses offscreen / in hidden tabs,
// draws a single still frame when the user prefers reduced motion.

const BAYER = [
  0, 32, 8, 40, 2, 34, 10, 42, 48, 16, 56, 24, 50, 18, 58, 26, 12, 44, 4, 36, 14, 46, 6, 38, 60, 28, 52, 20, 62, 30, 54,
  22, 3, 35, 11, 43, 1, 33, 9, 41, 51, 19, 59, 27, 49, 17, 57, 25, 15, 47, 7, 39, 13, 45, 5, 37, 63, 31, 55, 23, 61, 29,
  53, 21,
].map((v) => (v + 0.5) / 64);

const hexToRgb = (str, fallback) => {
  const s = (str || "").trim();
  const m = /^#?([0-9a-f]{6})$/i.exec(s);
  if (!m) return fallback;
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};

export default function DitherField({ cell = 3, className = "", intensity = 1 }) {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext("2d", { alpha: true });
    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

    let w = 0;
    let h = 0;
    let img = null;
    let colA = [241, 240, 236];
    let colB = [255, 107, 31];
    let raf = 0;
    let last = 0;
    let visible = true;
    const pointer = { x: -1, y: -1, tx: -1, ty: -1 };

    const readColors = () => {
      const cs = getComputedStyle(document.documentElement);
      colA = hexToRgb(cs.getPropertyValue("--fg"), colA);
      colB = hexToRgb(cs.getPropertyValue("--accent"), colB);
    };

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      w = Math.max(32, Math.floor(rect.width / cell));
      h = Math.max(32, Math.floor(rect.height / cell));
      canvas.width = w;
      canvas.height = h;
      img = ctx.createImageData(w, h);
    };

    const ridgeA = new Float32Array(4096);
    const ridgeB = new Float32Array(4096);

    const draw = (t) => {
      if (!img) return;
      const d = img.data;
      const px = pointer.x;
      const py = pointer.y;
      // ridge lines per column
      for (let x = 0; x < w; x++) {
        const u = x / w;
        // big swoosh rising from bottom-left into the middle, then falling
        ridgeA[x] =
          h *
          (0.78 -
            0.5 * Math.exp(-Math.pow((u - 0.42) / 0.26, 2)) +
            0.035 * Math.sin(u * 11 + t * 0.9) +
            0.02 * Math.sin(u * 27 - t * 1.4));
        // lower rolling terrain on the right
        ridgeB[x] =
          h *
          (0.62 +
            0.12 * Math.sin(u * 4.2 - t * 0.35 + 1.2) +
            0.04 * Math.sin(u * 13 + t * 0.8) -
            0.1 * u);
      }
      let i = 0;
      for (let y = 0; y < h; y++) {
        const row = (y & 7) << 3;
        for (let x = 0; x < w; x++, i += 4) {
          const ra = ridgeA[x];
          const rb = ridgeB[x];
          // crest highlight + body below crest fading downwards
          const da = (y - ra) / (h * 0.07);
          const crestA = Math.exp(-da * da);
          const bodyA = y > ra ? Math.pow(Math.max(0, 1 - (y - ra) / (h * 0.38)), 1.6) * 0.5 : 0;
          const db = (y - rb) / (h * 0.05);
          const crestB = Math.exp(-db * db) * 0.85;
          const bodyB = y > rb ? Math.pow(Math.max(0, 1 - (y - rb) / (h * 0.45)), 1.6) * 0.4 : 0;
          // fine stripes inside the bodies give the scanned/halftone texture
          const stripe = 0.82 + 0.18 * Math.sin((x * 0.9 + y * 1.7) * 0.6 + t * 2);
          let v = Math.max(crestA + bodyA, crestB + bodyB) * stripe * intensity;
          // cursor lens
          if (px >= 0) {
            const dx = x - px;
            const dy = y - py;
            const dd = (dx * dx + dy * dy) / (w * w * 0.006);
            v += Math.exp(-dd) * 0.55;
          }
          const on = v > BAYER[row + (x & 7)];
          if (on) {
            // a sparse scatter of accent pixels right on the crest
            const hot = crestA > 0.82 && ((x * 7 + y * 13 + Math.floor(t * 6)) % 53 === 0);
            const c = hot ? colB : colA;
            d[i] = c[0];
            d[i + 1] = c[1];
            d[i + 2] = c[2];
            d[i + 3] = 255;
          } else {
            d[i + 3] = 0;
          }
        }
      }
      ctx.putImageData(img, 0, 0);
    };

    const loop = (ms) => {
      raf = requestAnimationFrame(loop);
      if (!visible || document.hidden) return;
      if (ms - last < 1000 / 24) return; // ~24fps is plenty for a dither
      last = ms;
      if (pointer.tx >= 0) {
        pointer.x += (pointer.tx - pointer.x) * 0.15;
        pointer.y += (pointer.ty - pointer.y) * 0.15;
      }
      draw(ms / 1000);
    };

    readColors();
    resize();

    const ro = new ResizeObserver(() => {
      resize();
      if (reduced) draw(0);
    });
    ro.observe(canvas);

    const io = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
    });
    io.observe(canvas);

    const onTheme = () => {
      // wait one frame so the new CSS variables are applied
      requestAnimationFrame(() => {
        readColors();
        if (reduced) draw(0);
      });
    };
    window.addEventListener("themechange", onTheme);

    const host = canvas.parentElement;
    const onMove = (e) => {
      const r = canvas.getBoundingClientRect();
      pointer.tx = ((e.clientX - r.left) / r.width) * w;
      pointer.ty = ((e.clientY - r.top) / r.height) * h;
      if (pointer.x < 0) {
        pointer.x = pointer.tx;
        pointer.y = pointer.ty;
      }
    };
    const onLeave = () => {
      pointer.x = pointer.y = pointer.tx = pointer.ty = -1;
    };

    if (reduced) {
      draw(0);
    } else {
      host?.addEventListener("pointermove", onMove);
      host?.addEventListener("pointerleave", onLeave);
      raf = requestAnimationFrame(loop);
    }

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
      window.removeEventListener("themechange", onTheme);
      host?.removeEventListener("pointermove", onMove);
      host?.removeEventListener("pointerleave", onLeave);
    };
  }, [cell, intensity]);

  return <canvas ref={canvasRef} aria-hidden="true" className={`pixelated block h-full w-full ${className}`} />;
}
