import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import api from '../api';
import EmployeeDashboard from './EmployeeDashboard';

const STATUS_BADGE = {
  draft: 'bg-grey-100 text-grey-700',
  submitted: 'bg-info-fill text-info-text',
  under_review: 'bg-warning-fill text-warning-text',
  more_information_required: 'bg-warning-fill text-warning-text',
  approved: 'bg-success-fill text-success-text',
  rejected: 'bg-danger-fill text-danger-text',
};

const STATUS_ICON = {
  draft: 'description',
  submitted: 'send',
  under_review: 'hourglass_top',
  more_information_required: 'info',
  approved: 'check_circle',
  rejected: 'cancel',
};

// Employees get their own dashboard; this component is the Corporate HR dashboard.
function StaffDashboard() {
  const [summary, setSummary] = useState(null);
  const [recent, setRecent] = useState([]);
  const [headcount, setHeadcount] = useState(null);
  const [loading, setLoading] = useState(true);
  const user = JSON.parse(localStorage.getItem('user') || '{}');
  const isStaff = user.role === 'corporate_hr';

  useEffect(() => {
    const tasks = [api.get('/api/applications?limit=5')];
    if (isStaff) tasks.push(api.get('/api/reports/summary'), api.get('/api/employees/summary'));
    Promise.all(tasks)
      .then(([a, s, h]) => {
        setRecent(a.data.data || []);
        if (s) setSummary(s.data);
        if (h) setHeadcount(h.data);
      })
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-blue-50 to-indigo-50">
        <div className="text-center">
          <div className="w-16 h-16 border-4 border-blue-600 border-t-transparent rounded-full animate-spin mx-auto mb-4"></div>
          <p className="font-headline-md text-blue-700 text-xl font-bold">Loading Dashboard...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-grey-50 via-surface-white to-blue-50">
      {/* Hero Header */}
      <div className="relative overflow-hidden bg-gradient-to-r from-blue-700 via-indigo-700 to-blue-800 px-6 lg:px-8 py-12 lg:py-16 shadow-lg">
        {/* Animated background shapes */}
        <div className="absolute inset-0 overflow-hidden">
          <div className="absolute -top-40 -right-40 w-80 h-80 bg-blue-600/20 rounded-full blur-3xl animate-pulse" />
          <div className="absolute -bottom-40 -left-40 w-80 h-80 bg-indigo-600/20 rounded-full blur-3xl animate-pulse" style={{ animationDelay: '1s' }} />
        </div>

        <div className="relative z-10">
          <div className="flex items-center justify-between mb-6">
            <div>
              <div className="inline-flex items-center gap-2 bg-surface-white/20 border border-surface-white/50 text-surface-white text-xs font-semibold px-3 py-1.5 rounded-full mb-4 backdrop-blur-sm">
                <span className="w-2 h-2 rounded-full bg-success-text animate-pulse" />
                Welcome
              </div>
              <h1 className="font-headline-lg text-3xl lg:text-4xl font-bold text-surface-white tracking-tight mb-2">
                {isStaff ? '💼 Loan Dashboard' : `Welcome back, ${user.full_name?.split(' ')[0] || 'Employee'}!`}
              </h1>
              <p className="font-body-default text-surface-white/80 text-sm lg:text-base">
                {isStaff
                  ? 'Manage and review employee loan applications'
                  : 'Track your loan applications and manage your account'}
              </p>
            </div>
          </div>
        </div>
      </div>

      <div className="px-6 lg:px-8 py-8">
        {/* Staff Stats Grid */}
        {isStaff && summary && (
          <div className="mb-8">
            <h3 className="font-label-field text-ink-900 text-xs font-semibold uppercase tracking-wider mb-4">
              Quick Statistics
            </h3>
            <div className="grid grid-cols-2 md:grid-cols-4 xl:grid-cols-6 gap-4">
              {[
                {
                  label: 'Total',
                  value: summary.applications?.total,
                  icon: 'list',
                  color: 'from-blue-600 to-blue-700',
                  textColor: 'text-blue-700',
                },
                {
                  label: 'Submitted',
                  value: summary.applications?.submitted,
                  icon: 'send',
                  color: 'from-cyan-600 to-cyan-700',
                  textColor: 'text-cyan-700',
                },
                {
                  label: 'In Review',
                  value: summary.applications?.under_review,
                  icon: 'hourglass_top',
                  color: 'from-amber-600 to-amber-700',
                  textColor: 'text-amber-700',
                },
                {
                  label: 'Approved',
                  value: summary.applications?.approved,
                  icon: 'check_circle',
                  color: 'from-green-600 to-green-700',
                  textColor: 'text-green-700',
                },
                {
                  label: 'Rejected',
                  value: summary.applications?.rejected,
                  icon: 'cancel',
                  color: 'from-red-600 to-red-700',
                  textColor: 'text-red-700',
                },
                {
                  label: 'Awaiting Acceptance',
                  value: summary.applications?.awaiting_acceptance,
                  icon: 'handshake',
                  color: 'from-teal-600 to-teal-700',
                  textColor: 'text-teal-700',
                },
                {
                  label: 'To Disburse',
                  value: summary.applications?.awaiting_disbursement,
                  icon: 'account_balance_wallet',
                  color: 'from-indigo-600 to-indigo-700',
                  textColor: 'text-indigo-700',
                },
                {
                  label: 'Overdue Installments',
                  value: summary.book?.overdue_installments,
                  icon: 'warning',
                  color: 'from-red-600 to-red-700',
                  textColor: 'text-red-700',
                },
                {
                  label: 'Needs Info',
                  value: summary.applications?.more_info_required,
                  icon: 'info',
                  color: 'from-orange-500 to-orange-600',
                  textColor: 'text-orange-700',
                },
                {
                  label: 'Active Employees',
                  value: headcount ? headcount.active : summary.total_customers,
                  icon: 'group',
                  color: 'from-purple-600 to-purple-700',
                  textColor: 'text-purple-700',
                },
                {
                  label: 'Pending Invites',
                  value: headcount?.pending_invitations,
                  icon: 'mail',
                  color: 'from-slate-500 to-slate-600',
                  textColor: 'text-slate-700',
                },
              ].map((stat) => (
                <div
                  key={stat.label}
                  className="bg-gradient-to-br from-surface-white to-grey-50 rounded-xl p-4 border border-grey-300/50 shadow-sm hover:shadow-md transition-all hover:border-grey-400"
                >
                  <div className={`inline-flex items-center justify-center w-10 h-10 rounded-lg bg-gradient-to-br ${stat.color} mb-3`}>
                    <span className={`material-symbols-outlined text-surface-white text-[18px]`}>{stat.icon}</span>
                  </div>
                  <div className={`font-display-kpi ${stat.textColor} leading-none mb-1`}>{stat.value ?? 0}</div>
                  <div className="font-label-meta text-grey-600 text-[10px] uppercase">{stat.label}</div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Recent Applications Table */}
        <div className="bg-surface-white rounded-2xl border border-grey-300/50 shadow-lg overflow-hidden hover:shadow-xl transition-shadow">
          <div className="px-6 lg:px-8 py-5 border-b border-grey-300/50 flex items-center justify-between bg-gradient-to-r from-surface-white to-grey-50">
            <div>
              <h2 className="font-label-field text-ink-900 text-sm font-semibold uppercase tracking-wider">
                {isStaff ? 'Recent Applications' : 'My Applications'}
              </h2>
              <p className="font-body-dense text-grey-600 text-[11px] mt-0.5">
                {recent.length} application{recent.length !== 1 ? 's' : ''}
              </p>
            </div>
            <Link to="/applications" className="font-label-field text-blue-700 hover:text-blue-800 text-xs font-semibold uppercase flex items-center gap-1 transition-colors">
              View all
              <span className="material-symbols-outlined text-[14px]">arrow_forward</span>
            </Link>
          </div>

          {recent.length === 0 ? (
            <div className="py-20 px-6 text-center">
              <div className="w-16 h-16 rounded-full bg-grey-100 flex items-center justify-center mx-auto mb-4">
                <span className="material-symbols-outlined text-4xl text-grey-400">folder_open</span>
              </div>
              <p className="font-body-dense text-grey-600 text-sm font-semibold mb-2">No applications yet</p>
              <p className="font-body-dense text-grey-500 text-xs mb-4">
                {!isStaff && 'Start by creating your first loan application'}
              </p>
              {!isStaff && (
                <Link
                  to="/applications/new"
                  className="inline-flex items-center gap-2 bg-blue-700 hover:bg-blue-800 text-surface-white px-4 py-2 rounded-lg font-label-field text-xs font-semibold transition-all"
                >
                  <span className="material-symbols-outlined text-[14px]">add</span>
                  Create Application
                </Link>
              )}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="bg-grey-50 border-b border-grey-300/50">
                    {[
                      isStaff && 'Employee',
                      'Loan Purpose',
                      'Amount',
                      'Tenure',
                      'Status',
                      'Applied',
                      'Action',
                    ]
                      .filter(Boolean)
                      .map((header) => (
                        <th
                          key={header}
                          className="px-6 py-3 text-left font-label-meta text-grey-700 text-[10px] uppercase tracking-wider"
                        >
                          {header}
                        </th>
                      ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-grey-300/50">
                  {recent.map((app) => (
                    <tr key={app.id} className="hover:bg-grey-50/50 transition-colors">
                      {isStaff && (
                        <td className="px-6 py-4">
                          <div className="flex items-center gap-3">
                            <div className="w-10 h-10 rounded-full bg-blue-100 flex items-center justify-center font-table-cell-bold text-blue-700 text-xs flex-shrink-0">
                              {app.customer_name?.split(' ').map(n => n[0]).join('').slice(0, 2)}
                            </div>
                            <div className="min-w-0">
                              <div className="font-table-cell-bold text-ink-900 text-xs">{app.customer_name}</div>
                              <div className="font-body-dense text-grey-600 text-[10px] truncate">{app.customer_email}</div>
                            </div>
                          </div>
                        </td>
                      )}
                      <td className="px-6 py-4 font-body-dense text-ink-900 text-xs">{app.loan_purpose}</td>
                      <td className="px-6 py-4 font-table-cell-bold text-ink-900 text-xs">
                        ₹{Number(app.loan_amount).toLocaleString()}
                      </td>
                      <td className="px-6 py-4 font-body-dense text-grey-700 text-xs">
                        {app.loan_tenure_months} months @ {app.interest_rate}%
                      </td>
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-1.5">
                          <span className={`material-symbols-outlined text-[14px]`}>{STATUS_ICON[app.status]}</span>
                          <span className={`font-label-field text-[10px] font-bold px-2.5 py-1 rounded-lg ${STATUS_BADGE[app.status]}`}>
                            {app.status.replace(/_/g, ' ')}
                          </span>
                        </div>
                      </td>
                      <td className="px-6 py-4 font-body-dense text-grey-600 text-xs">
                        {new Date(app.created_at).toLocaleDateString('en-IN', {
                          year: 'numeric',
                          month: 'short',
                          day: 'numeric',
                        })}
                      </td>
                      <td className="px-6 py-4">
                        <Link
                          to={`/applications/${app.id}`}
                          className="inline-flex items-center gap-1 font-label-field text-blue-700 hover:text-blue-800 text-xs font-semibold transition-colors hover:underline"
                        >
                          View
                          <span className="material-symbols-outlined text-[12px]">arrow_forward</span>
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Mobile CTA */}
        {!isStaff && (
          <div className="lg:hidden mt-8 fixed bottom-6 left-6 right-6 z-40">
            <Link
              to="/applications/new"
              className="block w-full bg-gradient-to-r from-blue-700 to-indigo-700 text-surface-white py-3 rounded-lg font-label-field text-sm font-semibold text-center flex items-center justify-center gap-2 shadow-lg active:scale-95 transition-transform"
            >
              <span className="material-symbols-outlined">add_circle</span>
              Apply for Loan
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}

export default function Dashboard() {
  const user = JSON.parse(localStorage.getItem('user') || '{}');
  return user.role === 'corporate_hr' ? <StaffDashboard /> : <EmployeeDashboard />;
}
