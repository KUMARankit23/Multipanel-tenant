import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import api from '../api';
import { Avatar, Button, Card, EmptyState, ErrorState, Page, PageHeader, Pagination, SearchInput, SkeletonRows, StatusBadge, Tabs, inputCls, table } from '../components/ui';
import { apiError, date, inr, timeAgo } from '../lib/format';
import { isHR } from '../lib/session';

const HR_TABS = [
  { id: '', label: 'All' },
  { id: 'submitted,under_review', label: 'Needs decision', alert: true },
  { id: 'more_information_required', label: 'Info requested' },
  { id: 'approved', label: 'Offer made' },
  { id: 'disbursement_pending', label: 'To disburse', alert: true },
  { id: 'disbursed', label: 'Active loans' },
  { id: 'completed', label: 'Repaid' },
  { id: 'rejected,withdrawn,cancelled', label: 'Closed' },
];
const EMPLOYEE_TABS = [
  { id: '', label: 'All' },
  { id: 'draft', label: 'Drafts' },
  { id: 'submitted,under_review,more_information_required', label: 'In progress' },
  { id: 'approved', label: 'Offers', alert: true },
  { id: 'disbursement_pending,disbursed', label: 'Active' },
  { id: 'completed,rejected,withdrawn,cancelled', label: 'Closed' },
];
const SORTS = [['newest', 'Newest first'], ['oldest', 'Oldest first'], ['updated', 'Recently updated'], ['amount_desc', 'Amount: high to low'], ['amount_asc', 'Amount: low to high']];
const PAGE_SIZE = 20;

