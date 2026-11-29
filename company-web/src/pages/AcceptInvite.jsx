import { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import api from '../api';
import AuthShell from '../components/AuthShell';
import { Alert, Button, PasswordField } from '../components/ui';
import { startSession } from '../lib/session';
import { apiError } from '../lib/format';
import { passwordProblem } from './Register';

// Public page for an employee invited by HR, or one using an HR-issued reset link. The one-time token travels
// in the URL fragment (#token=...), which browsers never send to servers or put in Referer headers.
export default function AcceptInvite({ mode = 'invite' }) {
  const reset = mode === 'reset';
  const navigate = useNavigate();
  const [token] = useState(() => new URLSearchParams(window.location.hash.slice(1)).get('token') || '');
  const [form, setForm] = useState({ password: '', confirm: '' });
  const [touched, setTouched] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    // keep the token out of the address bar / history once it has been read
    if (window.location.hash) window.history.replaceState(null, '', window.location.pathname);
  }, []);

  const errors = { password: passwordProblem(form.password), confirm: form.confirm !== form.password ? 'The passwords do not match' : '' };

  async function submit(e) {
    e.preventDefault();
    setTouched(true); setError('');
    if (errors.password || errors.confirm) return;
    setLoading(true);
    try {
      if (reset) {
        await api.post('/api/auth/reset-password', { token, password: form.password });
        navigate('/login?session=reset', { replace: true });
        return;
      }
      const { data } = await api.post('/api/auth/accept-invite', { token, password: form.password });
      startSession({ ...data, must_change_password: false });
      navigate('/dashboard', { replace: true });
    } catch (err) {
      setError(apiError(err, reset ? 'Could not reset your password.' : 'Could not activate your account.'));
    } finally { setLoading(false); }
  }

  return (
    <AuthShell
      title={reset ? 'Choose a new password' : 'Activate your account'}
      subtitle={reset ? 'Your HR team issued a password-reset link for your account.' : 'Your employer has invited you to its employee loan programme. Choose a password to get started.'}
      footer={<p>Link not working? Ask your HR team for a new one, or <Link to="/login" className="font-semibold text-blue-700 hover:underline">sign in</Link>.</p>}>
      {!token && <Alert tone="danger" className="mb-5" title="This link is incomplete">Open the full link you were sent, or ask your HR team for a new one.</Alert>}
      {error && <Alert tone="danger" className="mb-5">{error}</Alert>}
      <form onSubmit={submit} className="space-y-4" noValidate>
        <PasswordField label="New password" required autoComplete="new-password" value={form.password}
          onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))}
          error={touched ? errors.password : ''} hint="8–72 characters with at least one letter and one number" />
        <PasswordField label="Confirm password" required autoComplete="new-password" value={form.confirm}
          onChange={(e) => setForm((f) => ({ ...f, confirm: e.target.value }))} error={touched ? errors.confirm : ''} />
        <Button type="submit" size="lg" className="w-full" loading={loading} disabled={!token}>
          {reset ? 'Set new password' : 'Activate account'}
        </Button>
      </form>
    </AuthShell>
  );
}
