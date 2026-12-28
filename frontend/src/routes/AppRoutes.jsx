import { lazy, Suspense } from 'react';
import { Link, Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { Spinner } from '../components/common/ui';
import Landing from '../pages/Landing';
import Login from '../pages/auth/Login';
import ChangePassword from '../pages/auth/ChangePassword';
import Notifications from '../pages/Notifications';
import AgentLayout from '../layouts/AgentLayout';
import AgentDashboard from '../pages/agent/Dashboard';
import SurveyForm from '../pages/agent/SurveyForm';
import MySurveys from '../pages/agent/MySurveys';
import SurveyView from '../pages/agent/SurveyView';
import MyAreas from '../pages/agent/Areas';
import MyAttendance from '../pages/agent/Attendance';
import Profile from '../pages/agent/Profile';

// Admin screens are split out so that agents on mobile data do not download them.
const AdminLayout = lazy(() => import('../layouts/AdminLayout'));
const Dashboard = lazy(() => import('../pages/admin/Dashboard'));
const Agents = lazy(() => import('../pages/admin/Agents'));
const AgentDetail = lazy(() => import('../pages/admin/AgentDetail'));
const LiveTracking = lazy(() => import('../pages/admin/LiveTracking'));
const Areas = lazy(() => import('../pages/admin/Areas'));
const Surveys = lazy(() => import('../pages/admin/Surveys'));
const SurveyDetail = lazy(() => import('../pages/admin/SurveyDetail'));
const Directory = lazy(() => import('../pages/admin/Directory'));
const Attendance = lazy(() => import('../pages/admin/Attendance'));
const Reports = lazy(() => import('../pages/admin/Reports'));
const Settings = lazy(() => import('../pages/admin/Settings'));
const Performance = lazy(() => import('../pages/agent/Performance'));

/** Client-side guard for navigation only; the API enforces every permission itself. */
function Protected({ role }) {
  const user = useSelector((s) => s.auth.user);
  const location = useLocation();
  if (!user) return <Navigate to={`/${role}/login`} replace state={{ from: location.pathname }} />;
  if (user.role !== role) return <Navigate to={`/${user.role}`} replace />;
  if (user.mustChangePassword) return <Navigate to="/change-password" replace />;
  return <Outlet />;
}

const NotFound = () => (
  <main className="grid min-h-screen place-items-center p-6 text-center">
    <div>
      <p className="text-5xl font-extrabold text-primary">404</p>
      <p className="my-3">This page does not exist.</p>
      <Link to="/" className="btn-primary">Go home</Link>
    </div>
  </main>
);

export default function AppRoutes() {
  return (
    <Suspense fallback={<Spinner />}>
      <Routes>
        <Route path="/" element={<Landing />} />
        <Route path="/admin/login" element={<Login key="admin" portal="admin" />} />
        <Route path="/agent/login" element={<Login key="agent" portal="agent" />} />
        <Route path="/change-password" element={<ChangePassword />} />

        <Route path="/admin" element={<Protected role="admin" />}>
          <Route element={<AdminLayout />}>
            <Route index element={<Dashboard />} />
            <Route path="agents" element={<Agents />} />
            <Route path="agents/:id" element={<AgentDetail />} />
            <Route path="tracking" element={<LiveTracking />} />
            <Route path="areas" element={<Areas />} />
            <Route path="surveys" element={<Surveys key="all" />} />
            <Route path="verification" element={<Surveys key="verify" verification />} />
            <Route path="surveys/:id" element={<SurveyDetail />} />
            <Route path="directory" element={<Directory />} />
            <Route path="attendance" element={<Attendance />} />
            <Route path="reports" element={<Reports />} />
            <Route path="notifications" element={<Notifications />} />
            <Route path="settings" element={<Settings />} />
          </Route>
        </Route>

        <Route path="/agent" element={<Protected role="agent" />}>
          <Route element={<AgentLayout />}>
            <Route index element={<AgentDashboard />} />
            <Route path="survey/new" element={<SurveyForm />} />
            <Route path="survey/:draftId" element={<SurveyForm />} />
            <Route path="surveys" element={<MySurveys />} />
            <Route path="surveys/:id" element={<SurveyView />} />
            <Route path="areas" element={<MyAreas />} />
            <Route path="attendance" element={<MyAttendance />} />
            <Route path="performance" element={<Performance />} />
            <Route path="profile" element={<Profile />} />
            <Route path="notifications" element={<Notifications />} />
          </Route>
        </Route>

        <Route path="*" element={<NotFound />} />
      </Routes>
    </Suspense>
  );
}
