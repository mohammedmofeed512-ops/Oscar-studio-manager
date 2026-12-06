import React from 'react';
/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { lazy, Suspense } from 'react';
import { BrowserRouter, HashRouter, Routes, Route, useLocation, Navigate } from 'react-router-dom';
const Router: any = import.meta.env.VITE_CLOUD ? HashRouter : BrowserRouter;
import Layout from './components/Layout';
import { AuthProvider, useAuth } from './context/AuthContext';
import { SettingsProvider } from './context/SettingsContext';
import InstallPWA from './components/InstallPWA';

const Dashboard = lazy(() => import('./pages/Dashboard'));
const Projects = lazy(() => import('./pages/Projects'));
const Tasks = lazy(() => import('./pages/Tasks'));
const Team = lazy(() => import('./pages/Team'));
const Partners = lazy(() => import('./pages/Partners'));
const Trainees = lazy(() => import('./pages/Trainees'));
const Management = lazy(() => import('./pages/Management'));
const Finance = lazy(() => import('./pages/Finance'));
const ProjectDetails = lazy(() => import('./pages/ProjectDetails'));
const Install = lazy(() => import('./pages/Install'));
const Login = lazy(() => import('./pages/Login'));
const FinancialGoal = lazy(() => import('./pages/FinancialGoal'));
const FinancialHistory = lazy(() => import('./pages/FinancialHistory'));
const Expenses = lazy(() => import('./pages/Expenses'));
const TeamDashboard = lazy(() => import('./pages/TeamDashboard'));
const PartnerDashboard = lazy(() => import('./pages/PartnerDashboard'));
const Profile = lazy(() => import('./pages/Profile'));
const Accounts = lazy(() => import('./pages/Accounts'));
const Collaborators = lazy(() => import('./pages/Collaborators'));
const MyBooking = lazy(() => import('./pages/MyBooking'));

// Staff, trainees and partners only reach their own pages; every management page sends them home.
const STAFF_PAGES = ['/', '/team-dashboard', '/tasbeeh', '/profile', '/install'];
function allowedFor(role: string | null, path: string) {
  if (!role || role === 'admin') return true;
  if (role === 'partner') return ['/', '/partner-dashboard', '/profile', '/install'].includes(path);
  return STAFF_PAGES.includes(path) || path.startsWith('/my/');
}
const Tasbeeh = lazy(() => import('./pages/Tasbeeh'));
const CompanyStatus = lazy(() => import('./pages/CompanyStatus'));
const SuperAdmin = lazy(() => import('./pages/SuperAdmin'));
const WeddingsDashboard = lazy(() => import('./pages/weddings/WeddingsDashboard'));
const WeddingsCalendar = lazy(() => import('./pages/weddings/WeddingsCalendar'));
const WeddingBookings = lazy(() => import('./pages/weddings/WeddingBookings'));
const WeddingDetail = lazy(() => import('./pages/weddings/WeddingDetail'));
const WeddingDeliveries = lazy(() => import('./pages/weddings/WeddingDeliveries'));
const Equipment = lazy(() => import('./pages/Equipment'));
const WeddingArchive = lazy(() => import('./pages/weddings/WeddingArchive'));
const AcademyDashboard = lazy(() => import('./pages/academy/AcademyDashboard'));
const AcademyCourses = lazy(() => import('./pages/academy/AcademyCourses'));
const CourseDetail = lazy(() => import('./pages/academy/CourseDetail'));
const RecordedCourses = lazy(() => import('./pages/academy/RecordedCourses'));
const RecordedDetail = lazy(() => import('./pages/academy/RecordedDetail'));
const AcademyStudents = lazy(() => import('./pages/academy/AcademyStudents'));
const ProductionDashboard = lazy(() => import('./pages/production/ProductionDashboard'));
const AccountHistory = lazy(() => import('./pages/production/AccountHistory'));
const ProductionClients = lazy(() => import('./pages/production/ProductionClients'));

function PageLoader() {
  return (
    <div style={{
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      height: '60vh',
      flexDirection: 'column',
      gap: '12px'
    }}>
      <div style={{
        width: '40px',
        height: '40px',
        border: '3px solid #e5e7eb',
        borderTop: '3px solid #4f46e5',
        borderRadius: '50%',
        animation: 'spin 0.7s linear infinite'
      }} />
    </div>
  );
}

