import { Fragment, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import api from '../api';
import { Avatar, Badge, Button, Card, EmptyState, ErrorState, Icon, Page, PageHeader, Pagination, SearchInput, SkeletonRows, TextField, inputCls, table } from '../components/ui';
import { apiError, dateTime, titleCase } from '../lib/format';

const PAGE_SIZE = 50;
const humanize = (a) => { const s = String(a || '').toLowerCase().replace(/_/g, ' '); return s.charAt(0).toUpperCase() + s.slice(1); };
const toneOf = (a) => (/FAILED|SUSPENDED/.test(a) ? 'danger' : /RESET|REGISTERED|CREATED|ACTIVATED|RESUMED/.test(a) ? 'brand' : 'neutral');

export default function AuditLog() {
  const [params, setParams] = useSearchParams();
  const f = { company: params.get('company') || '', action: params.get('action') || '', from: params.get('from') || '', to: params.get('to') || '' };
  const page = Math.max(1, parseInt(params.get('page'), 10) || 1);
  const [actionText, setActionText] = useState(f.action);
  const [companies, setCompanies] = useState([]);
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [open, setOpen] = useState(null);
  const [reload, setReload] = useState(0);

  const update = (patch) => {
    const next = new URLSearchParams(params);
    Object.entries(patch).forEach(([k, v]) => (v ? next.set(k, v) : next.delete(k)));
    if (!('page' in patch)) next.delete('page');
    setParams(next, { replace: true });
  };
  useEffect(() => { const t = setTimeout(() => { if (actionText.trim() !== f.action) update({ action: actionText.trim() }); }, 300); return () => clearTimeout(t); }, [actionText]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { api.get('/api/companies').then((r) => setCompanies(r.data.data || [])).catch(() => {}); }, []);
  useEffect(() => {
    setData(null); setError('');
    const q = new URLSearchParams({ page, limit: PAGE_SIZE });
    Object.entries(f).forEach(([k, v]) => v && q.set(k, v));
    api.get(`/api/audit?${q}`).then((r) => setData(r.data)).catch((err) => setError(apiError(err, 'Could not load the audit log')));
  }, [params, reload]); // eslint-disable-line react-hooks/exhaustive-deps

  const filtered = Object.values(f).some(Boolean);
  return (
    <Page>
      <PageHeader title="Platform audit log" subtitle="Every Super Admin sign-in and every action on a partner company, newest first. Company-internal activity is in each company's own audit log." />
      <Card padded={false} className="overflow-hidden">
        <div className="p-4 border-b border-grey-200 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-[1fr_14rem_10rem_10rem_auto] gap-3 items-end">
          <SearchInput value={actionText} onChange={setActionText} placeholder="Filter by action, e.g. SUSPEND or LOGIN" />
          <select aria-label="Company" className={inputCls()} value={f.company} onChange={(e) => update({ company: e.target.value })}>
            <option value="">All companies</option>{companies.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          <TextField type="date" aria-label="From" value={f.from} onChange={(e) => update({ from: e.target.value })} />
          <TextField type="date" aria-label="To" value={f.to} onChange={(e) => update({ to: e.target.value })} />
          {filtered ? <Button variant="ghost" onClick={() => { setActionText(''); setParams({}, { replace: true }); }}>Clear</Button> : <span />}
        </div>
        {error ? <ErrorState message={error} onRetry={() => setReload((x) => x + 1)} />
          : !data ? <SkeletonRows rows={10} cols={5} />
            : data.data.length === 0 ? <EmptyState icon="history" title={filtered ? 'No entries match these filters' : 'No audit entries yet'} />
              : (
                <>
                  <div className={table.wrap}>
                    <table className={table.base}>
                      <thead className={table.thead}><tr><th className={table.th}>When</th><th className={table.th}>Who</th><th className={table.th}>Action</th><th className={table.th}>Company</th><th className={table.th}>IP address</th><th className={table.th}><span className="sr-only">Details</span></th></tr></thead>
                      <tbody>
                        {data.data.map((l) => {
                          const detail = l.detail && typeof l.detail === 'object' ? l.detail : null;
                          return (
                            <Fragment key={l.id}>
                              <tr className={`${table.tr} ${/FAILED/.test(l.action) ? 'bg-danger-fill/30' : ''}`}>
                                <td className={`${table.td} whitespace-nowrap tabular-nums text-grey-700`}>{dateTime(l.created_at)}</td>
                                <td className={table.td}>{l.admin_name ? <div className="flex items-center gap-2.5"><Avatar name={l.admin_name} size="sm" tone="dark" /><div className="min-w-0"><div className="font-medium truncate max-w-[160px]">{l.admin_name}</div><div className="text-xs text-grey-600 truncate max-w-[160px]">{l.admin_email}</div></div></div> : <span className="text-grey-600">System / unknown</span>}</td>
                                <td className={table.td}><Badge tone={toneOf(l.action)}>{humanize(l.action)}</Badge></td>
                                <td className={table.td}>{l.company_id ? <Link to={`/companies/${l.company_id}`} className="hover:text-blue-700">{l.company_name}</Link> : <span className="text-grey-500">—</span>}</td>
                                <td className={`${table.td} font-mono text-xs text-grey-600`}>{l.ip_address || '—'}</td>
                                <td className={`${table.td} text-right`}>{detail && Object.keys(detail).length > 0 && <button type="button" aria-expanded={open === l.id} onClick={() => setOpen(open === l.id ? null : l.id)} className="text-sm font-medium text-blue-700 hover:underline inline-flex items-center cursor-pointer">Details<Icon name={open === l.id ? 'expand_less' : 'expand_more'} className="text-[18px]" /></button>}</td>
                              </tr>
                              {open === l.id && detail && (
                                <tr className="bg-grey-50 border-b border-grey-200"><td colSpan={6} className="px-4 py-3">
                                  <dl className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-2">
                                    {Object.entries(detail).map(([k, v]) => <div key={k} className="min-w-0"><dt className="text-xs text-grey-600">{titleCase(k)}</dt><dd className="font-mono text-xs break-all">{typeof v === 'object' ? JSON.stringify(v) : String(v)}</dd></div>)}
                                  </dl>
                                </td></tr>
                              )}
                            </Fragment>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                  <Pagination page={page} pageSize={PAGE_SIZE} total={data.metadata?.total || 0} noun="entries" onChange={(p) => update({ page: String(p) })} />
                </>
              )}
      </Card>
    </Page>
  );
}
