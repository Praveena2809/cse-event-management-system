// // 
// import { useState } from "react";
// import { useNavigate, useParams } from "react-router-dom";
// import toast from "react-hot-toast";

// import LoginLanding from "./LoginLanding";
// import { useAuth } from "../context/AuthContext";

// export default function Login() {
//   const { role } = useParams();
//   const navigate = useNavigate();
//   const { login } = useAuth();

//   const [email, setEmail] = useState("");
//   const [password, setPassword] = useState("");
//   const [loading, setLoading] = useState(false);

//   // If no role selected, show role cards
//   if (!role) {
//     return <LoginLanding />;
//   }

//   const handleSubmit = async (e) => {
//     e.preventDefault();

//     try {
//       setLoading(true);

//       const user = await login(email, password);

//       toast.success("Login successful");

//       // Redirect based on actual role
//       switch (user.role) {
//         case "participant":
//           navigate("/dashboard/participant");
//           break;

//         case "coordinator":
//           navigate("/dashboard/coordinator");
//           break;

//         case "hod":
//           navigate("/dashboard/hod");
//           break;

//         case "admin":
//           navigate("/dashboard/admin");
//           break;

//         default:
//           navigate("/");
//       }
//     } catch (err) {
//       console.error(err);

//       toast.error(
//         err?.response?.data?.message ||
//           "Invalid credentials"
//       );
//     } finally {
//       setLoading(false);
//     }
//   };

//   return (
//     <div className="mx-auto max-w-md space-y-6 rounded-xl bg-surface p-6 shadow-md">
//       <div>
//         <h2 className="text-3xl text-fg">
//           {role.charAt(0).toUpperCase() + role.slice(1)} Login
//         </h2>

//         <p className="mt-1 text-muted">
//           Login as {role}
//         </p>
//       </div>

//       <form onSubmit={handleSubmit} className="space-y-4">
//         {/* Email */}
//         <div>
//           <label className="field-label mb-1">
//             Email
//           </label>

//           <input
//             type="email"
//             placeholder="Enter email"
//             value={email}
//             onChange={(e) => setEmail(e.target.value)}
//             className="input w-full"
//             required
//           />
//         </div>

//         {/* Password */}
//         <div>
//           <label className="field-label mb-1">
//             Password
//           </label>

//           <input
//             type="password"
//             placeholder="Enter password"
//             value={password}
//             onChange={(e) => setPassword(e.target.value)}
//             className="input w-full"
//             required
//           />
//         </div>

//         <button
//           type="submit"
//           disabled={loading}
//           className="btn btn-primary w-full"
//         >
//           {loading
//             ? "Logging in..."
//             : `Login as ${role}`}
//         </button>
//       </form>
//     </div>
//   );
// }
// import { useState } from "react";
// import {
//   Link,
//   useNavigate,
//   useParams,
// } from "react-router-dom";
// import toast from "react-hot-toast";

// import LoginLanding from "./LoginLanding";
// import { useAuth } from "../context/AuthContext";

// export default function Login() {
//   const { role } = useParams();
//   const navigate = useNavigate();
//   const { login } = useAuth();

//   const [email, setEmail] =
//     useState("");

//   const [password, setPassword] =
//     useState("");

//   const [loading, setLoading] =
//     useState(false);

//   // If no role selected
//   if (!role) {
//     return <LoginLanding />;
//   }

//   const handleSubmit = async (
//     e
//   ) => {
//     e.preventDefault();

//     try {
//       setLoading(true);

//       const user =
//         await login(
//           email,
//           password
//         );

//       toast.success(
//         "Login successful"
//       );

//       switch (
//         user.role
//       ) {
//         case "participant":
//           navigate(
//             "/dashboard/participant"
//           );
//           break;

//         case "coordinator":
//           navigate(
//             "/dashboard/coordinator"
//           );
//           break;

//         case "hod":
//           navigate(
//             "/dashboard/hod"
//           );
//           break;

//         case "admin":
//           navigate(
//             "/dashboard/admin"
//           );
//           break;

//         default:
//           navigate("/");
//       }
//     } catch (err) {
//       console.error(err);

//       toast.error(
//         err?.response?.data
//           ?.message ||
//           "Invalid credentials"
//       );
//     } finally {
//       setLoading(false);
//     }
//   };

//   return (
//     <div className="mx-auto max-w-md space-y-6 rounded-xl bg-surface p-6 shadow-md">
//       <div>
//         <h2 className="text-3xl text-fg">
//           {role
//             .charAt(0)
//             .toUpperCase() +
//             role.slice(1)}{" "}
//           Login
//         </h2>

//         <p className="mt-1 text-muted">
//           Login as {role}
//         </p>
//       </div>

//       <form
//         onSubmit={
//           handleSubmit
//         }
//         className="space-y-4"
//       >
//         {/* Email */}
//         <div>
//           <label className="field-label mb-1">
//             Email
//           </label>

