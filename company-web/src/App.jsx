import { lazy, Suspense } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import Layout from './components/Layout';
import { ConfirmProvider, ToastProvider, PageLoading } from './components/ui';
import { getUser, hasToken, mustChangePassword } from './lib/session';

// Pages are loaded on demand so the first screen (sign-in) stays small.
const Login = lazy(() => import('./pages/Login'));
const Register = lazy(() => import('./pages/Register'));
const AcceptInvite = lazy(() => import('./pages/AcceptInvite'));
const ChangePassword = lazy(() => import('./pages/ChangePassword'));
const Dashboard = lazy(() => import('./pages/Dashboard'));
const Applications = lazy(() => import('./pages/Applications'));
const ApplicationDetail = lazy(() => import('./pages/ApplicationDetail'));
const ApplicationWizard = lazy(() => import('./pages/ApplicationWizard'));
const Profile = lazy(() => import('./pages/Profile'));
const Account = lazy(() => import('./pages/Account'));
const LoanPolicy = lazy(() => import('./pages/LoanPolicy'));
const Repayments = lazy(() => import('./pages/Repayments'));
const Users = lazy(() => import('./pages/Users'));
const Reports = lazy(() => import('./pages/Reports'));
const AuditLog = lazy(() => import('./pages/AuditLog'));
const Employees = lazy(() => import('./pages/Employees'));
const NotFound = lazy(() => import('./pages/NotFound'));

function RequireSession({ children }) {
  const location = useLocation();
  if (!hasToken() || !getUser()) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  // A temporary password must be replaced before anything else is reachable.
  if (mustChangePassword()) return <Navigate to="/change-password" replace />;
  return children;
}

// Role gate: anyone else is sent to their own dashboard.
function RequireRole({ role, children }) {
  return getUser()?.role === role ? children : <Navigate to="/dashboard" replace />;
}
const HR = ({ children }) => <RequireRole role="corporate_hr">{children}</RequireRole>;
const Employee = ({ children }) => <RequireRole role="employee">{children}</RequireRole>;

function PublicOnly({ children }) {
  return hasToken() && getUser() && !mustChangePassword() ? <Navigate to="/dashboard" replace /> : children;
}

export default function App() {
  return (
    <ToastProvider>
      <ConfirmProvider>
        <BrowserRouter>
          <Suspense fallback={<PageLoading />}>
            <Routes>
              <Route path="/login" element={<PublicOnly><Login /></PublicOnly>} />
              <Route path="/register" element={<PublicOnly><Register /></PublicOnly>} />
              <Route path="/accept-invite" element={<AcceptInvite />} />
              <Route path="/reset-password" element={<AcceptInvite mode="reset" />} />
              <Route path="/change-password" element={hasToken() ? <ChangePassword /> : <Navigate to="/login" replace />} />

              <Route path="/" element={<RequireSession><Layout /></RequireSession>}>
                <Route index element={<Navigate to="/dashboard" replace />} />
                <Route path="dashboard" element={<Dashboard />} />
                <Route path="applications" element={<Applications />} />
                <Route path="applications/new" element={<Employee><ApplicationWizard /></Employee>} />
                <Route path="applications/:id/edit" element={<Employee><ApplicationWizard /></Employee>} />
                <Route path="applications/:id" element={<ApplicationDetail />} />
                <Route path="profile" element={<Employee><Profile /></Employee>} />
                <Route path="account" element={<HR><Account /></HR>} />
                <Route path="employees" element={<HR><Employees /></HR>} />
                <Route path="repayments" element={<HR><Repayments /></HR>} />
                <Route path="reports" element={<HR><Reports /></HR>} />
                <Route path="policy" element={<HR><LoanPolicy /></HR>} />
                <Route path="users" element={<HR><Users /></HR>} />
                <Route path="audit" element={<HR><AuditLog /></HR>} />
                <Route path="*" element={<NotFound />} />
              </Route>
            </Routes>
          </Suspense>
        </BrowserRouter>
      </ConfirmProvider>
    </ToastProvider>
  );
}
