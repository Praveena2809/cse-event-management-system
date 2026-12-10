
import { lazy } from "react";
import {
  BrowserRouter,
  Route,
  Routes,
} from "react-router-dom";
import { Toaster } from "react-hot-toast";
const CoordinatorLeaderboard = lazy(() => import("./pages/CoordinatorLeaderboard"));
import MainLayout from "./layouts/MainLayout";
import ProtectedRoute from "./components/ProtectedRoute";
import ScrollToTop from "./components/ScrollToTop";
import { ConfirmHost } from "./components/ui/ConfirmDialog";
const CoordinatorFeedbacks = lazy(() => import("./pages/CoordinatorFeedbacks"));
// Public Pages
import Home from "./pages/Home";
const Events = lazy(() => import("./pages/Events"));
const Leaderboard = lazy(() => import("./pages/Leaderboard"));
const About = lazy(() => import("./pages/About"));
const Contact = lazy(() => import("./pages/Contact"));
const Login = lazy(() => import("./pages/Login"));
const Register = lazy(() => import("./pages/Register"));
const ForgotPassword = lazy(() => import("./pages/ForgotPassword"));
const ResetPassword = lazy(() => import("./pages/ResetPassword"));
const VerifyEmail = lazy(() => import("./pages/VerifyEmail"));
const SelectMode = lazy(() => import("./pages/SelectMode"));
// Participant Dashboard
const ParticipantDashboard = lazy(() => import("./dashboards/ParticipantDashboard"));
const ParticipantOverview = lazy(() => import("./dashboards/ParticipantOverview"));
const MyRegistrations = lazy(() => import("./dashboards/MyRegistrations"));
const ApplyCoordinator = lazy(() => import("./dashboards/ApplyCoordinator"));
const Profile = lazy(() => import("./dashboards/Profile"));

// Coordinator Dashboard
const CoordinatorDashboard = lazy(() => import("./dashboards/CoordinatorDashboard"));
const CoordinatorOverview = lazy(() => import("./dashboards/CoordinatorOverview"));
const CreateMainEvent = lazy(() => import("./dashboards/CreateMainEvent"));
const EditEvent = lazy(() => import("./dashboards/EditEvent"));
const MyEvents = lazy(() => import("./dashboards/MyEvents"));
const QRAttendance = lazy(() => import("./dashboards/QRAttendance"));
const CertificateTemplates = lazy(() => import("./pages/CertificateTemplates"));
const GuestRegister = lazy(() => import("./pages/GuestRegister"));
const GuestAccess = lazy(() => import("./pages/GuestAccess"));
const CoordinatorAnnouncements = lazy(() => import("./pages/CoordinatorAnnouncements"));
const CoordinatorAttendance = lazy(() => import("./pages/CoordinatorAttendance"));
const ManualAttendance = lazy(() => import("./dashboards/ManualAttendance"));

// HOD Dashboard
const HodDashboard = lazy(() => import("./dashboards/HodDashboard"));
const HodOverview = lazy(() => import("./dashboards/HodOverview"));
const PendingApprovals = lazy(() => import("./dashboards/PendingApprovals"));
const CoordinatorApplications = lazy(() => import("./dashboards/CoordinatorApplications"));
const HodAnalytics = lazy(() => import("./dashboards/HodAnalytics"));
const HodFeedbacks = lazy(() => import("./pages/HodFeedbacks"));
const HodAnnouncements = lazy(() => import("./pages/HodAnnouncements"));
const ManageHeadCoordinators = lazy(() => import("./dashboards/ManageHeadCoordinators"));
const Volunteering = lazy(() => import("./dashboards/Volunteering"));
const VolunteerManager = lazy(() => import("./dashboards/VolunteerManager"));
const Budgets = lazy(() => import("./dashboards/Budgets"));
const Reports = lazy(() => import("./dashboards/Reports"));
const Portfolio = lazy(() => import("./dashboards/Portfolio"));
const HandoverNotes = lazy(() => import("./dashboards/HandoverNotes"));
const PublicPortfolio = lazy(() => import("./pages/PublicPortfolio"));
const FlagshipSettings = lazy(() => import("./dashboards/FlagshipSettings"));
const TeamPerformance = lazy(() => import("./dashboards/TeamPerformance"));
const AuditLog = lazy(() => import("./dashboards/AuditLog"));
const DepartmentCalendar = lazy(() => import("./dashboards/DepartmentCalendar"));
const AdvisorQueue = lazy(() => import("./dashboards/AdvisorQueue"));
const VerifyCertificate = lazy(() => import("./pages/VerifyCertificate"));
// Head Coordinator Dashboard
const HeadCoordinatorDashboard = lazy(() => import("./dashboards/HeadCoordinatorDashboard"));
const HeadCoordinatorOverview = lazy(() => import("./dashboards/HeadCoordinatorOverview"));
const HeadCoordinatorEvents = lazy(() => import("./dashboards/HeadCoordinatorEvents"));
const HeadCoordinatorCoordinators = lazy(() => import("./dashboards/HeadCoordinatorCoordinators"));

