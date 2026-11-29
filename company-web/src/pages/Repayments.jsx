import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import api from '../api';
import StatusBadge from '../components/ui/StatusBadge';

const VIEWS = [['overdue', 'Overdue'], ['upcoming', 'Due in 30 days'], ['missed', 'Marked missed'], ['all', 'All unpaid']];
const inr = (n) => `₹${Number(n).toLocaleString('en-IN')}`;

// HR's collections list across all disbursed loans. Payments are recorded on each loan's page.
export default function Repayments() {
  const [view, setView] = useState('overdue');
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const limit = 25;

  useEffect(() => {
    setData(null); setError('');
    api.get(`/api/repayments?view=${view}&page=${page}&limit=${limit}`).then((r) => setData(r.data))
      .catch((e) => setError(e.response?.data?.error || 'Could not load repayments'));
  }, [view, page]);

  const s = data?.summary;
  const pages = data ? Math.max(1, Math.ceil(data.total / limit)) : 1;

  return (
    <div className="max-w-6xl mx-auto w-full px-6 py-8 space-y-6">
      <div>
        <h1 className="font-headline-md text-ink-900">Repayments</h1>
        <p className="text-xs text-grey-600 mt-1">Installments due on disbursed loans. Open a loan to record a payment you have received.</p>
      </div>

      {s && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {[['Active loans', s.active_loans], ['Outstanding principal', inr(s.outstanding_principal)],
            ['Overdue', `${s.overdue_count} · ${inr(s.overdue_amount)}`], ['Due in 30 days', `${s.due_30_count} · ${inr(s.due_30_amount)}`]].map(([k, v]) => (
            <div key={k} className="bg-surface-white rounded-xl border border-grey-300 p-4 shadow-sm"><div className="text-[10px] uppercase text-grey-600">{k}</div><div className="font-display-kpi text-ink-900 mt-1 text-lg">{v}</div></div>
          ))}
        </div>
      )}

      <div className="flex gap-1.5 overflow-x-auto" role="tablist">
        {VIEWS.map(([key, label]) => (
          <button key={key} role="tab" aria-selected={view === key} onClick={() => { setView(key); setPage(1); }}
            className={`px-3 py-1.5 rounded-lg text-xs whitespace-nowrap ${view === key ? 'bg-blue-700 text-surface-white font-semibold' : 'text-grey-600 hover:bg-grey-100'}`}>{label}</button>
        ))}
      </div>

      {error && <div role="alert" className="bg-danger-fill text-danger-text text-xs p-3 rounded-lg">{error}</div>}
      {!data && !error && <div className="flex justify-center py-16"><div className="w-8 h-8 border-3 border-blue-700 border-t-transparent rounded-full animate-spin" /></div>}

      {data && (
        <div className="bg-surface-white rounded-xl border border-grey-300 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead><tr className="bg-grey-100 text-ink-700 text-[11px] uppercase tracking-wider border-b border-grey-300">
                <th className="py-3 px-4">Employee</th><th className="py-3 px-4">Loan</th><th className="py-3 px-4">Installment</th><th className="py-3 px-4">Due</th><th className="py-3 px-4 text-right">Amount</th><th className="py-3 px-4">Status</th><th className="py-3 px-4" />
              </tr></thead>
              <tbody className="divide-y divide-grey-300/70 text-xs">
                {data.data.map((r) => (
                  <tr key={`${r.application_id}-${r.installment_number}`} className={r.overdue ? 'bg-danger-fill/30' : ''}>
                    <td className="py-3 px-4"><div className="font-table-cell-bold text-ink-900">{r.full_name}</div><div className="text-[11px] text-grey-600">{r.employee_id || r.email}</div></td>
                    <td className="py-3 px-4 font-mono text-[11px]">{r.reference}</td>
                    <td className="py-3 px-4">#{r.installment_number}</td>
                    <td className="py-3 px-4">{new Date(r.due_date).toLocaleDateString('en-IN')}</td>
                    <td className="py-3 px-4 text-right font-semibold">{inr(r.total_amount)}</td>
                    <td className="py-3 px-4"><StatusBadge status={r.overdue && r.status !== 'missed' ? 'overdue' : r.status} /></td>
                    <td className="py-3 px-4 text-right"><Link to={`/applications/${r.application_id}`} className="text-blue-700 font-semibold">Open ›</Link></td>
                  </tr>
                ))}
                {data.data.length === 0 && <tr><td colSpan={7} className="py-10 text-center text-grey-600">{view === 'overdue' ? 'Nothing is overdue.' : 'No installments in this view.'}</td></tr>}
              </tbody>
            </table>
          </div>
          {pages > 1 && (
            <div className="flex items-center justify-between px-4 py-3 border-t border-grey-300 text-xs">
              <span>Page {page} of {pages} · {data.total} installments</span>
              <div className="flex gap-2"><button disabled={page <= 1} onClick={() => setPage((p) => p - 1)} className="px-3 py-1 border border-grey-300 rounded disabled:opacity-40">Previous</button><button disabled={page >= pages} onClick={() => setPage((p) => p + 1)} className="px-3 py-1 border border-grey-300 rounded disabled:opacity-40">Next</button></div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
