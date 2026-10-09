import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../api';

export default function Login() {
  const [form, setForm] = useState({ email: '', password: '' });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  async function handleSubmit(e) {
    e.preventDefault(); setError(''); setLoading(true);
    try {
      const { data } = await api.post('/api/auth/login', form);
      localStorage.setItem('admin_token', data.token);
      localStorage.setItem('admin_info', JSON.stringify(data.admin));
      navigate('/dashboard');
    } catch (err) {
      setError(err.response?.data?.error || 'Invalid credentials');
    } finally { setLoading(false); }
  }

  return (
    <div className="min-h-screen flex bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900">
      {/* Left branding panel */}
      <div className="hidden lg:flex flex-1 flex-col justify-center items-center p-16 text-white">
        <div className="max-w-md w-full">
          <div className="flex items-center gap-3 mb-10">
            <div className="w-12 h-12 bg-indigo-500 rounded-2xl flex items-center justify-center text-2xl shadow-lg shadow-indigo-500/40">🏦</div>
            <div>
              <h1 className="text-2xl font-bold">LoanAdmin</h1>
              <p className="text-slate-400 text-sm">Corporate Loan Management Platform</p>
            </div>
          </div>

          <h2 className="text-3xl font-bold mb-3">Central Control Panel</h2>
          <p className="text-slate-400 mb-10">Manage all corporate partnerships, employee loan applications, and approvals from one place.</p>

          <div className="space-y-4">
            {[
              { icon: '🏢', title: 'Multi-Company Management', desc: 'Manage Alpha Finance, Beta Corp, Gamma Retail and more from one dashboard' },
              { icon: '👥', title: 'Employee Loan Tracking', desc: 'Track every employee\'s loan application across all partner companies' },
              { icon: '📊', title: 'Real-time Analytics', desc: 'Live statistics on approvals, rejections, and disbursements' },
              { icon: '🔒', title: 'Complete Data Isolation', desc: 'Each company\'s data is fully isolated and secure' },
            ].map((f, i) => (
              <div key={i} className="flex gap-4 p-4 rounded-xl bg-white/5 border border-white/8">
                <div className="w-10 h-10 rounded-lg bg-indigo-500/20 flex items-center justify-center text-lg flex-shrink-0">{f.icon}</div>
                <div>
                  <div className="font-semibold text-sm">{f.title}</div>
                  <div className="text-slate-400 text-xs mt-1">{f.desc}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Right login form */}
      <div className="w-full lg:w-[480px] bg-white flex items-center justify-center p-10 flex-shrink-0">
        <div className="w-full max-w-sm">
          <div className="mb-8">
            <div className="inline-flex items-center gap-2 bg-emerald-50 text-emerald-700 text-xs font-semibold px-3 py-1.5 rounded-full mb-4">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
              Super Admin Access Only
            </div>
            <h2 className="text-2xl font-bold text-slate-900">Welcome back</h2>
            <p className="text-slate-500 text-sm mt-1">Sign in to access the control panel</p>
          </div>

          {error && (
            <div className="bg-red-50 border border-red-200 text-red-700 text-sm px-4 py-3 rounded-lg mb-4 flex items-center gap-2">
              <span>⚠️</span> {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-sm font-semibold text-slate-700 mb-1.5">Email Address</label>
              <input type="email" value={form.email} required
                placeholder="admin@platform.com"
                onChange={e => setForm(f => ({...f, email: e.target.value}))}
                className="w-full px-4 py-2.5 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent" />
            </div>
            <div>
              <label className="block text-sm font-semibold text-slate-700 mb-1.5">Password</label>
              <input type="password" value={form.password} required
                placeholder="Enter your password"
                onChange={e => setForm(f => ({...f, password: e.target.value}))}
                className="w-full px-4 py-2.5 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent" />
            </div>
            <button type="submit" disabled={loading}
              className="w-full bg-indigo-600 hover:bg-indigo-700 text-white font-semibold py-2.5 rounded-lg text-sm transition-colors disabled:opacity-60 flex items-center justify-center gap-2">
              {loading ? <><span className="animate-spin">⏳</span> Signing in...</> : '→ Sign In to Control Panel'}
            </button>
          </form>

          {/* Test credentials */}
          <div className="mt-6 p-4 bg-slate-50 rounded-xl border border-slate-200">
            <p className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-3">🔑 Demo Credentials</p>
            <div className="space-y-2">
              {[
                { label: 'Email', value: 'admin@platform.com' },
                { label: 'Password', value: 'Admin@123456' },
              ].map(r => (
                <div key={r.label} className="flex justify-between items-center text-xs">
                  <span className="text-slate-400">{r.label}</span>
                  <span className="font-mono font-semibold text-indigo-600 bg-indigo-50 px-2 py-0.5 rounded">{r.value}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="mt-4 p-3 bg-amber-50 rounded-lg border border-amber-200">
            <p className="text-xs text-amber-700">
              <strong>Company staff & employees</strong> must use <a href="http://localhost:3001" className="underline font-semibold">Company Portal →</a>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
