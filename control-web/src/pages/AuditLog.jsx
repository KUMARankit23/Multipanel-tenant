import { useState, useEffect } from 'react';
import api from '../api';

const ACTION_COLORS = {
  COMPANY_CREATED:   'bg-emerald-100 text-emerald-700',
  COMPANY_SUSPENDED: 'bg-red-100 text-red-700',
  COMPANY_RESUMED:   'bg-blue-100 text-blue-700',
  COMPANY_UPDATED:   'bg-amber-100 text-amber-700',
  SUPER_ADMIN_LOGIN: 'bg-indigo-100 text-indigo-700',
};

export default function AuditLog() {
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filters, setFilters] = useState({ action: '', from: '', to: '' });

  function load() {
    setLoading(true);
    const p = new URLSearchParams();
    if (filters.action) p.append('action', filters.action);
    if (filters.from)   p.append('from', filters.from);
    if (filters.to)     p.append('to', filters.to);
    api.get(`/api/audit?${p}`).then(r => setLogs(r.data.data || [])).finally(() => setLoading(false));
  }

  useEffect(load, []);

  return (
    <div>
      <div className="bg-white border-b border-slate-200 px-8 py-4 sticky top-0 z-40">
        <h1 className="text-lg font-bold text-slate-800">Audit Log</h1>
        <p className="text-xs text-slate-500">All Super Admin actions are recorded here</p>
      </div>

      <div className="p-8">
        {/* Filters */}
        <div className="bg-white rounded-xl border border-slate-200 p-4 mb-6">
          <div className="grid grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-500 mb-1">Action</label>
              <input className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                placeholder="e.g. COMPANY_CREATED"
                value={filters.action} onChange={e => setFilters(f => ({...f, action: e.target.value}))} />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-500 mb-1">From</label>
              <input type="date" className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                value={filters.from} onChange={e => setFilters(f => ({...f, from: e.target.value}))} />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-500 mb-1">To</label>
              <input type="date" className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                value={filters.to} onChange={e => setFilters(f => ({...f, to: e.target.value}))} />
            </div>
            <div className="flex items-end gap-2">
              <button onClick={load} className="flex-1 bg-indigo-600 text-white py-2 rounded-lg text-sm font-semibold hover:bg-indigo-700">Filter</button>
              <button onClick={() => { setFilters({ action:'', from:'', to:'' }); setTimeout(load, 0); }}
                className="px-3 py-2 border border-slate-200 rounded-lg text-sm text-slate-500 hover:bg-slate-50">Clear</button>
            </div>
          </div>
        </div>

        {/* Logs */}
        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
          {loading ? (
            <div className="flex justify-center py-16"><div className="w-8 h-8 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin"/></div>
          ) : (
            <table className="w-full">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-100">
                  {['Timestamp', 'Admin', 'Action', 'Company', 'Details'].map(h => (
                    <th key={h} className="px-5 py-3 text-left text-xs font-semibold text-slate-500 uppercase tracking-wider">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50">
                {logs.map(l => (
                  <tr key={l.id} className="hover:bg-slate-50">
                    <td className="px-5 py-3 text-xs text-slate-400 whitespace-nowrap">{new Date(l.created_at).toLocaleString()}</td>
                    <td className="px-5 py-3 text-sm font-medium text-slate-700">{l.admin_email || '—'}</td>
                    <td className="px-5 py-3">
                      <span className={`text-xs font-semibold px-2.5 py-1 rounded-full ${ACTION_COLORS[l.action] || 'bg-slate-100 text-slate-600'}`}>
                        {l.action?.replace(/_/g, ' ')}
                      </span>
                    </td>
                    <td className="px-5 py-3 text-sm text-slate-600">{l.company_name || '—'}</td>
                    <td className="px-5 py-3 text-xs text-slate-400 max-w-xs truncate">
                      {l.detail ? JSON.stringify(l.detail) : '—'}
                    </td>
                  </tr>
                ))}
                {logs.length === 0 && (
                  <tr><td colSpan={5} className="py-16 text-center text-slate-400">No audit entries found</td></tr>
                )}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}
