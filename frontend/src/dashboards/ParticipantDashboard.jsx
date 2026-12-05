import {
  ClipboardDocumentListIcon,
  HandRaisedIcon,
  IdentificationIcon,
  UserIcon,
  Squares2X2Icon,
  TrophyIcon,
  UserCircleIcon,
} from "@heroicons/react/24/outline";
import DashboardLayout from "../layouts/DashboardLayout";
import { useAuth } from "../context/AuthContext";

export default function ParticipantDashboard() {
  const { user } = useAuth();
  // only CEG CSE students can apply to become coordinators
  const canApply = (user?.participantType || "ceg_cse") === "ceg_cse";
  return (
    <DashboardLayout
      title="Student"
      links={[
        { to: "/dashboard/participant", label: "Overview", end: true, icon: Squares2X2Icon, section: "Workspace" },
        { to: "/dashboard/participant/registrations", label: "My Registrations", icon: ClipboardDocumentListIcon, section: "Workspace" },
        { to: "/dashboard/participant/volunteer", label: "Volunteer", icon: HandRaisedIcon, section: "Workspace" },
        { to: "/leaderboard", label: "Leaderboard", icon: TrophyIcon, section: "Workspace" },
        ...(canApply
          ? [{ to: "/dashboard/participant/apply-coordinator", label: "Apply as Coordinator", icon: IdentificationIcon, section: "Account" }]
          : []),
        { to: "/dashboard/participant/portfolio", label: "Portfolio", icon: UserIcon, section: "Account" },
        { to: "/dashboard/participant/profile", label: "Profile", icon: UserCircleIcon, section: "Account" },
      ]}
    />
  );
}
