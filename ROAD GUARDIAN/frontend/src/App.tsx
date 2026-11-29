import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import { AuthProvider } from './contexts/AuthContext';
import ProtectedRoute from './components/ProtectedRoute';

// Public pages
import LandingPage from './pages/LandingPage';
import LoginPage from './pages/LoginPage';
import SignupPage from './pages/SignupPage';
import ForgotPasswordPage from './pages/ForgotPasswordPage';

// Authenticated pages
import DashboardPage from './pages/DashboardPage';
import AIChatPage from './pages/AIChatPage';
import HazardMapPage from './pages/HazardMapPage';
import RoutePlannerPage from './pages/RoutePlannerPage';
import ReportIncidentPage from './pages/ReportIncidentPage';
import RoadAnalyzerPage from './pages/RoadAnalyzerPage';
import MyReportsPage from './pages/MyReportsPage';
import NotificationsPage from './pages/NotificationsPage';
import ProfilePage from './pages/ProfilePage';
import CommunityPage from './pages/CommunityPage';
import SettingsPage from './pages/SettingsPage';
import AdminDashboardPage from './pages/AdminDashboardPage';
import PotholeComplaintPage from './pages/PotholeComplaintPage';
import ComplaintHistoryPage from './pages/ComplaintHistoryPage';

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Toaster
          position="top-right"
          toastOptions={{
            style: {
              background: '#0d1629',
              color: '#e2e8f0',
              border: '1px solid rgba(34,211,238,0.2)',
              borderRadius: '12px',
              fontSize: '14px',
            },
            success: { iconTheme: { primary: '#22d3ee', secondary: '#0d1629' } },
            error: { iconTheme: { primary: '#ef4444', secondary: '#0d1629' } },
          }}
        />

        <Routes>
          {/* Public routes */}
          <Route path="/" element={<LandingPage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/signup" element={<SignupPage />} />
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />

          {/* Protected routes */}
          <Route path="/dashboard" element={<ProtectedRoute><DashboardPage /></ProtectedRoute>} />
          <Route path="/ai-chat" element={<ProtectedRoute><AIChatPage /></ProtectedRoute>} />
          <Route path="/hazard-map" element={<ProtectedRoute><HazardMapPage /></ProtectedRoute>} />
          <Route path="/route-planner" element={<ProtectedRoute><RoutePlannerPage /></ProtectedRoute>} />
          <Route path="/report" element={<ProtectedRoute><ReportIncidentPage /></ProtectedRoute>} />
          <Route path="/road-analyzer" element={<ProtectedRoute><RoadAnalyzerPage /></ProtectedRoute>} />
          <Route path="/pothole-complaint" element={<ProtectedRoute><PotholeComplaintPage /></ProtectedRoute>} />
          <Route path="/complaints" element={<ProtectedRoute><ComplaintHistoryPage /></ProtectedRoute>} />
          <Route path="/my-reports" element={<ProtectedRoute><MyReportsPage /></ProtectedRoute>} />
          <Route path="/notifications" element={<ProtectedRoute><NotificationsPage /></ProtectedRoute>} />
          <Route path="/profile" element={<ProtectedRoute><ProfilePage /></ProtectedRoute>} />
          <Route path="/community" element={<ProtectedRoute><CommunityPage /></ProtectedRoute>} />
          <Route path="/settings" element={<ProtectedRoute><SettingsPage /></ProtectedRoute>} />

          {/* Admin-only route */}
          <Route path="/admin" element={
            <ProtectedRoute requiredRole="admin"><AdminDashboardPage /></ProtectedRoute>
          } />

          {/* Catch-all */}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