function CloudSignOut() {
  React.useEffect(() => {
    import('./local/engine').then((eng) => { eng.signOutLocal(); window.location.replace(window.location.pathname); });
  }, []);
  return <PageLoader />;
}

function AppContent() {
  const location = useLocation();
  const { role } = useAuth();
  const isLoginPage = location.pathname === '/login';
  if (location.pathname === '/install' && !import.meta.env.VITE_CLOUD) {
    return (<Suspense fallback={<PageLoader />}><Install /></Suspense>);
  }

  if (isLoginPage && import.meta.env.VITE_CLOUD) {
    // cloud version has one sign-in screen only (per-person accounts): end the session and go back to it
    return <CloudSignOut />;
  }
  if (isLoginPage) {
    return (
      <Suspense fallback={<PageLoader />}>
        <Login />
      </Suspense>
    );
  }

  if (!allowedFor(role, location.pathname)) {
    return <Navigate to={role === 'partner' ? '/partner-dashboard' : '/team-dashboard'} replace />;
  }

  return (
    <Layout>
      <Suspense fallback={<PageLoader />}>
        <Routes>
          <Route path="/" element={<Dashboard />} />
          <Route path="/projects" element={<Projects />} />
          <Route path="/projects/:id" element={<ProjectDetails />} />
          <Route path="/tasks" element={<Tasks />} />
          <Route path="/team" element={<Team />} />
          <Route path="/partners" element={<Partners />} />
          <Route path="/trainees" element={<Trainees />} />
          <Route path="/management" element={<Management />} />
          <Route path="/finance" element={<Finance />} />
          <Route path="/goals" element={<FinancialGoal />} />
          <Route path="/financial-history" element={<FinancialHistory />} />
          <Route path="/expenses" element={<Expenses />} />
          <Route path="/team-dashboard" element={<TeamDashboard />} />
          <Route path="/partner-dashboard" element={<PartnerDashboard />} />
          <Route path="/profile" element={<Profile />} />
          <Route path="/accounts" element={<Accounts />} />
          <Route path="/collaborators" element={<Collaborators />} />
          <Route path="/my/booking/:crewId" element={<MyBooking />} />
          <Route path="/install" element={<Install />} />
          <Route path="/tasbeeh" element={<Tasbeeh />} />
          <Route path="/company-status" element={<CompanyStatus />} />
          <Route path="/weddings" element={<WeddingsDashboard />} />
          <Route path="/weddings/calendar" element={<WeddingsCalendar />} />
          <Route path="/weddings/bookings" element={<WeddingBookings />} />
          <Route path="/weddings/bookings/:id" element={<WeddingDetail />} />
          <Route path="/weddings/deliveries" element={<WeddingDeliveries />} />
          <Route path="/equipment" element={<Equipment />} />
          <Route path="/weddings/archive" element={<WeddingArchive />} />
          <Route path="/academy" element={<AcademyDashboard />} />
          <Route path="/academy/courses" element={<AcademyCourses />} />
          <Route path="/academy/courses/:id" element={<CourseDetail />} />
          <Route path="/academy/recorded" element={<RecordedCourses />} />
          <Route path="/academy/recorded/:id" element={<RecordedDetail />} />
          <Route path="/academy/students" element={<AcademyStudents />} />
          <Route path="/production" element={<ProductionDashboard />} />
          <Route path="/production/accounts/:id" element={<AccountHistory />} />
          <Route path="/production/clients" element={<ProductionClients />} />
        </Routes>
      </Suspense>
    </Layout>
  );
}

export default function App() {
  return (
    <Router>
      <SettingsProvider>
        <AuthProvider>
          <Routes>
            <Route path="/login" element={
              import.meta.env.VITE_CLOUD ? <CloudSignOut /> : <Suspense fallback={<PageLoader />}><Login /></Suspense>
            } />
            <Route path="/superadmin" element={
              import.meta.env.VITE_CLOUD ? <CloudSignOut /> : <Suspense fallback={<PageLoader />}><SuperAdmin /></Suspense>
            } />
            <Route path="/*" element={<AppContent />} />
          </Routes>
          <InstallPWA />
        </AuthProvider>
      </SettingsProvider>
    </Router>
  );
}
