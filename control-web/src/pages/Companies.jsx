import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import api from '../api';
import { Alert, Badge, Button, Card, EmptyState, ErrorState, Facts, Icon, Modal, Page, PageHeader, SearchInput, SkeletonRows, Tabs, TextField, table, useToast } from '../components/ui';
import { OneTimeCredentials, ProvisioningSteps, StartCommand } from '../components/Provisioning';
import { apiError, date, timeAgo } from '../lib/format';
import { companyState } from '../lib/companies';

// Same rule as the server: letters, numbers, hyphens and dots, no spaces (acme.example.com or just acme).
const DOMAIN_RE = /^(?=.{3,253}$)[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?(\.[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?)*$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const COMPANY_PORTAL = import.meta.env.VITE_COMPANY_PORTAL_URL || 'http://localhost:3001';

function AddCompany({ onClose, onCreated }) {
  const navigate = useNavigate();
  const toast = useToast();
  const [step, setStep] = useState(1);
  const [form, setForm] = useState({ name: '', domain: '', admin_email: '' });
  const [touched, setTouched] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);

  const v = { name: form.name.trim(), domain: form.domain.trim().toLowerCase(), admin_email: form.admin_email.trim().toLowerCase() };
  const errors = {
    name: v.name.length < 2 || v.name.length > 120 ? 'Enter the company name (2–120 characters)' : '',
    domain: DOMAIN_RE.test(v.domain) ? '' : 'Letters, numbers, hyphens and dots only — e.g. acme.example.com',
    admin_email: EMAIL_RE.test(v.admin_email) ? '' : 'Enter a valid email address',
  };
  const valid = !Object.values(errors).some(Boolean);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  async function provision() {
    setError(''); setBusy(true);
    try {
      const { data } = await api.post('/api/companies', v);
      setResult(data.data); onCreated();
    } catch (err) {
      setError(err.response?.data?.code === 'DUPLICATE_ENTRY' ? 'A company with this domain already exists.' : apiError(err, 'Registration failed.'));
    } finally { setBusy(false); }
  }

  async function verify() {
    setError(''); setBusy(true);
    try {
      const { data } = await api.post(`/api/companies/${result.company.id}/provision`);
      setResult((prev) => ({ ...data.data, initial_admin: data.data.initial_admin || prev.initial_admin }));
      onCreated();
      if (data.data.company.provisioning_status === 'complete') toast.success(`${data.data.company.name} is live.`);
    } catch (err) { setError(apiError(err, 'Verification failed.')); }
    finally { setBusy(false); }
  }

  if (result) {
    const c = { ...result.company, next_action: result.provisioning?.next_action };
    const st = c.provisioning_status;
    return (
      <Modal title={st === 'complete' ? 'Company is live' : st === 'awaiting_api' ? 'Company provisioned — start its API' : 'Provisioning did not complete'}
        subtitle={`${c.name} · ${c.domain}`} onClose={onClose} size="lg" dismissable={!result.initial_admin || st === 'complete'}
        footer={<>
          {st !== 'complete' && <Button variant="secondary" icon={st === 'failed' ? 'restart_alt' : 'verified'} loading={busy} onClick={verify}>{st === 'failed' ? 'Retry provisioning' : 'Verify'}</Button>}
          <Button onClick={() => { onClose(); navigate(`/companies/${c.id}`); }}>Open company</Button>
        </>}>
        <div className="space-y-5">
          {error && <Alert tone="danger">{error}</Alert>}
          {st === 'failed' && <Alert tone="danger" title="Provisioning stopped">{c.provisioning_error || 'An unknown error occurred.'} Completed steps are kept; retrying continues from where it stopped.</Alert>}
          {st === 'complete' && <Alert tone="success">The company's database, first HR account and API are ready and verified.</Alert>}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
            <ProvisioningSteps company={c} />
            <Facts cols={1} items={[['Company key', <span className="font-mono">{c.company_key}</span>], ['API address', c.api_url ? <span className="font-mono text-xs">{c.api_url}</span> : '—']]} />
          </div>
          <StartCommand company={c} />
          <OneTimeCredentials admin={result.initial_admin} loginUrl={`${COMPANY_PORTAL}/login?as=staff`} />
        </div>
      </Modal>
    );
  }

  return (
    <Modal title="Add a partner company" subtitle={`Step ${step} of 2`} onClose={onClose} size="lg"
      footer={step === 1
        ? <><Button variant="secondary" onClick={onClose}>Cancel</Button><Button iconRight="arrow_forward" onClick={() => { setTouched(true); if (valid) setStep(2); }}>Review</Button></>
        : <><Button variant="secondary" icon="arrow_back" onClick={() => setStep(1)} disabled={busy}>Back</Button><Button icon="rocket_launch" loading={busy} onClick={provision}>Create and provision</Button></>}>
      {step === 1 ? (
        <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); setTouched(true); if (valid) setStep(2); }}>
          <TextField label="Company name" required value={form.name} onChange={set('name')} error={touched ? errors.name : ''} placeholder="e.g. Apex Industries Ltd" />
          <TextField label="Domain" required value={form.domain} onChange={set('domain')} error={(touched || form.domain) ? errors.domain : ''} placeholder="apex.example.com" hint="The web address the company's portal will use. Must be unique." />
          <TextField label="First HR administrator's email" type="email" required value={form.admin_email} onChange={set('admin_email')} error={touched ? errors.admin_email : ''} hint="They receive a one-time temporary password." />
          <button type="submit" className="hidden" />
        </form>
      ) : (
        <div className="space-y-5">
          {error && <Alert tone="danger">{error}</Alert>}
          <Facts cols={3} items={[['Company', v.name], ['Domain', <span className="font-mono">{v.domain}</span>], ['First HR admin', v.admin_email]]} />
          <div className="rounded-lg bg-grey-50 ring-1 ring-grey-200 p-4">
            <div className="text-sm font-semibold mb-3">What happens next</div>
            <ol className="space-y-2 text-sm text-ink-700">
              {['A dedicated PostgreSQL role and database are created — no other company can connect to it.', 'The schema and all migrations are applied.', 'The first HR account is created with a one-time password.', "The company API's configuration is written (secrets never leave the server).", 'The company becomes active only after its own API answers a health check.'].map((t, i) => (
                <li key={i} className="flex gap-3"><span className="w-5 h-5 rounded-full bg-blue-50 text-blue-700 text-[11px] font-semibold flex items-center justify-center shrink-0 mt-0.5">{i + 1}</span>{t}</li>
              ))}
            </ol>
          </div>
        </div>
      )}
    </Modal>
  );
}

