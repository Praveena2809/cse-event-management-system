// Certificate / workshop-test eligibility indicator.
// `status` comes from the backend: { issued, canDownload, reason, test }.

const TEST_BADGE = {
  passed: ["Test passed", "badge-success"],
  failed: ["Test not passed", "badge-danger"],
  pending: ["Test result pending", "badge-warn"],
};

export function TestResultBadge({ test }) {
  if (!test?.required) return null;
  const [label, cls] = TEST_BADGE[test.status] || TEST_BADGE.pending;
  return (
    <span className={`badge ${cls}`}>
      {label}
      {test.marks !== null && test.marks !== undefined && ` · ${test.marks}/${test.maxMarks}`}
    </span>
  );
}

export default function CertificateStatus({ status }) {
  if (!status) return null;
  return (
    <div className="flex flex-wrap items-center gap-2">
      {status.issued ? (
        <span className="badge badge-success">
          Certificate issued
        </span>
      ) : status.canDownload ? (
        <span className="badge badge-accent">
          Certificate available
        </span>
      ) : (
        <span className="badge">
          Not eligible yet
        </span>
      )}
      <TestResultBadge test={status.test} />
      {!status.canDownload && status.reason && (
        <span className="text-xs text-muted">{status.reason}</span>
      )}
    </div>
  );
}
