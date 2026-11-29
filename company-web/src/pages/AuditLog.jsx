import { Fragment, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import api from '../api';
import { Avatar, Badge, Button, Card, EmptyState, ErrorState, Icon, Page, PageHeader, Pagination, SearchInput, SkeletonRows, TextField, inputCls, table } from '../components/ui';
import { apiError, dateTime, titleCase } from '../lib/format';

const PAGE_SIZE = 50;
const ROLE_LABEL = { corporate_hr: 'HR', employee: 'Employee' };
// "APPLICATION_STATUS_CHANGED" -> "Application status changed"
const humanize = (a) => { const s = String(a || '').toLowerCase().replace(/_/g, ' '); return s.charAt(0).toUpperCase() + s.slice(1); };

export default function AuditLog() {
  const [params, setParams] = useSearchParams();
  const f = { action: params.get('action') || '', actor_role: params.get('role') || '', outcome: params.get('outcome') || '', from: params.get('from') || '', to: params.get('to') || '' };
  const page = Math.max(1, parseInt(params.get('page'), 10) || 1);
  const [actionText, setActionText] = useState(f.action);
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

  useEffect(() => {
    setData(null); setError('');
    const q = new URLSearchParams({ page, limit: PAGE_SIZE });
    Object.entries(f).forEach(([k, v]) => v && q.set(k, v));
    api.get(`/api/audit?${q}`).then((r) => setData(r.data)).catch((err) => setError(apiError(err, 'Could not load the audit log')));
  }, [params, reload]); // eslint-disable-line react-hooks/exhaustive-deps

  const filtered = Object.values(f).some(Boolean);

  return (
    <Page>
      <PageHeader title="Audit log" subtitle="Every sign-in, change and decision in your company, newest first. Entries cannot be edited or deleted." />
      <Card padded={false} className="overflow-hidden">
        <div className="p-4 border-b border-grey-200 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-[1fr_10rem_10rem_10rem_10rem_auto] gap-3 items-end">
          <SearchInput value={actionText} onChange={setActionText} placeholder="Filter by action, e.g. LOGIN or DISBURS" />
          <select aria-label="Role" className={inputCls()} value={f.actor_role} onChange={(e) => update({ role: e.target.value })}>
            <option value="">All roles</option><option value="corporate_hr">HR</option><option value="employee">Employee</option>
          </select>
          <select aria-label="Outcome" className={inputCls()} value={f.outcome} onChange={(e) => update({ outcome: e.target.value })}>
            <option value="">Any outcome</option><option value="success">Success</option><option value="failure">Failure</option>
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
                      <thead className={table.thead}><tr><th className={table.th}>When</th><th className={table.th}>Who</th><th className={table.th}>Action</th><th className={table.th}>Record</th><th className={table.th}>IP address</th><th className={table.th}><span className="sr-only">Details</span></th></tr></thead>
                      <tbody>
                        {data.data.map((l) => {
                          const failed = l.outcome === 'failure';
                          const hasDetail = l.detail && Object.keys(l.detail).length > 0;
                          return (
                            <Fragment key={l.id}>
                              <tr className={`${table.tr} ${failed ? 'bg-danger-fill/30' : ''}`}>
                                <td className={`${table.td} whitespace-nowrap text-grey-700 tabular-nums`}>{dateTime(l.created_at)}</td>
                                <td className={table.td}>
                                  {l.actor_name ? (
                                    <div className="flex items-center gap-2.5"><Avatar name={l.actor_name} size="sm" tone={l.actor_role === 'corporate_hr' ? 'dark' : 'brand'} />
                                      <div className="min-w-0"><div className="font-medium truncate max-w-[180px]">{l.actor_name}</div><div className="text-xs text-grey-600">{ROLE_LABEL[l.actor_role] || l.actor_role}</div></div></div>
                                  ) : <span className="text-grey-600">{l.actor_role ? ROLE_LABEL[l.actor_role] || l.actor_role : 'System / anonymous'}</span>}
                                </td>
                                <td className={table.td}><div className="flex items-center gap-2"><span className="font-medium">{humanize(l.action)}</span>{failed && <Badge tone="danger">Failed</Badge>}</div></td>
                                <td className={`${table.td} text-grey-600`}>{l.resource_type ? <span>{titleCase(l.resource_type)} <span className="font-mono text-xs">{l.resource_id ? `${String(l.resource_id).slice(0, 8)}…` : ''}</span></span> : '—'}</td>
                                <td className={`${table.td} font-mono text-xs text-grey-600`}>{l.ip_address || '—'}</td>
                                <td className={`${table.td} text-right`}>
                                  {hasDetail && <button type="button" aria-expanded={open === l.id} onClick={() => setOpen(open === l.id ? null : l.id)} className="text-sm font-medium text-blue-700 hover:underline inline-flex items-center gap-0.5 cursor-pointer">Details<Icon name={open === l.id ? 'expand_less' : 'expand_more'} className="text-[18px]" /></button>}
                                </td>
                              </tr>
                              {open === l.id && (
                                <tr className="bg-grey-50 border-b border-grey-200">
                                  <td colSpan={6} className="px-4 py-3">
                                    <dl className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-2 text-sm">
                                      {Object.entries(l.detail).map(([k, v]) => (
                                        <div key={k} className="min-w-0"><dt className="text-xs text-grey-600">{titleCase(k)}</dt><dd className="font-mono text-xs break-all">{typeof v === 'object' ? JSON.stringify(v) : String(v)}</dd></div>
                                      ))}
                                      {l.correlation_id && <div><dt className="text-xs text-grey-600">Request ID</dt><dd className="font-mono text-xs break-all">{l.correlation_id}</dd></div>}
                                      {l.actor_email && <div><dt className="text-xs text-grey-600">Actor email</dt><dd className="text-xs">{l.actor_email}</dd></div>}
                                    </dl>
                                  </td>
                                </tr>
                              )}
                            </Fragment>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                  <Pagination page={page} pageSize={PAGE_SIZE} total={data.total} noun="entries" onChange={(p) => update({ page: String(p) })} />
                </>
              )}
      </Card>
    </Page>
  );
}
