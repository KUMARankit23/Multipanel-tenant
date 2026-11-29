import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../api';
import AuthShell from '../components/AuthShell';
import { Alert, Button, PasswordField } from '../components/ui';
import { endSession } from '../lib/session';
import { apiError } from '../lib/format';
import { passwordProblem } from './Register';

// Shown right after sign-in when the account still has a temporary password (set by an administrator).
// The rest of the app is not reachable until it is changed.
export default function ChangePassword() {
  const navigate = useNavigate();
  const [form, setForm] = useState({ current_password: '', new_password: '', confirm: '' });
  const [touched, setTouched] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const errors = {
    new_password: passwordProblem(form.new_password) || (form.new_password && form.new_password === form.current_password ? 'Choose a password different from the temporary one' : ''),
    confirm: form.confirm !== form.new_password ? 'The passwords do not match' : '',
  };

  async function submit(e) {
    e.preventDefault();
    setTouched(true); setError('');
    if (errors.new_password || errors.confirm) return;
    setLoading(true);
    try {
      await api.post('/api/auth/change-password', { current_password: form.current_password, new_password: form.new_password });
      localStorage.removeItem('must_change_password');
      navigate('/dashboard', { replace: true });
    } catch (err) {
      setError(err.response?.data?.code === 'INVALID_CREDENTIALS' ? 'The temporary password is incorrect.' : apiError(err, 'Could not change the password.'));
    } finally { setLoading(false); }
  }

  return (
    <AuthShell title="Set your own password"
      subtitle="You signed in with a temporary password. Choose a new one to continue."
      footer={<button type="button" className="font-semibold text-blue-700 hover:underline cursor-pointer" onClick={() => { endSession(); navigate('/login', { replace: true }); }}>Sign out instead</button>}>
      {error && <Alert tone="danger" className="mb-5">{error}</Alert>}
      <form onSubmit={submit} className="space-y-4" noValidate>
        <PasswordField label="Temporary password" required autoComplete="current-password" value={form.current_password} onChange={set('current_password')} />
        <PasswordField label="New password" required autoComplete="new-password" value={form.new_password} onChange={set('new_password')}
          error={touched ? errors.new_password : ''} hint="8–72 characters with at least one letter and one number" />
        <PasswordField label="Confirm new password" required autoComplete="new-password" value={form.confirm} onChange={set('confirm')} error={touched ? errors.confirm : ''} />
        <Button type="submit" size="lg" className="w-full" loading={loading}>Save and continue</Button>
      </form>
    </AuthShell>
  );
}