export default function Applications() {
  const hr = isHR();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const status = params.get('status') || '';
  const sort = params.get('sort') || 'newest';
  const query = params.get('q') || '';
  const page = Math.max(1, parseInt(params.get('page'), 10) || 1);

  const [search, setSearch] = useState(query);
  const [rows, setRows] = useState(null);
  const [total, setTotal] = useState(0);
  const [counts, setCounts] = useState({});
  const [error, setError] = useState('');
  const [reload, setReload] = useState(0);

  const update = (patch) => {
    const next = new URLSearchParams(params);
    Object.entries(patch).forEach(([k, v]) => (v ? next.set(k, v) : next.delete(k)));
    if (!('page' in patch)) next.delete('page');
    setParams(next, { replace: true });
  };

  // Debounced search: typing updates the URL 300 ms after the last keystroke.
  useEffect(() => {
    const t = setTimeout(() => { if (search.trim() !== query) update({ q: search.trim() }); }, 300);
    return () => clearTimeout(t);
  }, [search]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    setRows(null); setError('');
    const q = new URLSearchParams({ page, limit: PAGE_SIZE, sort });
    if (status) q.set('status', status);
    if (query) q.set('search', query);
    api.get(`/api/applications?${q}`)
      .then((r) => { setRows(r.data.data || []); setTotal(r.data.total || 0); })
      .catch((err) => setError(apiError(err, 'Could not load applications')));
  }, [status, sort, query, page, reload]);

  useEffect(() => { api.get('/api/applications/counts').then((r) => setCounts(r.data)).catch(() => {}); }, [reload]);

  const tabs = useMemo(() => (hr ? HR_TABS : EMPLOYEE_TABS).map((t) => ({
    ...t, count: t.id ? t.id.split(',').reduce((s, k) => s + (counts[k] || 0), 0) : counts.all,
  })), [counts, hr]);

  const open = (a) => navigate(!hr && a.status === 'draft' ? `/applications/${a.id}/edit` : `/applications/${a.id}`);

  return (
    <Page>
      <PageHeader title={hr ? 'Loan applications' : 'My applications'}
        subtitle={hr ? 'Every application submitted by your employees. Drafts stay private to the employee until they submit.' : 'Your loan applications, drafts and their current status.'}
        actions={!hr && <Button icon="add" to="/applications/new">New application</Button>} />

      <Card padded={false} className="overflow-hidden">
        <div className="p-4 border-b border-grey-200 space-y-3">
          <Tabs tabs={tabs} value={status} onChange={(id) => update({ status: id })} />
          <div className="flex flex-col sm:flex-row gap-3">
            <SearchInput className="flex-1" value={search} onChange={setSearch}
              placeholder={hr ? 'Search by reference, name, email or employee ID' : 'Search by reference'} />
            <select aria-label="Sort" value={sort} onChange={(e) => update({ sort: e.target.value === 'newest' ? '' : e.target.value })} className={`${inputCls()} sm:w-56 cursor-pointer`}>
              {SORTS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
          </div>
        </div>

        {error ? <ErrorState message={error} onRetry={() => setReload((x) => x + 1)} />
          : rows === null ? <SkeletonRows rows={8} cols={hr ? 6 : 5} />
            : rows.length === 0 ? (
              <EmptyState icon={query ? 'search_off' : 'assignment'}
                title={query ? `No applications match “${query}”` : status ? 'Nothing in this view' : hr ? 'No applications yet' : 'You have no applications yet'}
                body={!hr && !status && !query ? 'Start an application — you can save it as a draft and come back to it.' : undefined}
                action={!hr && !status && !query ? <Button icon="add" to="/applications/new">Start an application</Button>
                  : (query || status) && <Button variant="secondary" onClick={() => { setSearch(''); update({ q: '', status: '' }); }}>Clear filters</Button>} />
            ) : (
              <>
                {/* Desktop table */}
                <div className={`${table.wrap} hidden md:block`}>
                  <table className={table.base}>
                    <thead className={table.thead}>
                      <tr>
                        {hr && <th className={table.th}>Employee</th>}
                        <th className={table.th}>Reference</th>
                        <th className={table.th}>Purpose</th>
                        <th className={`${table.th} text-right`}>Amount</th>
                        <th className={`${table.th} text-right`}>Tenure</th>
                        <th className={table.th}>Status</th>
                        <th className={table.th}>{hr ? 'Submitted' : 'Last update'}</th>
                        <th className={table.th}><span className="sr-only">Open</span></th>
                      </tr>
                    </thead>
                    <tbody>
                      {rows.map((a) => {
                        const decided = a.approved_amount != null && ['approved', 'disbursement_pending', 'disbursed', 'completed'].includes(a.status);
                        return (
                          <tr key={a.id} className={`${table.tr} cursor-pointer`} onClick={() => open(a)}>
                            {hr && (
                              <td className={table.td}>
                                <div className="flex items-center gap-3">
                                  <Avatar name={a.customer_name} size="sm" />
                                  <div className="min-w-0"><div className="font-medium truncate max-w-[200px]">{a.customer_name}</div><div className="text-xs text-grey-600 truncate max-w-[200px]">{a.customer_email}</div></div>
                                </div>
                              </td>
                            )}
                            <td className={`${table.td} font-mono text-xs text-grey-600 whitespace-nowrap`}>{a.reference}</td>
                            <td className={`${table.td} max-w-[240px]`}><span className="line-clamp-1">{a.loan_purpose || <span className="text-grey-500 italic">Not entered yet</span>}</span></td>
                            <td className={`${table.td} text-right tabular-nums whitespace-nowrap`}>
                              <div className="font-semibold">{inr(decided ? a.approved_amount : a.loan_amount)}</div>
                              {decided && Number(a.approved_amount) !== Number(a.loan_amount) && <div className="text-[11px] text-grey-600">asked {inr(a.loan_amount)}</div>}
                            </td>
                            <td className={`${table.td} text-right whitespace-nowrap text-grey-700`}>{(a.approved_tenure_months || a.loan_tenure_months) ? `${a.approved_tenure_months || a.loan_tenure_months} mo` : '—'}</td>
                            <td className={table.td}><StatusBadge status={a.status} /></td>
                            <td className={`${table.td} text-xs text-grey-600 whitespace-nowrap`} title={date(hr ? a.submitted_at || a.created_at : a.updated_at)}>
                              {timeAgo(hr ? a.submitted_at || a.created_at : a.updated_at)}
                            </td>
                            <td className={`${table.td} text-right`}>
                              <Link to={!hr && a.status === 'draft' ? `/applications/${a.id}/edit` : `/applications/${a.id}`} onClick={(e) => e.stopPropagation()}
                                className="text-sm font-semibold text-blue-700 hover:underline whitespace-nowrap">{!hr && a.status === 'draft' ? 'Continue' : hr && ['submitted', 'under_review'].includes(a.status) ? 'Review' : 'Open'}</Link>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Mobile cards */}
                <ul className="md:hidden divide-y divide-grey-200">
                  {rows.map((a) => (
                    <li key={a.id}>
                      <button type="button" onClick={() => open(a)} className="w-full text-left px-4 py-3.5 hover:bg-grey-50 cursor-pointer">
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            {hr && <div className="text-sm font-semibold text-ink-900 truncate">{a.customer_name}</div>}
                            <div className={`${hr ? 'text-xs text-grey-600' : 'text-sm font-semibold text-ink-900'} truncate`}>{a.loan_purpose || 'Untitled draft'}</div>
                            <div className="text-xs text-grey-600 font-mono mt-0.5">{a.reference}</div>
                          </div>
                          <div className="text-right shrink-0">
                            <div className="text-sm font-semibold tabular-nums">{inr(a.approved_amount ?? a.loan_amount)}</div>
                            <div className="mt-1"><StatusBadge status={a.status} /></div>
                          </div>
                        </div>
                      </button>
                    </li>
                  ))}
                </ul>
                <Pagination page={page} pageSize={PAGE_SIZE} total={total} noun="applications" onChange={(p) => update({ page: String(p) })} />
              </>
            )}
      </Card>
    </Page>
  );
}
