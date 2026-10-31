import { useState, useEffect } from 'react';
import api from '../api';

const FIELDS = [
  ['min_amount', 'Minimum loan amount (₹)', '1', 'Applications below this are not accepted'],
  ['max_amount', 'Maximum loan amount (₹)', '1', 'Applications above this are not accepted'],
  ['max_tenure_months', 'Maximum tenure (months)', '1', 'Longest repayment period an employee may request'],
  ['salary_multiple', 'Maximum multiple of monthly salary', '0.01', 'e.g. 3 means an employee can borrow up to 3 × their monthly salary on record'],
  ['max_emi_income_percent', 'Advisory EMI-to-income limit (%)', '0.01', 'Shown to you when reviewing; EMI plus existing obligations as a share of declared income. Not enforced automatically'],
];

// The company's own lending rules. Leave a field empty for "no limit". Nothing here is a default or a
// suggestion from the platform: employees see exactly what you set.
export default function LoanPolicy() {
  const [form, setForm] = useState(null);
  const [updatedAt, setUpdatedAt] = useState(null);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);

  const fill = (p) => { setForm(Object.fromEntries(FIELDS.map(([k]) => [k, p[k] ?? '']))); setUpdatedAt(p.updated_at); };
  useEffect(() => { api.get('/api/policy').then((r) => fill(r.data)).catch((e) => setError(e.response?.data?.error || 'Could not load the policy')); }, []);

  async function save(e) {
    e.preventDefault();
    setError(''); setSaved(false); setSaving(true);
    try {
      const { data } = await api.put('/api/policy', Object.fromEntries(Object.entries(form).map(([k, v]) => [k, v === '' ? null : Number(v)])));
      fill(data); setSaved(true);
    } catch (err) {
      setError(err.response?.data?.error || 'Could not save the policy');
    } finally { setSaving(false); }
  }

  if (!form) return <div className="p-8 text-sm text-grey-600">{error || 'Loading...'}</div>;
  const set = (k) => (e) => { setSaved(false); setForm((f) => ({ ...f, [k]: e.target.value })); };

  return (
    <div className="max-w-3xl mx-auto w-full px-6 py-8">
      <h1 className="font-headline-md text-ink-900">Loan policy</h1>
      <p className="text-xs text-grey-600 mt-1">Rules applied to every application from your employees. Limits are checked when an employee submits, and shown to them in the application form.</p>

      <form onSubmit={save} className="bg-surface-white rounded-xl border border-grey-300 shadow-sm p-6 mt-6 space-y-4">
        {error && <div role="alert" className="bg-danger-fill text-danger-text text-xs p-3 rounded-lg">{error}</div>}
        {saved && <div role="status" className="bg-success-fill text-success-text text-xs p-3 rounded-lg">Policy saved</div>}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {FIELDS.map(([key, label, step, hint]) => (
            <label key={key} className="block text-xs font-semibold text-ink-900">
              {label}
              <input type="number" min="0" step={step} value={form[key]} onChange={set(key)} placeholder="No limit"
                className="mt-1 w-full px-3 py-2 bg-surface-white border border-grey-300 rounded-lg text-sm font-normal" />
              <span className="block text-[11px] text-grey-600 mt-1 font-normal">{hint}</span>
            </label>
          ))}
        </div>
        <div className="flex items-center justify-between pt-2 border-t border-grey-300/70">
          <span className="text-[11px] text-grey-600">{updatedAt ? `Last updated ${new Date(updatedAt).toLocaleString('en-IN')}` : ''}</span>
          <button disabled={saving} className="px-6 py-2 bg-blue-700 hover:bg-navy-900 text-surface-white rounded-lg text-xs font-semibold uppercase disabled:opacity-50">{saving ? 'Saving...' : 'Save policy'}</button>
        </div>
      </form>
    </div>
  );
}
