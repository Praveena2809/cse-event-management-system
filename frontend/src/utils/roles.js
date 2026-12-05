// Where each role lands after login / when pressing "Dashboard".
export const dashboardPathFor = (role) =>
  role === "participant"
    ? "/dashboard/participant"
    : role === "coordinator" || role === "faculty"
      ? "/dashboard/coordinator"
      : role === "head_coordinator"
        ? "/dashboard/head-coordinator"
      : role === "hod"
        ? "/dashboard/hod"
        : role === "admin"
          ? "/dashboard/admin"
          : null;

export const ROLE_LABELS = {
  participant: "Student",
  coordinator: "Student Coordinator",
  head_coordinator: "Head Coordinator",
  faculty: "Faculty Coordinator",
  hod: "Head of Department",
  admin: "System Admin",
};

// Student accounts (participant dashboard, registrations, year of study).
export const STUDENT_ROLES = ["participant", "coordinator", "head_coordinator"];

// Student accounts that can switch between dashboards (/select-mode).
export const MULTI_MODE_ROLES = ["coordinator", "head_coordinator"];
