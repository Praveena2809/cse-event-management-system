import { useEffect, useRef } from "react";

// TV-static block, used for "no signal" empty states.
export default function NoiseCanvas({ className = "", cols = 96, rows = 36, fps = 12 }) {
  const ref = useRef(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return undefined;
    canvas.width = cols;
    canvas.height = rows;
    const ctx = canvas.getContext("2d");
    const img = ctx.createImageData(cols, rows);
    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    let raf = 0;
    let last = 0;

    const draw = () => {
      const light = !document.documentElement.classList.contains("dark");
      const d = img.data;
      for (let i = 0; i < d.length; i += 4) {
        const r = Math.random();
        // clumpy static: bias toward mid greys
        const v = r < 0.45 ? (light ? 200 : 30) : r < 0.8 ? (light ? 150 : 80) : light ? 70 : 170;
        d[i] = d[i + 1] = d[i + 2] = v;
        d[i + 3] = 255;
      }
      ctx.putImageData(img, 0, 0);
    };

    const loop = (ms) => {
      raf = requestAnimationFrame(loop);
      if (document.hidden || ms - last < 1000 / fps) return;
      last = ms;
      draw();
    };

    draw();
    if (!reduced) raf = requestAnimationFrame(loop);
    const onTheme = () => requestAnimationFrame(draw);
    window.addEventListener("themechange", onTheme);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("themechange", onTheme);
    };
  }, [cols, rows, fps]);

  return <canvas ref={ref} aria-hidden="true" className={`pixelated block h-full w-full ${className}`} />;
}
