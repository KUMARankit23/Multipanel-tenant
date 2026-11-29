import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import api from '../api';
import { Alert, Badge, Button, Card, CardHeader, EmptyState, ErrorState, Icon, Kpi, Page, PageHeader, PageLoading, table, useToast } from '../components/ui';
import { apiError, inrCompact, num, timeAgo } from '../lib/format';
import { companyState, short } from '../lib/companies';
import { getAdmin } from '../lib/session';

const STALE_MS = 24 * 3600 * 1000;

export default function Dashboard() {
  const toast = useToast();
  const navigate = useNavigate();
  const [g, setG] = useState(null);
  const [companies, setCompanies] = useState(null);
  const [error, setError] = useState('');
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(() => {
    setError('');
    return Promise.all([api.get('/api/dashboard/global'), api.get('/api/dashboard/companies')])
      .then(([a, b]) => { setG(a.data.data); setCompanies(b.data.data); })
      .catch((err) => setError(apiError(err, 'Could not load the platform overview')));
  }, []);
  useEffect(() => { load(); }, [load]);

  async function refresh() {
    setRefreshing(true);
    try {
      const { data } = await api.post('/api/dashboard/refresh');
      const failed = data.data.filter((r) => !r.metrics_ok);
      if (failed.length) toast.error(`${data.message}. ${failed.map((f) => `${f.name}: ${f.metrics_detail}`).join('; ')}`);
      else toast.success(`${data.message}.`);
      await load();
    } catch (err) { toast.error(apiError(err, 'Refresh failed')); }
    finally { setRefreshing(false); }
  }

  if (error) return <Page><ErrorState message={error} onRetry={load} /></Page>;
  if (!g || !companies) return <PageLoading label="Loading platform overview" />;

  const connected = companies.filter((c) => c.api_url);
  const attention = [
    ...companies.filter((c) => c.api_url && c.last_health_ok === false).map((c) => ({ c, icon: 'cloud_off', tone: 'danger', text: `API not responding — ${c.last_health_detail || 'health check failed'}` })),
    ...companies.filter((c) => c.provisioning_status === 'failed').map((c) => ({ c, icon: 'error', tone: 'danger', text: 'Provisioning failed — open to retry' })),
    ...companies.filter((c) => c.provisioning_status === 'awaiting_api').map((c) => ({ c, icon: 'hourglass_top', tone: 'warning', text: 'Waiting for its API to be started' })),
    ...companies.filter((c) => c.api_url && c.last_metrics_error && c.last_health_ok !== false).map((c) => ({ c, icon: 'sync_problem', tone: 'warning', text: `Figures not updated — ${short(c.last_metrics_error, 90)}` })),
    ...companies.filter((c) => !c.api_url && c.provisioning_status === 'legacy').map((c) => ({ c, icon: 'link_off', tone: 'neutral', text: 'Legacy record — no API connected, so no figures' })),
  ];
  const stale = g.newest_metrics_at && Date.now() - new Date(g.oldest_metrics_at).getTime() > STALE_MS;
  const admin = getAdmin();

  return (
    <Page>
      <PageHeader eyebrow={`Signed in as ${admin?.name || 'Super Admin'}`} title="Platform overview"
        subtitle="Aggregate figures pulled from each partner company's own API. No employee-level data is stored or shown here."
        actions={<>
          <span className="text-xs text-grey-600 mr-1">{g.newest_metrics_at ? `Figures updated ${timeAgo(g.newest_metrics_at)}` : 'No figures collected yet'}</span>
          <Button variant="secondary" icon="refresh" loading={refreshing} onClick={refresh}>Refresh live data</Button>
          <Button icon="add_business" to="/companies?add=1">Add company</Button>
        </>} />

      {g.companies_reporting === 0 && connected.length > 0 && (
        <Alert tone="info" title="No figures yet" action={<Button size="sm" onClick={refresh} loading={refreshing}>Refresh now</Button>}>
          Select “Refresh live data” to pull the current figures from every connected company.
        </Alert>
      )}
      {stale && <Alert tone="warning">Some figures are more than a day old. Refresh to see the current position.</Alert>}

      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Kpi label="Partner companies" icon="domain" value={num(g.total_companies)} hint={`${num(g.active_companies)} active · ${num(g.suspended_companies)} suspended${g.provisioning_companies ? ` · ${num(g.provisioning_companies)} provisioning` : ''}`} to="/companies" />
        <Kpi label="API health" icon="monitor_heart" tone={g.unhealthy_companies ? 'danger' : 'success'} value={`${num(g.healthy_companies)} / ${num(g.connected_companies)}`}
          hint={g.unhealthy_companies ? `${g.unhealthy_companies} not responding` : 'Connected APIs responding'} emphasis={g.unhealthy_companies > 0} />
        <Kpi label="Applications" icon="assignment" value={num(g.total_applications)} hint={`${num(g.pending_applications)} awaiting a decision · ${num(g.applications_last_30_days)} in the last 30 days`} />
        <Kpi label="Employees" icon="groups" tone="neutral" value={num(g.total_customers)} hint="Active employee accounts" />
        <Kpi label="Active loans" icon="payments" tone="success" value={num(g.active_loans)} hint={`${num(g.completed_loans)} fully repaid`} />
        <Kpi label="Disbursed" icon="north_east" tone="success" value={inrCompact(g.disbursed_amount)} hint="Confirmed by company HR" />
        <Kpi label="Outstanding" icon="account_balance" value={inrCompact(g.outstanding_principal)} hint="Principal still to be repaid" />
        <Kpi label="Overdue installments" icon="warning" tone="danger" value={num(g.overdue_installments)} emphasis={g.overdue_installments > 0} hint="Across all companies" />
      </section>

      <div className="grid grid-cols-1 2xl:grid-cols-3 gap-6 items-start">
        <Card padded={false} className="2xl:col-span-2 overflow-hidden">
          <div className="p-5 pb-3"><CardHeader className="mb-0" title="Companies" subtitle="Latest figures per company" action={<Button variant="ghost" size="sm" iconRight="arrow_forward" to="/companies">Manage</Button>} /></div>
          {companies.length === 0 ? <EmptyState icon="domain_add" title="No companies yet" action={<Button icon="add_business" to="/companies?add=1">Add the first company</Button>} /> : (
            <div className={table.wrap}>
              <table className={table.base}>
                <thead className={table.thead}><tr><th className={table.th}>Company</th><th className={table.th}>State</th><th className={`${table.th} text-right`}>Applications</th><th className={`${table.th} text-right`}>Pending</th><th className={`${table.th} text-right`}>Active loans</th><th className={`${table.th} text-right`}>Outstanding</th><th className={table.th}>Figures</th></tr></thead>
                <tbody>
                  {companies.map((c) => {
                    const st = companyState(c);
                    return (
                      <tr key={c.id} className={`${table.tr} cursor-pointer`} onClick={() => navigate(`/companies/${c.id}`)}>
                        <td className={table.td}><div className="font-medium whitespace-nowrap">{c.name}</div><div className="text-xs text-grey-600 font-mono">{c.domain}</div></td>
                        <td className={table.td}><Badge tone={st.tone} icon={st.icon}>{st.label}</Badge></td>
                        <td className={`${table.td} text-right tabular-nums`}>{c.api_url && c.metrics_collected_at ? num(c.total_applications) : '—'}</td>
                        <td className={`${table.td} text-right tabular-nums`}>{c.api_url && c.metrics_collected_at ? num(c.pending_applications) : '—'}</td>
                        <td className={`${table.td} text-right tabular-nums`}>{c.api_url && c.metrics_collected_at ? num(c.active_loans) : '—'}</td>
                        <td className={`${table.td} text-right tabular-nums`}>{c.api_url && c.metrics_collected_at ? inrCompact(c.outstanding_principal) : '—'}</td>
                        <td className={`${table.td} text-xs text-grey-600 whitespace-nowrap`}>{c.api_url && c.metrics_collected_at ? timeAgo(c.metrics_collected_at) : c.api_url ? 'Not yet pulled' : 'No API'}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        <Card>
          <CardHeader title="Needs attention" icon="notification_important" subtitle={attention.length ? `${attention.length} item${attention.length === 1 ? '' : 's'}` : undefined} />
          {attention.length === 0 ? (
            <div className="flex items-center gap-2 text-sm text-success-text"><Icon name="verified" filled className="text-[20px]" />All connected companies are healthy.</div>
          ) : (
            <ul className="space-y-2">
              {attention.map((a, i) => (
                <li key={i}>
                  <Link to={`/companies/${a.c.id}`} className={`flex gap-3 rounded-lg p-3 no-underline text-inherit ring-1 ring-inset hover:shadow-sm ${a.tone === 'danger' ? 'bg-danger-fill/50 ring-danger-text/20' : a.tone === 'warning' ? 'bg-warning-fill/60 ring-warning-text/20' : 'bg-grey-50 ring-grey-200'}`}>
                    <Icon name={a.icon} className={`text-[20px] ${a.tone === 'danger' ? 'text-danger-text' : a.tone === 'warning' ? 'text-warning-text' : 'text-grey-600'}`} />
                    <span className="min-w-0"><span className="block text-sm font-medium">{a.c.name}</span><span className="block text-xs text-grey-700">{a.text}</span></span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </Page>
  );
}
