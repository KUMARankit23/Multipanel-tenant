import { useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import api from '../api';
import { Alert, Button, Icon, PasswordField, TextField } from '../components/ui';
import { apiError } from '../lib/format';
import { startSession } from '../lib/session';

export default function Login() {
  const navigate = useNavigate();
  const location = useLocation();
  const [params] = useSearchParams();
  const [form, setForm] = useState({ email: '', password: '' });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setError(''); setLoading(true);
    try {
      const { data } = await api.post('/api/auth/login', { email: form.email.trim(), password: form.password });
      startSession(data.data);
      navigate(location.state?.from && location.state.from !== '/login' ? location.state.from : '/dashboard', { replace: true });
    } catch (err) {
      setError(err.response?.status === 401 ? 'The email or password is incorrect.' : err.response?.status === 429 ? 'Too many attempts. Please wait 15 minutes and try again.' : apiError(err, 'Sign-in failed.'));
    } finally { setLoading(false); }
  }

  return (
    <div className="min-h-screen bg-navy-950 flex items-center justify-center p-4 relative overflow-hidden">
      <div aria-hidden="true" className="absolute inset-0 opacity-[0.06]" style={{ backgroundImage: 'radial-gradient(circle at 1px 1px, white 1px, transparent 0)', backgroundSize: '28px 28px' }} />
      <div aria-hidden="true" className="absolute -top-40 -right-40 w-[32rem] h-[32rem] rounded-full bg-blue-700/40 blur-3xl" />
      <div className="relative w-full max-w-md animate-slide-up-fade">
        <div className="flex items-center gap-3 text-white mb-8 justify-center">
          <span className="w-11 h-11 rounded-xl bg-blue-700 flex items-center justify-center shadow-lg"><Icon name="account_balance" className="text-[24px]" /></span>
          <div><div className="font-semibold text-lg leading-tight">Indi Rupee</div><div className="text-xs text-white/60">Platform control plane</div></div>
        </div>
        <div className="bg-white rounded-2xl shadow-2xl p-8">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-blue-700"><Icon name="shield_person" className="text-[18px]" />Restricted access</div>
          <h1 className="text-2xl font-semibold tracking-tight mt-2">Super Admin sign in</h1>
          <p className="text-sm text-grey-600 mt-1">Manage partner companies, their environments and the platform audit trail.</p>
          {params.get('session') === 'expired' && !error && <Alert tone="info" className="mt-5">Your session ended. Please sign in again.</Alert>}
          {error && <Alert tone="danger" className="mt-5">{error}</Alert>}
          <form onSubmit={submit} className="space-y-4 mt-6">
            <TextField label="Email" type="email" autoComplete="username" required autoFocus value={form.email} onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))} />
            <PasswordField label="Password" autoComplete="current-password" required value={form.password} onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))} />
            <Button type="submit" size="lg" className="w-full" loading={loading}>Sign in</Button>
          </form>
          <p className="text-xs text-grey-600 mt-6 leading-relaxed">Every sign-in and action is recorded in the platform audit log. Lost your password? An operator with server access can reset it with <code className="bg-grey-100 px-1 rounded">npm run create-super-admin -- --reset</code>.</p>
        </div>
      </div>
    </div>
  );
}
