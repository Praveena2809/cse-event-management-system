import { AcademicCapIcon, ClipboardDocumentListIcon, BuildingOffice2Icon, RectangleStackIcon, SparklesIcon, Squares2X2Icon, UsersIcon } from "@heroicons/react/24/outline";
import DashboardLayout from "../layouts/DashboardLayout";

export default function AdminDashboard() {
  return (
    <DashboardLayout
      title="System Admin"
      links={[
        { to: "/dashboard/admin", label: "Overview", end: true, icon: Squares2X2Icon, section: "System" },
        { to: "/dashboard/admin/users", label: "Manage Users", icon: UsersIcon, section: "System" },
        { to: "/dashboard/admin/venues", label: "Manage Venues", icon: BuildingOffice2Icon, section: "System" },
        { to: "/dashboard/admin/manage-events", label: "Manage Events", icon: RectangleStackIcon, section: "System" },
        { to: "/dashboard/admin/academic-year", label: "Academic Year", icon: AcademicCapIcon, section: "System" },
        { to: "/dashboard/admin/flagship", label: "Homepage flagship", icon: SparklesIcon, section: "System" },
        { to: "/dashboard/admin/audit", label: "Audit log", icon: ClipboardDocumentListIcon, section: "System" },
      ]}
    />
  );
}