// Admin Dashboard
const AdminDashboard = lazy(() => import("./dashboards/AdminDashboard"));
const AdminOverview = lazy(() => import("./dashboards/AdminOverview"));
const ManageUsers = lazy(() => import("./dashboards/ManageUsers"));
const ManageVenues = lazy(() => import("./dashboards/ManageVenues"));
const ManageEvents = lazy(() => import("./dashboards/ManageEvents"));
const AcademicCalendar = lazy(() => import("./dashboards/AcademicCalendar"));
export default function App() {
  return (
    <div className="min-h-screen">
      <BrowserRouter>
        <ScrollToTop />
        <Toaster
          position="bottom-right"
          gutter={10}
          toastOptions={{
            className: "toast-x",
            duration: 3800,
            success: { iconTheme: { primary: "var(--success)", secondary: "var(--surface)" } },
            error: { iconTheme: { primary: "var(--danger)", secondary: "var(--surface)" } },
          }}
        />
        <ConfirmHost />
        <div className="grain-overlay" aria-hidden="true" />

        <Routes>
          <Route
            element={
              <MainLayout />
            }
          >
            {/* Public */}
            <Route
              path="/"
              element={<Home />}
            />

            <Route
              path="/events"
              element={<Events />}
            />

            <Route
              path="/about"
              element={<About />}
            />

            <Route
              path="/contact"
              element={<Contact />}
            />
            <Route
  path="/select-mode"
  element={<SelectMode />}
/>
<Route
  path="/leaderboard"
  element={<Leaderboard />}
/>
            {/* Public student portfolio */}
            <Route path="/p/:slug" element={<PublicPortfolio />} />
            <Route path="/verify/v/:token" element={<VerifyCertificate volunteer />} />
            <Route path="/verify/:token" element={<VerifyCertificate />} />
            {/* Guest (other-college) registration - no account needed */}
            <Route
              path="/guest/register/:subeventId"
              element={<GuestRegister />}
            />
            <Route
              path="/guest/access"
              element={<GuestAccess />}
            />

            {/* Auth */}
            <Route
              path="/login"
              element={<Login />}
            />

            <Route
              path="/login/:role"
              element={<Login />}
            />

            <Route
              path="/register"
              element={<Register />}
            />

            <Route
              path="/forgot-password"
              element={
                <ForgotPassword />
              }
            />

            <Route
              path="/reset-password"
              element={
                <ResetPassword />
              }
            />

            <Route
              path="/verify-email"
              element={
                <VerifyEmail />
              }
            />

            {/* Participant (student coordinators can switch to participant mode via /select-mode) */}
            <Route
              element={
                <ProtectedRoute
                  roles={[
                    "participant",
                    "coordinator",
                    "head_coordinator",
                  ]}
                />
              }
            >
              <Route
                path="/dashboard/participant"
                element={
                  <ParticipantDashboard />
                }
              >
                <Route
                  index
                  element={
                    <ParticipantOverview />
                  }
                />

                <Route
                  path="registrations"
                  element={
                    <MyRegistrations />
                  }
                />

                <Route
                  path="apply-coordinator"
                  element={
                    <ApplyCoordinator />
                  }
                />

                <Route
                  path="profile"
                  element={<Profile />}
                />
                <Route path="volunteer" element={<Volunteering />} />
                {/* accepted volunteers doing the tasks the event team gave them
                    (the server checks the task for every request) */}
                <Route path="volunteer/attendance/:subeventId" element={<ManualAttendance mode="volunteer" />} />
                <Route path="volunteer/scan" element={<QRAttendance mode="volunteer" />} />
                <Route path="volunteer/certificates/:eventId" element={<CertificateTemplates mode="volunteer" />} />
                <Route path="portfolio" element={<Portfolio />} />
              </Route>
            </Route>

            {/* Coordinator */}
            <Route
  path="/coordinator/feedbacks/:id"
  element={
    <CoordinatorFeedbacks />
  }
/>
            <Route
              element={
                <ProtectedRoute
                  roles={[
                    "coordinator",
                    "head_coordinator",
                    "faculty",
                  ]}
                />
              }
            >
              <Route
                path="/dashboard/coordinator"
                element={
                  <CoordinatorDashboard />
                }
              >
                <Route
                  index
                  element={
                    <CoordinatorOverview />
                  }
                />

<Route
  path="create-event"
  element={
    <CreateMainEvent />
  }
/>

<Route
  path="edit-event/:id"
  element={
    <EditEvent />
  }
/>

<Route
  path="my-events"
  element={<MyEvents />}
/>
<Route
  path="announcements"
  element={
    <CoordinatorAnnouncements />
  }
/>
<Route
  path="leaderboard"
  element={
    <CoordinatorLeaderboard />
  }
/>
<Route
  path="certificate-templates"
  element={<CertificateTemplates />}
/>
<Route
  path="attendance"
  element={<CoordinatorAttendance />}
/>
<Route path="attendance/:subeventId" element={<ManualAttendance />} />
                <Route
                  path="qr-attendance"
                  element={
                    <QRAttendance />
                  }
                />
                <Route path="volunteers" element={<VolunteerManager />} />
                <Route path="budgets" element={<Budgets />} />
                <Route path="calendar" element={<DepartmentCalendar />} />
                <Route path="advisor" element={<AdvisorQueue />} />
              </Route>
            </Route>

            {/* HOD */}
            {/* <Route
              element={
                <ProtectedRoute
                  roles={["hod"]}
                />
              }
            >
              <Route
                path="/dashboard/hod"
                element={
                  <HodDashboard />
                }
              >
                <Route
                  index
                  element={
                    <HodOverview />
                  }
                />

                <Route
                  path="pending-approvals"
                  element={
                    <PendingApprovals />
                  }
                />

                <Route
                  path="coordinator-applications"
                  element={
                    <CoordinatorApplications />
                  }
                />
                <Route
  path="/dashboard/hod/announcements"
  element={<HodAnnouncements />}
/>
<Route
  path="/dashboard/hod/feedbacks"
  element={<HodFeedbacks />}
/>
                <Route
                  path="analytics"
                  element={
                    <HodAnalytics />
                  }
                />
              </Route>
            </Route> */}
<Route
  element={
    <ProtectedRoute
      roles={["hod"]}
    />
  }
>
  <Route
    path="/dashboard/hod"
    element={
      <HodDashboard />
    }
  >
    <Route
      index
      element={
        <HodOverview />
      }
    />

    <Route
      path="pending-approvals"
      element={
        <PendingApprovals />
      }
    />

    <Route
      path="coordinator-applications"
      element={
        <CoordinatorApplications />
      }
    />

    <Route
      path="head-coordinators"
      element={<ManageHeadCoordinators />}
    />
    <Route
      path="events"
      element={<HeadCoordinatorEvents />}
    />
    <Route path="budgets" element={<Budgets />} />
    <Route path="reports" element={<Reports />} />
    <Route path="handover" element={<HandoverNotes />} />
    <Route path="flagship" element={<FlagshipSettings />} />
    <Route path="performance" element={<TeamPerformance />} />
    <Route path="audit" element={<AuditLog />} />
    <Route path="calendar" element={<DepartmentCalendar />} />
    <Route
      path="analytics"
      element={
        <HodAnalytics />
      }
    />

    <Route
      path="feedbacks"
      element={
        <HodFeedbacks />
      }
    />

    <Route
      path="announcements"
      element={
        <HodAnnouncements />
      }
    />
    <Route
  path="leaderboard"
  element={
    <CoordinatorLeaderboard />
  }
/>
  </Route>
</Route>

           {/* Head coordinator (appointed by the HOD) */}
<Route
  element={
    <ProtectedRoute
      roles={["head_coordinator"]}
    />
  }
>
  <Route
    path="/dashboard/head-coordinator"
    element={<HeadCoordinatorDashboard />}
  >
    <Route index element={<HeadCoordinatorOverview />} />
    <Route path="events" element={<HeadCoordinatorEvents />} />
    <Route path="manage" element={<MyEvents scope="all" />} />
    <Route path="create-event" element={<CreateMainEvent />} />
    <Route path="edit-event/:id" element={<EditEvent />} />
    <Route path="coordinators" element={<HeadCoordinatorCoordinators />} />
    <Route path="announcements" element={<HodAnnouncements />} />
    <Route path="volunteers" element={<VolunteerManager />} />
    <Route path="budgets" element={<Budgets />} />
    <Route path="reports" element={<Reports />} />
    <Route path="handover" element={<HandoverNotes />} />
    <Route path="flagship" element={<FlagshipSettings />} />
    <Route path="performance" element={<TeamPerformance />} />
    <Route path="calendar" element={<DepartmentCalendar />} />
  </Route>
</Route>
           {/* Admin */}
<Route
  element={
    <ProtectedRoute
      roles={["admin"]}
    />
  }
>
  <Route
    path="/dashboard/admin"
    element={<AdminDashboard />}
  >
    <Route
      index
      element={<AdminOverview />}
    />

    {/* Manage Users */}
    <Route
      path="users"
      element={<ManageUsers />}
    />

    {/* Manage Venues */}
    <Route
      path="venues"
      element={<ManageVenues />}
    />

    {/* NEW: Manage Events */}
    <Route
      path="manage-events"
      element={<ManageEvents />}
    />
    <Route path="edit-event/:id" element={<EditEvent />} />

    {/* Academic year → automatic student promotion */}
    <Route
      path="academic-year"
      element={<AcademicCalendar />}
    />
    <Route path="flagship" element={<FlagshipSettings />} />
    <Route path="audit" element={<AuditLog />} />
  </Route>
</Route>
          </Route>
        </Routes>
      </BrowserRouter>
    </div>
  );
}

