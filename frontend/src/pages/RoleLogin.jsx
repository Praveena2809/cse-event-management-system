import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import { useAuth } from "../context/AuthContext";
alert("ROLE LOGIN LOADED");
console.log("ROLE LOGIN FILE LOADED");
export default function RoleLogin({ role, title, sampleEmail }) {
  const { login, logout } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState(sampleEmail || "");
  const [password, setPassword] = useState("Password123!");
  const [loading, setLoading] = useState(false);

  const dash = useMemo(() => {
    if (role === "participant") return "/dashboard/participant";
    if (role === "coordinator") return "/dashboard/coordinator";
    if (role === "hod") return "/dashboard/hod";
    return "/dashboard/admin";
  }, [role]);

  // const onSubmit = async (e) => {
  //   e.preventDefault();
  //   setLoading(true);
  //   try {
  //     console.log("Role prop:", role);
  //     //const user = await login(email, password);
  //     console.log("Role being sent:", role);
  //     const user = await login(email, password, role);
  //     // if (user.role !== role) {
  //     //   logout();
  //     //   toast.error(`This login page is for "${role}". Your account role is "${user.role}".`);
  //     //   return;
  //     // }
  //     toast.success("Logged in");
  //     navigate(dash);
  //   } catch (err) {
  //     toast.error(err?.response?.data?.message || "Login failed");
  //   } finally {
  //     setLoading(false);
  //   }
  // };
  const onSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
  
    try {
      await login(email, password, role);
  
      toast.success("Logged in");
      navigate(dash);
    } catch (err) {
      toast.error(
        err?.response?.data?.message ||
        "Login failed"
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto max-w-2xl">
      <div className="grid gap-6 md:grid-cols-2">
        <div className="rounded-2xl border border-line bg-surface p-6">
          <h2 className="text-2xl text-fg">{title} Login</h2>

          <p className="mt-1 text-sm text-muted">
            Use your account credentials to login.
          </p>

          <form onSubmit={onSubmit} className="mt-6 space-y-4">
            <div>
              <label className="field-label">Email</label>
              <input
                className="input mt-1 w-full"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                type="email"
                required
              />
            </div>
            <div>
              <label className="field-label">Password</label>
              <input
                className="input mt-1 w-full"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                type="password"
                required
              />
            </div>

            <button
              disabled={loading}
              className="btn btn-primary w-full"
            >
              {loading ? "Signing in..." : "Login"}
            </button>
          </form>

          <div className="mt-4 flex items-center justify-between text-sm">
            {role === "participant" ? (
              <Link to="/register" className="link">
                Create participant account
              </Link>
            ) : (
              <Link to="/login" className="link">
                Back to role selection
              </Link>
            )}

            <Link to="/forgot-password" className="link">
              Forgot password?
            </Link>
          </div>
        </div>

        <div className="rounded-2xl border border-line bg-surface-2 p-6">
          <p className="text-sm font-semibold text-fg">Sample login (after seeding)</p>
          <p className="mt-2 text-sm text-muted">
            Email: <span className="font-medium">{sampleEmail}</span>
            <br />
            Password: <span className="font-medium">Password123!</span>
          </p>
          <button
            type="button"
            onClick={() => {
              setEmail(sampleEmail || "");
              setPassword("Password123!");
            }}
            className="btn btn-ghost mt-4"
          >
            Use sample credentials
          </button>

          <div className="mt-6 text-xs text-muted">
            Tip: run <code className="px-1">cd backend && npm run seed</code> to create all 4 sample accounts.
          </div>
        </div>
      </div>
    </div>
  );
}

