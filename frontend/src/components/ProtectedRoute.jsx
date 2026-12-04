import { Navigate, Outlet } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { dashboardPathFor } from "../utils/roles";

export default function ProtectedRoute({ roles }) {
  const { user, loading } = useAuth();
  if (loading) return <div className="p-8 text-center">Loading...</div>;

  if (!user) return <Navigate to="/login" replace />;
  // wrong role → the user's own dashboard (e.g. a student just promoted to coordinator)
  if (roles?.length && !roles.includes(user.role)) return <Navigate to={dashboardPathFor(user.role) || "/"} replace />;
  return <Outlet />;
}

