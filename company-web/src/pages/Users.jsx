import { useCallback, useEffect, useState } from 'react';
import api from '../api';
import { Alert, Avatar, Badge, Button, Card, CopyButton, EmptyState, ErrorState, Modal, Page, PageHeader, PasswordField, SkeletonRows, StatusBadge, TextField, table, useConfirm, useToast } from '../components/ui';
import { apiError, date } from '../lib/format';
import { getUser } from '../lib/session';
import { passwordProblem } from './Register';

// A readable temporary password that satisfies the server rule (letters + digits, 14 chars).
function tempPassword() {
  const alphabet = 'ABCDEFGHJKMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz';
  const digits = '23456789';
  const bytes = crypto.getRandomValues(new Uint32Array(14));
  const chars = Array.from(bytes, (b, i) => (i % 4 === 3 ? digits[b % digits.length] : alphabet[b % alphabet.length]));
  return chars.join('');
}

function AddHrDialog({ onClose, onCreated }) {
  const [form, setForm] = useState({ full_name: '', email: '', password: tempPassword() });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [created, setCreated] = useState(null);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  async function submit(e) {
    e.preventDefault();
    const pw = passwordProblem(form.password);
    if (pw) { setError(pw); return; }
    setBusy(true); setError('');
    try {
      const { data } = await api.post('/api/users', { full_name: form.full_name.trim(), email: form.email.trim(), password: form.password });
      setCreated(data); onCreated();
    } catch (err) {
      setError(err.response?.data?.code === 'EMAIL_EXISTS' ? 'An HR account with this email already exists.' : apiError(err, 'Could not create the account'));
    } finally { setBusy(false); }
  }

  if (created) {
    return (
      <Modal title="HR account created" subtitle={`${created.full_name} · ${created.email}`} onClose={onClose} footer={<Button onClick={onClose}>Done</Button>}>
        <div className="space-y-4">
          <p className="text-sm text-ink-700">Share these sign-in details with your colleague privately. They will be asked to choose their own password the first time they sign in.</p>
          <div className="rounded-lg bg-grey-50 ring-1 ring-grey-200 p-4 space-y-2 text-sm">
            <div className="flex justify-between gap-3"><span className="text-grey-600">Sign-in page</span><span className="font-mono text-xs">{window.location.origin}/login?as=staff</span></div>
            <div className="flex justify-between gap-3"><span className="text-grey-600">Email</span><span className="font-medium">{created.email}</span></div>
            <div className="flex justify-between items-center gap-3"><span className="text-grey-600">Temporary password</span><span className="font-mono font-semibold">{form.password}</span></div>
          </div>
          <CopyButton text={`Sign in: ${window.location.origin}/login?as=staff\nEmail: ${created.email}\nTemporary password: ${form.password}`} label="Copy sign-in details" />
          <Alert tone="warning">The temporary password is not shown again.</Alert>
        </div>
      </Modal>
    );
  }

  return (
    <Modal title="Add an HR colleague" subtitle="They get full Corporate HR access to this company." onClose={onClose}
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button type="submit" form="hr-form" loading={busy}>Create account</Button></>}>
      <form id="hr-form" onSubmit={submit} className="space-y-4">
        {error && <Alert tone="danger">{error}</Alert>}
        <TextField label="Full name" required value={form.full_name} onChange={set('full_name')} />
        <TextField label="Work email" type="email" required value={form.email} onChange={set('email')} />
        <div className="flex items-end gap-2">
          <PasswordField label="Temporary password" required className="flex-1" value={form.password} onChange={set('password')} hint="They must change it at first sign-in" />
          <Button variant="secondary" icon="autorenew" className="mb-[22px]" onClick={() => setForm((f) => ({ ...f, password: tempPassword() }))}>New</Button>
        </div>
      </form>
    </Modal>
  );
}

export default function Users() {
  const me = getUser();
  const toast = useToast();
  const confirm = useConfirm();
  const [users, setUsers] = useState(null);
  const [error, setError] = useState('');
  const [adding, setAdding] = useState(false);

  const load = useCallback(() => {
    setError('');
    api.get('/api/users').then((r) => setUsers(r.data)).catch((err) => setError(apiError(err, 'Could not load HR accounts')));
  }, []);
  useEffect(() => { load(); }, [load]);

  async function toggle(u) {
    const disable = u.status === 'active';
    if (!(await confirm({ title: `${disable ? 'Disable' : 'Enable'} ${u.full_name}?`, tone: disable ? 'danger' : 'primary', confirmLabel: disable ? 'Disable account' : 'Enable account',
      body: disable ? 'They will be signed out immediately and lose access to this HR workspace.' : 'They will be able to sign in again.' }))) return;
    try { await api.patch(`/api/users/${u.id}`, { status: disable ? 'inactive' : 'active' }); toast.success(`${u.full_name} ${disable ? 'disabled' : 'enabled'}`); load(); }
    catch (err) { toast.error(apiError(err)); }
  }

  return (
    <Page width="max-w-5xl">
      <PageHeader title="HR team" subtitle="People with Corporate HR access to this company's loan programme. Every action they take is recorded in the audit log."
        actions={<Button icon="person_add" onClick={() => setAdding(true)}>Add HR colleague</Button>} />
      <Card padded={false} className="overflow-hidden">
        {error ? <ErrorState message={error} onRetry={load} /> : !users ? <SkeletonRows rows={3} cols={4} /> : users.length === 0 ? <EmptyState title="No HR accounts" /> : (
          <div className={table.wrap}>
            <table className={table.base}>
              <thead className={table.thead}><tr><th className={table.th}>Name</th><th className={table.th}>Status</th><th className={table.th}>Added</th><th className={table.th}><span className="sr-only">Actions</span></th></tr></thead>
              <tbody>
                {users.map((u) => (
                  <tr key={u.id} className={table.tr}>
                    <td className={table.td}>
                      <div className="flex items-center gap-3"><Avatar name={u.full_name} size="sm" tone="dark" />
                        <div className="min-w-0"><div className="font-medium flex items-center gap-2">{u.full_name}{u.id === me?.id && <Badge tone="brand">You</Badge>}</div><div className="text-xs text-grey-600">{u.email}</div></div></div>
                    </td>
                    <td className={table.td}><StatusBadge status={u.status} /></td>
                    <td className={`${table.td} text-grey-600`}>{date(u.created_at)}</td>
                    <td className={`${table.td} text-right`}>
                      {u.id !== me?.id && <Button size="sm" variant={u.status === 'active' ? 'danger-outline' : 'secondary'} onClick={() => toggle(u)}>{u.status === 'active' ? 'Disable' : 'Enable'}</Button>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      {adding && <AddHrDialog onClose={() => setAdding(false)} onCreated={load} />}
    </Page>
  );
}