const FILTERS = [['', 'All'], ['live', 'Live'], ['attention', 'Needs attention'], ['suspended', 'Suspended'], ['legacy', 'Not connected']];
const matches = (c, f) => {
  const st = companyState(c).label;
  if (f === 'live') return st === 'Live';
  if (f === 'suspended') return c.status === 'suspended';
  if (f === 'legacy') return !c.api_url && c.provisioning_status === 'legacy';
  if (f === 'attention') return ['API down', 'Provisioning failed', 'Awaiting API', 'Provisioning'].includes(st);
  return true;
};

export default function Companies() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const [rows, setRows] = useState(null);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [adding, setAdding] = useState(!!params.get('add'));
  const filter = params.get('filter') || '';

  const load = useCallback(() => {
    setError('');
    api.get('/api/companies').then((r) => setRows(r.data.data || [])).catch((err) => setError(apiError(err, 'Could not load companies')));
  }, []);
  useEffect(() => { load(); }, [load]);

  const shown = useMemo(() => (rows || []).filter((c) => matches(c, filter))
    .filter((c) => !search.trim() || `${c.name} ${c.domain} ${c.company_key || ''} ${c.admin_email || ''}`.toLowerCase().includes(search.trim().toLowerCase())), [rows, filter, search]);
  const tabs = FILTERS.map(([id, label]) => ({ id, label, count: rows ? rows.filter((c) => matches(c, id)).length : undefined, alert: id === 'attention' }));

  return (
    <Page>
      <PageHeader title="Partner companies" subtitle="Each company has its own database, API and HR team. Open a company to check its health, manage provisioning or suspend access."
        actions={<Button icon="add_business" onClick={() => setAdding(true)}>Add company</Button>} />
      <Card padded={false} className="overflow-hidden">
        <div className="p-4 border-b border-grey-200 space-y-3">
          <Tabs tabs={tabs} value={filter} onChange={(id) => setParams(id ? { filter: id } : {}, { replace: true })} />
          <SearchInput value={search} onChange={setSearch} placeholder="Search by name, domain, key or admin email" />
        </div>
        {error ? <ErrorState message={error} onRetry={load} /> : !rows ? <SkeletonRows rows={5} cols={5} /> : shown.length === 0 ? (
          <EmptyState icon={rows.length ? 'search_off' : 'domain_add'} title={rows.length ? 'No companies match' : 'No partner companies yet'}
            action={!rows.length && <Button icon="add_business" onClick={() => setAdding(true)}>Add the first company</Button>} />
        ) : (
          <div className={table.wrap}>
            <table className={table.base}>
              <thead className={table.thead}><tr><th className={table.th}>Company</th><th className={table.th}>State</th><th className={table.th}>API</th><th className={table.th}>First HR admin</th><th className={table.th}>Last health check</th><th className={table.th}>Added</th><th className={table.th}><span className="sr-only">Open</span></th></tr></thead>
              <tbody>
                {shown.map((c) => {
                  const st = companyState(c);
                  return (
                    <tr key={c.id} className={`${table.tr} cursor-pointer`} onClick={() => navigate(`/companies/${c.id}`)}>
                      <td className={table.td}><div className="font-medium">{c.name}</div><div className="text-xs text-grey-600 font-mono">{c.domain}</div></td>
                      <td className={table.td}><Badge tone={st.tone} icon={st.icon}>{st.label}</Badge></td>
                      <td className={`${table.td} font-mono text-xs text-grey-600`}>{c.api_url || '—'}</td>
                      <td className={`${table.td} text-grey-700`}>{c.admin_email || '—'}</td>
                      <td className={`${table.td} text-xs text-grey-600 whitespace-nowrap`}>{c.last_health_at ? timeAgo(c.last_health_at) : 'Never'}</td>
                      <td className={`${table.td} text-grey-600 whitespace-nowrap`}>{date(c.created_at)}</td>
                      <td className={`${table.td} text-right`}><Icon name="chevron_right" className="text-grey-400" /></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      {adding && <AddCompany onClose={() => { setAdding(false); if (params.get('add')) setParams({}, { replace: true }); }} onCreated={load} />}
    </Page>
  );
}
