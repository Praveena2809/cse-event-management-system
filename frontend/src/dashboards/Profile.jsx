import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import { useAuth } from "../context/AuthContext";
import { api } from "../services/api";
import PageHeader from "../components/ui/PageHeader";
import { STUDENT_YEARS, isPassedOut, yearLabel } from "../utils/year";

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
  const isStudent = STUDENT_ROLES.includes(user?.role);

  const onSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = { ...form };
      if (passedOut) delete payload.year;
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

        {input("department", "Department")}
        {input("collegeName", "College name")}

        <div className="flex justify-end md:col-span-2">
          <button disabled={saving} className="btn btn-primary">
            {saving ? "Saving…" : "Save changes"}
          </button>
        </div>
      </form>
    </div>
  );
}
