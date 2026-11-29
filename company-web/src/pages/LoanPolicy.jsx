import { useEffect, useState } from 'react';
import api from '../api';
import { Alert, Badge, Button, Card, CardHeader, ErrorState, Page, PageHeader, PageLoading, TextField, useConfirm, useToast } from '../components/ui';
import { apiError, dateTime, inr } from '../lib/format';

const FIELDS = ['min_amount', 'max_amount', 'max_tenure_months', 'salary_multiple', 'max_emi_income_percent'];

// The company's own lending rules. An empty field means "no limit". Nothing here is a platform default:
// employees see exactly what HR sets.
export default function LoanPolicy() {
  const toast = useToast();
  const confirm = useConfirm();
  const [form, setForm] = useState(null);
  const [saved, setSaved] = useState(null);
  const [loadError, setLoadError] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [salary, setSalary] = useState('50000');

  const fill = (p) => { const f = Object.fromEntries(FIELDS.map((k) => [k, p[k] == null ? '' : String(Number(p[k]))])); setForm(f); setSaved({ ...f, updated_at: p.updated_at }); };
  const load = () => { setLoadError(''); api.get('/api/policy').then((r) => fill(r.data)).catch((e) => setLoadError(apiError(e, 'Could not load the policy'))); };
  useEffect(load, []);

  if (loadError) return <Page><ErrorState message={loadError} onRetry={load} /></Page>;
  if (!form) return <PageLoading label="Loading policy" />;

  const n = (k) => (form[k] === '' ? null : Number(form[k]));
  const errors = {
    max_amount: n('min_amount') != null && n('max_amount') != null && n('max_amount') < n('min_amount') ? 'Must be at least the minimum amount' : '',
    max_tenure_months: n('max_tenure_months') != null && (!Number.isInteger(n('max_tenure_months')) || n('max_tenure_months') < 1 || n('max_tenure_months') > 600) ? 'Whole number of months, 1–600' : '',
    max_emi_income_percent: n('max_emi_income_percent') != null && (n('max_emi_income_percent') <= 0 || n('max_emi_income_percent') > 100) ? 'Between 1 and 100' : '',
    salary_multiple: n('salary_multiple') != null && n('salary_multiple') <= 0 ? 'Must be more than 0' : '',
  };
  const dirty = FIELDS.some((k) => form[k] !== saved[k]);
  const configured = FIELDS.some((k) => saved[k] !== '');
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  // Worked example for the salary entered.
  const bySalary = n('salary_multiple') != null && Number(salary) > 0 ? n('salary_multiple') * Number(salary) : null;
  const limit = [bySalary, n('max_amount')].filter((x) => x != null);
  const exampleMax = limit.length ? Math.min(...limit) : null;

  async function save(e) {
    e.preventDefault();
    if (Object.values(errors).some(Boolean)) return;
    if (!(await confirm({ title: 'Save loan policy?', confirmLabel: 'Save policy', body: 'The new limits apply to every application submitted from now on and are shown to employees in the application form. Applications already submitted are not changed.' }))) return;
    setError(''); setSaving(true);
    try {
      const { data } = await api.put('/api/policy', Object.fromEntries(FIELDS.map((k) => [k, n(k)])));
      fill(data); toast.success('Loan policy saved.');
    } catch (err) { setError(apiError(err, 'Could not save the policy')); }
    finally { setSaving(false); }
  }

  return (
    <Page width="max-w-5xl">
      <PageHeader title="Loan policy" subtitle="Your company's lending rules. They are checked when an employee submits, shown to employees while they apply, and shown to you during review."
        actions={configured ? <Badge tone="success" icon="verified">Policy in force</Badge> : <Badge tone="warning">No limits set</Badge>}>
        {saved.updated_at && <p className="text-xs text-grey-600 mt-2">Last updated {dateTime(saved.updated_at)}</p>}
      </PageHeader>

      <form onSubmit={save} className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        <div className="lg:col-span-2 space-y-6">
          {error && <Alert tone="danger">{error}</Alert>}
          <Card>
            <CardHeader title="Loan amount" subtitle="Leave a field empty for no limit." icon="currency_rupee" />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <TextField label="Minimum amount" prefix="₹" type="number" min="1" step="1" placeholder="No minimum" value={form.min_amount} onChange={set('min_amount')} hint="Smaller requests cannot be submitted" />
              <TextField label="Maximum amount" prefix="₹" type="number" min="1" step="1" placeholder="No maximum" value={form.max_amount} onChange={set('max_amount')} error={errors.max_amount} hint="Absolute cap for any employee" />
              <TextField className="sm:col-span-2" label="Maximum multiple of monthly salary" type="number" min="0.01" step="0.01" placeholder="No salary limit" value={form.salary_multiple} onChange={set('salary_multiple')} error={errors.salary_multiple}
                hint="e.g. 3 lets an employee borrow up to 3× the monthly salary on their HR record. The lower of this and the maximum amount applies." />
            </div>
          </Card>
          <Card>
            <CardHeader title="Repayment" icon="calendar_month" />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <TextField label="Maximum tenure (months)" type="number" min="1" max="600" step="1" placeholder="No limit" value={form.max_tenure_months} onChange={set('max_tenure_months')} error={errors.max_tenure_months} />
              <TextField label="Affordability guideline (%)" type="number" min="1" max="100" step="0.01" placeholder="Not set" value={form.max_emi_income_percent} onChange={set('max_emi_income_percent')} error={errors.max_emi_income_percent}
                hint="Highest share of declared income that EMI + existing obligations should take. Advisory: shown to HR during review, not enforced." />
            </div>
          </Card>
          <div className="flex items-center justify-end gap-2">
            {dirty && <Button variant="ghost" onClick={() => setForm({ ...saved })}>Discard changes</Button>}
            <Button type="submit" icon="save" loading={saving} disabled={!dirty}>Save policy</Button>
          </div>
        </div>

        <Card className="lg:sticky lg:top-20">
          <CardHeader title="What an employee sees" icon="visibility" />
          <TextField label="Example monthly salary" prefix="₹" type="number" min="0" value={salary} onChange={(e) => setSalary(e.target.value)} />
          <div className="mt-4 rounded-lg bg-blue-50 ring-1 ring-blue-200 p-4 text-sm space-y-1.5">
            <div className="text-grey-600">They could request up to</div>
            <div className="text-2xl font-semibold tabular-nums">{exampleMax != null ? inr(exampleMax) : 'No limit'}</div>
            {n('min_amount') != null && <div className="text-ink-700">Minimum {inr(n('min_amount'))}</div>}
            <div className="text-ink-700">{n('max_tenure_months') != null ? `Repaid over up to ${n('max_tenure_months')} months` : 'Any repayment period'}</div>
          </div>
          {dirty && <p className="text-xs text-warning-text mt-3">Preview of unsaved changes.</p>}
        </Card>
      </form>
    </Page>
  );
}
