import { useState } from 'react';
import api from '../api';
import { Avatar, Badge, Button, Card, CardHeader, Page, PageHeader, PasswordField, useToast } from '../components/ui';
import { apiError } from '../lib/format';
import { getAdmin } from '../lib/session';

const problem = (pw) => (pw.length < 12 ? 'Use at least 12 characters' : pw.length > 72 ? 'Use at most 72 characters' : !/[A-Za-z]/.test(pw) || !/\d/.test(pw) ? 'Include at least one letter and one number' : '');

export default function Account() {
  const admin = getAdmin();
  const toast = useToast();
  const [f, setF] = useState({ current_password: '', new_password: '', confirm: '' });
  const [touched, setTouched] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));
  const errors = {
    new_password: problem(f.new_password) || (f.new_password && f.new_password === f.current_password ? 'Choose a password different from the current one' : ''),
    confirm: f.confirm !== f.new_password ? 'The passwords do not match' : '',
  };

  async function submit(e) {
    e.preventDefault();
    setTouched(true); setError('');
    if (errors.new_password || errors.confirm) return;
    setBusy(true);
    try {
      await api.post('/api/auth/change-password', { current_password: f.current_password, new_password: f.new_password });
      toast.success('Password changed.');
      setF({ current_password: '', new_password: '', confirm: '' }); setTouched(false);
    } catch (err) { setError(err.response?.data?.code === 'WRONG_PASSWORD' ? 'Your current password is incorrect.' : apiError(err, 'Could not change the password')); }
    finally { setBusy(false); }
  }

  return (
    <Page width="max-w-4xl">
      <PageHeader title="My account" subtitle="Your Super Admin sign-in." />
      <Card>
        <div className="flex items-center gap-4">
          <Avatar name={admin?.name} size="lg" tone="dark" />
          <div className="min-w-0"><div className="text-lg font-semibold truncate">{admin?.name}</div><div className="text-sm text-grey-600 truncate">{admin?.email}</div></div>
          <Badge tone="brand" className="ml-auto">Super Admin</Badge>
        </div>
      </Card>
      <Card>
        <CardHeader title="Password" subtitle="Use 12–72 characters with at least one letter and one number. Changes are recorded in the audit log." icon="key" />
        <form onSubmit={submit} className="space-y-4" noValidate>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <PasswordField label="Current password" required autoComplete="current-password" value={f.current_password} onChange={set('current_password')} error={error} />
            <PasswordField label="New password" required autoComplete="new-password" value={f.new_password} onChange={set('new_password')} error={touched ? errors.new_password : ''} />
            <PasswordField label="Confirm new password" required autoComplete="new-password" value={f.confirm} onChange={set('confirm')} error={touched ? errors.confirm : ''} />
          </div>
          <Button type="submit" loading={busy}>Change password</Button>
        </form>
      </Card>
    </Page>
  );
}
