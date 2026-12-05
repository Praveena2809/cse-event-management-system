import { Suspense } from "react";
import { Outlet, useLocation } from "react-router-dom";
import RouteFallback from "../components/ui/RouteFallback";
import Navbar from "../components/Navbar";
import Footer from "../components/Footer";

// Public chrome (navbar + footer). Dashboards render their own control-panel
// shell, so /dashboard/* routes pass straight through.
export default function MainLayout() {
  const { pathname } = useLocation();

  if (pathname.startsWith("/dashboard")) {
    return (
      <Suspense fallback={<RouteFallback />}>
        <Outlet />
      </Suspense>
    );
  }

  const fullBleed = pathname === "/";

  return (
    <div className="flex min-h-screen flex-col bg-bg text-fg">
      <Navbar />
      <main id="main" className="flex-1">
        <div
          key={pathname}
          className={`page-enter ${fullBleed ? "" : "mx-auto w-full max-w-[1400px] px-4 py-10 sm:px-6 md:py-14 lg:px-10"}`}
        >
          <Suspense fallback={<RouteFallback />}>
            <Outlet />
          </Suspense>
        </div>
      </main>
      <Footer />
    </div>
  );
}
