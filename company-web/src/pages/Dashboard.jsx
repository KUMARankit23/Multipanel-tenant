import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../api';
import EmployeeDashboard from './EmployeeDashboard';
import { Avatar, Button, Card, CardHeader, EmptyState, ErrorState, Icon, Kpi, Page, PageHeader, PageLoading, StatusBadge, table } from '../components/ui';
import { apiError, date, inr, inrCompact, num, pct, timeAgo } from '../lib/format';
import { getUser, isHR } from '../lib/session';

const PENDING = 'submitted,under_review';

function ActionTile({ icon, label, count, hint, to, tone }) {
  const hot = Number(count) > 0;
  const color = !hot ? 'text-grey-500 bg-grey-100' : tone === 'danger' ? 'text-danger-text bg-danger-fill' : tone === 'warning' ? 'text-warning-text bg-warning-fill' : 'text-blue-700 bg-blue-50';
  return (
    <Link to={to} className={`group flex items-center gap-4 rounded-xl border bg-white p-4 no-underline text-inherit transition-all hover:shadow-md ${hot ? 'border-grey-300 hover:border-blue-600/50' : 'border-grey-200'}`}>
      <span className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${color}`}><Icon name={icon} className="text-[22px]" /></span>
      <span className="min-w-0 flex-1">
        <span className={`block text-2xl font-semibold tabular-nums leading-7 ${hot && tone === 'danger' ? 'text-danger-text' : 'text-ink-900'}`}>{num(count ?? 0)}</span>
        <span className="block text-sm font-medium text-ink-900">{label}</span>
        <span className="block text-xs text-grey-600 line-clamp-2">{hint}</span>
      </span>
      <Icon name="chevron_right" className="text-[20px] text-grey-400 group-hover:text-blue-700" />
    </Link>
  );
}

function Trend({ rows }) {
  const max = Math.max(1, ...rows.map((t) => Number(t.submitted)));
  if (!rows.length) return <EmptyState compact icon="bar_chart" title="No applications in the last 12 months" />;
  return (
    <div>
      <div className="flex items-end gap-2 h-40" role="img" aria-label="Applications received per month">
        {rows.map((t) => {
          const total = Number(t.submitted);
          const approved = Number(t.approved);
          const rejected = Number(t.rejected);
          return (
            <div key={t.month} className="flex-1 min-w-0 flex flex-col items-center justify-end h-full group relative">
              <span className="text-[11px] font-semibold tabular-nums text-ink-700 mb-1">{total}</span>
              <div className="w-full max-w-10 rounded-t-md bg-blue-100 overflow-hidden flex flex-col justify-end" style={{ height: `${(total / max) * 100}%`, minHeight: 4 }}>
                <div className="bg-danger-text/70" style={{ height: `${total ? (rejected / total) * 100 : 0}%` }} />
                <div className="bg-blue-700" style={{ height: `${total ? (approved / total) * 100 : 0}%` }} />
              </div>
              <div className="absolute bottom-full mb-6 hidden group-hover:block z-10 whitespace-nowrap rounded-md bg-ink-900 text-white text-[11px] px-2 py-1 shadow">
                {t.month}: {total} received · {approved} approved · {rejected} rejected
              </div>
            </div>
          );
        })}
      </div>
      <div className="flex gap-2 mt-2 border-t border-grey-200 pt-2">
        {rows.map((t) => <div key={t.month} className="flex-1 min-w-0 text-center text-[10px] text-grey-600 truncate">{new Date(`${t.month}-01`).toLocaleDateString('en-IN', { month: 'short' })}</div>)}
      </div>
      <div className="flex flex-wrap gap-4 mt-3 text-xs text-grey-600">
        <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-sm bg-blue-700" />Approved</span>
        <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-sm bg-danger-text/70" />Rejected</span>
        <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-sm bg-blue-100 ring-1 ring-blue-200" />Other / pending</span>
      </div>
    </div>
  );
}

function HRDashboard() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  const load = useCallback(() => {
    setError('');
    Promise.all([
      api.get('/api/reports/summary'),
      api.get('/api/employees/summary'),
      api.get(`/api/applications?status=${PENDING}&sort=oldest&limit=6`),
      api.get('/api/applications?status=disbursement_pending&sort=oldest&limit=5'),
      api.get('/api/repayments?view=overdue&limit=5'),
    ]).then(([s, h, q, d, o]) => setData({ summary: s.data, headcount: h.data, queue: q.data, disburse: d.data, overdue: o.data }))
      .catch((err) => setError(apiError(err, 'Could not load the overview')));
  }, []);
  useEffect(() => { load(); }, [load]);

  if (error) return <Page><ErrorState message={error} onRetry={load} /></Page>;
  if (!data) return <PageLoading label="Loading overview" />;

  const { summary: s, headcount: h, queue, disburse, overdue } = data;
  const a = s.applications;
  const pendingCount = Number(a.submitted) + Number(a.under_review);
  const user = getUser();

  return (
    <Page>
      <PageHeader eyebrow={new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
        title={`Good ${new Date().getHours() < 12 ? 'morning' : new Date().getHours() < 17 ? 'afternoon' : 'evening'}, ${user?.name?.split(' ')[0] || ''}`}
        subtitle="Here is what needs attention in your company's loan programme."
        actions={<>
          <Button variant="secondary" icon="person_add" to="/employees?add=1">Add employee</Button>
          <Button icon="assignment" to={`/applications?status=${PENDING}`}>Review queue</Button>
        </>} />

      <section aria-label="Needs your attention" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-5 gap-3">
        <ActionTile icon="assignment_late" label="Awaiting decision" count={pendingCount} hint={`${num(a.submitted)} new · ${num(a.under_review)} in review`} to={`/applications?status=${PENDING}`} />
        <ActionTile icon="help" label="Info requested" count={a.more_info_required} hint="Waiting on the employee" to="/applications?status=more_information_required" tone="warning" />
        <ActionTile icon="account_balance_wallet" label="Ready to disburse" count={a.awaiting_disbursement} hint="Offer accepted by employee" to="/applications?status=disbursement_pending" />
        <ActionTile icon="warning" label="Overdue installments" count={s.book.overdue_installments} hint={`${inr(s.book.overdue_amount)} past due`} to="/repayments" tone="danger" />
        <ActionTile icon="how_to_reg" label="To verify" count={h.pending_verification} hint="Employees awaiting verification" to="/employees?verification=pending&status=active" tone="warning" />
      </section>

      <section aria-label="Loan book" className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <Kpi label="Active loans" icon="payments" value={num(s.book.active_loans)} hint={`${num(a.completed)} fully repaid`} to="/applications?status=disbursed" />
        <Kpi label="Outstanding" icon="account_balance" value={inrCompact(s.book.outstanding_principal)} hint="Principal still to be repaid" />
        <Kpi label="Disbursed" icon="north_east" tone="success" value={inrCompact(s.metrics.disbursed_amount)} hint="Confirmed by HR" />
        <Kpi label="Collected" icon="south_west" tone="success" value={inrCompact(s.book.collected)} hint="Installments received" />
        <Kpi label="Approval rate" icon="percent" tone="neutral" value={pct(s.metrics.approval_rate)} hint={`${num(s.metrics.decided)} decided · ${num(h.active)} active employees`} />
      </section>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <Card padded={false} className="xl:col-span-2 overflow-hidden">
          <div className="px-5 pt-5"><CardHeader title="Review queue" subtitle="Oldest first — applications waiting for your decision"
            action={<Button variant="ghost" size="sm" iconRight="arrow_forward" to={`/applications?status=${PENDING}&sort=oldest`}>All {num(queue.total)}</Button>} /></div>
          {queue.data.length === 0 ? <EmptyState compact icon="task_alt" title="Queue is clear" body="No applications are waiting for a decision." /> : (
            <div className={table.wrap}>
              <table className={table.base}>
                <thead className={table.thead}><tr><th className={table.th}>Employee</th><th className={table.th}>Reference</th><th className={`${table.th} text-right`}>Amount</th><th className={table.th}>Status</th><th className={table.th}>Waiting</th></tr></thead>
                <tbody>
                  {queue.data.map((x) => (
                    <tr key={x.id} className={table.tr}>
                      <td className={table.td}>
                        <Link to={`/applications/${x.id}`} className="flex items-center gap-3 no-underline text-inherit">
                          <Avatar name={x.customer_name} size="sm" />
                          <span className="min-w-0"><span className="block font-medium truncate max-w-[180px] hover:text-blue-700">{x.customer_name}</span><span className="block text-xs text-grey-600 truncate max-w-[180px]">{x.loan_purpose}</span></span>
                        </Link>
                      </td>
                      <td className={`${table.td} font-mono text-xs text-grey-600`}>{x.reference}</td>
                      <td className={`${table.td} text-right font-semibold tabular-nums`}>{inr(x.loan_amount)}</td>
                      <td className={table.td}><StatusBadge status={x.status} /></td>
                      <td className={`${table.td} text-xs text-grey-600 whitespace-nowrap`}>{timeAgo(x.submitted_at || x.created_at)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        <div className="space-y-6">
          <Card>
            <CardHeader title="Overdue installments" icon="warning" action={<Button variant="ghost" size="sm" to="/repayments">Collections</Button>} />
            {overdue.data.length === 0 ? <p className="text-sm text-grey-600">Nothing is overdue.</p> : (
              <ul className="divide-y divide-grey-200 -my-2">
                {overdue.data.map((r) => (
                  <li key={`${r.application_id}-${r.installment_number}`}>
                    <Link to={`/applications/${r.application_id}`} className="flex items-center justify-between gap-3 py-2.5 no-underline text-inherit hover:text-blue-700">
                      <span className="min-w-0"><span className="block text-sm font-medium truncate">{r.full_name}</span><span className="block text-xs text-grey-600">#{r.installment_number} · due {date(r.due_date)}</span></span>
                      <span className="text-sm font-semibold text-danger-text tabular-nums">{inr(r.total_amount)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Card>
          <Card>
            <CardHeader title="Ready to disburse" icon="account_balance_wallet" />
            {disburse.data.length === 0 ? <p className="text-sm text-grey-600">No accepted offers are waiting for disbursement.</p> : (
              <ul className="divide-y divide-grey-200 -my-2">
                {disburse.data.map((x) => (
                  <li key={x.id}>
                    <Link to={`/applications/${x.id}`} className="flex items-center justify-between gap-3 py-2.5 no-underline text-inherit hover:text-blue-700">
                      <span className="min-w-0"><span className="block text-sm font-medium truncate">{x.customer_name}</span><span className="block text-xs text-grey-600 font-mono">{x.reference}</span></span>
                      <span className="text-sm font-semibold tabular-nums">{inr(x.approved_amount ?? x.loan_amount)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>

      <Card>
        <CardHeader title="Applications received" subtitle="Last 12 months, by the month each application was created"
          action={<Button variant="ghost" size="sm" iconRight="arrow_forward" to="/reports">Full report</Button>} />
        <Trend rows={s.trend || []} />
      </Card>
    </Page>
  );
}

export default function Dashboard() {
  return isHR() ? <HRDashboard /> : <EmployeeDashboard />;
}
