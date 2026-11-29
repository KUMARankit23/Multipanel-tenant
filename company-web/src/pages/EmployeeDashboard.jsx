import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../api';
import { Alert, Badge, Button, Card, CardHeader, EmptyState, ErrorState, Icon, Page, PageHeader, PageLoading, StatusBadge } from '../components/ui';
import { apiError, date, inr, statusMeta, timeAgo } from '../lib/format';

const LOAN_LABEL = { approved: 'Offer waiting for you', disbursement_pending: 'Awaiting disbursement', disbursed: 'Active', completed: 'Fully repaid' };

function LoanCard({ l }) {
  const live = l.status === 'disbursed' || l.status === 'completed';
  const paidShare = l.status === 'completed' ? 100
    : live && l.disbursed_amount ? Math.max(0, Math.min(100, Math.round((1 - Number(l.outstanding_principal || 0) / Number(l.disbursed_amount)) * 100))) : 0;
  const overdue = Number(l.overdue_installments) > 0;
  return (
    <Link to={`/applications/${l.id}`} className={`block rounded-xl border bg-white p-5 no-underline text-inherit transition-all hover:shadow-md ${l.status === 'approved' ? 'border-blue-600/50 ring-1 ring-blue-600/10' : overdue ? 'border-danger-text/40' : 'border-grey-300'}`}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="text-xs text-grey-600 font-mono">{l.reference}</div>
          <div className="text-lg font-semibold text-ink-900 tabular-nums mt-0.5">{inr(live ? l.disbursed_amount : l.approved_amount)}</div>
        </div>
        <Badge tone={l.status === 'approved' ? 'brand' : overdue ? 'danger' : statusMeta(l.status).tone}>{overdue ? `${l.overdue_installments} overdue` : LOAN_LABEL[l.status]}</Badge>
      </div>
      <dl className="grid grid-cols-3 gap-3 mt-4 text-sm">
        <div><dt className="text-xs text-grey-600">Rate</dt><dd className="font-medium tabular-nums">{l.interest_rate != null ? `${Number(l.interest_rate)}%` : '—'}</dd></div>
        <div><dt className="text-xs text-grey-600">Tenure</dt><dd className="font-medium">{l.tenure_months ? `${l.tenure_months} mo` : '—'}</dd></div>
        <div><dt className="text-xs text-grey-600">Monthly EMI</dt><dd className="font-medium tabular-nums">{inr(l.emi_amount)}</dd></div>
      </dl>
      {live && (
        <div className="mt-4">
          <div className="flex justify-between text-xs text-grey-600 mb-1.5">
            <span>{l.status === 'completed' ? 'Repaid in full' : `${inr(l.outstanding_principal)} principal outstanding`}</span>
            <span className="tabular-nums">{paidShare}% repaid</span>
          </div>
          <div className="h-2 rounded-full bg-grey-100 overflow-hidden"><div className="h-full rounded-full bg-success-text" style={{ width: `${paidShare}%` }} /></div>
          {l.status === 'disbursed' && <div className="text-xs text-grey-600 mt-2">{l.remaining_installments} installment{l.remaining_installments === 1 ? '' : 's'} left · next due {date(l.next_due_date)}</div>}
        </div>
      )}
      {l.status === 'approved' && <div className="mt-4 text-sm font-semibold text-blue-700 flex items-center gap-1">Review the offer and accept or decline <Icon name="arrow_forward" className="text-[16px]" /></div>}
    </Link>
  );
}

