import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import api from '../api';
import { Alert, Badge, Button, Card, CardHeader, ErrorState, Facts, Icon, Kpi, Modal, Page, PageLoading, TextField, useConfirm, useToast } from '../components/ui';
import { OneTimeCredentials, ProvisioningSteps, StartCommand } from '../components/Provisioning';
import { apiError, date, dateTime, inrCompact, num, timeAgo } from '../lib/format';
import { companyState } from '../lib/companies';

const COMPANY_PORTAL = import.meta.env.VITE_COMPANY_PORTAL_URL || 'http://localhost:3001';
const humanize = (a) => { const s = String(a || '').toLowerCase().replace(/_/g, ' '); return s.charAt(0).toUpperCase() + s.slice(1); };

function EditCompany({ company, onClose, onSaved }) {
  const [form, setForm] = useState({ name: company.name, domain: company.domain, admin_email: company.admin_email || '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function save(e) {
    e.preventDefault(); setBusy(true); setError('');
    const body = { name: form.name.trim(), domain: form.domain.trim().toLowerCase(), ...(form.admin_email.trim() ? { admin_email: form.admin_email.trim().toLowerCase() } : {}) };
    try { await api.patch(`/api/companies/${company.id}`, body); onSaved(); onClose(); }
    catch (err) { setError(err.response?.data?.code === 'DUPLICATE_ENTRY' ? 'Another company already uses this domain.' : apiError(err, 'Could not save')); }
    finally { setBusy(false); }
  }
  return (
    <Modal title={`Edit ${company.name}`} onClose={onClose}
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button type="submit" form="edit-co" loading={busy}>Save changes</Button></>}>
      <form id="edit-co" onSubmit={save} className="space-y-4">
        {error && <Alert tone="danger">{error}</Alert>}
        <TextField label="Company name" required minLength={2} maxLength={120} value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} />
        <TextField label="Domain" required value={form.domain} onChange={(e) => setForm((f) => ({ ...f, domain: e.target.value }))} hint="Changing this record does not move the company's website; update DNS and its portal build separately." />
        <TextField label="First HR administrator's email" type="email" value={form.admin_email} onChange={(e) => setForm((f) => ({ ...f, admin_email: e.target.value }))} />
      </form>
    </Modal>
  );
}

