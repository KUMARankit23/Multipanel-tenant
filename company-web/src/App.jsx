import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { useState, useEffect } from 'react';
import Login from './pages/Login';
import ChangePassword from './pages/ChangePassword';
import AcceptInvite from './pages/AcceptInvite';
import Register from './pages/Register';
import Layout from './components/Layout';
import Dashboard from './pages/Dashboard';
import Applications from './pages/Applications';
import ApplicationDetail from './pages/ApplicationDetail';
import ApplicationWizard from './pages/ApplicationWizard';
import Profile from './pages/Profile';
import LoanPolicy from './pages/LoanPolicy';
import Repayments from './pages/Repayments';
import Users from './pages/Users';
import Reports from './pages/Reports';
import AuditLog from './pages/AuditLog';
import Employees from './pages/Employees';
import PageLoader from './components/PageLoader';
import './components/AnimationStyles.css';

function getUser() {
  try { return JSON.parse(localStorage.getItem('user') || 'null'); } catch { return null; }
}

function PrivateRoute({ children }) {
  if (!localStorage.getItem('token')) return <Navigate to="/login" replace />;
  // A temporary password must be replaced before anything else is reachable.
  if (localStorage.getItem('must_change_password') === '1') return <Navigate to="/change-password" replace />;
  return children;
}

function StaffRoute({ children }) {
  const user = getUser();
  if (!user) return <Navigate to="/login" replace />;
  return user.role === 'corporate_hr' ? children : <Navigate to="/dashboard" replace />;
}

function EmployeeRoute({ children }) {
  const user = getUser();
  if (!user) return <Navigate to="/login" replace />;
  return user.role === 'employee' ? children : <Navigate to="/dashboard" replace />;
}

function AdminRoute({ children }) {
  const user = getUser();
  if (!user) return <Navigate to="/login" replace />;
  return user.role === 'corporate_hr' ? children : <Navigate to="/dashboard" replace />;
}

export default function App() {
  const [showLoader, setShowLoader] = useState(true);

  useEffect(() => {
    setShowLoader(true);
    const timer = setTimeout(() => setShowLoader(false), 2000);
    return () => clearTimeout(timer);
  }, []);

  return (
    <>
      <PageLoader show={showLoader} delay={2000} />
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
          <Route path="/accept-invite" element={<AcceptInvite />} />
          <Route path="/reset-password" element={<AcceptInvite mode="reset" />} />
          <Route path="/change-password" element={localStorage.getItem('token') ? <ChangePassword /> : <Navigate to="/login" replace />} />
          <Route path="/" element={<PrivateRoute><Layout /></PrivateRoute>}>
            <Route index element={<Navigate to="/dashboard" replace />} />
            <Route path="dashboard" element={<Dashboard />} />
            <Route path="applications" element={<Applications />} />
            <Route path="applications/new" element={<EmployeeRoute><ApplicationWizard /></EmployeeRoute>} />
            <Route path="applications/:id/edit" element={<EmployeeRoute><ApplicationWizard /></EmployeeRoute>} />
            <Route path="profile" element={<EmployeeRoute><Profile /></EmployeeRoute>} />
            <Route path="applications/:id" element={<ApplicationDetail />} />
            <Route path="employees" element={<StaffRoute><Employees /></StaffRoute>} />
            <Route path="users" element={<StaffRoute><Users /></StaffRoute>} />
            <Route path="reports" element={<StaffRoute><Reports /></StaffRoute>} />
            <Route path="repayments" element={<StaffRoute><Repayments /></StaffRoute>} />
            <Route path="policy" element={<StaffRoute><LoanPolicy /></StaffRoute>} />
            <Route path="audit" element={<AdminRoute><AuditLog /></AdminRoute>} />
          </Route>
        </Routes>
      </BrowserRouter>
    </>
  );
}
