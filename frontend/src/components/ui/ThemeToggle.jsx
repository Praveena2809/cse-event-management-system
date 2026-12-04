import { useTheme } from "../../context/ThemeContext";

// pixel sun / moon, drawn on an 8x8 grid
const SUN = "M3 0h2v1H3zM0 3h1v2H0zM7 3h1v2H7zM3 7h2v1H3zM1 1h1v1H1zM6 1h1v1H6zM1 6h1v1H1zM6 6h1v1H6zM2 2h4v4H2z";
const MOON = "M3 0h3v1H3zM2 1h1v1H2zM1 2h1v4H1zM2 6h1v1H2zM3 7h3v1H3zM6 6h1v1H6zM5 5h1v1H5zM4 2h1v3H4zM5 1h1v1H5zM3 1h1v6H3zM2 2h1v4H2z";

export default function ThemeToggle({ className = "", showLabel = false }) {
  const { theme, toggleTheme } = useTheme();
  const isDark = theme === "dark";
  const label = isDark ? "Switch to light mode" : "Switch to dark mode";

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={label}
      title={label}
      className={`group inline-flex h-10 items-center gap-2 border border-line-strong px-3 text-fg transition-colors hover:border-fg hover:bg-surface-2 ${className}`}
    >
      <span className="relative block h-4 w-4 overflow-hidden">
        <svg
          viewBox="0 0 8 8"
          shapeRendering="crispEdges"
          className={`absolute inset-0 h-4 w-4 fill-current transition-all duration-300 ${
            isDark ? "translate-y-0 opacity-100" : "-translate-y-4 opacity-0"
          }`}
        >
          <path d={MOON} />
        </svg>
        <svg
          viewBox="0 0 8 8"
          shapeRendering="crispEdges"
          className={`absolute inset-0 h-4 w-4 fill-accent transition-all duration-300 ${
            isDark ? "translate-y-4 opacity-0" : "translate-y-0 opacity-100"
          }`}
        >
          <path d={SUN} />
        </svg>
      </span>
      {showLabel && (
        <span className="font-mono text-[11px] uppercase tracking-[0.16em]">{isDark ? "Dark" : "Light"}</span>
      )}
    </button>
  );
}