//           <input
//             type="email"
//             placeholder="Enter email"
//             value={email}
//             onChange={(
//               e
//             ) =>
//               setEmail(
//                 e.target.value
//               )
//             }
//             className="input w-full"
//             required
//           />
//         </div>

//         {/* Password */}
//         <div>
//           <label className="field-label mb-1">
//             Password
//           </label>

//           <input
//             type="password"
//             placeholder="Enter password"
//             value={password}
//             onChange={(
//               e
//             ) =>
//               setPassword(
//                 e.target.value
//               )
//             }
//             className="input w-full"
//             required
//           />
//         </div>

//         <button
//           type="submit"
//           disabled={
//             loading
//           }
//           className="btn btn-primary w-full"
//         >
//           {loading
//             ? "Logging in..."
//             : `Login as ${role}`}
//         </button>
//       </form>

//       {/* SIGN UP LINK */}
//       {role ===
//         "participant" && (
//         <div className="text-center text-sm text-muted">
//           Don’t have an
//           account?{" "}
//           <Link
//             to="/register"
//             className="link"
//           >
//             Sign Up
//           </Link>
//         </div>
//       )}
//     </div>
//   );
// }
import { useState } from "react";
import {
  Link,
  useNavigate,
  useParams,
} from "react-router-dom";
import toast from "react-hot-toast";

import LoginLanding from "./LoginLanding";
import { useAuth } from "../context/AuthContext";
import AuthShell from "../components/ui/AuthShell";
import PasswordInput from "../components/ui/PasswordInput";

const ROLE_TITLES = {
  student: "Student",
  participant: "Student",
  faculty: "Faculty",
  hod: "HOD",
  admin: "Admin",
  coordinator: "Coordinator",
};

export default function Login() {
  const { role } = useParams();
  const navigate = useNavigate();
  const { login } = useAuth();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);

  if (!role) {
    return <LoginLanding />;
  }

  const handleSubmit = async (e) => {
    e.preventDefault();

    try {
      setLoading(true);

      const user = await login(email, password, role);

      toast.success("Login successful");

      if (user.role === "coordinator" || user.role === "head_coordinator") {
        navigate("/select-mode");
      } else if (user.role === "faculty") {
        navigate("/dashboard/coordinator");
      } else if (user.role === "participant") {
        navigate("/dashboard/participant");
      } else if (user.role === "hod") {
        navigate("/dashboard/hod");
      } else if (user.role === "admin") {
        navigate("/dashboard/admin");
      } else {
        navigate("/");
      }
    } catch (err) {
      // not verified yet: go and enter the emailed code
      if (err?.response?.data?.code === "EMAIL_NOT_VERIFIED") {
        toast(err.response.data.message, { icon: "✉️" });
        navigate(`/verify-email?email=${encodeURIComponent(err.response.data.email || email)}`);
        return;
      }
      toast.error(err?.response?.data?.message || "Invalid credentials");
    } finally {
      setLoading(false);
    }
  };

  const roleTitle = ROLE_TITLES[role] || role.charAt(0).toUpperCase() + role.slice(1);
  const isStudent = role === "participant" || role === "student";

  return (
    <AuthShell
      windowTitle={`login.${role}`}
      eyebrow={`// ${roleTitle} access`}
      title={`${roleTitle} login`}
      subtitle={`Sign in with your ${roleTitle.toLowerCase()} account credentials.`}
      footer={
        <div className="flex flex-wrap items-center justify-between gap-3">
          {isStudent ? (
            <span>
              Don&apos;t have an account?{" "}
              <Link to="/register" className="link">
                Sign up
              </Link>
            </span>
          ) : (
            <Link to="/login" className="link">
              ← Choose another role
            </Link>
          )}
          {isStudent && (
            <Link to="/login" className="text-muted transition-colors hover:text-fg">
              Other roles
            </Link>
          )}
        </div>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-5">
        <div>
          <label htmlFor="login-email" className="field-label">
            Email
          </label>
          <input
            id="login-email"
            type="email"
            autoComplete="email"
            placeholder="you@college.edu"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="input"
            required
          />
        </div>

        <div>
          <div className="flex items-baseline justify-between">
            <label htmlFor="login-password" className="field-label">
              Password
            </label>
            <Link to="/forgot-password" className="font-mono text-[11px] uppercase tracking-[0.12em] text-muted hover:text-accent-text">
              Forgot?
            </Link>
          </div>
          <PasswordInput
            id="login-password"
            autoComplete="current-password"
            placeholder="••••••••"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
        </div>

        <button type="submit" disabled={loading} className="btn btn-primary btn-lg w-full">
          {loading ? "Authenticating…" : `Login as ${roleTitle}`}
          {!loading && <span className="btn-arrow">→</span>}
        </button>
      </form>
    </AuthShell>
  );
}
