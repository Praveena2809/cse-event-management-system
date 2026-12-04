import { useEffect, useState } from "react";
import useInView from "../../hooks/useInView";

// Animated counter that ticks up once it scrolls into view.
export default function CountUp({ value = 0, pad = 2, duration = 900, className = "" }) {
  const [ref, inView] = useInView();
  const [shown, setShown] = useState(0);
  const target = Number(value) || 0;
  const instant = target === 0 || !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

  useEffect(() => {
    if (!inView || instant) return undefined;
    let raf = 0;
    const start = performance.now();
    const tick = (t) => {
      const p = Math.min(1, (t - start) / duration);
      const eased = 1 - Math.pow(1 - p, 3);
      setShown(Math.round(target * eased));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [inView, instant, target, duration]);

  return (
    <span ref={ref} className={className} aria-label={String(target)}>
      {String(instant ? target : shown).padStart(pad, "0")}
    </span>
  );
}
