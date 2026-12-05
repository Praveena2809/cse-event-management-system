import { statusBadge } from "../../utils/status";

export default function StatusBadge({ status }) {
  const { cls, label } = statusBadge(status);
  return <span className={cls}>{label}</span>;
}
