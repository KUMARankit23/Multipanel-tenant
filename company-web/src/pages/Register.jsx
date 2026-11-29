import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import api from '../api';
import AuthShell from '../components/AuthShell';
import { Alert, Button, PasswordField, TextField } from '../components/ui';
import { startSession } from '../lib/session';
import { apiError } from '../lib/format';

// Mirrors the server's password rule (8-72 characters, a letter and a number) so problems show before submitting.
export const passwordProblem = (pw) =>
  pw.length < 8 ? 'Use at least 8 characters'
    : pw.length > 72 ? 'Use at most 72 characters'
      : !/[A-Za-z]/.test(pw) || !/\d/.test(pw) ? 'Include at least one letter and one number' : '';

export default function Register() {
  const navigate = useNavigate();
  const [form, setForm] = useState({ full_name: '', email: '', phone: '', password: '', confirm: '' });
  const [touched, setTouched] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const errors = {
    full_name: form.full_name.trim().length < 2 ? 'Enter your full name' : '',
    email: /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(form.email.trim()) ? '' : 'Enter a valid email address',
    phone: form.phone && !/^\+?[0-9][0-9 ()-]{5,19}$/.test(form.phone.trim()) ? 'Enter a valid phone number' : '',
    password: passwordProblem(form.password),
    confirm: form.confirm !== form.password ? 'The passwords do not match' : '',
  };
  const valid = Object.values(errors).every((x) => !x);

  async function submit(e) {
    e.preventDefault();
    setTouched(true);
    setError('');
    if (!valid) return;
    setLoading(true);
    try {
      const { data } = await api.post('/api/auth/register', {
        full_name: form.full_name.trim(), email: form.email.trim(), password: form.password, ...(form.phone.trim() ? { phone: form.phone.trim() } : {}),
      });
      startSession(data);
      navigate('/dashboard', { replace: true });
    } catch (err) {
      setError(err.response?.data?.code === 'EMAIL_EXISTS'
        ? 'An account with this email already exists. Sign in instead, or ask HR to reset your password.'
        : apiError(err, 'Registration failed. Please try again.'));
    } finally { setLoading(false); }
  }

  const show = (k) => (touched ? errors[k] : '');

  return (
    <AuthShell wide title="Create your employee account"
      subtitle="Use your work email. Your HR team will verify your employment before you can submit an application."
      footer={<p>Already have an account? <Link to="/login" className="font-semibold text-blue-700 hover:underline">Sign in</Link></p>}>
      {error && <Alert tone="danger" className="mb-5">{error}</Alert>}
      <form onSubmit={submit} className="space-y-4" noValidate>
        <TextField label="Full name" required autoComplete="name" value={form.full_name} onChange={set('full_name')} error={show('full_name')} />
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <TextField label="Work email" type="email" required autoComplete="email" value={form.email} onChange={set('email')} error={show('email')} />
          <TextField label="Mobile number" type="tel" autoComplete="tel" value={form.phone} onChange={set('phone')} error={show('phone')} hint="Optional" />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <PasswordField label="Password" required autoComplete="new-password" value={form.password} onChange={set('password')}
            error={show('password')} hint="8+ characters with a letter and a number" />
          <PasswordField label="Confirm password" required autoComplete="new-password" value={form.confirm} onChange={set('confirm')} error={show('confirm')} />
        </div>
        <Button type="submit" size="lg" className="w-full" loading={loading}>Create account</Button>
      </form>
    </AuthShell>
  );
}
