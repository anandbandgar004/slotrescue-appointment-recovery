import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import ProtectedRoute from './components/ProtectedRoute';
import Layout from './components/Layout';

import LandingPage from './pages/public/LandingPage';
import LoginPage from './pages/public/LoginPage';
import RegisterPage from './pages/public/RegisterPage';

import PatientDashboard from './pages/patient/PatientDashboard';
import BookAppointmentPage from './pages/patient/BookAppointmentPage';
import MyAppointmentsPage from './pages/patient/MyAppointmentsPage';
import WaitlistPage from './pages/patient/WaitlistPage';
import RecoveryOffersPage from './pages/patient/RecoveryOffersPage';
import NotificationsPage from './pages/patient/NotificationsPage';
import ProfilePage from './pages/patient/ProfilePage';

import AdminDashboard from './pages/admin/AdminDashboard';
import ManageServicesPage from './pages/admin/ManageServicesPage';
import ManageSlotsPage from './pages/admin/ManageSlotsPage';
import ManageAppointmentsPage from './pages/admin/ManageAppointmentsPage';
import MonitorWaitlistPage from './pages/admin/MonitorWaitlistPage';
import RecoveryMonitorPage from './pages/admin/RecoveryMonitorPage';
import AnalyticsPage from './pages/admin/AnalyticsPage';
import ActivityLogsPage from './pages/admin/ActivityLogsPage';

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          {/* Public */}
          <Route path="/" element={<LandingPage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />

          {/* Patient Portal */}
          <Route element={<ProtectedRoute allowedRoles={['PATIENT']} />}>
            <Route path="/patient" element={<Layout />}>
              <Route index element={<PatientDashboard />} />
              <Route path="book" element={<BookAppointmentPage />} />
              <Route path="appointments" element={<MyAppointmentsPage />} />
              <Route path="waitlist" element={<WaitlistPage />} />
              <Route path="offers" element={<RecoveryOffersPage />} />
              <Route path="notifications" element={<NotificationsPage />} />
              <Route path="profile" element={<ProfilePage />} />
            </Route>
          </Route>

          {/* Admin Portal */}
          <Route element={<ProtectedRoute allowedRoles={['ADMIN']} />}>
            <Route path="/admin" element={<Layout />}>
              <Route index element={<AdminDashboard />} />
              <Route path="services" element={<ManageServicesPage />} />
              <Route path="slots" element={<ManageSlotsPage />} />
              <Route path="appointments" element={<ManageAppointmentsPage />} />
              <Route path="waitlist" element={<MonitorWaitlistPage />} />
              <Route path="recovery" element={<RecoveryMonitorPage />} />
              <Route path="analytics" element={<AnalyticsPage />} />
              <Route path="logs" element={<ActivityLogsPage />} />
            </Route>
          </Route>

          {/* Fallback */}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
