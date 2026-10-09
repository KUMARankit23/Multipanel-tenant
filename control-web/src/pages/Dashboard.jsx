import { useState, useEffect } from 'react';
import api from '../api';

function StatCard({ icon, label, value, color }) {
  const colors = {
    indigo: 'bg-indigo-50 text-indigo-600',
    green:  'bg-emerald-50 text-emerald-600',
    amber:  'bg-amber-50 text-amber-600',
    red:    'bg-red-50 text-red-600',
    blue:   'bg-blue-50 text-blue-600',
    purple: 'bg-purple-50 text-purple-600',
  };
  return (
    <div className="bg-white rounded-xl border border-slate-200 p-5 hover:shadow-md transition-shadow">
      <div className="flex items-center justify-between mb-3">
        <div className={`w-10 h-10 rounded-lg flex items-center justify-center text-lg ${colors[color]}`}>{icon}</div>
      </div>
      <div className="text-2xl font-bold text-slate-800">{value ?? '—'}</div>
      <div className="text-xs text-slate-500 font-medium mt-1">{label}</div>
    </div>
  );
}

const STATUS_BADGE = {
  active:    'bg-emerald-100 text-emerald-700',
  suspended: 'bg-red-100 text-red-700',
};

export default function Dashboard() {
  const [global, setGlobal] = useState(null);
  const [companies, setCompanies] = useState([]);
  const [loading, setLoading] = useState(true);

  function load() {
    setLoading(true);
    Promise.all([api.get('/api/dashboard/global'), api.get('/api/dashboard/companies')])
      .then(([g, c]) => { setGlobal(g.data); setCompanies(c.data); })
      .finally(() => setLoading(false));
  }

  useEffect(load, []);

  if (loading) return (
    <div className="flex items-center justify-center h-64">
      <div className="w-8 h-8 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin"/>
    </div>
  );

  return (
    <div>
      {/* Topbar */}
      <div className="bg-white border-b border-slate-200 px-8 py-4 flex justify-between items-center sticky top-0 z-40">
        <div>
          <h1 className="text-lg font-bold text-slate-800">Dashboard</h1>
          <p className="text-xs text-slate-500">Overview of all corporate loan partners</p>
        </div>
        <button onClick={load} className="flex items-center gap-2 text-sm text-slate-600 hover:text-indigo-600 border border-slate-200 px-3 py-1.5 rounded-lg hover:bg-indigo-50 transition-colors">
          ↻ Refresh
        </button>
      </div>

      <div className="p-8">
        {/* Global Stats */}
        {global && (
          <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-7 gap-4 mb-8">
            <StatCard icon="🏢" label="Total Companies"    value={global.total_companies}     color="indigo" />
            <StatCard icon="✅" label="Active"             value={global.active_companies}    color="green"  />
            <StatCard icon="⏸"  label="Suspended"         value={global.suspended_companies} color="amber"  />
            <StatCard icon="📄" label="Total Applications" value={global.total_applications}  color="blue"   />
            <StatCard icon="⏳" label="Pending"            value={global.pending_applications}color="amber"  />
            <StatCard icon="✔" label="Approved"           value={global.approved_applications}color="green" />
            <StatCard icon="✗"  label="Rejected"          value={global.rejected_applications}color="red"   />
          </div>
        )}

        {/* Company-wise table */}
        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
            <div>
              <h2 className="font-semibold text-slate-800">Partner Companies</h2>
              <p className="text-xs text-slate-500 mt-0.5">Live statistics per company</p>
            </div>
            <span className="text-xs text-slate-400 bg-slate-100 px-2 py-1 rounded-full">{companies.length} companies</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-100">
                  {['Company', 'Status', 'Employees', 'Total Apps', 'Pending', 'Approved', 'Rejected', 'Approval Rate'].map(h => (
                    <th key={h} className="px-5 py-3 text-left text-xs font-semibold text-slate-500 uppercase tracking-wider">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50">
                {companies.map(c => {
                  const rate = c.total_applications > 0
                    ? Math.round((c.approved_applications / c.total_applications) * 100) : 0;
                  return (
                    <tr key={c.id} className="hover:bg-slate-50 transition-colors">
                      <td className="px-5 py-4">
                        <div className="font-semibold text-slate-800 text-sm">{c.name}</div>
                        <div className="text-xs text-slate-400">{c.admin_email}</div>
                      </td>
                      <td className="px-5 py-4">
                        <span className={`text-xs font-semibold px-2.5 py-1 rounded-full ${STATUS_BADGE[c.status] || 'bg-slate-100 text-slate-600'}`}>
                          {c.status}
                        </span>
                      </td>
                      <td className="px-5 py-4 text-sm font-semibold text-slate-700">{c.total_customers}</td>
                      <td className="px-5 py-4 text-sm font-semibold text-slate-700">{c.total_applications}</td>
                      <td className="px-5 py-4 text-sm font-semibold text-amber-600">{c.pending_applications}</td>
                      <td className="px-5 py-4 text-sm font-semibold text-emerald-600">{c.approved_applications}</td>
                      <td className="px-5 py-4 text-sm font-semibold text-red-500">{c.rejected_applications}</td>
                      <td className="px-5 py-4">
                        <div className="flex items-center gap-2">
                          <div className="flex-1 bg-slate-100 rounded-full h-1.5 w-16">
                            <div className="bg-emerald-500 h-1.5 rounded-full" style={{width:`${rate}%`}}/>
                          </div>
                          <span className="text-xs font-semibold text-slate-600">{rate}%</span>
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {companies.length === 0 && (
                  <tr><td colSpan={8} className="px-5 py-12 text-center text-slate-400">No companies registered yet</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
