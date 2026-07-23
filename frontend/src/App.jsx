import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { useAuthStore } from './store/authStore.js';
import RoleLayout from './components/layout/RoleLayout.jsx';

import LoginPage from './pages/LoginPage.jsx';
import PatientDashboard from './pages/patient/Dashboard.jsx';
import PatientAppointments from './pages/patient/Appointments.jsx';
import PatientRecords from './pages/patient/Records.jsx';
import PatientPrescriptions from './pages/patient/Prescriptions.jsx';
import PatientBills from './pages/patient/Bills.jsx';
import PatientAICheck from './pages/patient/AICheck.jsx';
import PatientEmergency from './pages/patient/Emergency.jsx';

import DoctorDashboard from './pages/doctor/Dashboard.jsx';
import DoctorQueue from './pages/doctor/Queue.jsx';
import DoctorPatientView from './pages/doctor/PatientView.jsx';
import DoctorPrescribe from './pages/doctor/Prescribe.jsx';
import DoctorCalls from './pages/doctor/Calls.jsx';

import ReceptionistDashboard from './pages/receptionist/Dashboard.jsx';
import ReceptionistRegister from './pages/receptionist/Register.jsx';
import ReceptionistTokens from './pages/receptionist/Tokens.jsx';
import ReceptionistBilling from './pages/receptionist/Billing.jsx';

import AdminDashboard from './pages/admin/Dashboard.jsx';
import AdminAnalytics from './pages/admin/Analytics.jsx';
import AdminPricing from './pages/admin/Pricing.jsx';
import AdminStaff from './pages/admin/Staff.jsx';

function ProtectedRoute({ children, role }) {
  const { user, token } = useAuthStore();

  if (!user || !token) {
    return <Navigate to="/login" replace />;
  }

  if (role && user.role !== role) {
    return <Navigate to="/login" replace />;
  }

  return children;
}

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={<LoginPage />} />

        <Route
          path="/patient"
          element={
            <ProtectedRoute role="patient">
              <RoleLayout />
            </ProtectedRoute>
          }
        >
          <Route index element={<PatientDashboard />} />
          <Route path="appointments" element={<PatientAppointments />} />
          <Route path="records" element={<PatientRecords />} />
          <Route path="prescriptions" element={<PatientPrescriptions />} />
          <Route path="bills" element={<PatientBills />} />
          <Route path="ai-check" element={<PatientAICheck />} />
          <Route path="emergency" element={<PatientEmergency />} />
        </Route>

        <Route
          path="/doctor"
          element={
            <ProtectedRoute role="doctor">
              <RoleLayout />
            </ProtectedRoute>
          }
        >
          <Route index element={<DoctorDashboard />} />
          <Route path="queue" element={<DoctorQueue />} />
          <Route path="patient/:id" element={<DoctorPatientView />} />
          <Route path="prescribe" element={<DoctorPrescribe />} />
          <Route path="calls" element={<DoctorCalls />} />
        </Route>

        <Route
          path="/receptionist"
          element={
            <ProtectedRoute role="receptionist">
              <RoleLayout />
            </ProtectedRoute>
          }
        >
          <Route index element={<ReceptionistDashboard />} />
          <Route path="register" element={<ReceptionistRegister />} />
          <Route path="tokens" element={<ReceptionistTokens />} />
          <Route path="billing" element={<ReceptionistBilling />} />
        </Route>

        <Route
          path="/admin"
          element={
            <ProtectedRoute role="admin">
              <RoleLayout />
            </ProtectedRoute>
          }
        >
          <Route index element={<AdminDashboard />} />
          <Route path="analytics" element={<AdminAnalytics />} />
          <Route path="pricing" element={<AdminPricing />} />
          <Route path="staff" element={<AdminStaff />} />
        </Route>

        <Route path="/" element={<Navigate to="/login" replace />} />
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
