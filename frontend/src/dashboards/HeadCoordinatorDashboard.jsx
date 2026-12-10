import {
  BanknotesIcon,
  CalendarDaysIcon,
  PresentationChartLineIcon,
  ChartBarIcon,
  CommandLineIcon,
  DocumentTextIcon,
  HandRaisedIcon,
  SparklesIcon,
  DocumentPlusIcon,
  MegaphoneIcon,
  RectangleStackIcon,
  Squares2X2Icon,
  UserGroupIcon,
  WrenchScrewdriverIcon,
} from "@heroicons/react/24/outline";
import DashboardLayout from "../layouts/DashboardLayout";

// Head coordinator workspace: department-wide oversight. Their own coordinator
// tools stay in the coordinator dashboard (linked at the bottom).
export default function HeadCoordinatorDashboard() {
  return (
    <DashboardLayout
      title="Head Coordinator"
      links={[
        { to: "/dashboard/head-coordinator", label: "Overview", end: true, icon: Squares2X2Icon, section: "Department" },
        { to: "/dashboard/head-coordinator/events", label: "All Events", icon: RectangleStackIcon, section: "Department" },
        { to: "/dashboard/head-coordinator/manage", label: "Event Operations", icon: WrenchScrewdriverIcon, section: "Department" },
        { to: "/dashboard/head-coordinator/create-event", label: "Propose Event", icon: DocumentPlusIcon, section: "Department" },
        { to: "/dashboard/head-coordinator/volunteers", label: "Volunteers", icon: HandRaisedIcon, section: "Department" },
        { to: "/dashboard/head-coordinator/budgets", label: "Budgets", icon: BanknotesIcon, section: "Department" },
        { to: "/dashboard/head-coordinator/calendar", label: "Department calendar", icon: CalendarDaysIcon, section: "Department" },
        { to: "/dashboard/head-coordinator/flagship", label: "Homepage flagship", icon: SparklesIcon, section: "Department" },
        { to: "/dashboard/head-coordinator/coordinators", label: "Coordinators", icon: UserGroupIcon, section: "People" },
        { to: "/dashboard/head-coordinator/announcements", label: "Announcements", icon: MegaphoneIcon, section: "People" },
        { to: "/dashboard/head-coordinator/performance", label: "Team performance", icon: PresentationChartLineIcon, section: "Insights" },
        { to: "/dashboard/head-coordinator/reports", label: "Reports", icon: ChartBarIcon, section: "Insights" },
        { to: "/dashboard/head-coordinator/handover", label: "Handover notes", icon: DocumentTextIcon, section: "Insights" },
        { to: "/dashboard/coordinator", label: "My coordinator workspace", icon: CommandLineIcon, section: "Switch" },
      ]}
    />
  );
}
