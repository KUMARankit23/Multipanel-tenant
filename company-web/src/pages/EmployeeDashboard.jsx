import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import api from '../api';

const STATUS_STYLE = {
  draft: 'bg-grey-100 text-grey-600',
  submitted: 'bg-info-fill text-info-text',
  under_review: 'bg-warning-fill text-warning-text',
  more_information_required: 'bg-warning-fill text-warning-text',
  approved: 'bg-success-fill text-success-text',
  rejected: 'bg-danger-fill text-danger-text',
};
const inr = (n) => (n === null || n === undefined ? 'Not specified' : `₹${Number(n).toLocaleString('en-IN')}`);
const label = (s) => s.replace(/_/g, ' ');

// Everything here comes from the employee's own records. There are no invented eligibility
// figures or loan offers: terms appear only once HR has recorded them on an application.
export default function EmployeeDashboard() {
  const [data, setData] = useState(null);
  const [notes, setNotes] = useState([]);
  const [error, setError] = useState('');

  useEffect(() => {
    Promise.all([api.get('/api/profile/overview'), api.get('/api/notifications?limit=5')])
      .then(([o, n]) => { setData(o.data); setNotes(n.data.data || []); })
      .catch((err) => setError(err.response?.data?.error || 'Could not load your dashboard'));
  }, []);

  if (error) return <div role="alert" className="m-8 bg-danger-fill text-danger-text text-sm p-4 rounded-lg">{error}</div>;
  if (!data) return <div className="flex items-center justify-center py-32"><div className="w-8 h-8 border-3 border-blue-700 border-t-transparent rounded-full animate-spin" /></div>;

  const { employment, applications: apps } = data;

  return (
    <div className="max-w-5xl mx-auto w-full px-6 py-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-headline-md text-ink-900">Welcome back, {data.employee.full_name.split(' ')[0]}</h1>
          <p className="text-xs text-grey-600 mt-1">{data.company.name}{employment.department ? ` · ${employment.department}` : ''}</p>
        </div>
        <Link to="/applications/new" className="self-start px-5 py-2.5 bg-blue-700 hover:bg-navy-900 text-surface-white rounded-lg text-xs font-semibold uppercase flex items-center gap-2">
          <span className="material-symbols-outlined text-[18px]">add_circle</span>New application
        </Link>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-surface-white rounded-xl border border-grey-300 p-5 shadow-sm">
          <div className="text-[10px] uppercase text-grey-600">Employment verification</div>
          <div className={`mt-2 inline-flex px-2.5 py-0.5 rounded text-xs font-bold uppercase ${employment.verified ? 'bg-success-fill text-success-text' : 'bg-warning-fill text-warning-text'}`}>
            {employment.verified ? 'Verified' : 'Pending'}
          </div>
          <p className="text-[11px] text-grey-600 mt-2">
            {employment.verified ? `Verified on ${new Date(employment.verified_at).toLocaleDateString('en-IN')}` : 'Your HR team needs to confirm your employment before you can submit.'}
          </p>
        </div>
        <div className="bg-surface-white rounded-xl border border-grey-300 p-5 shadow-sm">
          <div className="text-[10px] uppercase text-grey-600">My applications</div>
          <div className="font-display-kpi text-ink-900 mt-1">{apps.total}</div>
          <p className="text-[11px] text-grey-600">{Object.entries(apps.by_status).map(([s, n]) => `${n} ${label(s)}`).join(' · ') || 'None yet'}</p>
        </div>
        <div className="bg-surface-white rounded-xl border border-grey-300 p-5 shadow-sm">
          <div className="text-[10px] uppercase text-grey-600">Next repayment</div>
          {data.next_repayment ? (
            <>
              <div className="font-display-kpi text-ink-900 mt-1">{inr(data.next_repayment.total_amount)}</div>
              <p className="text-[11px] text-grey-600">Due {new Date(data.next_repayment.due_date).toLocaleDateString('en-IN')} · {data.next_repayment.reference}</p>
            </>
          ) : (
            <p className="text-xs text-grey-600 mt-2">No repayment schedule yet. One appears here only after a loan has been disbursed.</p>
          )}
        </div>
      </div>

      <div className="bg-surface-white rounded-xl border border-grey-300 p-5 shadow-sm">
        <h2 className="font-title-sm text-ink-900 mb-3">What to do next</h2>
        {data.actions.length === 0 ? (
          <p className="text-xs text-grey-600">You're all caught up. Loan eligibility and terms are decided by your employer when they review an application.</p>
        ) : (
          <ul className="space-y-2">
            {data.actions.map((a, i) => (
              <li key={i} className="flex items-center justify-between gap-3 text-xs bg-grey-100 rounded-lg px-3 py-2">
                <span className="text-ink-900">{a.text}</span>
                {a.link && <Link to={a.link} className="text-blue-700 font-semibold whitespace-nowrap">Open ›</Link>}
              </li>
            ))}
          </ul>
        )}
      </div>

      {data.approved_loans.length > 0 && (
        <div className="space-y-3">
          <h2 className="font-title-sm text-ink-900">My loans</h2>
          {data.approved_loans.map((l) => {
            const tone = l.status === 'approved' ? 'border-blue-600/40' : l.overdue_installments > 0 ? 'border-danger-text/40' : 'border-success-text/30';
            return (
              <Link key={l.id} to={`/applications/${l.id}`} className={`block bg-surface-white rounded-xl border ${tone} p-4 shadow-sm no-underline text-inherit`}>
                <div className="flex items-center justify-between gap-3">
                  <span className="font-table-cell-bold text-ink-900">{l.reference}</span>
                  <span className="text-[10px] font-bold uppercase text-ink-900">
                    {{ approved: 'Offer waiting for you', disbursement_pending: 'Awaiting disbursement', disbursed: 'Active', completed: 'Fully repaid' }[l.status]}
                  </span>
                </div>
                <dl className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-3 text-xs">
                  <div><dt className="text-grey-600">Requested</dt><dd className="font-semibold">{inr(l.requested_amount)}</dd></div>
                  <div><dt className="text-grey-600">{l.status === 'disbursed' || l.status === 'completed' ? 'Disbursed' : 'Approved amount'}</dt><dd className="font-semibold">{inr(l.status === 'disbursed' || l.status === 'completed' ? l.disbursed_amount : l.approved_amount)}</dd></div>
                  <div><dt className="text-grey-600">Rate · tenure</dt><dd className="font-semibold">{l.interest_rate != null ? `${Number(l.interest_rate)}% · ${l.tenure_months}m` : 'Not specified'}</dd></div>
                  <div><dt className="text-grey-600">Monthly installment</dt><dd className="font-semibold">{inr(l.emi_amount)}</dd></div>
                </dl>
                {l.status === 'disbursed' && (
                  <div className="mt-3 pt-3 border-t border-grey-300/60 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                    <div><div className="text-grey-600">Outstanding principal</div><div className="font-semibold">{inr(l.outstanding_principal)}</div></div>
                    <div><div className="text-grey-600">Installments left</div><div className="font-semibold">{l.remaining_installments}</div></div>
                    <div><div className="text-grey-600">Next due</div><div className="font-semibold">{l.next_due_date ? new Date(l.next_due_date).toLocaleDateString('en-IN') : '—'}</div></div>
                    {l.overdue_installments > 0 && <div><div className="text-danger-text">Overdue</div><div className="font-semibold text-danger-text">{l.overdue_installments} installment(s)</div></div>}
                  </div>
                )}
                {l.status === 'approved' && <p className="mt-3 text-xs text-blue-700 font-semibold">Review the terms and accept or decline ›</p>}
              </Link>
            );
          })}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-surface-white rounded-xl border border-grey-300 shadow-sm overflow-hidden">
          <div className="flex items-center justify-between px-5 py-3 border-b border-grey-300"><h2 className="font-title-sm text-ink-900">Recent applications</h2><Link to="/applications" className="text-xs text-blue-700 font-semibold">View all ›</Link></div>
          {apps.recent.length === 0 ? <p className="p-5 text-xs text-grey-600">You have not started an application yet.</p> : (
            <ul className="divide-y divide-grey-300/60">
              {apps.recent.map((a) => (
                <li key={a.id}>
                  <Link to={a.status === 'draft' ? `/applications/${a.id}/edit` : `/applications/${a.id}`} className="flex items-center justify-between gap-3 px-5 py-3 no-underline text-inherit hover:bg-grey-100">
                    <div className="min-w-0"><div className="text-xs font-semibold text-ink-900 truncate">{a.loan_purpose}</div><div className="text-[11px] text-grey-600">{a.reference} · {inr(a.loan_amount)}</div></div>
                    <span className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded whitespace-nowrap ${STATUS_STYLE[a.status] || ''}`}>{label(a.status)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="bg-surface-white rounded-xl border border-grey-300 shadow-sm overflow-hidden">
          <div className="px-5 py-3 border-b border-grey-300"><h2 className="font-title-sm text-ink-900">Notifications {data.unread_notifications > 0 && <span className="text-xs text-danger-text">({data.unread_notifications} unread)</span>}</h2></div>
          {notes.length === 0 ? <p className="p-5 text-xs text-grey-600">No notifications yet.</p> : (
            <ul className="divide-y divide-grey-300/60">
              {notes.map((n) => (
                <li key={n.id} className={`px-5 py-3 ${n.read_at ? '' : 'bg-blue-100/40'}`}>
                  <div className="text-xs font-semibold text-ink-900">{n.title}</div>
                  {n.body && <div className="text-[11px] text-grey-600 mt-0.5">{n.body}</div>}
                  <div className="text-[10px] text-grey-600 mt-1">{new Date(n.created_at).toLocaleString('en-IN')}</div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
