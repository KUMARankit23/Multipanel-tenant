import { useState, useEffect } from 'react';
import api from '../api';

function AddModal({ onClose, onCreated }) {
  const [form, setForm] = useState({ name: '', domain: '', admin_email: '', industry: '', contact_person: '' });
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function submit(e) {
    e.preventDefault(); setError(''); setLoading(true);
    try { const { data } = await api.post('/api/companies', form); setResult(data); onCreated(); }
    catch (err) { setError(err.response?.data?.error || 'Failed'); }
    finally { setLoading(false); }
  }

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4" onClick={e => e.target === e.currentTarget && onClose()}>
      <div className="bg-white rounded-2xl w-full max-w-md shadow-2xl">
        <div className="flex items-center justify-between p-6 border-b border-slate-100">
          <h2 className="font-bold text-slate-800">Register New Company</h2>
          <button onClick={onClose} className="w-8 h-8 flex items-center justify-center rounded-full bg-slate-100 hover:bg-slate-200 text-slate-500 text-lg">×</button>
        </div>
        <div className="p-6">
          {result ? (
            <div>
              <div className="bg-emerald-50 border border-emerald-200 rounded-lg p-4 mb-4">
                <p className="text-emerald-700 font-semibold text-sm">✅ Company registered successfully!</p>
              </div>
              <div className="bg-slate-50 rounded-lg p-4 space-y-2 text-xs font-mono">
                <p className="text-xs font-sans font-bold text-slate-600 mb-2">⚠️ Save these credentials now:</p>
                {Object.entries(result.setup_info || {}).map(([k,v]) => (
                  <div key={k} className="flex gap-2">
                    <span className="text-slate-400 w-28 shrink-0">{k}:</span>
                    <span className="text-indigo-700 break-all">{v}</span>
                  </div>
                ))}
              </div>
              <button onClick={onClose} className="w-full mt-4 bg-indigo-600 text-white py-2.5 rounded-lg font-semibold text-sm">Done</button>
            </div>
          ) : (
            <form onSubmit={submit} className="space-y-4">
              {error && <div className="bg-red-50 border border-red-200 text-red-700 text-sm p-3 rounded-lg">{error}</div>}
              {[
                { key: 'name',           label: 'Company Name',     placeholder: 'Alpha Finance Ltd' },
                { key: 'domain',         label: 'Domain',           placeholder: 'company1.yourdomain.com' },
                { key: 'admin_email',    label: 'Admin Email',      placeholder: 'admin@company.com', type: 'email' },
                { key: 'industry',       label: 'Industry',         placeholder: 'Technology / Finance' },
                { key: 'contact_person', label: 'Contact Person',   placeholder: 'HR Manager name' },
              ].map(f => (
                <div key={f.key}>
                  <label className="block text-sm font-semibold text-slate-700 mb-1">{f.label}</label>
                  <input type={f.type||'text'} placeholder={f.placeholder}
                    value={form[f.key]} onChange={e => setForm(p => ({...p, [f.key]: e.target.value}))}
                    required={['name','domain','admin_email'].includes(f.key)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500" />
                </div>
              ))}
              <div className="flex gap-3 pt-2">
                <button type="button" onClick={onClose} className="flex-1 py-2.5 border border-slate-200 rounded-lg text-sm font-semibold text-slate-600 hover:bg-slate-50">Cancel</button>
                <button type="submit" disabled={loading} className="flex-1 py-2.5 bg-indigo-600 text-white rounded-lg text-sm font-semibold hover:bg-indigo-700 disabled:opacity-60">
                  {loading ? 'Creating...' : 'Register Company'}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}

const STATUS = {
  active:    { cls: 'bg-emerald-100 text-emerald-700', dot: 'bg-emerald-500' },
  suspended: { cls: 'bg-red-100 text-red-700',         dot: 'bg-red-500' },
};

export default function Companies() {
  const [companies, setCompanies] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);

  function load() { setLoading(true); api.get('/api/companies').then(r => setCompanies(r.data)).finally(() => setLoading(false)); }
  useEffect(load, []);

  async function suspend(id) { if (!confirm('Suspend this company? Employees will not be able to access the portal.')) return; await api.post(`/api/companies/${id}/suspend`); load(); }
  async function resume(id)  { await api.post(`/api/companies/${id}/resume`); load(); }

  return (
    <div>
      <div className="bg-white border-b border-slate-200 px-8 py-4 flex justify-between items-center sticky top-0 z-40">
        <div>
          <h1 className="text-lg font-bold text-slate-800">Partner Companies</h1>
          <p className="text-xs text-slate-500">Manage corporate loan partnerships</p>
        </div>
        <button onClick={() => setShowModal(true)} className="bg-indigo-600 text-white px-4 py-2 rounded-lg text-sm font-semibold hover:bg-indigo-700 flex items-center gap-2">
          + Add Company
        </button>
      </div>

      {showModal && <AddModal onClose={() => setShowModal(false)} onCreated={load} />}

      <div className="p-8">
        {/* Summary cards */}
        <div className="grid grid-cols-3 gap-4 mb-6">
          {[
            { label: 'Total Partners', value: companies.length, color: 'text-slate-800' },
            { label: 'Active',         value: companies.filter(c=>c.status==='active').length, color: 'text-emerald-600' },
            { label: 'Suspended',      value: companies.filter(c=>c.status==='suspended').length, color: 'text-red-500' },
          ].map(s => (
            <div key={s.label} className="bg-white rounded-xl border border-slate-200 p-5">
              <div className={`text-2xl font-bold ${s.color}`}>{s.value}</div>
              <div className="text-xs text-slate-500 mt-1">{s.label}</div>
            </div>
          ))}
        </div>

        {loading ? (
          <div className="flex justify-center py-16"><div className="w-8 h-8 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin"/></div>
        ) : (
          <div className="space-y-3">
            {companies.map(c => {
              const s = STATUS[c.status] || STATUS.active;
              const total = c.total_applications || 0;
              const approved = c.approved_applications || 0;
              return (
                <div key={c.id} className="bg-white rounded-xl border border-slate-200 p-5 hover:shadow-sm transition-shadow">
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex items-center gap-4 flex-1 min-w-0">
                      <div className="w-10 h-10 bg-indigo-100 rounded-xl flex items-center justify-center text-indigo-700 font-bold text-sm flex-shrink-0">
                        {c.name[0]}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-semibold text-slate-800">{c.name}</span>
                          <span className={`inline-flex items-center gap-1 text-xs font-semibold px-2 py-0.5 rounded-full ${s.cls}`}>
                            <span className={`w-1.5 h-1.5 rounded-full ${s.dot}`}/>
                            {c.status}
                          </span>
                        </div>
                        <div className="text-xs text-slate-400 mt-0.5">{c.admin_email} · {c.domain}</div>
                      </div>
                    </div>

                    <div className="flex items-center gap-6 flex-shrink-0">
                      <div className="text-center">
                        <div className="text-lg font-bold text-slate-800">{c.total_customers || 0}</div>
                        <div className="text-xs text-slate-400">Employees</div>
                      </div>
                      <div className="text-center">
                        <div className="text-lg font-bold text-slate-800">{total}</div>
                        <div className="text-xs text-slate-400">Applications</div>
                      </div>
                      <div className="text-center">
                        <div className="text-lg font-bold text-emerald-600">{approved}</div>
                        <div className="text-xs text-slate-400">Approved</div>
                      </div>
                      <div className="text-center">
                        <div className="text-lg font-bold text-amber-500">{c.pending_applications || 0}</div>
                        <div className="text-xs text-slate-400">Pending</div>
                      </div>

                      <div className="flex gap-2">
                        {c.status === 'active'
                          ? <button onClick={() => suspend(c.id)} className="text-xs px-3 py-1.5 bg-red-50 text-red-600 rounded-lg hover:bg-red-100 font-semibold">Suspend</button>
                          : <button onClick={() => resume(c.id)}  className="text-xs px-3 py-1.5 bg-emerald-50 text-emerald-600 rounded-lg hover:bg-emerald-100 font-semibold">Resume</button>
                        }
                      </div>
                    </div>
                  </div>

                  {/* Progress bar */}
                  <div className="mt-4 flex items-center gap-3">
                    <div className="flex-1 bg-slate-100 rounded-full h-1.5">
                      <div className="bg-emerald-500 h-1.5 rounded-full transition-all" style={{width: total > 0 ? `${(approved/total)*100}%` : '0%'}}/>
                    </div>
                    <span className="text-xs text-slate-400">{total > 0 ? Math.round((approved/total)*100) : 0}% approval rate</span>
                  </div>
                </div>
              );
            })}
            {companies.length === 0 && (
              <div className="bg-white rounded-xl border border-dashed border-slate-300 py-16 text-center">
                <div className="text-4xl mb-3">🏢</div>
                <div className="text-slate-500 font-medium">No companies registered yet</div>
                <div className="text-slate-400 text-sm mt-1">Add your first corporate partner to get started</div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
