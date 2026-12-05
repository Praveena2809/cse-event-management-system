// Status → badge variant + readable label, shared by every dashboard.
const MAP = {
  approved: ["badge-success", "Approved"],
  paid: ["badge-success", "Paid"],
  attended: ["badge-success", "Attended"],
  completed: ["badge-success", "Completed"],
  eligible: ["badge-success", "Eligible"],
  registered: ["badge-accent", "Registered"],
  pending: ["badge-warn", "Pending"],
  pending_review: ["badge-warn", "Pending review"],
  payment_pending: ["badge-warn", "Payment pending"],
  revision_requested: ["badge-warn", "Changes requested"],
  rejected: ["badge-danger", "Rejected"],
  cancelled: ["badge-danger", "Cancelled"],
  absent: ["badge-danger", "Absent"],
};

export const statusBadge = (status) => {
  const [cls, label] = MAP[status] || ["", String(status || "—").replace(/_/g, " ")];
  return { cls: `badge ${cls}`, label };
};
