import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import { useAuth } from "../context/AuthContext";
import { api } from "../services/api";

export default function Profile() {
  const { user, reload } = useAuth();
  const [form, setForm] = useState({ name: "", phone: "", year: "", department: "", collegeName: "" });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (user) {
      setForm({
        name: user.name || "",
        phone: user.phone || "",
        year: user.year || "",
        department: user.department || "",
        collegeName: user.collegeName || "",
      });
    }
  }, [user]);

  const onChange = (e) => setForm((f) => ({ ...f, [e.target.name]: e.target.value }));

  const onSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.put("/auth/me", form);
      await reload();
      toast.success("Profile updated");
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <div>
        <h3 className="page-title">Profile</h3>
        <p className="text-sm text-muted">Update your details.</p>
      </div>

      <form onSubmit={onSave} className="grid gap-4 md:grid-cols-2">
        {[
          ["name", "Name"],
          ["phone", "Phone"],
          ["year", "Year"],
          ["department", "Department"],
          ["collegeName", "College Name (if external)"],
        ].map(([name, label]) => (
          <div key={name} className={name === "collegeName" ? "md:col-span-2" : ""}>
            <label className="field-label">{label}</label>
            <input
              name={name}
              value={form[name]}
              onChange={onChange}
              className="input mt-1 w-full"
            />
          </div>
        ))}

        <button
          disabled={saving}
          className="btn btn-primary md:col-span-2"
        >
          {saving ? "Saving..." : "Save Changes"}
        </button>
      </form>
    </div>
  );
}