export default function CompanyDetail() {
  const { id } = useParams();
  const toast = useToast();
  const confirm = useConfirm();
  const [c, setC] = useState(null);
  const [m, setM] = useState(null);
  const [audit, setAudit] = useState([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');
  const [editing, setEditing] = useState(false);
  const [creds, setCreds] = useState(null);

  const load = useCallback(async () => {
    try {
      const [a, b, l] = await Promise.all([api.get(`/api/companies/${id}`), api.get('/api/dashboard/companies'), api.get(`/api/audit?company=${id}&limit=12`)]);
      setC(a.data.data); setM(b.data.data.find((x) => x.id === id) || null); setAudit(l.data.data || []); setError('');
    } catch (err) { setError(err.response?.status === 404 ? 'This company does not exist.' : apiError(err, 'Could not load the company')); }
  }, [id]);
  useEffect(() => { load(); }, [load]);

  async function run(key, fn, ok) {
    setBusy(key);
    try { const r = await fn(); const msg = typeof ok === 'function' ? ok(r.data) : ok; if (msg) toast.success(msg); await load(); return r; }
    catch (err) { toast.error(apiError(err)); return null; }
    finally { setBusy(''); }
  }

  if (error) return <Page><ErrorState message={error} onRetry={load} /><div className="text-center"><Button variant="ghost" icon="arrow_back" to="/companies">All companies</Button></div></Page>;
  if (!c) return <PageLoading label="Loading company" />;

  const st = companyState(c);
  const ps = c.provisioning_status;
  const canReset = c.admin_email && ['awaiting_api', 'complete'].includes(ps);

  const checkHealth = () => run('health', () => api.get(`/api/companies/${id}/health`), (d) => (d.data.ok ? 'API is healthy.' : d.data.ok === false ? `API problem: ${d.data.detail}` : d.data.detail));
  const refresh = () => run('refresh', () => api.post(`/api/companies/${id}/refresh`), (d) => (d.data.metrics_ok ? 'Figures updated.' : `Could not update figures: ${d.data.metrics_detail}`));
  const provision = () => run('provision', () => api.post(`/api/companies/${id}/provision`), (d) => {
    if (d.data.initial_admin) setCreds(d.data.initial_admin);
    return d.data.company.provisioning_status === 'complete' ? `${c.name} is live.` : d.data.provisioning?.next_action || 'Provisioning updated.';
  });
  const suspend = async () => {
    if (await confirm({ title: `Suspend ${c.name}?`, tone: 'danger', confirmLabel: 'Suspend company',
      body: <>Every request to this company's API will be refused — HR and employees cannot sign in or act — until you resume it. <b>No data is deleted.</b></> }))
      run('status', () => api.post(`/api/companies/${id}/suspend`), (d) => d.message);
  };
  const resume = async () => { if (await confirm({ title: `Resume ${c.name}?`, confirmLabel: 'Resume company', body: 'HR and employees will be able to sign in again immediately.' })) run('status', () => api.post(`/api/companies/${id}/resume`), (d) => d.message); };
  const resetAdmin = async () => {
    if (!(await confirm({ title: 'Issue a new temporary password?', confirmLabel: 'Issue password', body: <>The first HR administrator (<b>{c.admin_email}</b>) gets a new one-time password and must change it at sign-in. Their current password stops working.</> }))) return;
    const r = await run('reset', () => api.post(`/api/companies/${id}/admin/reset`), null);
    if (r) setCreds(r.data.data.initial_admin);
  };

  return (
    <Page>
      <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
        <div className="flex items-start gap-3 min-w-0">
          <Button variant="secondary" size="sm" icon="arrow_back" className="mt-1 !px-2" aria-label="All companies" to="/companies" />
          <div className="min-w-0">
            <div className="text-xs text-grey-600 font-mono">{c.domain}{c.company_key ? ` · ${c.company_key}` : ''}</div>
            <h1 className="text-2xl font-semibold tracking-tight mt-1">{c.name}</h1>
            <div className="flex flex-wrap items-center gap-2 mt-2"><Badge tone={st.tone} icon={st.icon}>{st.label}</Badge>{c.last_health_at && <span className="text-xs text-grey-600">Health checked {timeAgo(c.last_health_at)}</span>}</div>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {c.api_url && <Button variant="secondary" icon="monitor_heart" loading={busy === 'health'} onClick={checkHealth}>Check health</Button>}
          {c.api_url && <Button variant="secondary" icon="refresh" loading={busy === 'refresh'} onClick={refresh}>Refresh figures</Button>}
          <Button variant="secondary" icon="edit" onClick={() => setEditing(true)}>Edit</Button>
          {c.status === 'active' && <Button variant="danger-outline" icon="block" loading={busy === 'status'} onClick={suspend}>Suspend</Button>}
          {c.status === 'suspended' && <Button icon="play_arrow" loading={busy === 'status'} onClick={resume}>Resume</Button>}
        </div>
      </div>

      {c.status === 'suspended' && <Alert tone="danger" title="Company suspended">Its API refuses every request{c.suspension_enforced === false ? ' (record only — this legacy company has no managed database, so the suspension is not enforced in an API)' : ''}. Resume it to restore access.</Alert>}
      {creds && <OneTimeCredentials admin={creds} loginUrl={`${COMPANY_PORTAL}/login?as=staff`} />}

      {ps !== 'complete' && ps !== 'legacy' && (
        <Card tone={ps === 'failed' ? 'danger' : 'warning'}>
          <CardHeader title="Provisioning" subtitle={`Attempt ${c.provisioning?.attempts || c.provisioning_attempts || 0}`} icon="build"
            action={<Button icon={ps === 'failed' ? 'restart_alt' : 'verified'} loading={busy === 'provision'} onClick={provision}>{ps === 'failed' ? 'Retry provisioning' : 'Verify'}</Button>} />
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <ProvisioningSteps company={c} />
            <div className="space-y-3">
              {ps === 'failed' && <Alert tone="danger">{c.provisioning_error || 'Provisioning failed.'}</Alert>}
              <StartCommand company={c} />
            </div>
          </div>
        </Card>
      )}
      {ps === 'legacy' && !c.api_url && (
        <Alert tone="info" title="Not connected">This is a record from before provisioning existed. It has no API registered, so the platform cannot check its health or show its figures. Register a running environment with <code className="bg-white/70 px-1 rounded">npm run register-company -- &lt;env file&gt;</code> in control-api.</Alert>
      )}

      {c.api_url && m?.metrics_collected_at ? (
        <section>
          <div className="flex items-center justify-between mb-3"><h2 className="text-base font-semibold">Figures</h2><span className="text-xs text-grey-600">As of {dateTime(m.metrics_collected_at)}</span></div>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <Kpi label="Applications" icon="assignment" value={num(m.total_applications)} hint={`${num(m.pending_applications)} awaiting decision · ${num(m.applications_last_30_days)} last 30 days`} />
            <Kpi label="Approved / rejected" icon="gavel" tone="neutral" value={`${num(m.approved_applications)} / ${num(m.rejected_applications)}`} />
            <Kpi label="Active loans" icon="payments" tone="success" value={num(m.active_loans)} hint={`${inrCompact(m.outstanding_principal)} outstanding`} />
            <Kpi label="Employees" icon="groups" tone="neutral" value={num(m.total_customers)} hint={`${num(m.overdue_installments)} overdue installments`} emphasis={false} />
          </div>
        </section>
      ) : c.api_url && <Alert tone="info" action={<Button size="sm" onClick={refresh} loading={busy === 'refresh'}>Pull figures</Button>}>No figures collected for this company yet.</Alert>}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        <Card className="lg:col-span-1">
          <CardHeader title="Environment" icon="dns" />
          <Facts cols={1} items={[
            ['API address', c.api_url ? <span className="font-mono text-xs">{c.api_url}</span> : 'None registered'],
            ['Last health result', c.last_health_detail ? `${c.last_health_detail}${c.last_health_at ? ` (${timeAgo(c.last_health_at)})` : ''}` : 'Never checked'],
            ['Database', <span className="font-mono text-xs">{c.db_name}</span>],
            ['Provisioned', c.provisioned_at ? date(c.provisioned_at) : '—'],
            ['Added', date(c.created_at)],
          ]} />
        </Card>
        <Card>
          <CardHeader title="First HR administrator" icon="admin_panel_settings" />
          {c.admin_email ? <p className="text-sm font-medium break-all">{c.admin_email}</p> : <p className="text-sm text-grey-600">Not recorded for this company.</p>}
          <p className="text-xs text-grey-600 mt-2">The Super Admin never sees employee records. HR manages people from the company portal.</p>
          {canReset && <Button variant="secondary" size="sm" icon="lock_reset" className="mt-4" loading={busy === 'reset'} onClick={resetAdmin}>Issue new temporary password</Button>}
        </Card>
        <Card padded={false} className="overflow-hidden">
          <div className="p-5 pb-3"><CardHeader className="mb-0" title="Recent activity" icon="history" action={<Button variant="ghost" size="sm" to={`/audit?company=${id}`}>All</Button>} /></div>
          {audit.length === 0 ? <p className="px-5 pb-5 text-sm text-grey-600">No platform actions recorded for this company.</p> : (
            <ul className="divide-y divide-grey-200 border-t border-grey-200">
              {audit.map((a) => (
                <li key={a.id} className="px-5 py-3">
                  <div className="text-sm font-medium">{humanize(a.action)}</div>
                  <div className="text-xs text-grey-600">{a.admin_name || 'System'} · {timeAgo(a.created_at)}</div>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      {editing && <EditCompany company={c} onClose={() => setEditing(false)} onSaved={() => { toast.success('Company updated.'); load(); }} />}
      <p className="text-xs text-grey-600"><Link to="/companies" className="hover:text-blue-700">← All companies</Link></p>
    </Page>
  );
}
