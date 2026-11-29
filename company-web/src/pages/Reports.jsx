import { useState, useEffect } from 'react';
import api from '../api';

const STATUS_STYLE = {
  submitted: 'bg-info-fill text-info-text',
  under_review: 'bg-warning-fill text-warning-text',
  more_information_required: 'bg-warning-fill text-warning-text',
  approved: 'bg-success-fill text-success-text',
  disbursement_pending: 'bg-info-fill text-info-text',
  disbursed: 'bg-success-fill text-success-text',
  completed: 'bg-success-fill text-success-text',
  rejected: 'bg-danger-fill text-danger-text',
  withdrawn: 'bg-grey-100 text-grey-600',
  cancelled: 'bg-danger-fill text-danger-text',
};

const inr = (n) => (n === null || n === undefined ? '—' : `₹${Number(n).toLocaleString('en-IN')}`);
const pct = (n) => (n === null || n === undefined ? '—' : `${n}%`);

export default function Reports() {
  const [summary, setSummary] = useState(null);
  const [apps, setApps] = useState([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [exporting, setExporting] = useState(false);
  const [filters, setFilters] = useState({ from: '', to: '', status: '' });

  const query = (f, extra = {}) => {
    const p = new URLSearchParams(extra);
    Object.entries(f).forEach(([k, v]) => v && p.append(k, v));
    return p.toString();
  };

  function load(f = filters) {
    setLoading(true); setError('');
    Promise.all([
      api.get(`/api/reports/summary?${query({ from: f.from, to: f.to })}`),
      api.get(`/api/reports/applications?${query(f, { limit: 50 })}`),
    ]).then(([s, a]) => {
      setSummary(s.data);
      setApps(a.data.data || []);
      setTotal(a.data.total || 0);
    }).catch((err) => setError(err.response?.data?.error || 'Could not load the report'))
      .finally(() => setLoading(false));
  }

  useEffect(() => { load(); }, []);

  async function exportCsv() {
    setExporting(true); setError('');
    try {
      const r = await api.get(`/api/reports/applications/export?${query(filters)}`, { responseType: 'blob' });
      const url = URL.createObjectURL(r.data);
      const a = document.createElement('a');
      a.href = url; a.download = 'applications.csv'; a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      // blob responses hide the JSON error body; fall back to a generic message
      setError(err.response?.status === 413 ? 'Too many rows to export; narrow the date range.' : 'Export failed');
    } finally { setExporting(false); }
  }

  const m = summary?.metrics;
  const maxMonth = Math.max(1, ...(summary?.trend || []).map((t) => t.submitted));

  const cards = summary && [
    { label: 'Applications', value: summary.applications.total },
    { label: 'Approval rate', value: pct(m.approval_rate), hint: `${summary.applications.approved} approved of ${m.decided} decided` },
    { label: 'Rejection rate', value: pct(m.rejection_rate), hint: `${summary.applications.rejected} rejected of ${m.decided} decided` },
    { label: 'Amount requested', value: inr(m.requested_amount), hint: `${inr(m.requested_amount_on_approved)} on approved applications` },
    { label: 'Approved amount recorded', value: inr(m.approved_amount), hint: m.approved_amount === null ? 'None recorded yet' : undefined },
    { label: 'Disbursed (confirmed)', value: inr(m.disbursed_amount), hint: `${summary.applications.disbursed} active, ${summary.applications.completed} repaid` },
    { label: 'Outstanding principal', value: inr(summary.book.outstanding_principal), hint: `${summary.book.active_loans} active loan(s); ${inr(summary.book.collected)} collected` },
    { label: 'Overdue', value: summary.book.overdue_installments, hint: `${inr(summary.book.overdue_amount)} past due` },
    { label: 'Employee participation', value: pct(m.participation_rate), hint: `${m.participating_employees} of ${m.active_employees} active employees applied` },
  ];

  const statusRows = summary && [
    ['submitted', summary.applications.submitted], ['under_review', summary.applications.under_review],
    ['more_information_required', summary.applications.more_info_required], ['approved', summary.applications.awaiting_acceptance],
    ['disbursement_pending', summary.applications.awaiting_disbursement], ['disbursed', summary.applications.disbursed],
    ['completed', summary.applications.completed], ['rejected', summary.applications.rejected],
    ['withdrawn', summary.applications.withdrawn], ['cancelled', summary.applications.cancelled],
  ];

  return (
    <div className="flex flex-col w-full">
      <div className="bg-surface-white border-b border-grey-300 px-6 lg:px-8 py-4 sticky top-16 z-30 shadow-xs flex items-center justify-between gap-4">
        <h1 className="font-headline-md text-ink-900">Reports</h1>
        <button onClick={exportCsv} disabled={exporting}
          className="px-4 py-2 border border-blue-700 text-blue-700 hover:bg-blue-100 rounded-lg text-xs font-semibold disabled:opacity-50">
          {exporting ? 'Preparing...' : 'Export CSV'}
        </button>
      </div>

      <div className="px-6 lg:px-8 py-6 space-y-6">
        <form className="bg-surface-white rounded-xl border border-grey-300/80 p-4 shadow-sm grid grid-cols-1 md:grid-cols-5 gap-3 items-end"
          onSubmit={(e) => { e.preventDefault(); load(); }}>
          <label className="text-[11px] font-semibold uppercase text-ink-900">From
            <input type="date" value={filters.from} onChange={(e) => setFilters((f) => ({ ...f, from: e.target.value }))}
              className="mt-1 w-full px-3 py-2 bg-grey-100 border border-grey-300 rounded-lg text-xs font-normal" /></label>
          <label className="text-[11px] font-semibold uppercase text-ink-900">To
            <input type="date" value={filters.to} onChange={(e) => setFilters((f) => ({ ...f, to: e.target.value }))}
              className="mt-1 w-full px-3 py-2 bg-grey-100 border border-grey-300 rounded-lg text-xs font-normal" /></label>
          <label className="text-[11px] font-semibold uppercase text-ink-900">Status
            <select value={filters.status} onChange={(e) => setFilters((f) => ({ ...f, status: e.target.value }))}
              className="mt-1 w-full px-3 py-2 bg-grey-100 border border-grey-300 rounded-lg text-xs font-normal">
              <option value="">All submitted</option>
              {Object.keys(STATUS_STYLE).map((s) => <option key={s} value={s}>{s.replace(/_/g, ' ')}</option>)}
            </select></label>
          <button className="bg-blue-700 hover:bg-navy-900 text-surface-white py-2 rounded-lg text-xs uppercase font-semibold">Apply</button>
          <button type="button" className="py-2 border border-grey-300 hover:bg-grey-100 rounded-lg text-xs text-grey-600"
            onClick={() => { const cleared = { from: '', to: '', status: '' }; setFilters(cleared); load(cleared); }}>Clear</button>
        </form>

        {error && <div role="alert" className="bg-danger-fill text-danger-text text-xs p-3 rounded-lg">{error}</div>}

        {loading ? (
          <div className="flex items-center justify-center py-20"><div className="w-8 h-8 border-3 border-blue-700 border-t-transparent rounded-full animate-spin" /></div>
        ) : summary && (
          <>
            <p className="text-[11px] text-grey-600">Draft applications are private to the employee and are not included in any figure or export. Rates use decided (approved + rejected) applications.</p>
            <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4">
              {cards.map((c) => (
                <div key={c.label} className="bg-surface-white rounded-xl border border-grey-300 p-4 shadow-sm">
                  <div className="text-[10px] uppercase text-grey-600 font-label-meta">{c.label}</div>
                  <div className="font-display-kpi text-ink-900 mt-2">{c.value}</div>
                  {c.hint && <div className="text-[10px] text-grey-600 mt-1">{c.hint}</div>}
                </div>
              ))}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="bg-surface-white rounded-xl border border-grey-300 p-5 shadow-sm">
                <div className="font-label-field text-ink-900 font-semibold mb-3">Status distribution</div>
                {summary.applications.total === '0' || Number(summary.applications.total) === 0 ? (
                  <p className="text-xs text-grey-600">No submitted applications in this period.</p>
                ) : (
                  <div className="space-y-2">
                    {statusRows.map(([s, n]) => (
                      <div key={s} className="flex items-center gap-3 text-xs">
                        <span className={`w-40 shrink-0 px-2 py-0.5 rounded font-bold uppercase text-[10px] ${STATUS_STYLE[s]}`}>{s.replace(/_/g, ' ')}</span>
                        <div className="flex-1 bg-grey-100 rounded-full h-2 overflow-hidden" aria-hidden="true">
                          <div className="bg-blue-600 h-full" style={{ width: `${(Number(n) / Number(summary.applications.total)) * 100}%` }} />
                        </div>
                        <span className="w-8 text-right font-table-cell-bold">{n}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="bg-surface-white rounded-xl border border-grey-300 p-5 shadow-sm">
                <div className="font-label-field text-ink-900 font-semibold mb-1">Applications by month</div>
                <p className="text-[10px] text-grey-600 mb-3">Grouped by the month an application was created; outcome is its current status.</p>
                {summary.trend.length === 0 ? (
                  <p className="text-xs text-grey-600">No applications in this period.</p>
                ) : (
                  <table className="w-full text-xs">
                    <thead><tr className="text-left text-grey-600 uppercase text-[10px]"><th className="pb-2">Month</th><th className="pb-2 w-1/3">Submitted</th><th className="pb-2 text-right">Approved</th><th className="pb-2 text-right">Rejected</th><th className="pb-2 text-right">Requested</th></tr></thead>
                    <tbody className="divide-y divide-grey-300/60">
                      {summary.trend.map((t) => (
                        <tr key={t.month}>
                          <td className="py-1.5">{t.month}</td>
                          <td className="py-1.5"><div className="flex items-center gap-2"><div className="bg-blue-600 h-2 rounded" style={{ width: `${(t.submitted / maxMonth) * 100}%`, minWidth: 4 }} aria-hidden="true" /><span>{t.submitted}</span></div></td>
                          <td className="py-1.5 text-right text-success-text">{t.approved}</td>
                          <td className="py-1.5 text-right text-danger-text">{t.rejected}</td>
                          <td className="py-1.5 text-right">{inr(t.requested_amount)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </div>

            <div className="bg-surface-white rounded-xl border border-grey-300/80 shadow-sm overflow-hidden">
              <div className="px-6 py-4 border-b border-grey-300/70 font-label-field text-ink-900 font-semibold">
                Applications (showing {apps.length} of {total})
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm border-collapse">
                  <thead>
                    <tr className="bg-grey-100 text-ink-700 text-[11px] uppercase tracking-wider border-b border-grey-300">
                      <th className="py-3 px-6">Employee</th><th className="py-3 px-4">Purpose</th><th className="py-3 px-4 text-right">Amount</th>
                      <th className="py-3 px-4">Status</th><th className="py-3 px-4">Applied</th><th className="py-3 px-6">Decided</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-grey-300/70 text-xs">
                    {apps.map((a) => (
                      <tr key={a.id} className="hover:bg-blue-100/30">
                        <td className="py-3 px-6"><div className="font-table-cell-bold text-ink-900">{a.customer_name}</div><div className="text-grey-600 text-[11px]">{a.customer_email}</div></td>
                        <td className="py-3 px-4 text-ink-900">{a.loan_purpose}</td>
                        <td className="py-3 px-4 text-right font-table-cell-bold">{inr(a.loan_amount)}</td>
                        <td className="py-3 px-4"><span className={`inline-flex px-2.5 py-0.5 rounded-lg text-xs font-bold uppercase ${STATUS_STYLE[a.status] || 'bg-grey-100 text-grey-600'}`}>{a.status.replace(/_/g, ' ')}</span></td>
                        <td className="py-3 px-4 text-grey-600">{new Date(a.created_at).toLocaleDateString('en-IN')}</td>
                        <td className="py-3 px-6 text-grey-600">{a.decided_at ? new Date(a.decided_at).toLocaleDateString('en-IN') : '—'}</td>
                      </tr>
                    ))}
                    {apps.length === 0 && <tr><td colSpan={6} className="py-8 text-center text-grey-600">No applications found</td></tr>}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
