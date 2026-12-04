import {
  ChartBarIcon,
  ChatBubbleLeftRightIcon,
  ClipboardDocumentCheckIcon,
  IdentificationIcon,
  MegaphoneIcon,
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
        { to: "/dashboard/hod/coordinator-applications", label: "Coordinator Applications", icon: IdentificationIcon, section: "Department" },
        { to: "/dashboard/hod/analytics", label: "Analytics", icon: ChartBarIcon, section: "Insights" },
        { to: "/dashboard/hod/feedbacks", label: "Event Feedbacks", icon: ChatBubbleLeftRightIcon, section: "Insights" },
        { to: "/dashboard/hod/leaderboard", label: "Coordinator Leaderboard", icon: TrophyIcon, section: "Insights" },
        { to: "/dashboard/hod/announcements", label: "Announcements", icon: MegaphoneIcon, section: "Communicate" },
      ]}
    />
  );
}
