import {
  BanknotesIcon,
  CalendarDaysIcon,
  ClipboardDocumentListIcon,
  PresentationChartLineIcon,
  ChartBarIcon,
  DocumentChartBarIcon,
  DocumentTextIcon,
  ChatBubbleLeftRightIcon,
  ClipboardDocumentCheckIcon,
  IdentificationIcon,
  MegaphoneIcon,
  RectangleStackIcon,
  ShieldCheckIcon,
  SparklesIcon,
  Squares2X2Icon,
  TrophyIcon,
} from "@heroicons/react/24/outline";
import DashboardLayout from "../layouts/DashboardLayout";

export default function HodDashboard() {
  return (
    <DashboardLayout
      title="HOD"
      links={[
        { to: "/dashboard/hod", label: "Overview", end: true, icon: Squares2X2Icon, section: "Department" },
        { to: "/dashboard/hod/pending-approvals", label: "Event Approvals", icon: ClipboardDocumentCheckIcon, section: "Department" },
        { to: "/dashboard/hod/events", label: "All Events", icon: RectangleStackIcon, section: "Department" },
        { to: "/dashboard/hod/coordinator-applications", label: "Coordinator Applications", icon: IdentificationIcon, section: "Department" },
        { to: "/dashboard/hod/head-coordinators", label: "Manage Head Coordinators", icon: ShieldCheckIcon, section: "Department" },
        { to: "/dashboard/hod/calendar", label: "Department calendar", icon: CalendarDaysIcon, section: "Department" },
        { to: "/dashboard/hod/handover", label: "Handover notes", icon: DocumentTextIcon, section: "Department" },
        { to: "/dashboard/hod/flagship", label: "Homepage flagship", icon: SparklesIcon, section: "Department" },
        { to: "/dashboard/hod/performance", label: "Team performance", icon: PresentationChartLineIcon, section: "Insights" },
        { to: "/dashboard/hod/analytics", label: "Analytics", icon: ChartBarIcon, section: "Insights" },
        { to: "/dashboard/hod/reports", label: "Reports", icon: DocumentChartBarIcon, section: "Insights" },
        { to: "/dashboard/hod/budgets", label: "Budgets", icon: BanknotesIcon, section: "Insights" },
        { to: "/dashboard/hod/feedbacks", label: "Event Feedbacks", icon: ChatBubbleLeftRightIcon, section: "Insights" },
        { to: "/dashboard/hod/leaderboard", label: "Coordinator Leaderboard", icon: TrophyIcon, section: "Insights" },
        { to: "/dashboard/hod/announcements", label: "Announcements", icon: MegaphoneIcon, section: "Communicate" },
        { to: "/dashboard/hod/audit", label: "Audit log", icon: ClipboardDocumentListIcon, section: "Communicate" },
      ]}
    />
  );
}
