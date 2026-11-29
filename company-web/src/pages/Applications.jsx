import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import api from '../api';
import StatusBadge from '../components/ui/StatusBadge';

const STATUS_TABS = [
  { id: '', label: 'All' },
  { id: 'submitted', label: 'Submitted' },
  { id: 'under_review', label: 'In review' },
  { id: 'more_information_required', label: 'Info needed' },
  { id: 'approved', label: 'Offer made' },
  { id: 'disbursement_pending', label: 'To disburse' },
  { id: 'disbursed', label: 'Active loans' },
  { id: 'completed', label: 'Repaid' },
  { id: 'rejected', label: 'Rejected' },
  { id: 'withdrawn', label: 'Withdrawn' },
  { id: 'cancelled', label: 'Cancelled' },
];

export default function Applications() {
  const [apps, setApps] = useState([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const user = JSON.parse(localStorage.getItem('user') || '{}');
  const isStaff = user.role === 'corporate_hr';
  const limit = 15;

  function load() {
    setLoading(true);
    const params = new URLSearchParams({ page, limit });
    if (status) params.append('status', status);
    if (query) params.append('search', query);

    api.get(`/api/applications?${params}`)
      .then((r) => {
        setApps(r.data.data || []);
        setTotal(r.data.total || 0);
      })
      .catch((err) => console.error('Error fetching applications:', err))
      .finally(() => setLoading(false));
  }

  useEffect(() => {
    load();
  }, [status, page, query]);

  return (
    <div className="flex flex-col w-full">
      {/* Top Header */}
      <div className="bg-surface-white border-b border-grey-300 px-6 lg:px-8 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 sticky top-16 z-30 shadow-xs">
        <div>
          <div className="flex items-center gap-2">
            <span className="font-label-meta text-grey-600 uppercase text-[10px]">
              {isStaff ? 'Credit Operations' : 'Borrower Portfolio'}
            </span>
            <span className="font-label-meta text-blue-700 bg-blue-100 px-2 py-0.2 rounded font-bold text-[10px]">
              {total} Total Facilities
            </span>
          </div>
          <h1 className="font-headline-md text-ink-900 tracking-tight">
            {isStaff ? 'Applications Queue & Review Pipeline' : 'My Credit Applications'}
          </h1>
          <p className="font-body-dense text-xs text-grey-600">
            {isStaff
              ? 'Multi-stage institutional credit appraisal, covenant screening, and sanction approvals.'
              : 'Track active borrowing facilities, disbursement states, and compliance documentation.'}
          </p>
        </div>

        {!isStaff && (
          <Link
            to="/applications/new"
            className="bg-blue-700 hover:bg-navy-900 text-surface-white px-4 py-2 rounded-lg font-label-field text-xs font-semibold uppercase tracking-wider flex items-center gap-2 shadow-sm transition-all active:scale-95 cursor-pointer self-start sm:self-auto"
          >
            <span className="material-symbols-outlined text-[18px]">add_circle</span>
            <span>New Facility Request</span>
          </Link>
        )}
      </div>

      <div className="px-6 lg:px-8 py-6 space-y-6">
        {/* Filter Strip */}
        <div className="bg-surface-white rounded-xl border border-grey-300/80 p-3 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          {/* Status Tabs */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
            {STATUS_TABS.map((tab) => (
              <button
                key={tab.id}
                onClick={() => {
                  setStatus(tab.id);
                  setPage(1);
                }}
                className={`font-label-field text-xs px-3 py-1.5 rounded-lg whitespace-nowrap transition-colors cursor-pointer ${
                  status === tab.id
                    ? 'bg-blue-700 text-surface-white font-semibold shadow-xs'
                    : 'text-grey-600 hover:bg-grey-100 hover:text-ink-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {isStaff && (
            <form className="flex items-center gap-2" onSubmit={(e) => { e.preventDefault(); setPage(1); setQuery(search.trim()); }}>
              <input aria-label="Search applications" value={search} onChange={(e) => setSearch(e.target.value)}
                placeholder="Reference, name, email or employee ID"
                className="px-3 py-1.5 bg-grey-100 border border-grey-300 rounded-lg text-xs w-64 max-w-full" />
              <button className="px-3 py-1.5 bg-blue-700 text-surface-white rounded-lg text-xs font-semibold">Search</button>
              {query && <button type="button" className="text-xs text-grey-600 underline" onClick={() => { setSearch(''); setQuery(''); setPage(1); }}>Clear</button>}
            </form>
          )}

          <div className="flex items-center gap-2 text-xs text-grey-600 font-label-meta uppercase tracking-wider self-end sm:self-auto">
            <span>Showing {apps.length} of {total}</span>
          </div>
        </div>

        {/* Applications Table Card */}
        <div className="bg-surface-white rounded-xl border border-grey-300/80 shadow-sm overflow-hidden">
          {loading ? (
            <div className="flex flex-col items-center justify-center py-20 gap-3">
              <div className="w-8 h-8 border-3 border-blue-700 border-t-transparent rounded-full animate-spin" />
              <span className="font-label-meta text-grey-600 uppercase text-xs">Querying Facility Queue...</span>
            </div>
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-grey-100 text-ink-700 font-label-meta text-[11px] uppercase tracking-wider border-b border-grey-300">
                      {isStaff && <th className="py-3 px-6">Borrower / Applicant</th>}
                      <th className="py-3 px-4">Reference</th>
                      <th className="py-3 px-4">Facility Purpose</th>
                      <th className="py-3 px-4 text-right">Principal Amount</th>
                      <th className="py-3 px-4 text-center">Tenor</th>
                      <th className="py-3 px-4">Workflow State</th>
                      <th className="py-3 px-4">Logged Date</th>
                      <th className="py-3 px-6 text-right">Appraisal Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-grey-300/70 font-body-dense text-xs">
                    {apps.map((a) => {
                      const initials = (a.customer_name || 'Borrower').slice(0, 2).toUpperCase();
                      const amount = Number(a.loan_amount || 0);

                      return (
                        <tr key={a.id} className="hover:bg-blue-100/30 transition-colors">
                          {isStaff && (
                            <td className="py-3.5 px-6">
                              <div className="flex items-center gap-3">
                                <div className="w-8 h-8 rounded-lg bg-navy-900 text-surface-white flex items-center justify-center font-table-cell-bold text-xs">
                                  {initials}
                                </div>
                                <div className="flex flex-col">
                                  <span className="font-table-cell-bold text-ink-900 text-sm">
                                    {a.customer_name}
                                  </span>
                                  <span className="font-mono text-[11px] text-grey-600">
                                    {a.customer_email}
                                  </span>
                                </div>
                              </div>
                            </td>
                          )}

                          <td className="py-3.5 px-4 font-mono text-[11px] text-grey-600 whitespace-nowrap">{a.reference}</td>

                          <td className="py-3.5 px-4 font-body-dense text-ink-900 font-medium">
                            {a.loan_purpose || 'Working Capital Term'}
                          </td>

                          <td className="py-3.5 px-4 text-right font-display-kpi text-sm font-bold text-ink-900 tabular-nums">
                            ₹{amount.toLocaleString('en-IN')}
                          </td>

                          <td className="py-3.5 px-4 text-center font-table-cell-bold text-grey-600">
                            {a.loan_tenure_months ? `${a.loan_tenure_months} Mo` : '—'}
                          </td>

                          <td className="py-3.5 px-4">
                            <StatusBadge status={a.status} />
                          </td>

                          <td className="py-3.5 px-4 text-grey-600 font-mono text-[11px]">
                            {new Date(a.created_at).toLocaleDateString('en-IN', {
                              day: '2-digit',
                              month: 'short',
                              year: 'numeric',
                            })}
                          </td>

                          <td className="py-3.5 px-6 text-right">
                            <Link
                              to={`/applications/${a.id}`}
                              className="inline-flex items-center gap-1 bg-surface-white hover:bg-grey-100 border border-grey-300 text-blue-700 px-3 py-1 rounded-lg font-label-field font-semibold text-[11px] uppercase transition-colors shadow-xs"
                            >
                              <span>{isStaff ? 'Review Desk' : 'View Facility'}</span>
                              <span className="material-symbols-outlined text-[14px]">arrow_forward</span>
                            </Link>
                          </td>
                        </tr>
                      );
                    })}

                    {apps.length === 0 && (
                      <tr>
                        <td colSpan={isStaff ? 7 : 6} className="py-16 text-center text-grey-600 font-body-dense">
                          No loan applications found matching this status queue.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>

              {/* Pagination Footer */}
              <div className="p-4 bg-grey-100/50 border-t border-grey-300/70 flex items-center justify-between">
                <button
                  disabled={page === 1}
                  onClick={() => setPage((p) => p - 1)}
                  className="px-3 py-1.5 bg-surface-white border border-grey-300 rounded-lg text-xs font-label-field font-semibold text-ink-900 hover:bg-grey-100 disabled:opacity-40 transition-colors cursor-pointer"
                >
                  ‹ Previous Page
                </button>
                <span className="font-table-cell-bold text-xs text-grey-600">
                  Page {page} of {Math.max(1, Math.ceil(total / limit))}
                </span>
                <button
                  disabled={apps.length < limit || page * limit >= total}
                  onClick={() => setPage((p) => p + 1)}
                  className="px-3 py-1.5 bg-surface-white border border-grey-300 rounded-lg text-xs font-label-field font-semibold text-ink-900 hover:bg-grey-100 disabled:opacity-40 transition-colors cursor-pointer"
                >
                  Next Page ›
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
