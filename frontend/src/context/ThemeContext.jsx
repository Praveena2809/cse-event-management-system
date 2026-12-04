import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";

// Theme: dark by default; follows the OS until the user picks one, then the
// choice is persisted in localStorage("theme"). index.html applies the same
// logic before first paint so there is no flash.
const ThemeContext = createContext(null);
const STORAGE_KEY = "theme";

const readStored = () => {
  try {
    const v = localStorage.getItem(STORAGE_KEY);
    return v === "light" || v === "dark" ? v : null;
  } catch {
    return null;
  }
};

const systemTheme = () =>
  typeof window !== "undefined" && window.matchMedia?.("(prefers-color-scheme: light)").matches
    ? "light"
    : "dark";

const applyTheme = (theme, animate) => {
  const root = document.documentElement;
  if (animate && !window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
    root.classList.add("theme-transition");
    window.clearTimeout(applyTheme._t);
    applyTheme._t = window.setTimeout(() => root.classList.remove("theme-transition"), 400);
  }
  root.classList.toggle("dark", theme === "dark");
  root.dataset.theme = theme;
};

export function ThemeProvider({ children }) {
  const [explicit, setExplicit] = useState(readStored);
  const [system, setSystem] = useState(systemTheme);
  const theme = explicit || system;

  // follow OS changes while the user has not chosen
  useEffect(() => {
    const mq = window.matchMedia?.("(prefers-color-scheme: light)");
    if (!mq) return undefined;
    const onChange = () => setSystem(mq.matches ? "light" : "dark");
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  useEffect(() => {
    applyTheme(theme, true);
    window.dispatchEvent(new CustomEvent("themechange", { detail: theme }));
  }, [theme]);

  const setTheme = useCallback((next) => {
    setExplicit(next);
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      /* storage unavailable — keep in memory */
    }
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme(theme === "dark" ? "light" : "dark");
  }, [theme, setTheme]);

  const value = useMemo(() => ({ theme, setTheme, toggleTheme }), [theme, setTheme, toggleTheme]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export const useTheme = () => useContext(ThemeContext);
