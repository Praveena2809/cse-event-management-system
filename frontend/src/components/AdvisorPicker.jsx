import { useEffect, useState } from "react";
import { api } from "../services/api";

// Optional faculty advisor for a proposal (hidden for faculty, who need none).
export default function AdvisorPicker({ value, onChange }) {
  const [faculty, setFaculty] = useState([]);
  useEffect(() => {
    let alive = true;
    api.get("/events/advisors/faculty").then(
      ({ data }) => alive && setFaculty(data.faculty || []),
      () => {}
    );
    return () => {
      alive = false;
    };
  }, []);
  return (
    <div className="md:col-span-2">
      <label htmlFor="faculty-advisor" className="field-label">
        Faculty advisor <span className="normal-case text-faint">(optional)</span>
      </label>
      <select id="faculty-advisor" value={value || ""} onChange={(e) => onChange(e.target.value)} className="input mt-1 w-full">
        <option value="">No faculty advisor — send straight to the HOD</option>
        {faculty.map((f) => (
          <option key={f._id} value={f._id}>
            {f.name}
            {f.department ? ` · ${f.department}` : ""}
          </option>
        ))}
      </select>
      {value && <p className="mt-1 text-xs text-muted">The advisor endorses the proposal first; it reaches the HOD after their sign-off.</p>}
    </div>
  );
}
