import { useEffect, useState } from "react";

const read = () => {
  const cs = getComputedStyle(document.documentElement);
  const v = (n) => cs.getPropertyValue(n).trim();
  return {
    fg: v("--fg"),
    muted: v("--muted"),
    faint: v("--faint"),
    line: v("--line"),
    lineStrong: v("--line-strong"),
    surface: v("--surface"),
    accent: v("--accent"),
    success: v("--success"),
    warn: v("--warn"),
    danger: v("--danger"),
  };
};

// Theme colours for Chart.js, refreshed whenever the theme changes.
export default function useChartTheme() {
  const [t, setT] = useState(read);
  useEffect(() => {
    const on = () => requestAnimationFrame(() => setT(read()));
    window.addEventListener("themechange", on);
    return () => window.removeEventListener("themechange", on);
  }, []);
  return t;
}

export const baseChartOptions = (t) => ({
  responsive: true,
  maintainAspectRatio: false,
  animation: window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ? false : { duration: 700 },
  plugins: {
    legend: {
      labels: { color: t.muted, font: { family: "JetBrains Mono", size: 11 }, boxWidth: 10, boxHeight: 10 },
    },
    tooltip: {
      backgroundColor: t.surface,
      borderColor: t.lineStrong,
      borderWidth: 1,
      titleColor: t.fg,
      bodyColor: t.fg,
      titleFont: { family: "JetBrains Mono", size: 11 },
      bodyFont: { family: "Outfit", size: 13 },
      cornerRadius: 0,
      padding: 10,
    },
  },
  scales: {
    x: {
      ticks: { color: t.muted, font: { family: "JetBrains Mono", size: 10.5 } },
      grid: { color: t.line, drawTicks: false },
      border: { color: t.lineStrong },
    },
    y: {
      beginAtZero: true,
      ticks: { color: t.muted, font: { family: "JetBrains Mono", size: 10.5 }, precision: 0 },
      grid: { color: t.line, drawTicks: false },
      border: { color: t.lineStrong },
    },
  },
});
