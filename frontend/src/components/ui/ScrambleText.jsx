import { useEffect, useState } from "react";
import useInView from "../../hooks/useInView";

const GLYPHS = "01<>/{}[]#$%&*+=?_ABCDEFXYZ";

// Text that "decodes" from random glyphs the first time it scrolls into view.
export default function ScrambleText({ text, as: Tag = "span", className = "", duration = 900 }) {
  const [ref, inView] = useInView();
  const [out, setOut] = useState(text);
  const reduced = typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

  useEffect(() => {
    if (!inView || reduced) return undefined;
    let raf = 0;
    const start = performance.now();
    const tick = (t) => {
      const p = Math.min(1, (t - start) / duration);
      const settled = Math.floor(p * text.length);
      setOut(
        text
          .split("")
          .map((ch, i) => (i < settled || ch === " " ? ch : GLYPHS[(Math.random() * GLYPHS.length) | 0]))
          .join("")
      );
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [inView, reduced, text, duration]);

  return (
    <Tag ref={ref} className={className} aria-label={text}>
      <span aria-hidden="true">{out}</span>
    </Tag>
  );
}
