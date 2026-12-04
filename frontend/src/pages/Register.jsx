// import { useState } from "react";
// import { Link, useNavigate } from "react-router-dom";
// import toast from "react-hot-toast";
// import { useAuth } from "../context/AuthContext";
import AuthShell from "../components/ui/AuthShell";
import PasswordInput from "../components/ui/PasswordInput";
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import { useAuth } from "../context/AuthContext";

export default function Register() {
  // const { register } = useAuth();
  const { signup } = useAuth();
  const navigate = useNavigate();

  const [form, setForm] = useState({
    name: "",
    registerNumber: "",
    year: "",
    section: "",
    department: "CSE",
    phone: "",
    email: "",
    password: "",
    confirmPassword: "",
    collegeName: "",
    role: "participant",
  });

  const [loading, setLoading] = useState(false);
  const [collegeOption, setCollegeOption] = useState("");
  const [customCollege, setCustomCollege] = useState("");

  const onChange = (e) => {
    setForm((f) => ({
      ...f,
      [e.target.name]: e.target.value,
    }));
  };

  const onSubmit = async (e) => {
    e.preventDefault();
    if (form.password !== form.confirmPassword) {
      toast.error("Passwords do not match");
      return;
    }

    if (!collegeOption) {
      toast.error("Please select a college option");
      return;
    }

    const finalCollegeName = collegeOption === "College of Engineering, Guindy, Anna University"
      ? "College of Engineering, Guindy, Anna University"
      : customCollege.trim();

    if (!finalCollegeName) {
      toast.error("Please enter your college name");
      return;
    }

    setLoading(true);

    try {
      const payload = {
        ...form,
        collegeName: finalCollegeName,
      };

      await signup(payload);
    
      toast.success(
        "Account created. Please verify your email before logging in."
      );
    
      navigate("/login/participant");
    } catch (err) {
      console.error(err);

      toast.error(
        err?.response?.data?.message ||
          "Sign up failed"
      );
    } finally {
      setLoading(false);
    }
  };

  const field = (name, label, props = {}, span = false) => (
    <div className={span ? "md:col-span-2" : ""}>
      <label htmlFor={`reg-${name}`} className="field-label">
        {label}
      </label>
      <input id={`reg-${name}`} name={name} value={form[name]} onChange={onChange} className="input" {...props} />
    </div>
  );

  const mismatch = form.confirmPassword && form.password !== form.confirmPassword;

  return (
    <AuthShell
      wide
      windowTitle="signup.exe"
      eyebrow="// New participant"
      title="Student sign up"
      subtitle="Create an account to register for events, track attendance and collect certificates."
      footer={
        <span>
          Already have an account?{" "}
          <Link to="/login/participant" className="link">
            Login
          </Link>
        </span>
      }
    >
      <form onSubmit={onSubmit} className="grid gap-5 md:grid-cols-2">
        {field("name", "Full name", { placeholder: "Your full name", autoComplete: "name", required: true }, true)}
        {field("registerNumber", "Register number", { placeholder: "e.g. CSE001" })}

        <div>
          <label htmlFor="reg-year" className="field-label">
            Year
          </label>
          <select id="reg-year" name="year" value={form.year} onChange={onChange} className="input">
            <option value="">Select year</option>
            <option value="1">1st Year</option>
            <option value="2">2nd Year</option>
            <option value="3">3rd Year</option>
            <option value="4">4th Year</option>
          </select>
        </div>

        {field("section", "Section", { placeholder: "e.g. A", maxLength: 10, autoCapitalize: "characters" })}
        {field("department", "Department")}
        {field("phone", "Phone number", { placeholder: "10-digit mobile", autoComplete: "tel", inputMode: "tel", required: true })}
        {field("email", "Email", { type: "email", placeholder: "you@college.edu", autoComplete: "email", required: true })}

        <div className="md:col-span-2">
          <label htmlFor="reg-college" className="field-label">
            College
          </label>
          <select
            id="reg-college"
            name="collegeOption"
            value={collegeOption}
            onChange={(e) => setCollegeOption(e.target.value)}
            className="input"
            required
          >
            <option value="">Select college</option>
            <option value="College of Engineering, Guindy, Anna University">
              College of Engineering, Guindy, Anna University
            </option>
            <option value="Other">Other</option>
          </select>
        </div>

        {collegeOption === "Other" && (
          <div className="animate-fade-up md:col-span-2">
            <label htmlFor="reg-custom-college" className="field-label">
              College name
            </label>
            <input
              id="reg-custom-college"
              type="text"
              name="customCollege"
              value={customCollege}
              onChange={(e) => setCustomCollege(e.target.value)}
              placeholder="Enter your college name"
              className="input"
              required
            />
          </div>
        )}

        <div>
          <label htmlFor="reg-password" className="field-label">
            Password
          </label>
          <PasswordInput
            id="reg-password"
            name="password"
            value={form.password}
            onChange={onChange}
            placeholder="Minimum 6 characters"
            autoComplete="new-password"
            minLength={6}
            required
          />
        </div>
        <div>
          <label htmlFor="reg-confirm" className="field-label">
            Confirm password
          </label>
          <PasswordInput
            id="reg-confirm"
            name="confirmPassword"
            value={form.confirmPassword}
            onChange={onChange}
            placeholder="Re-enter password"
            autoComplete="new-password"
            aria-invalid={mismatch ? "true" : undefined}
            aria-describedby="reg-confirm-status"
            required
          />
          {form.confirmPassword && (
            <p id="reg-confirm-status" className={mismatch ? "field-error" : "mt-1.5 font-mono text-[11.5px] text-success"}>
              {mismatch ? "✗ Passwords do not match" : "✓ Passwords match"}
            </p>
          )}
        </div>

        <button type="submit" disabled={loading} className="btn btn-primary btn-lg mt-2 md:col-span-2">
          {loading ? "Creating account…" : "Create account"}
          {!loading && <span className="btn-arrow">→</span>}
        </button>
      </form>
    </AuthShell>
  );
}
