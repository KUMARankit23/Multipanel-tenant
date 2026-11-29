import { useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import api from '../api';
import AuthShell from '../components/AuthShell';
import { Alert, Button, Icon, PasswordField, TextField } from '../components/ui';
import { startSession } from '../lib/session';
import { apiError } from '../lib/format';

const SESSION_NOTICE = {
  expired: ['info', 'Your session has ended. Please sign in again.'],
  inactive: ['warning', 'Your account is not active. Contact your HR team.'],
  suspended: ['warning', 'This company account is currently suspended. Please contact your HR team.'],
  reset: ['success', 'Your password has been changed. Sign in with your new password.'],
};

const ROLES = [
  { value: 'customer', label: 'Employee', icon: 'person' },
  { value: 'staff', label: 'HR staff', icon: 'badge' },
];

export default function Login() {
  const navigate = useNavigate();
  const location = useLocation();
  const [params] = useSearchParams();
  const [userType, setUserType] = useState(params.get('as') === 'staff' ? 'staff' : 'customer');
  const [form, setForm] = useState({ email: '', password: '' });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const notice = SESSION_NOTICE[params.get('session')];
  const isStaff = userType === 'staff';

  async function submit(e) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const { data } = await api.post('/api/auth/login', { ...form, email: form.email.trim(), user_type: userType });
      if (!data?.token) throw new Error('missing token');
      startSession(data);
      const from = location.state?.from;
      navigate(data.must_change_password ? '/change-password' : (from && from !== '/login' ? from : '/dashboard'), { replace: true });
    } catch (err) {
      const code = err.response?.data?.code;
      setError(code === 'INVALID_CREDENTIALS' ? 'The email or password is incorrect.'
        : code === 'TOO_MANY_ATTEMPTS' ? 'Too many failed attempts. Wait 15 minutes and try again, or ask HR to reset your password.'
        : apiError(err, 'Sign-in failed. Please try again.'));
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthShell
      title="Sign in"
      subtitle={isStaff ? 'HR staff: manage employees, applications and repayments.' : 'Employees: apply for a loan and track your applications.'}
      footer={!isStaff ? (
        <>
          <p>New here? <Link to="/register" className="font-semibold text-blue-700 hover:underline">Create an employee account</Link></p>
          <p>Forgot your password? Your HR team can send you a reset link.</p>
        </>
      ) : <p>HR accounts are created by another HR administrator in your company. Forgot your password? Ask a colleague with HR access to reset it.</p>}
    >
      <div role="tablist" aria-label="Sign in as" className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-grey-100 mb-6">
        {ROLES.map((r) => (
          <button key={r.value} type="button" role="tab" aria-selected={userType === r.value}
            onClick={() => { setUserType(r.value); setError(''); }}
            className={`h-9 rounded-lg text-sm font-medium flex items-center justify-center gap-2 transition-all cursor-pointer ${
              userType === r.value ? 'bg-white text-ink-900 shadow-sm ring-1 ring-grey-300' : 'text-grey-600 hover:text-ink-900'}`}>
            <Icon name={r.icon} className="text-[18px]" />{r.label}
          </button>
        ))}
      </div>

      {notice && !error && <Alert tone={notice[0]} className="mb-5">{notice[1]}</Alert>}
      {error && <Alert tone="danger" className="mb-5">{error}</Alert>}

      <form onSubmit={submit} className="space-y-4" noValidate={false}>
        <TextField label={isStaff ? 'Work email' : 'Email'} type="email" autoComplete="username" required autoFocus
          value={form.email} onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))} placeholder="name@company.com" />
        <PasswordField label="Password" autoComplete="current-password" required
          value={form.password} onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))} />
        <Button type="submit" size="lg" className="w-full" loading={loading} iconRight={loading ? undefined : 'arrow_forward'}>
          {loading ? 'Signing in' : `Sign in as ${isStaff ? 'HR staff' : 'employee'}`}
        </Button>
      </form>
    </AuthShell>
  );
}
