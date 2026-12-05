import { Suspense, useEffect, useMemo, useState } from "react";
import { Link, NavLink, Outlet, useLocation } from "react-router-dom";
import { Menu, MenuButton, MenuItem, MenuItems } from "@headlessui/react";
import {
  ArrowLeftStartOnRectangleIcon,
  ArrowsRightLeftIcon,
  Bars3Icon,
  ChevronDoubleLeftIcon,
  GlobeAltIcon,
  UserCircleIcon,
  XMarkIcon,
} from "@heroicons/react/24/outline";
import { useAuth } from "../context/AuthContext";
import { MULTI_MODE_ROLES, ROLE_LABELS, STUDENT_ROLES } from "../utils/roles";
import NotificationBell from "../components/NotificationBell";
import { pad2 } from "../utils/format";
import Logo from "../components/ui/Logo";
import { ChromeShape } from "../components/ui/Chrome";
import RouteFallback from "../components/ui/RouteFallback";
import ThemeToggle from "../components/ui/ThemeToggle";
import LiveClock from "../components/ui/LiveClock";

const COLLAPSE_KEY = "sidebar-collapsed";

const initials = (name = "") =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join("") || "U";

const prettify = (seg) =>
  decodeURIComponent(seg)
    .replace(/[-_]+/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());

