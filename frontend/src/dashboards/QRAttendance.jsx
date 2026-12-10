import { useEffect, useRef, useState } from "react";
import toast from "react-hot-toast";
import { Html5Qrcode } from "html5-qrcode";
import { api } from "../services/api";
import { useLocation } from "react-router-dom";
// Volunteers scan through their own route, which checks the event team gave
// them the attendance task for the scanned participant's event.
const SCAN_URL = {
  coordinator: "/registrations/attendance/scan",
  volunteer: "/volunteers/tasks/attendance/scan",
};

export default function QRAttendance({ mode = "coordinator" }) {
  const regionId = "qr-reader";
  const scannerRef = useRef(null);
  const [running, setRunning] = useState(false);
  const [last, setLast] = useState(null);
  const location = useLocation();

const { sessionNumber } = location.state || {};


  useEffect(() => {
    return () => {
      try {
        scannerRef.current?.stop?.();
      } catch {
        // scanner already stopped
      }
    };
  }, []);

  const start = async () => {
    if (running) return;
    const scanner = new Html5Qrcode(regionId);
    scannerRef.current = scanner;

    try {
      await scanner.start(
        { facingMode: "environment" },
        { fps: 10, qrbox: { width: 250, height: 250 } },
        async (decodedText) => {
          try {
            const parsed = JSON.parse(decodedText);
            const qrToken = parsed.qrToken;
            if (!qrToken) throw new Error("Invalid QR payload");

            const { data } = await api.post(
              SCAN_URL[mode] || SCAN_URL.coordinator,
              {
                qrToken,
                sessionNumber,
              }
            );
            
            setLast(data.registration);
            toast.success("Attendance marked");
          } catch (err) {
            toast.error(err?.response?.data?.message || err.message || "Scan failed");
          }
        }
      );
      setRunning(true);
    } catch {
      toast.error("Camera permission / scanner error");
    }
  };

  const stop = async () => {
    try {
      await scannerRef.current?.stop();
      await scannerRef.current?.clear();
    } catch {
      // scanner already stopped
    }
    setRunning(false);
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="page-title">QR Attendance</h3>
          <p className="text-sm text-success">
  Session: {sessionNumber}
</p>
          <p className="text-sm text-muted">Scan participant QR to mark attendance.</p>
        </div>
        <div className="flex gap-2">
          {!running ? (
            <button onClick={start} className="btn btn-primary">
              Start Scanner
            </button>
          ) : (
            <button onClick={stop} className="btn btn-ghost">
              Stop
            </button>
          )}
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <div className="rounded-xl border border-line bg-surface p-4">
          <div id={regionId} />
        </div>
        <div className="rounded-xl border border-line bg-surface-2 p-4">
          <p className="font-semibold text-fg">Last scan</p>
          {last ? (
            <div className="mt-2 text-sm text-fg-2">
              <p>Registration: {last._id}</p>
              <p>Status: {last.status}</p>
            </div>
          ) : (
            <p className="mt-2 text-sm text-muted">No scans yet.</p>
          )}
        </div>
      </div>
    </div>
  );
}

