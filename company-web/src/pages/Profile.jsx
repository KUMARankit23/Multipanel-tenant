import { useState, useEffect } from 'react';
import api from '../api';

const inputCls = (err) => `w-full px-3 py-2 bg-surface-white border rounded-lg text-sm ${err ? 'border-danger-text' : 'border-grey-300'} disabled:bg-grey-100 disabled:text-grey-600`;

// An employee's own profile. Contact and identity details are editable; employment records are
// maintained by HR and shown read-only.
function PasswordSection() {
  const [f, setF] = useState({ current_password: '', new_password: '', confirm: '' });
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);
  async function submit(e) {
    e.preventDefault();
    setMsg(null);
    if (f.new_password !== f.confirm) { setMsg({ ok: false, text: 'The new passwords do not match.' }); return; }
    setBusy(true);
    try {
      await api.post('/api/auth/change-password', { current_password: f.current_password, new_password: f.new_password });
      setMsg({ ok: true, text: 'Password changed.' }); setF({ current_password: '', new_password: '', confirm: '' });
    } catch (err) { setMsg({ ok: false, text: err.response?.data?.error || 'Could not change the password' }); }
    finally { setBusy(false); }
  }
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));
  return (
    <form onSubmit={submit} className="bg-surface-white rounded-xl border border-grey-300 shadow-sm p-6 space-y-4">
      <h2 className="font-title-sm text-ink-900">Change password</h2>
      {msg && <div role={msg.ok ? 'status' : 'alert'} className={`text-xs p-3 rounded-lg ${msg.ok ? 'bg-success-fill text-success-text' : 'bg-danger-fill text-danger-text'}`}>{msg.text}</div>}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <label className="text-xs font-semibold text-ink-900">Current password<input type="password" autoComplete="current-password" required value={f.current_password} onChange={set('current_password')} className={`mt-1 font-normal ${inputCls()}`} /></label>
        <label className="text-xs font-semibold text-ink-900">New password<input type="password" autoComplete="new-password" required minLength={8} maxLength={72} value={f.new_password} onChange={set('new_password')} className={`mt-1 font-normal ${inputCls()}`} /></label>
        <label className="text-xs font-semibold text-ink-900">Confirm new password<input type="password" autoComplete="new-password" required value={f.confirm} onChange={set('confirm')} className={`mt-1 font-normal ${inputCls()}`} /></label>
      </div>
      <button disabled={busy} className="px-6 py-2 bg-blue-700 hover:bg-navy-900 text-surface-white rounded-lg text-xs font-semibold uppercase disabled:opacity-50">{busy ? 'Saving...' : 'Change password'}</button>
    </form>
  );
}

export default function Profile() {
  const [profile, setProfile] = useState(null);
  const [form, setForm] = useState({ phone: '', address: '', date_of_birth: '', pan_number: '' });
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);

  const fill = (p) => setForm({ phone: p.phone || '', address: p.address || '', date_of_birth: p.date_of_birth ? String(p.date_of_birth).slice(0, 10) : '', pan_number: p.pan_number || '' });

  useEffect(() => {
    api.get('/api/profile').then((r) => { setProfile(r.data); fill(r.data); })
      .catch((err) => setError(err.response?.data?.error || 'Could not load your profile'));
  }, []);

  async function save(e) {
    e.preventDefault();
    setError(''); setSaved(false); setSaving(true);
    try {
      const { data } = await api.patch('/api/profile', form);
      setProfile(data); fill(data); setSaved(true);
    } catch (err) {
      setError(err.response?.data?.error || 'Could not save your profile');
    } finally { setSaving(false); }
  }

  if (!profile) return <div className="p-8 text-sm text-grey-600">{error || 'Loading...'}</div>;
  const set = (k) => (e) => { setSaved(false); setForm((f) => ({ ...f, [k]: k === 'pan_number' ? e.target.value.toUpperCase() : e.target.value })); };

  return (
    <div className="max-w-3xl mx-auto w-full px-6 py-8 space-y-6">
      <div>
        <h1 className="font-headline-md text-ink-900">My profile</h1>
        <p className="text-xs text-grey-600 mt-1">{profile.company?.name}</p>
      </div>

      <div className="bg-surface-white rounded-xl border border-grey-300 shadow-sm p-6">
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-title-sm text-ink-900">Employment (managed by HR)</h2>
          <span className={`text-[11px] font-bold uppercase px-2.5 py-0.5 rounded ${profile.employment_verified ? 'bg-success-fill text-success-text' : 'bg-warning-fill text-warning-text'}`}>
            {profile.employment_verified ? 'Verified' : 'Verification pending'}
          </span>
        </div>
        <dl className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
          {[['Name', profile.full_name], ['Email', profile.email], ['Employee ID', profile.employee_id], ['Department', profile.department],
            ['Designation', profile.designation], ['Joined', profile.date_of_joining ? new Date(profile.date_of_joining).toLocaleDateString('en-IN') : null]].map(([k, v]) => (
            <div key={k}><dt className="text-grey-600">{k}</dt><dd className="font-semibold text-ink-900 mt-0.5 break-words">{v || 'Not on record'}</dd></div>
          ))}
        </dl>
        <p className="text-[11px] text-grey-600 mt-4">If any of this is wrong, ask your HR team to correct it.</p>
      </div>

      <form onSubmit={save} className="bg-surface-white rounded-xl border border-grey-300 shadow-sm p-6 space-y-4">
        <h2 className="font-title-sm text-ink-900">Contact and identity</h2>
        {error && <div role="alert" className="bg-danger-fill text-danger-text text-xs p-3 rounded-lg">{error}</div>}
        {saved && <div role="status" className="bg-success-fill text-success-text text-xs p-3 rounded-lg">Profile saved</div>}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <label className="text-xs font-semibold text-ink-900">Phone<input className={`mt-1 font-normal ${inputCls()}`} value={form.phone} onChange={set('phone')} /></label>
          <label className="text-xs font-semibold text-ink-900">Date of birth<input type="date" className={`mt-1 font-normal ${inputCls()}`} value={form.date_of_birth} onChange={set('date_of_birth')} /></label>
          <label className="text-xs font-semibold text-ink-900 sm:col-span-2">Address<textarea rows={2} className={`mt-1 font-normal ${inputCls()}`} value={form.address} onChange={set('address')} /></label>
          <label className="text-xs font-semibold text-ink-900">PAN<input className={`mt-1 font-normal ${inputCls()}`} maxLength={10} value={form.pan_number} onChange={set('pan_number')} /></label>
        </div>
        <button disabled={saving} className="px-6 py-2 bg-blue-700 hover:bg-navy-900 text-surface-white rounded-lg text-xs font-semibold uppercase disabled:opacity-50">{saving ? 'Saving...' : 'Save changes'}</button>
      </form>
      <PasswordSection />
    </div>
  );
}
