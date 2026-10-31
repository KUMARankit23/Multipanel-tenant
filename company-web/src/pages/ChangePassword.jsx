import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../api';

// Shown right after sign-in when the account still has a temporary password
// (provisioned or reset by the platform). The rest of the app is not reachable until it is changed.
export default function ChangePassword() {
  const navigate = useNavigate();
  const [form, setForm] = useState({ current_password: '', new_password: '', confirm: '' });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    if (form.new_password !== form.confirm) {
      setError('The new passwords do not match.');
      return;
    }
    setLoading(true);
    try {
      await api.post('/api/auth/change-password', {
        current_password: form.current_password,
        new_password: form.new_password,
      });
      localStorage.removeItem('must_change_password');
      navigate('/dashboard', { replace: true });
    } catch (err) {
      setError(err.response?.data?.error || 'Could not change the password.');
    } finally {
      setLoading(false);
    }
  }

  function signOut() {
    localStorage.clear();
    navigate('/login', { replace: true });
  }

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  return (
    <div className="min-h-screen flex items-center justify-center bg-grey-100 p-4">
      <form onSubmit={handleSubmit} className="bg-surface-white rounded-xl border border-grey-300 shadow-sm w-full max-w-md p-6 space-y-4">
        <div>
          <h1 className="font-headline-md text-ink-900">Set a new password</h1>
          <p className="text-xs text-grey-600 mt-1">
            You signed in with a temporary password. Choose your own to continue (8-72 characters, with a letter and a number).
          </p>
        </div>

        {error && <div role="alert" className="bg-danger-fill text-danger-text text-xs p-3 rounded-lg">{error}</div>}

        <label className="block text-xs font-semibold">
          Temporary password
          <input type="password" autoComplete="current-password" required value={form.current_password}
            onChange={set('current_password')} className="mt-1 w-full px-3 py-2 border border-grey-300 rounded-lg text-sm" />
        </label>
        <label className="block text-xs font-semibold">
          New password
          <input type="password" autoComplete="new-password" required minLength={8} maxLength={72} value={form.new_password}
            onChange={set('new_password')} className="mt-1 w-full px-3 py-2 border border-grey-300 rounded-lg text-sm" />
        </label>
        <label className="block text-xs font-semibold">
          Confirm new password
          <input type="password" autoComplete="new-password" required value={form.confirm}
            onChange={set('confirm')} className="mt-1 w-full px-3 py-2 border border-grey-300 rounded-lg text-sm" />
        </label>

        <div className="flex gap-2">
          <button type="button" onClick={signOut} className="flex-1 border border-grey-300 rounded-lg py-2.5 text-xs font-semibold">Sign out</button>
          <button disabled={loading} className="flex-1 bg-blue-700 hover:bg-blue-800 text-white rounded-lg py-2.5 text-xs font-semibold disabled:opacity-50">
            {loading ? 'Saving...' : 'Change password'}
          </button>
        </div>
      </form>
    </div>
  );
}
