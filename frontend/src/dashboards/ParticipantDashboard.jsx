import {
  ClipboardDocumentListIcon,
  IdentificationIcon,
  Squares2X2Icon,
  TrophyIcon,
  UserCircleIcon,
} from "@heroicons/react/24/outline";
import DashboardLayout from "../layouts/DashboardLayout";

export default function ParticipantDashboard() {
  return (
    <DashboardLayout
      title="Student"
      links={[
        { to: "/dashboard/participant", label: "Overview", end: true, icon: Squares2X2Icon, section: "Workspace" },
        { to: "/dashboard/participant/registrations", label: "My Registrations", icon: ClipboardDocumentListIcon, section: "Workspace" },
        { to: "/leaderboard", label: "Leaderboard", icon: TrophyIcon, section: "Workspace" },
        { to: "/dashboard/participant/apply-coordinator", label: "Apply as Coordinator", icon: IdentificationIcon, section: "Account" },
        { to: "/dashboard/participant/profile", label: "Profile", icon: UserCircleIcon, section: "Account" },
      ]}
    />
  );
}
