import { useState } from 'react';
import api from '../api';
import { Avatar, Badge, Button, Card, CardHeader, Facts, Page, PageHeader, PasswordField, useToast } from '../components/ui';
import { apiError } from '../lib/format';
import { companyName, getUser } from '../lib/session';
import { passwordProblem } from './Register';

// Shared by HR ("My account") and the employee profile page.
export function ChangePasswordCard() {
  const toast = useToast();
  const [f, setF] = useState({ current_password: '', new_password: '', confirm: '' });
  const [touched, setTouched] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));
  const errors = {
    new_password: passwordProblem(f.new_password) || (f.new_password && f.new_password === f.current_password ? 'Choose a password different from the current one' : ''),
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
    } catch (err) {
      setError(err.response?.data?.code === 'INVALID_CREDENTIALS' ? 'Your current password is incorrect.' : apiError(err, 'Could not change the password'));
    } finally { setBusy(false); }
  }

  return (
    <Card>
      <CardHeader title="Password" subtitle="Use 8–72 characters with at least one letter and one number." icon="key" />
      <form onSubmit={submit} className="space-y-4" noValidate>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <PasswordField label="Current password" required autoComplete="current-password" value={f.current_password} onChange={set('current_password')} error={error} />
          <PasswordField label="New password" required autoComplete="new-password" value={f.new_password} onChange={set('new_password')} error={touched ? errors.new_password : ''} />
          <PasswordField label="Confirm new password" required autoComplete="new-password" value={f.confirm} onChange={set('confirm')} error={touched ? errors.confirm : ''} />
        </div>
        <Button type="submit" loading={busy}>Change password</Button>
      </form>
    </Card>
  );
}

export default function Account() {
  const user = getUser();
  return (
    <Page width="max-w-4xl">
      <PageHeader title="My account" subtitle="Your Corporate HR sign-in." />
      <Card>
        <div className="flex items-center gap-4">
          <Avatar name={user?.name} size="lg" tone="dark" />
          <div className="min-w-0">
            <div className="text-lg font-semibold truncate">{user?.name}</div>
            <div className="text-sm text-grey-600 truncate">{user?.email}</div>
          </div>
          <Badge tone="brand" className="ml-auto">Corporate HR</Badge>
        </div>
        <div className="mt-5 pt-5 border-t border-grey-200">
          <Facts cols={2} items={[['Company', companyName()], ['Access', 'Employees, applications, repayments, reports, loan policy, HR team and audit log']]} />
        </div>
      </Card>
      <ChangePasswordCard />
      <p className="text-xs text-grey-600">Lost access? Another HR administrator in your company can disable your account; the platform operator can issue a new temporary password for the company's first HR administrator.</p>
    </Page>
  );
}
