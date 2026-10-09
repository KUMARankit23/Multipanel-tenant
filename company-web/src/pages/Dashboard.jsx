import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import api from '../api';

const STATUS_BADGE = {
  draft:     'bg-slate-100 text-slate-600',
  submitted: 'bg-blue-100 text-blue-700',
  under_review: 'bg-amber-100 text-amber-700',
  more_information_required: 'bg-purple-100 text-purple-700',
  approved:  'bg-emerald-100 text-emerald-700',
  rejected:  'bg-red-100 text-red-700',
};

export default function Dashboard() {
  const [summary, setSummary] = useState(null);
  const [recent, setRecent] = useState([]);
  const [loading, setLoading] = useState(true);
  const user = JSON.parse(localStorage.getItem('user') || '{}');
  const isStaff = ['company_admin','manager','officer','viewer'].includes(user.role);

  useEffect(() => {
    const tasks = [api.get('/api/applications?limit=5')];
    if (isStaff) tasks.push(api.get('/api/reports/summary'));
    Promise.all(tasks).then(([a, s]) => {
      setRecent(a.data.data || []);
      if (s) setSummary(s.data);
    }).finally(() => setLoading(false));
  }, []);

  if (loading) return <div className="flex justify-center items-center h-64"><div className="w-8 h-8 border-2 border-sky-500 border-t-transparent rounded-full animate-spin"/></div>;

  return (
    <div>
      <div className="bg-white border-b border-slate-200 px-7 py-4 sticky top-0 z-40 flex justify-between items-center">
        <div>
          <h1 className="text-lg font-bold text-slate-800">
            {isStaff ? 'Loan Dashboard' : `Welcome, ${user.name?.split(' ')[0]}`}
          </h1>
          <p className="text-xs text-slate-400">{isStaff ? 'All employee loan applications' : 'Your employee loan account'}</p>
        </div>
        {!isStaff && (
          <Link to="/applications/new" className="bg-sky-600 text-white px-4 py-2 rounded-lg text-sm font-semibold hover:bg-sky-700 flex items-center gap-2">
            + Apply for Loan
          </Link>
        )}
      </div>

      <div className="p-7">
        {/* Employee profile card */}
        {!isStaff && user && (
          <div className="bg-gradient-to-r from-sky-600 to-indigo-600 rounded-2xl p-5 mb-6 text-white">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sky-200 text-xs font-medium mb-1">Employee Loan Account</p>
                <h2 className="text-xl font-bold">{user.name}</h2>
                <p className="text-sky-200 text-sm mt-0.5">{user.email}</p>
              </div>
              <div className="w-14 h-14 bg-white/20 rounded-xl flex items-center justify-center text-2xl font-bold">
                {user.name?.split(' ').map(n=>n[0]).join('').toUpperCase().slice(0,2)}
              </div>
            </div>
            <div className="mt-4 pt-4 border-t border-white/20 flex gap-6">
              <Link to="/applications/new" className="text-sm font-semibold bg-white/20 hover:bg-white/30 px-3 py-1.5 rounded-lg transition-colors">
                📋 New Application
              </Link>
              <Link to="/applications" className="text-sm font-semibold bg-white/20 hover:bg-white/30 px-3 py-1.5 rounded-lg transition-colors">
                📄 My Applications
              </Link>
            </div>
          </div>
        )}

        {/* Staff stats */}
        {isStaff && summary && (
          <div className="grid grid-cols-3 md:grid-cols-6 gap-4 mb-6">
            {[
              { label:'Total',      value: summary.applications?.total,              color:'text-slate-800',   bg:'bg-slate-50'    },
              { label:'Submitted',  value: summary.applications?.submitted,          color:'text-blue-600',    bg:'bg-blue-50'     },
              { label:'In Review',  value: summary.applications?.under_review,       color:'text-amber-600',   bg:'bg-amber-50'    },
              { label:'Approved',   value: summary.applications?.approved,           color:'text-emerald-600', bg:'bg-emerald-50'  },
              { label:'Rejected',   value: summary.applications?.rejected,           color:'text-red-500',     bg:'bg-red-50'      },
              { label:'Employees',  value: summary.total_customers,                  color:'text-indigo-600',  bg:'bg-indigo-50'   },
            ].map(s => (
              <div key={s.label} className={`${s.bg} rounded-xl p-4 border border-slate-100`}>
                <div className={`text-2xl font-bold ${s.color}`}>{s.value ?? 0}</div>
                <div className="text-xs text-slate-500 mt-1">{s.label}</div>
              </div>
            ))}
          </div>
        )}

        {/* Recent applications */}
        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
            <h2 className="font-semibold text-slate-800">{isStaff ? 'Recent Applications' : 'My Applications'}</h2>
            <Link to="/applications" className="text-xs text-sky-600 hover:underline font-medium">View all →</Link>
          </div>
          {recent.length === 0 ? (
            <div className="py-16 text-center">
              <div className="text-4xl mb-3">📄</div>
              <p className="text-slate-500 font-medium">No applications yet</p>
              {!isStaff && <Link to="/applications/new" className="text-sky-600 text-sm hover:underline mt-1 block">Apply for your first loan →</Link>}
            </div>
          ) : (
            <table className="w-full">
              <thead><tr className="bg-slate-50 border-b border-slate-100">
                {[isStaff && 'Employee','Loan Purpose','Amount','Type','Status','Applied',''].filter(Boolean).map(h => (
                  <th key={h} className="px-5 py-3 text-left text-xs font-semibold text-slate-400 uppercase tracking-wider">{h}</th>
                ))}
              </tr></thead>
              <tbody className="divide-y divide-slate-50">
                {recent.map(a => (
                  <tr key={a.id} className="hover:bg-slate-50">
                    {isStaff && <td className="px-5 py-3.5"><div className="font-medium text-sm text-slate-800">{a.customer_name}</div><div className="text-xs text-slate-400">{a.customer_email}</div></td>}
                    <td className="px-5 py-3.5 text-sm text-slate-700">{a.loan_purpose}</td>
                    <td className="px-5 py-3.5 text-sm font-semibold text-slate-800">₹{Number(a.loan_amount).toLocaleString()}</td>
                    <td className="px-5 py-3.5"><span className="text-xs bg-slate-100 text-slate-600 px-2 py-0.5 rounded-full capitalize">{a.loan_type || 'personal'}</span></td>
                    <td className="px-5 py-3.5"><span className={`text-xs font-semibold px-2.5 py-1 rounded-full capitalize ${STATUS_BADGE[a.status]}`}>{a.status?.replace(/_/g,' ')}</span></td>
                    <td className="px-5 py-3.5 text-xs text-slate-400">{new Date(a.created_at).toLocaleDateString()}</td>
                    <td className="px-5 py-3.5"><Link to={`/applications/${a.id}`} className="text-xs text-sky-600 hover:underline font-medium">View →</Link></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}