// links: [{ to, label, end?, icon?: HeroIcon, section?: string }]
export default function DashboardLayout({ title, links, home }) {
  const { user, logout } = useAuth();
  const { pathname } = useLocation();
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem(COLLAPSE_KEY) === "1");
  // the drawer remembers the route it was opened on, so navigating closes it
  const [drawerAt, setDrawerAt] = useState(null);
  const mobileOpen = drawerAt === pathname;
  const setMobileOpen = (v) => setDrawerAt(v ? pathname : null);
  const base = home || links[0]?.to || "/";

  useEffect(() => {
    localStorage.setItem(COLLAPSE_KEY, collapsed ? "1" : "0");
  }, [collapsed]);

  useEffect(() => {
    if (!mobileOpen) return undefined;
    const onKey = (e) => e.key === "Escape" && setDrawerAt(null);
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [mobileOpen]);

  // breadcrumb: the best-matching sidebar entry, then any deeper segments
  const crumbs = useMemo(() => {
    const match = [...links]
      .filter((l) => (l.end ? pathname === l.to : pathname === l.to || pathname.startsWith(`${l.to}/`)))
      .sort((a, b) => b.to.length - a.to.length)[0];
    const out = [{ label: title, to: base }];
    if (match && match.to !== base) out.push({ label: match.label, to: match.to });
    if (match) {
      const rest = pathname.slice(match.to.length).split("/").filter(Boolean);
      // skip ids (24-hex mongo ids, numbers)
      rest
        .filter((s) => !/^[a-f0-9]{24}$/i.test(s) && !/^\d+$/.test(s))
        .forEach((s) => out.push({ label: prettify(s) }));
    } else {
      const seg = pathname.slice(base.length).split("/").filter(Boolean)[0];
      if (seg) out.push({ label: prettify(seg) });
    }
    return out;
  }, [links, pathname, title, base]);

  const current = crumbs[crumbs.length - 1]?.label;

  const renderNav = (isCollapsed) => {
    let lastSection;
    return (
      <nav aria-label={`${title} navigation`} className="flex flex-col gap-0.5">
        {links.map((l, i) => {
          const Icon = l.icon;
          const header = l.section && l.section !== lastSection ? l.section : null;
          lastSection = l.section || lastSection;
          return (
            <div key={l.to}>
              {header && !isCollapsed && <p className="eyebrow mb-2 mt-5 px-3 text-[10px] text-faint">{header}</p>}
              {header && isCollapsed && <div className="mx-3 my-3 h-px bg-line" />}
              <NavLink
                to={l.to}
                end={l.end}
                title={isCollapsed ? l.label : undefined}
                className={({ isActive }) =>
                  `group relative flex items-center gap-3 border border-transparent px-3 py-2.5 text-[14px] transition-colors ${
                    isActive
                      ? "border-line bg-surface-2 text-fg"
                      : "text-muted hover:bg-surface-2/60 hover:text-fg"
                  } ${isCollapsed ? "justify-center" : ""}`
                }
              >
                {({ isActive }) => (
                  <>
                    <span
                      className={`absolute left-[-1px] top-1/2 h-0 w-[3px] -translate-y-1/2 bg-accent transition-all duration-300 ${
                        isActive ? "h-[70%]" : "group-hover:h-[30%]"
                      }`}
                      aria-hidden="true"
                    />
                    {Icon ? (
                      <Icon className={`h-[18px] w-[18px] shrink-0 ${isActive ? "text-accent-text" : ""}`} aria-hidden="true" />
                    ) : (
                      <span className="w-[18px] shrink-0 font-mono text-[10px] text-faint">{pad2(i + 1)}</span>
                    )}
                    {!isCollapsed && <span className="truncate">{l.label}</span>}
                  </>
                )}
              </NavLink>
            </div>
          );
        })}
      </nav>
    );
  };

  const roleLabel = ROLE_LABELS[user?.role] || user?.role;

  const sidebarInner = (isCollapsed) => (
    <div className="flex h-full flex-col">
      <div className={`flex h-[68px] items-center border-b border-line ${isCollapsed ? "justify-center px-2" : "px-5"}`}>
        <Logo compact={isCollapsed} />
      </div>

      {!isCollapsed && (
        <div className="border-b border-line px-5 py-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="eyebrow-accent">// Control panel</p>
              <p className="mt-2 font-pixel text-[19px] leading-tight tracking-[0.06em] text-fg">{title}</p>
            </div>
            <span className="chrome-obj float-a shrink-0" aria-hidden="true">
              <ChromeShape shape="orbit" size={40} />
            </span>
          </div>
        </div>
      )}

      <div className="flex-1 overflow-y-auto px-3 py-4">{renderNav(isCollapsed)}</div>

      <div className="border-t border-line p-3">
        <div className={`flex items-center gap-3 ${isCollapsed ? "justify-center" : "px-2 py-1"}`}>
          <span className="grid h-9 w-9 shrink-0 place-items-center border border-line-strong bg-surface-2 font-pixel text-[13px] text-fg">
            {initials(user?.name)}
          </span>
          {!isCollapsed && (
            <div className="min-w-0">
              <p className="truncate text-sm font-medium text-fg">{user?.name}</p>
              <p className="truncate font-mono text-[10.5px] uppercase tracking-[0.12em] text-muted">{roleLabel}</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-bg text-fg">
      {/* desktop sidebar */}
      <aside
        className={`sticky top-0 hidden h-screen shrink-0 border-r border-line bg-bg-2 transition-[width] duration-300 lg:block ${
          collapsed ? "w-[76px]" : "w-[272px]"
        }`}
      >
        {sidebarInner(collapsed)}
        <button
          type="button"
          onClick={() => setCollapsed((c) => !c)}
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          aria-expanded={!collapsed}
          className="absolute -right-3 top-[82px] grid h-6 w-6 place-items-center border border-line-strong bg-bg text-muted transition-colors hover:border-accent hover:text-accent-text"
        >
          <ChevronDoubleLeftIcon className={`h-3.5 w-3.5 transition-transform duration-300 ${collapsed ? "rotate-180" : ""}`} />
        </button>
      </aside>

      {/* mobile drawer */}
      <div className={`fixed inset-0 z-[60] lg:hidden ${mobileOpen ? "" : "pointer-events-none"}`} aria-hidden={!mobileOpen} inert={!mobileOpen}>
        <div
          className={`absolute inset-0 bg-[var(--overlay)] transition-opacity duration-300 ${mobileOpen ? "opacity-100" : "opacity-0"}`}
          onClick={() => setMobileOpen(false)}
        />
        <aside
          className={`absolute inset-y-0 left-0 w-[288px] max-w-[85vw] border-r border-line bg-bg-2 transition-transform duration-300 ${
            mobileOpen ? "translate-x-0" : "-translate-x-full"
          }`}
          role={mobileOpen ? "dialog" : undefined}
          aria-modal={mobileOpen ? "true" : undefined}
          aria-label="Navigation"
        >
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="btn btn-quiet btn-icon absolute right-3 top-4 h-9 w-9"
            aria-label="Close navigation"
          >
            <XMarkIcon className="h-5 w-5" />
          </button>
          {sidebarInner(false)}
        </aside>
      </div>

      <div className="flex min-w-0 flex-1 flex-col">
        {/* top bar */}
        <header className="sticky top-0 z-40 flex h-[68px] items-center gap-3 border-b border-line bg-bg/85 px-4 backdrop-blur-md sm:px-6">
          <button
            type="button"
            className="btn btn-ghost btn-icon h-10 w-10 lg:hidden"
            onClick={() => setMobileOpen(true)}
            aria-label="Open navigation"
          >
            <Bars3Icon className="h-5 w-5" />
          </button>

          <nav aria-label="Breadcrumb" className="min-w-0 flex-1">
            <ol className="flex min-w-0 items-center gap-2 font-mono text-[11px] uppercase tracking-[0.16em]">
              {crumbs.map((c, i) => {
                const last = i === crumbs.length - 1;
                return (
                  <li key={`${c.label}-${i}`} className={`flex min-w-0 items-center gap-2 ${i < crumbs.length - 2 ? "hidden sm:flex" : ""}`}>
                    {i > 0 && <span className="text-faint">/</span>}
                    {c.to && !last ? (
                      <Link to={c.to} className="truncate text-muted transition-colors hover:text-fg">
                        {c.label}
                      </Link>
                    ) : (
                      <span className="truncate text-fg" aria-current={last ? "page" : undefined}>
                        {c.label}
                      </span>
                    )}
                  </li>
                );
              })}
            </ol>
          </nav>

          <LiveClock className="hidden md:inline-flex" />
          <NotificationBell />
          <ThemeToggle />

          <Menu as="div" className="relative">
            <MenuButton className="flex h-10 items-center gap-2 border border-line-strong px-2 transition-colors hover:border-fg data-[open]:border-accent" aria-label="Account menu">
              <span className="grid h-7 w-7 place-items-center bg-invert font-pixel text-[11px] text-invert-fg">{initials(user?.name)}</span>
              <span className="hidden max-w-[140px] truncate pr-1 text-sm text-fg sm:block">{user?.name?.split(" ")[0]}</span>
            </MenuButton>
            <MenuItems
              anchor="bottom end"
              transition
              className="win z-[70] mt-2 w-64 origin-top-right transition duration-150 ease-out [--anchor-gap:8px] focus:outline-none data-[closed]:scale-95 data-[closed]:opacity-0"
            >
              <div className="win-bar">
                <span>USER.SYS</span>
              </div>
              <div className="border-b border-line px-4 py-3">
                <p className="truncate font-medium text-fg">{user?.name}</p>
                <p className="truncate text-xs text-muted">{user?.email}</p>
                <span className="badge badge-accent mt-2">{roleLabel}</span>
              </div>
              <div className="p-1.5">
                {STUDENT_ROLES.includes(user?.role) && (
                  <MenuItem>
                    <Link to="/dashboard/participant/profile" className="flex items-center gap-3 px-3 py-2 text-sm text-fg-2 data-[focus]:bg-surface-2 data-[focus]:text-fg">
                      <UserCircleIcon className="h-4 w-4" /> Profile & settings
                    </Link>
                  </MenuItem>
                )}
                {MULTI_MODE_ROLES.includes(user?.role) && (
                  <MenuItem>
                    <Link to="/select-mode" className="flex items-center gap-3 px-3 py-2 text-sm text-fg-2 data-[focus]:bg-surface-2 data-[focus]:text-fg">
                      <ArrowsRightLeftIcon className="h-4 w-4" /> Switch dashboard mode
                    </Link>
                  </MenuItem>
                )}
                <MenuItem>
                  <Link to="/" className="flex items-center gap-3 px-3 py-2 text-sm text-fg-2 data-[focus]:bg-surface-2 data-[focus]:text-fg">
                    <GlobeAltIcon className="h-4 w-4" /> Public site
                  </Link>
                </MenuItem>
                <MenuItem>
                  <button
                    type="button"
                    onClick={logout}
                    className="flex w-full items-center gap-3 px-3 py-2 text-left text-sm text-danger data-[focus]:bg-danger-soft"
                  >
                    <ArrowLeftStartOnRectangleIcon className="h-4 w-4" /> Logout
                  </button>
                </MenuItem>
              </div>
            </MenuItems>
          </Menu>
        </header>

        <main id="main" className="flex-1 px-4 py-8 sm:px-6 lg:px-10 lg:py-10">
          <div key={pathname} className="page-enter mx-auto w-full max-w-[1280px]">
            <h1 className="sr-only">{current}</h1>
            <Suspense fallback={<RouteFallback />}>
              <Outlet />
            </Suspense>
          </div>
        </main>

        <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-line px-4 py-4 font-mono text-[10.5px] uppercase tracking-[0.18em] text-faint sm:px-6 lg:px-10">
          <span>CSE//EVENTS · Department of CSE</span>
          <span>© {new Date().getFullYear()}</span>
        </footer>
      </div>
    </div>
  );
}
