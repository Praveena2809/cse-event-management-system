import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { CheckBadgeIcon, XCircleIcon } from "@heroicons/react/24/outline";
import { api } from "../services/api";
import { fmtDate } from "../utils/format";
import { Skeleton } from "../components/ui/Skeleton";

const TYPE = { winner: "Winner", runner: "Runner-up", attendee: "Participation" };

// Public page behind the QR code printed on every certificate.
export default function VerifyCertificate({ volunteer = false }) {
  const { token } = useParams();
  const [state, setState] = useState({ loading: true });

  useEffect(() => {
    let alive = true;
    const url = volunteer ? `/volunteers/verify/${token}` : `/registrations/certificates/verify/${token}`;
    api.get(url).then(
      ({ data }) => alive && setState({ loading: false, ...data }),
      () => alive && setState({ loading: false, valid: false })
    );
    return () => {
      alive = false;
    };
  }, [token, volunteer]);

  const rows = state.valid
    ? volunteer
      ? [
          ["Awarded to", state.name],
          ["Certificate", "Volunteer"],
          ["Event", state.event],
          ["Role", state.role],
          ["Hours", state.hours],
          ["Date", fmtDate(state.date)],
        ]
      : [
          ["Awarded to", state.name],
          ["Certificate", `${TYPE[state.certificateType] || "Participation"}${state.position ? ` (${state.position})` : ""}`],
          ["Event", state.event],
          ["Session", state.subevent],
          ["Held on", state.dateText],
          ["Issued", fmtDate(state.issuedAt)],
        ]
    : [];

  return (
    <main className="mx-auto max-w-xl px-4 py-16">
      <div className="card p-6 sm:p-8">
        <p className="eyebrow mb-3">Certificate verification</p>
        {state.loading ? (
          <Skeleton className="h-40 w-full" />
        ) : state.valid ? (
          <>
            <div className="mb-6 flex items-center gap-3 text-success">
              <CheckBadgeIcon className="h-8 w-8" aria-hidden="true" />
              <h1 className="font-pixel text-2xl tracking-[0.08em]">Genuine certificate</h1>
            </div>
            <dl className="divide-y divide-line border border-line">
              {rows
                .filter(([, v]) => v !== undefined && v !== null && v !== "")
                .map(([k, v]) => (
                  <div key={k} className="grid grid-cols-[120px_1fr] gap-3 px-4 py-2.5 text-sm">
                    <dt className="eyebrow self-center">{k}</dt>
                    <dd className="text-fg">{v}</dd>
                  </div>
                ))}
            </dl>
            <p className="mt-4 text-[13px] text-muted">Issued by the CSE Department, College of Engineering Guindy, Anna University.</p>
          </>
        ) : (
          <>
            <div className="mb-4 flex items-center gap-3 text-danger">
              <XCircleIcon className="h-8 w-8" aria-hidden="true" />
              <h1 className="font-pixel text-2xl tracking-[0.08em]">Not found</h1>
            </div>
            <p className="text-sm text-muted">We have no certificate with this code. Check that the full link from the QR code was opened.</p>
          </>
        )}
        <Link to="/" className="btn btn-ghost btn-sm mt-6">
          ← CSE Events
        </Link>
      </div>
    </main>
  );
}
