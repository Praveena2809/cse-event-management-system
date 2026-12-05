import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import { useAuth } from "../context/AuthContext";
import { api } from "../services/api";
import PageHeader from "../components/ui/PageHeader";
import { STUDENT_YEARS, isPassedOut, yearLabel } from "../utils/year";
import { HOME_COLLEGE, TYPE_LABEL, isGuestType } from "../utils/participantTypes";

const STUDENT_ROLES = ["participant", "coordinator", "head_coordinator"];

export default function Profile() {
  const { user, reload } = useAuth();
  const [form, setForm] = useState({ name: "", phone: "", year: "", section: "", department: "", collegeName: "" });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (user) {
      setForm({
        name: user.name || "",
        phone: user.phone || "",
        year: user.year || "",
        section: user.section || "",
        department: user.department || "",
        collegeName: user.collegeName || "",
      });
    }
  }, [user]);

  const onChange = (e) => setForm((f) => ({ ...f, [e.target.name]: e.target.value }));
  const passedOut = isPassedOut(user?.year);
  const type = user?.participantType || "ceg_cse";
  const isCeg = type === "ceg_cse" || type === "ceg_other";
  // external guests are not students: no year of study
  const isStudent = STUDENT_ROLES.includes(user?.role) && type !== "external";

  const onSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = { ...form };
      if (passedOut || !isStudent) delete payload.year;
      // fixed by the student type (only the HOD / admin can change the type)
      if (isCeg) delete payload.collegeName;
      if (type === "ceg_cse") delete payload.department;
      await api.put("/auth/me", payload);
      await reload();
      toast.success("Profile updated");
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed");
    } finally {
      setSaving(false);
    }
  };

  const input = (name, label, props = {}, span = false) => (
    <div className={span ? "md:col-span-2" : ""}>
      <label htmlFor={`pf-${name}`} className="field-label">
        {label}
      </label>
      <input id={`pf-${name}`} name={name} value={form[name]} onChange={onChange} className="input mt-1 w-full" {...props} />
    </div>
  );

  return (
    <div className="space-y-6">
      <PageHeader index="//" eyebrow="Account" title="Profile" description="Update your details. Coordinator applications use these details automatically." />

      <form onSubmit={onSave} className="card grid gap-5 p-5 sm:p-6 md:grid-cols-2">
        {STUDENT_ROLES.includes(user?.role) && (
          <div className="flex flex-wrap items-center gap-2 border-b border-line pb-4 md:col-span-2">
            <span className="field-label mb-0">Account type</span>
            <span className={`badge ${isGuestType(type) ? "badge-warn" : "badge-accent"}`}>{TYPE_LABEL[type]}</span>
            <span className="text-[12.5px] text-muted">Set at sign-up. Ask the HOD or admin if it is wrong.</span>
          </div>
        )}
        {input("name", "Name", { autoComplete: "name", required: true })}
        {input("phone", "Phone", { autoComplete: "tel", inputMode: "tel" })}

        {isStudent && (
          <div>
            <label htmlFor="pf-year" className="field-label">
              Year of study
            </label>
            {passedOut ? (
              <div className="input mt-1 flex w-full items-center justify-between">
                <span>Passed out</span>
                <span className="badge">Alumni</span>
              </div>
            ) : (
              <select id="pf-year" name="year" value={form.year} onChange={onChange} className="input mt-1 w-full">
                <option value="">Select year</option>
                {STUDENT_YEARS.map((y) => (
                  <option key={y} value={y}>
                    {yearLabel(y)}
                  </option>
                ))}
              </select>
            )}
            <p className="mt-1.5 font-mono text-[10.5px] uppercase tracking-[0.14em] text-faint">
              {passedOut ? "Locked after passing out" : "Moves up automatically each academic year"}
            </p>
          </div>
        )}
        {isStudent && input("section", "Section", { placeholder: "e.g. A", maxLength: 10 })}

        {type === "ceg_cse" ? (
          <div>
            <p className="field-label">Department</p>
            <p className="input mt-1 flex w-full items-center text-fg-2">CSE</p>
          </div>
        ) : (
          input("department", "Department")
        )}
        {isCeg ? (
          <div>
            <p className="field-label">College</p>
            <p className="input mt-1 flex w-full items-center truncate text-fg-2">{HOME_COLLEGE}</p>
          </div>
        ) : (
          input("collegeName", type === "external" ? "Organisation" : "College name")
        )}

        <div className="flex justify-end md:col-span-2">
          <button disabled={saving} className="btn btn-primary">
            {saving ? "Saving…" : "Save changes"}
          </button>
        </div>
      </form>
    </div>
  );
}
