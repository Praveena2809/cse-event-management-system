import {
  BanknotesIcon,
  CalendarDaysIcon,
  DocumentCheckIcon,
  CheckBadgeIcon,
  HandRaisedIcon,
  DocumentPlusIcon,
  MegaphoneIcon,
  QrCodeIcon,
  RectangleStackIcon,
  ShieldCheckIcon,
  Squares2X2Icon,
  TrophyIcon,
  UserGroupIcon,
} from "@heroicons/react/24/outline";
import DashboardLayout from "../layouts/DashboardLayout";
import { useAuth } from "../context/AuthContext";

export default function CoordinatorDashboard() {
  const { user } = useAuth();
  return (
    <DashboardLayout
      title={user?.role === "faculty" ? "Faculty" : "Coordinator"}
      links={[
        { to: "/dashboard/coordinator", label: "Overview", end: true, icon: Squares2X2Icon, section: "Events" },
        { to: "/dashboard/coordinator/create-event", label: "Propose Event", icon: DocumentPlusIcon, section: "Events" },
        { to: "/dashboard/coordinator/my-events", label: "My Events", icon: RectangleStackIcon, section: "Events" },
        ...(user?.role === "faculty"
          ? [{ to: "/dashboard/coordinator/advisor", label: "Advisor sign-off", icon: DocumentCheckIcon, section: "Events" }]
          : []),
        { to: "/dashboard/coordinator/calendar", label: "Department calendar", icon: CalendarDaysIcon, section: "Events" },
        { to: "/dashboard/coordinator/attendance", label: "Attendance", icon: UserGroupIcon, section: "Operations" },
        { to: "/dashboard/coordinator/qr-attendance", label: "QR Attendance", icon: QrCodeIcon, section: "Operations" },
        { to: "/dashboard/coordinator/certificate-templates", label: "Certificate Templates", icon: CheckBadgeIcon, section: "Operations" },
        { to: "/dashboard/coordinator/volunteers", label: "Volunteers", icon: HandRaisedIcon, section: "Operations" },
        { to: "/dashboard/coordinator/budgets", label: "Budgets", icon: BanknotesIcon, section: "Operations" },
        { to: "/dashboard/coordinator/announcements", label: "Announcements", icon: MegaphoneIcon, section: "Communicate" },
        { to: "/dashboard/coordinator/leaderboard", label: "Leaderboard", icon: TrophyIcon, section: "Communicate" },
        ...(user?.role === "head_coordinator"
          ? [{ to: "/dashboard/head-coordinator", label: "Head coordinator workspace", icon: ShieldCheckIcon, section: "Switch" }]
          : []),
      ]}
    />
  );
}

