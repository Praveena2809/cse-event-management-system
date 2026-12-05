// Where each role lands after login / when pressing "Dashboard".
export const dashboardPathFor = (role) =>
  role === "participant"
    ? "/dashboard/participant"
    : role === "coordinator" || role === "faculty"
      ? "/dashboard/coordinator"
      : role === "hod"
        ? "/dashboard/hod"
        : role === "admin"
          ? "/dashboard/admin"
          : null;

export const ROLE_LABELS = {
  participant: "Student",
  coordinator: "Student Coordinator",
  faculty: "Faculty Coordinator",
  hod: "Head of Department",
  admin: "System Admin",
};
