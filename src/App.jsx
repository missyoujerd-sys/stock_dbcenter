import React from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import Layout from './components/Layout';

// Placeholder Pages (will be implemented shortly)
import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import IncomingStock from './pages/IncomingStock';
import Distribution from './pages/Distribution';
import Inventory from './pages/Inventory';
import RepairEntry from './pages/repair/RepairEntry';
import RepairDashboard from './pages/repair/RepairDashboard';
import RepairView from './pages/repair/RepairView';
import RepairPublicSearch from './pages/repair/RepairPublicSearch';
import BorrowReturn from './pages/BorrowReturn';
import ChatRoom from './pages/ChatRoom';
import ComputerEquipment from './pages/ComputerEquipment';
import FloatingChat from './components/FloatingChat';
import InternalRepair from './pages/repair/InternalRepair';
import JobSearch from './pages/repair/JobSearch';
import QrAutoLogin from './pages/QrAutoLogin';
import { DeviceVerificationGate } from './components/DeviceVerificationGate';
import HospitalDeviceNotifications from './components/HospitalDeviceNotifications';

import ErrorBoundary from './components/ErrorBoundary';

function DeviceCheckSpinner() {
  return (
    <div className="min-h-screen min-h-[100dvh] bg-gradient-to-br from-[#071426] via-[#0d2240] to-[#08241d] flex items-center justify-center p-4 font-['Prompt']">
      <div className="rounded-3xl bg-white/10 backdrop-blur-md border border-amber-300/40 px-8 py-7 text-center text-white shadow-2xl space-y-3">
        <div className="w-10 h-10 mx-auto border-4 border-amber-300/30 border-t-amber-300 rounded-full animate-spin" />
        <div className="text-sm font-black tracking-wide">กำลังตรวจสอบสถานะอุปกรณ์...</div>
      </div>
    </div>
  );
}

function PrivateRoute({ children }) {
  const { currentUser, isAdmin_2, isDeviceCenterOnly, isDeviceVerified, deviceLoading } = useAuth();
  if (!currentUser) return <Navigate to="/login" replace />;
  if (isDeviceCenterOnly) return <Navigate to="/device-center" replace />;
  if (deviceLoading) return <DeviceCheckSpinner />;
  if (!isDeviceVerified) {
    return isAdmin_2 ? <DeviceVerificationGate /> : <Navigate to="/login" replace />;
  }
  return <Layout>{children}</Layout>;
}

function AdminRoute({ children }) {
  const { currentUser, isAdmin_2, isDeviceCenterOnly, isDeviceVerified, deviceLoading } = useAuth();
  if (!currentUser) return <Navigate to="/login" replace />;
  if (isDeviceCenterOnly) return <Navigate to="/device-center" replace />;
  if (deviceLoading) return <DeviceCheckSpinner />;
  if (!isDeviceVerified) {
    return isAdmin_2 ? <DeviceVerificationGate /> : <Navigate to="/login" replace />;
  }
  if (!isAdmin_2) return <Navigate to="/job-search" replace />;
  return <Layout>{children}</Layout>;
}

function DeviceCenterRoute() {
  const { currentUser, isAdmin_2, isDeviceCenterOnly } = useAuth();
  if (!currentUser) return <Navigate to="/login" replace />;
  if (!isDeviceCenterOnly && !isAdmin_2) return <Navigate to="/job-search" replace />;
  return <HospitalDeviceNotifications standalone enableToast initialTab="registry" />;
}

function VerifiedFloatingChat() {
  const { currentUser, isDeviceVerified, isDeviceCenterOnly } = useAuth();
  if (!currentUser || !isDeviceVerified || isDeviceCenterOnly) return null;
  return <FloatingChat />;
}

function DefaultFallbackRoute() {
  const { currentUser, isAdmin_2, isDeviceCenterOnly } = useAuth();
  if (!currentUser) return <Navigate to="/login" replace />;
  if (isDeviceCenterOnly) return <Navigate to="/device-center" replace />;
  return <Navigate to={isAdmin_2 ? '/' : '/job-search'} replace />;
}

import { ThemeProvider } from './contexts/ThemeContext';

function App() {
  return (
    <ErrorBoundary>
      <Router>
        <ThemeProvider>
          <AuthProvider>
          <Routes>
          <Route path="/login" element={<Login />} />
          {/* Public route - no login required */}
          <Route path="/repair/public" element={<RepairPublicSearch />} />
          <Route path="/repair/public/:id" element={<RepairPublicSearch />} />
          <Route path="/" element={
            <AdminRoute>
              <Dashboard />
            </AdminRoute>
          } />
          <Route path="/incoming" element={
            <AdminRoute>
              <ErrorBoundary>
                <IncomingStock />
              </ErrorBoundary>
            </AdminRoute>
          } />
          <Route path="/distribution" element={
            <AdminRoute>
              <Distribution />
            </AdminRoute>
          } />
          <Route path="/inventory" element={
            <AdminRoute>
              <Inventory />
            </AdminRoute>
          } />
          <Route path="/computer-equipment" element={
            <AdminRoute>
              <ComputerEquipment />
            </AdminRoute>
          } />
          <Route path="/borrow" element={
            <AdminRoute>
              <BorrowReturn />
            </AdminRoute>
          } />
          <Route path="/chat" element={
            <AdminRoute>
              <ChatRoom />
            </AdminRoute>
          } />
          <Route path="/repair" element={
            <AdminRoute>
              <RepairDashboard />
            </AdminRoute>
          } />
          <Route path="/repair/entry" element={
            <AdminRoute>
              <RepairEntry />
            </AdminRoute>
          } />
          <Route path="/repair/view/:id" element={
            <PrivateRoute>
              <RepairView />
            </PrivateRoute>
          } />
          <Route path="/repair/edit/:id" element={
            <AdminRoute>
              <RepairEntry />
            </AdminRoute>
          } />
          <Route path="/repair/dashboard" element={
            <AdminRoute>
              <RepairDashboard />
            </AdminRoute>
          } />
          <Route path="/internal-repair" element={
            <AdminRoute>
              <InternalRepair />
            </AdminRoute>
          } />
          <Route path="/job-search" element={
            <PrivateRoute>
              <JobSearch />
            </PrivateRoute>
          } />
          <Route path="/qr-login" element={
            <AdminRoute>
              <QrAutoLogin />
            </AdminRoute>
          } />
          <Route path="/device-center" element={<DeviceCenterRoute />} />
          <Route path="*" element={<DefaultFallbackRoute />} />
        </Routes>
        {/* Floating Chat Bubble - available on all authenticated & verified devices */}
        <VerifiedFloatingChat />
          </AuthProvider>
        </ThemeProvider>
      </Router>
    </ErrorBoundary>
  );
}

export default App;
