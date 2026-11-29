import { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import api from '../api';

// Public page for an employee invited by Corporate HR. The one-time token travels in the URL
// fragment (#token=...), which browsers never send to servers or put in Referer headers.
export default function AcceptInvite({ mode = 'invite' }) {
  const reset = mode === 'reset';
  const navigate = useNavigate();
  const [token] = useState(() => new URLSearchParams(window.location.hash.slice(1)).get('token') || '');
  const [form, setForm] = useState({ password: '', confirm: '' });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    // keep the token out of the address bar / history once it has been read
    if (window.location.hash) window.history.replaceState(null, '', window.location.pathname);
  }, []);

  async function submit(e) {
    e.preventDefault();
    setError('');
    if (form.password !== form.confirm) { setError('The passwords do not match.'); return; }
    setLoading(true);
    try {
      if (reset) {
        await api.post('/api/auth/reset-password', { token, password: form.password });
        navigate('/login', { replace: true });
        return;
      }
      const { data } = await api.post('/api/auth/accept-invite', { token, password: form.password });
      localStorage.setItem('token', data.token);
      localStorage.setItem('user', JSON.stringify(data.user));
      localStorage.removeItem('must_change_password');
      navigate('/dashboard', { replace: true });
    } catch (err) {
      setError(err.response?.data?.error || (reset ? 'Could not reset your password.' : 'Could not activate your account.'));
    } finally { setLoading(false); }
  }

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  return (
    <div className="min-h-screen flex items-center justify-center bg-grey-100 p-4">
      <form onSubmit={submit} className="bg-surface-white rounded-xl border border-grey-300 shadow-sm w-full max-w-md p-6 space-y-4">
        <div>
          <h1 className="font-headline-md text-ink-900">{reset ? 'Reset your password' : 'Activate your account'}</h1>
          <p className="text-xs text-grey-600 mt-1">{reset ? 'Choose a new password (8-72 characters, with a letter and a number), then sign in.' : 'Your employer invited you to apply for loans. Choose a password to get started (8-72 characters, with a letter and a number).'}</p>
        </div>

        {!token && (
          <div role="alert" className="bg-danger-fill text-danger-text text-xs p-3 rounded-lg">
            This link is incomplete. Ask your HR team for a new one, or <Link to="/login" className="underline">sign in</Link>.
          </div>
        )}
        {error && <div role="alert" className="bg-danger-fill text-danger-text text-xs p-3 rounded-lg">{error}</div>}

        <label className="block text-xs font-semibold">
          New password
          <input type="password" autoComplete="new-password" required minLength={8} maxLength={72} value={form.password}
            onChange={set('password')} className="mt-1 w-full px-3 py-2 border border-grey-300 rounded-lg text-sm font-normal" />
        </label>
        <label className="block text-xs font-semibold">
          Confirm password
          <input type="password" autoComplete="new-password" required value={form.confirm}
            onChange={set('confirm')} className="mt-1 w-full px-3 py-2 border border-grey-300 rounded-lg text-sm font-normal" />
        </label>
        <button disabled={loading || !token} className="w-full bg-blue-700 hover:bg-blue-800 text-white rounded-lg py-2.5 text-xs font-semibold uppercase disabled:opacity-50">
          {loading ? 'Saving...' : reset ? 'Set new password' : 'Activate account'}
        </button>
      </form>
    </div>
  );
}