export default function EmployeeDashboard() {
  const [data, setData] = useState(null);
  const [notes, setNotes] = useState([]);
  const [error, setError] = useState('');

  const load = useCallback(() => {
    setError('');
    Promise.all([api.get('/api/profile/overview'), api.get('/api/notifications?limit=5')])
      .then(([o, n]) => { setData(o.data); setNotes(n.data.data || []); })
      .catch((err) => setError(apiError(err, 'Could not load your dashboard')));
  }, []);
  useEffect(() => { load(); }, [load]);

  if (error) return <Page><ErrorState message={error} onRetry={load} /></Page>;
  if (!data) return <PageLoading label="Loading your dashboard" />;

  const { employment, applications: apps } = data;
  const [first] = data.actions;

  return (
    <Page width="max-w-6xl">
      <PageHeader eyebrow={`${data.company.name}${employment.department ? ` · ${employment.department}` : ''}`}
        title={`Welcome back, ${data.employee.full_name.split(' ')[0]}`}
        subtitle="Apply for a loan through your employer and follow every step here."
        actions={<Button icon="add" to="/applications/new">New application</Button>} />

      {!employment.verified && (
        <Alert tone="warning" title="Employment verification pending">
          Your HR team needs to confirm your employment before you can submit an application. You can prepare a draft in the meantime.
        </Alert>
      )}

      {first && (
        <Card tone="action" className="flex flex-col sm:flex-row sm:items-center gap-4">
          <span className="w-11 h-11 rounded-xl bg-blue-50 text-blue-700 flex items-center justify-center shrink-0"><Icon name="notifications_active" className="text-[22px]" /></span>
          <div className="flex-1 min-w-0">
            <div className="text-xs font-semibold uppercase tracking-wider text-blue-700">Next step</div>
            <div className="text-sm font-medium text-ink-900 mt-0.5">{first.text}</div>
            {data.actions.length > 1 && <ul className="mt-1.5 space-y-0.5 text-sm text-grey-600">{data.actions.slice(1).map((a, i) => <li key={i}>{a.link ? <Link to={a.link} className="hover:text-blue-700">{a.text}</Link> : a.text}</li>)}</ul>}
          </div>
          {first.link && <Button to={first.link} iconRight="arrow_forward">Open</Button>}
        </Card>
      )}

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <Card>
          <div className="text-[11px] font-semibold uppercase tracking-wider text-grey-600">Employment</div>
          <div className="mt-3">{employment.verified ? <Badge tone="success" icon="verified">Verified</Badge> : <Badge tone="warning" icon="schedule">Verification pending</Badge>}</div>
          <p className="text-xs text-grey-600 mt-2">{employment.verified ? `Confirmed by HR on ${date(employment.verified_at)}` : 'HR confirms this from company records.'}</p>
        </Card>
        <Card>
          <div className="text-[11px] font-semibold uppercase tracking-wider text-grey-600">My applications</div>
          <div className="text-[28px] leading-9 font-semibold tabular-nums mt-2">{apps.total}</div>
          <p className="text-xs text-grey-600 mt-1">{Object.entries(apps.by_status).map(([s, n]) => `${n} ${statusMeta(s).label.toLowerCase()}`).join(' · ') || 'None yet'}</p>
        </Card>
        <Card>
          <div className="text-[11px] font-semibold uppercase tracking-wider text-grey-600">Next repayment</div>
          {data.next_repayment ? (
            <>
              <div className="text-[28px] leading-9 font-semibold tabular-nums mt-2">{inr(data.next_repayment.total_amount)}</div>
              <p className="text-xs text-grey-600 mt-1">Due {date(data.next_repayment.due_date)} · {data.next_repayment.reference}</p>
            </>
          ) : <p className="text-sm text-grey-600 mt-3">Nothing due. A schedule appears once a loan is disbursed.</p>}
        </Card>
      </div>

      {data.approved_loans.length > 0 && (
        <section aria-label="My loans">
          <h2 className="text-base font-semibold text-ink-900 mb-3">My loans</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">{data.approved_loans.map((l) => <LoanCard key={l.id} l={l} />)}</div>
        </section>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card padded={false}>
          <div className="px-5 pt-5"><CardHeader title="Recent applications" action={<Button variant="ghost" size="sm" iconRight="arrow_forward" to="/applications">View all</Button>} /></div>
          {apps.recent.length === 0 ? (
            <EmptyState compact icon="edit_document" title="No applications yet" body="Start an application — you can save it as a draft and finish later."
              action={<Button icon="add" to="/applications/new">Start an application</Button>} />
          ) : (
            <ul className="divide-y divide-grey-200 border-t border-grey-200">
              {apps.recent.map((a) => (
                <li key={a.id}>
                  <Link to={a.status === 'draft' ? `/applications/${a.id}/edit` : `/applications/${a.id}`} className="flex items-center justify-between gap-3 px-5 py-3.5 no-underline text-inherit hover:bg-grey-50">
                    <span className="min-w-0">
                      <span className="block text-sm font-medium text-ink-900 truncate">{a.loan_purpose || 'Untitled draft'}</span>
                      <span className="block text-xs text-grey-600">{a.reference} · {inr(a.loan_amount)}</span>
                    </span>
                    <StatusBadge status={a.status} />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card padded={false}>
          <div className="px-5 pt-5"><CardHeader title="Notifications" subtitle={data.unread_notifications > 0 ? `${data.unread_notifications} unread` : undefined} /></div>
          {notes.length === 0 ? <EmptyState compact icon="notifications" title="No notifications yet" body="You'll be notified here when HR acts on your application." /> : (
            <ul className="divide-y divide-grey-200 border-t border-grey-200">
              {notes.map((n) => (
                <li key={n.id}>
                  <Link to={n.application_id ? `/applications/${n.application_id}` : '#'} className={`flex gap-3 px-5 py-3.5 no-underline text-inherit hover:bg-grey-50 ${n.read_at ? '' : 'bg-blue-50/60'}`}>
                    <span className={`mt-1.5 w-2 h-2 rounded-full shrink-0 ${n.read_at ? 'bg-grey-300' : 'bg-blue-600'}`} />
                    <span className="min-w-0">
                      <span className="block text-sm font-medium text-ink-900">{n.title}</span>
                      {n.body && <span className="block text-xs text-grey-600 mt-0.5">{n.body}</span>}
                      <span className="block text-[11px] text-grey-500 mt-1">{timeAgo(n.created_at)}</span>
                    </span>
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
