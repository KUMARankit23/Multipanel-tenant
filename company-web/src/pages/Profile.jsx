import { useEffect, useState } from 'react';
import api from '../api';
import { Alert, Avatar, Badge, Button, Card, CardHeader, ErrorState, Facts, Page, PageHeader, PageLoading, TextArea, TextField, useToast } from '../components/ui';
import { apiError, date, inr } from '../lib/format';
import { ChangePasswordCard } from './Account';

// An employee's own profile. Contact and identity details are editable; employment records are kept by HR.
export default function Profile() {
  const toast = useToast();
  const [profile, setProfile] = useState(null);
  const [form, setForm] = useState({ phone: '', address: '', date_of_birth: '', pan_number: '' });
  const [loadError, setLoadError] = useState('');
  const [errors, setErrors] = useState({});
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const fill = (p) => setForm({ phone: p.phone || '', address: p.address || '', date_of_birth: p.date_of_birth ? String(p.date_of_birth).slice(0, 10) : '', pan_number: p.pan_number || '' });
  const load = () => { setLoadError(''); api.get('/api/profile').then((r) => { setProfile(r.data); fill(r.data); }).catch((err) => setLoadError(apiError(err, 'Could not load your profile'))); };
  useEffect(load, []);

  async function save(e) {
    e.preventDefault();
    const v = {};
    if (form.phone && !/^\+?[0-9][0-9 ()-]{5,19}$/.test(form.phone.trim())) v.phone = 'Enter a valid phone number';
    if (form.pan_number && !/^[A-Z]{5}[0-9]{4}[A-Z]$/.test(form.pan_number.trim())) v.pan_number = 'PAN has 10 characters, like ABCDE1234F';
    if (form.address && form.address.trim().length < 5) v.address = 'Enter your full address';
    setErrors(v);
    if (Object.keys(v).length) return;
    setError(''); setSaving(true);
    try {
      const { data } = await api.patch('/api/profile', { ...form, phone: form.phone.trim(), address: form.address.trim(), pan_number: form.pan_number.trim() });
      setProfile(data); fill(data); toast.success('Profile saved.');
    } catch (err) { setError(apiError(err, 'Could not save your profile')); }
    finally { setSaving(false); }
  }

  if (loadError) return <Page><ErrorState message={loadError} onRetry={load} /></Page>;
  if (!profile) return <PageLoading label="Loading your profile" />;
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: k === 'pan_number' ? e.target.value.toUpperCase().replace(/\s/g, '') : e.target.value }));
  const dirty = ['phone', 'address', 'date_of_birth', 'pan_number'].some((k) => (form[k] || '') !== ((k === 'date_of_birth' ? String(profile[k] || '').slice(0, 10) : profile[k]) || ''));

  return (
    <Page width="max-w-4xl">
      <PageHeader title="My profile" subtitle="Your contact details are used in your loan applications." />

      <Card>
        <div className="flex flex-col sm:flex-row sm:items-center gap-4">
          <Avatar name={profile.full_name} size="lg" />
          <div className="min-w-0 flex-1"><div className="text-lg font-semibold">{profile.full_name}</div><div className="text-sm text-grey-600">{profile.email}</div></div>
          {profile.employment_verified ? <Badge tone="success" icon="verified">Employment verified</Badge> : <Badge tone="warning" icon="schedule">Verification pending</Badge>}
        </div>
      </Card>

      <Card>
        <CardHeader title="Employment" subtitle="Kept by your HR team. Ask them if anything is wrong." icon="badge" />
        <Facts cols={3} items={[['Employer', profile.company?.name], ['Employee ID', profile.employee_id], ['Department', profile.department], ['Designation', profile.designation],
          ['Date of joining', profile.date_of_joining ? date(profile.date_of_joining) : null], ['Monthly salary on record', profile.monthly_salary ? inr(profile.monthly_salary) : null]]} />
      </Card>

      <Card>
        <CardHeader title="Contact and identity" icon="contact_page" />
        <form onSubmit={save} className="space-y-4" noValidate>
          {error && <Alert tone="danger">{error}</Alert>}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <TextField label="Mobile number" type="tel" autoComplete="tel" value={form.phone} onChange={set('phone')} error={errors.phone} />
            <TextField label="Date of birth" type="date" max={new Date().toISOString().slice(0, 10)} value={form.date_of_birth} onChange={set('date_of_birth')} />
            <TextArea className="sm:col-span-2" label="Address" rows={2} value={form.address} onChange={set('address')} error={errors.address} />
            <TextField label="PAN" maxLength={10} value={form.pan_number} onChange={set('pan_number')} error={errors.pan_number} hint="Used only to process your loan applications" />
          </div>
          <div className="flex justify-end gap-2">
            {dirty && <Button variant="ghost" onClick={() => fill(profile)}>Discard</Button>}
            <Button type="submit" loading={saving} disabled={!dirty}>Save changes</Button>
          </div>
        </form>
      </Card>

      <ChangePasswordCard />
    </Page>
  );
}
