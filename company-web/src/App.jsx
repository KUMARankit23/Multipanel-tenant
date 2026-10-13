import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import Login from './pages/Login';
import Register from './pages/Register';
import Layout from './components/Layout';
import Dashboard from './pages/Dashboard';
import Applications from './pages/Applications';
import ApplicationDetail from './pages/ApplicationDetail';
import NewApplication from './pages/NewApplication';
import Users from './pages/Users';
import Reports from './pages/Reports';
import AuditLog from './pages/AuditLog';
import Employees from './pages/Employees';

function getUser() {
  try { return JSON.parse(localStorage.getItem('user') || 'null'); } catch { return null; }
}

function PrivateRoute({ children }) {
  return localStorage.getItem('token') ? children : <Navigate to="/login" replace />;
}

function StaffRoute({ children }) {
  const user = getUser();
  if (!user) return <Navigate to="/login" replace />;
  const staffRoles = ['company_admin', 'manager', 'officer', 'viewer'];
  return staffRoles.includes(user.role) ? children : <Navigate to="/dashboard" replace />;
}

function AdminRoute({ children }) {
  const user = getUser();
  if (!user) return <Navigate to="/login" replace />;
  return user.role === 'company_admin' ? children : <Navigate to="/dashboard" replace />;
}

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
        <Route path="/" element={<PrivateRoute><Layout /></PrivateRoute>}>
          <Route index element={<Navigate to="/dashboard" replace />} />
          <Route path="dashboard" element={<Dashboard />} />
          <Route path="applications" element={<Applications />} />
          <Route path="applications/new" element={<PrivateRoute><NewApplication /></PrivateRoute>} />
          <Route path="applications/:id" element={<ApplicationDetail />} />
          <Route path="employees" element={<StaffRoute><Employees /></StaffRoute>} />
          <Route path="users" element={<StaffRoute><Users /></StaffRoute>} />
          <Route path="reports" element={<StaffRoute><Reports /></StaffRoute>} />
          <Route path="audit" element={<AdminRoute><AuditLog /></AdminRoute>} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
