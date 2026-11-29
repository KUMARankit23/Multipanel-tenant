import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import api from '../api';
import { Avatar, Card, EmptyState, ErrorState, Kpi, Page, PageHeader, Pagination, SkeletonRows, StatusBadge, Tabs, table } from '../components/ui';
import { apiError, date, inr, inrCompact, num } from '../lib/format';

const VIEWS = [['overdue', 'Overdue'], ['upcoming', 'Due in 30 days'], ['missed', 'Marked missed'], ['all', 'All unpaid']];
const PAGE_SIZE = 25;
const daysLate = (d) => Math.max(0, Math.floor((Date.now() - new Date(d).getTime()) / 86400000));

// HR's collections list across all disbursed loans. Payments are recorded on each loan's page.
export default function Repayments() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const view = VIEWS.some(([k]) => k === params.get('view')) ? params.get('view') : 'overdue';
  const page = Math.max(1, parseInt(params.get('page'), 10) || 1);
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [reload, setReload] = useState(0);

  useEffect(() => {
    setData(null); setError('');
    api.get(`/api/repayments?view=${view}&page=${page}&limit=${PAGE_SIZE}`).then((r) => setData(r.data))
      .catch((e) => setError(apiError(e, 'Could not load repayments')));
  }, [view, page, reload]);

  const s = data?.summary;
  return (
    <Page>
      <PageHeader title="Repayments" subtitle="Installments due on disbursed loans. Open a loan to record a payment you have received or mark one as missed." />
      {s && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <Kpi label="Active loans" icon="payments" value={num(s.active_loans)} />
          <Kpi label="Outstanding principal" icon="account_balance" value={inrCompact(s.outstanding_principal)} />
          <Kpi label="Overdue" icon="warning" tone="danger" value={num(s.overdue_count)} hint={`${inr(s.overdue_amount)} past due`} emphasis={Number(s.overdue_count) > 0} />
          <Kpi label="Due in 30 days" icon="event_upcoming" tone="warning" value={num(s.due_30_count)} hint={inr(s.due_30_amount)} />
        </div>
      )}
      <Card padded={false} className="overflow-hidden">
        <div className="p-4 border-b border-grey-200">
          <Tabs tabs={VIEWS.map(([id, label]) => ({ id, label, count: id === 'overdue' ? s?.overdue_count : id === 'upcoming' ? s?.due_30_count : undefined, alert: id === 'overdue' }))}
            value={view} onChange={(id) => setParams({ view: id }, { replace: true })} />
        </div>
        {error ? <ErrorState message={error} onRetry={() => setReload((x) => x + 1)} />
          : !data ? <SkeletonRows rows={6} cols={6} />
            : data.data.length === 0 ? <EmptyState icon={view === 'overdue' ? 'task_alt' : 'event_available'} title={view === 'overdue' ? 'Nothing is overdue' : 'No installments in this view'} />
              : (
                <>
                  <div className={table.wrap}>
                    <table className={table.base}>
                      <thead className={table.thead}><tr><th className={table.th}>Employee</th><th className={table.th}>Loan</th><th className={table.th}>Installment</th><th className={table.th}>Due</th><th className={`${table.th} text-right`}>Amount</th><th className={table.th}>Status</th><th className={table.th}><span className="sr-only">Open</span></th></tr></thead>
                      <tbody>
                        {data.data.map((r) => (
                          <tr key={`${r.application_id}-${r.installment_number}`} className={`${table.tr} cursor-pointer ${r.overdue ? 'bg-danger-fill/25' : ''}`} onClick={() => navigate(`/applications/${r.application_id}`)}>
                            <td className={table.td}><div className="flex items-center gap-3"><Avatar name={r.full_name} size="sm" /><div className="min-w-0"><div className="font-medium truncate max-w-[200px]">{r.full_name}</div><div className="text-xs text-grey-600">{r.employee_id || r.email}</div></div></div></td>
                            <td className={`${table.td} font-mono text-xs text-grey-600`}>{r.reference}</td>
                            <td className={`${table.td} tabular-nums`}>#{r.installment_number}</td>
                            <td className={`${table.td} whitespace-nowrap`}>{date(r.due_date)}{r.overdue && <div className="text-xs text-danger-text font-medium">{daysLate(r.due_date)} days late</div>}</td>
                            <td className={`${table.td} text-right tabular-nums font-semibold`}>{inr(r.total_amount)}</td>
                            <td className={table.td}><StatusBadge status={r.overdue && r.status === 'scheduled' ? 'overdue' : r.status} /></td>
                            <td className={`${table.td} text-right`}><Link to={`/applications/${r.application_id}`} onClick={(e) => e.stopPropagation()} className="text-sm font-semibold text-blue-700 hover:underline">Record</Link></td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <Pagination page={page} pageSize={PAGE_SIZE} total={data.total} noun="installments" onChange={(p) => setParams({ view, page: String(p) }, { replace: true })} />
                </>
              )}
      </Card>
    </Page>
  );
}
