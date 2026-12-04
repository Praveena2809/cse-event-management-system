import { useEffect, useState } from "react";
import { Link, NavLink, useLocation } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { dashboardPathFor } from "../utils/roles";
import Logo from "./ui/Logo";
import ThemeToggle from "./ui/ThemeToggle";
import LiveClock from "./ui/LiveClock";

const LINKS = [
  { to: "/", label: "Home", end: true },
  { to: "/events", label: "Events" },
  { to: "/leaderboard", label: "Leaderboard" },
  { to: "/about", label: "About" },
  { to: "/contact", label: "Contact" },
];

const linkClass = ({ isActive }) =>
  `group relative px-2 py-2 font-mono text-[11.5px] uppercase tracking-[0.22em] transition-colors ${
    isActive ? "text-fg" : "text-muted hover:text-fg"
  }`;

function NavItem({ to, label, end, onClick }) {
  return (
    <NavLink to={to} end={end} className={linkClass} onClick={onClick}>
      {({ isActive }) => (
        <>
          <span className={`text-accent-text transition-opacity ${isActive ? "opacity-100" : "opacity-0 group-hover:opacity-60"}`}>[ </span>
          {label}
          <span className={`text-accent-text transition-opacity ${isActive ? "opacity-100" : "opacity-0 group-hover:opacity-60"}`}> ]</span>
        </>
      )}
    </NavLink>
  );
}

export default function Navbar() {
  const { user, logout } = useAuth();
  const location = useLocation();
  // the menu remembers the route it was opened on, so navigating closes it
  const [openAt, setOpenAt] = useState(null);
  const open = openAt === location.pathname;
  const setOpen = (v) => setOpenAt((typeof v === "function" ? v(open) : v) ? location.pathname : null);
  const [scrolled, setScrolled] = useState(false);
  const dashboardPath = dashboardPathFor(user?.role);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <header
      className={`sticky top-0 z-50 border-b transition-colors duration-300 ${
        scrolled ? "border-line bg-bg/85 backdrop-blur-md" : "border-transparent bg-bg"
      }`}
    >
      <a href="#main" className="btn btn-primary btn-sm absolute left-3 top-3 -translate-y-20 focus:translate-y-0">
        Skip to content
      </a>
      <div className="mx-auto flex h-[68px] max-w-[1400px] items-center justify-between gap-4 px-4 sm:px-6 lg:px-10">
        <Logo />

        <nav aria-label="Primary" className="hidden items-center gap-3 lg:flex">
          {LINKS.map((l) => (
            <NavItem key={l.to} {...l} />
          ))}
        </nav>

        <div className="flex items-center gap-2">
          <LiveClock className="mr-2 hidden xl:inline-flex" />
          <ThemeToggle />
          {!user ? (
            <Link to="/login" className="btn btn-primary hidden sm:inline-flex">
              Login
            </Link>
          ) : (
            <>
              {dashboardPath && (
                <Link to={dashboardPath} className="btn btn-primary hidden sm:inline-flex">
                  Dashboard
                </Link>
              )}
              <button type="button" onClick={logout} className="btn btn-ghost hidden md:inline-flex">
                Logout
              </button>
            </>
          )}
          <button
            type="button"
            className="btn btn-ghost btn-icon h-10 w-10 lg:hidden"
            aria-expanded={open}
            aria-controls="mobile-nav"
            aria-label={open ? "Close menu" : "Open menu"}
            onClick={() => setOpen((o) => !o)}
          >
            <span className="relative block h-3 w-4" aria-hidden="true">
              <span className={`absolute left-0 h-0.5 w-4 bg-fg transition-all ${open ? "top-1.5 rotate-45" : "top-0"}`} />
              <span className={`absolute left-0 top-1.5 h-0.5 w-4 bg-fg transition-opacity ${open ? "opacity-0" : ""}`} />
              <span className={`absolute left-0 h-0.5 w-4 bg-fg transition-all ${open ? "top-1.5 -rotate-45" : "top-3"}`} />
            </span>
          </button>
        </div>
      </div>

      {/* mobile drawer */}
      <div
        id="mobile-nav"
        inert={!open}
        className={`overflow-hidden border-t border-line bg-bg transition-[max-height,opacity] duration-300 lg:hidden ${
          open ? "max-h-[420px] opacity-100" : "max-h-0 opacity-0"
        }`}
      >
        <nav aria-label="Mobile" className="flex flex-col px-4 py-3 sm:px-6">
          {LINKS.map((l) => (
            <NavItem key={l.to} {...l} onClick={() => setOpen(false)} />
          ))}
          <div className="mt-3 flex gap-2 border-t border-line pt-4">
            {!user ? (
              <Link to="/login" className="btn btn-primary flex-1">
                Login
              </Link>
            ) : (
              <>
                {dashboardPath && (
                  <Link to={dashboardPath} className="btn btn-primary flex-1">
                    Dashboard
                  </Link>
                )}
                <button type="button" onClick={logout} className="btn btn-ghost flex-1">
                  Logout
                </button>
              </>
            )}
          </div>
        </nav>
      </div>
    </header>
  );
}
