import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import toast from "react-hot-toast";
import { api, getErrorMessage, saveBlob } from "../services/api";
import AnnouncementCard from "../components/AnnouncementCard";
import CertificateStatus from "../components/CertificateStatus";
import GuestResendAccess from "../components/GuestResendAccess";

const card = "rounded-2xl border border-line bg-surface p-6";
const fmt = (d) =>
  d ? new Date(d).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" }) : "-";

const STATUS_BADGE = {
  registered: "badge-accent",
  attended: "badge-success",
  cancelled: "badge-danger",
};

// Guest's private page, opened with the secret link from their email.
export default function GuestAccess() {
  const [params] = useSearchParams();
  const token = params.get("token") || "";

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [downloading, setDownloading] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const load = () => setRefreshKey((k) => k + 1);

  useEffect(() => {
    let active = true;
    api
      .post("/guest/access", { token })
      .then((res) => {
        if (!active) return;
        setData(res.data);
        setError("");
      })
      .catch(async (err) => {
        const message = await getErrorMessage(err, "Invalid or expired access link");
        if (active) setError(message);
      })
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [token, refreshKey]);

  const downloadCertificate = async () => {
    try {
      setDownloading(true);
      const res = await api.post("/guest/access/certificate", { token }, { responseType: "blob" });
      saveBlob(res.data, `certificate-${data.registration._id}.pdf`);
      load(); // refresh "issued" status
    } catch (err) {
      toast.error(await getErrorMessage(err, "Certificate not available yet"));
    } finally {
      setDownloading(false);
    }
  };

  if (loading) return <div className="p-8 text-center text-muted">Loading...</div>;

  if (error) {
    return (
      <div className={`mx-auto max-w-xl space-y-4 ${card}`}>
        <h1 className="page-title">{error}</h1>
        <p className="text-sm text-muted">
          The link may be mistyped or replaced by a newer one. Guest details are also removed some time after the
          event ends. Enter your email to receive a new link.
        </p>
        <GuestResendAccess />
        <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
          <Link to="/events" className="link inline-flex">
            Browse events
          </Link>
          <Link to="/register?type=other_college" className="link inline-flex">
            Create a guest participant account instead
          </Link>
        </div>
      </div>
    );
  }

  const { registration: reg, subevent, event, certificate, announcements, retentionDays } = data;

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className={card}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-muted">Guest participant</p>
            <h1 className="mt-1 text-2xl text-fg">{reg.guest.name}</h1>
            <p className="text-sm text-muted">
              {reg.guest.collegeName} · {reg.guest.email}
            </p>
          </div>
          <span className={`badge ${STATUS_BADGE[reg.status] || STATUS_BADGE.registered}`}>
            {reg.status}
          </span>
        </div>
        <p className="mt-3 text-xs text-muted">
          Keep this link private. Your contact details are removed {retentionDays} days after the event ends.
        </p>
      </div>

      <div className="grid gap-6 md:grid-cols-[1fr_260px]">
        <div className={card}>
          <h2 className="text-lg text-fg">{subevent?.name}</h2>
          <p className="text-sm text-muted">{event?.name}</p>
          <div className="mt-4 space-y-1 text-sm text-fg-2">
            <p>📅 {fmt(subevent?.startAt)}</p>
            <p>📍 {subevent?.venue?.name || "TBA"} {subevent?.venue?.location && `· ${subevent.venue.location}`}</p>
            {subevent?.eventManager && (
              <p>
                👤 {subevent.eventManager} {subevent.managerPhone && `· ${subevent.managerPhone}`}
              </p>
            )}
            <p>🆔 Registration: {reg._id}</p>
          </div>

          {reg.guest.extraFields?.length > 0 && (
            <dl className="mt-4 grid gap-2 text-sm sm:grid-cols-2">
              {reg.guest.extraFields.map((f) => (
                <div key={f.label}>
                  <dt className="text-xs text-muted">{f.label}</dt>
                  <dd className="text-fg">{f.value}</dd>
                </div>
              ))}
            </dl>
          )}

          <div className="mt-6 border-t border-line pt-4">
            <h3 className="mb-2 text-sm text-fg">Certificate</h3>
            <CertificateStatus status={certificate} />
            <button
              onClick={downloadCertificate}
              disabled={!certificate.canDownload || downloading}
              className="btn btn-primary mt-3"
            >
              {downloading ? "Preparing..." : "Download certificate"}
            </button>
          </div>
        </div>

        <div className={`${card} text-center`}>
          <h3 className="text-sm text-fg">Attendance QR</h3>
          {reg.qrPngDataUrl ? (
            <>
              <img src={reg.qrPngDataUrl} alt="Attendance QR code" className="mx-auto mt-3 w-52 rounded-lg bg-white p-2" />
              <a
                href={reg.qrPngDataUrl}
                download="event-qr.png"
                className="link mt-3 inline-flex text-sm"
              >
                Download QR
              </a>
            </>
          ) : (
            <p className="mt-3 text-sm text-muted">QR not available</p>
          )}
        </div>
      </div>

      <div className="space-y-4">
        <h2 className="text-lg text-fg">Event announcements</h2>
        {announcements.length === 0 ? (
          <p className="rounded-xl border border-dashed border-line-strong p-6 text-center text-sm text-muted">
            No announcements yet.
          </p>
        ) : (
          announcements.map((a) => <AnnouncementCard key={a._id} announcement={a} />)
        )}
      </div>
    </div>
  );
}
