import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../api';

export default function Login() {
  const [form, setForm] = useState({ email: '', password: '' });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const { data } = await api.post('/api/auth/login', form);
      const payload = data.data || data;
      if (payload.token) {
        localStorage.setItem('admin_token', payload.token);
        localStorage.setItem('admin_info', JSON.stringify(payload.admin || { email: form.email, name: 'Platform Admin' }));
        navigate('/dashboard');
      } else {
        setError('Authentication response missing token');
      }
    } catch (err) {
      setError(err.response?.data?.message || err.response?.data?.error || 'Authentication rejected. Invalid credentials.');
    } finally {
      setLoading(false);
    }
  }

  const handleFillDemo = () => {
    setForm({ email: 'admin@platform.com', password: 'Admin@123456' });
  };

  return (
    <div className="min-h-screen flex bg-navy-950 font-body-default text-ink-900">
      {/* Left Institutional Branding Panel */}
      <div className="hidden lg:flex flex-1 flex-col justify-between p-12 lg:p-16 text-surface-white bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-[#0d3b6c] via-navy-950 to-[#051c36] border-r border-navy-900 relative overflow-hidden">
        {/* Subtle grid backdrop */}
        <div className="absolute inset-0 bg-[linear-gradient(to_right,#ffffff05_1px,transparent_1px),linear-gradient(to_bottom,#ffffff05_1px,transparent_1px)] bg-[size:32px_32px] pointer-events-none" />

        {/* Top Header */}
        <div className="relative z-10 flex items-center gap-3">
          <div className="w-10 h-10 bg-blue-700 rounded-xl flex items-center justify-center text-surface-white shadow-md">
            <span className="material-symbols-outlined text-[24px]">account_balance</span>
          </div>
          <div>
            <h1 className="font-title-sm text-surface-white font-bold leading-tight">Bharat Bank</h1>
            <p className="font-label-meta text-outline-variant uppercase text-[10px] tracking-wider">
              Syndication OS &bull; Control Plane
            </p>
          </div>
        </div>

        {/* Center Editorial / Feature Grid */}
        <div className="relative z-10 max-w-lg my-auto py-8">
          <div className="inline-flex items-center gap-2 bg-blue-100/10 border border-blue-600/30 text-blue-100 text-xs font-semibold px-3 py-1 rounded-full mb-4">
            <span className="w-2 h-2 rounded-full bg-success-text animate-pulse" />
            <span>FIPS 140-2 Level 3 Cryptographic Architecture</span>
          </div>

          <h2 className="font-headline-lg text-surface-white text-3xl font-bold tracking-tight mb-3">
            Multi-Tenant Loan Syndication Control Plane
          </h2>
          <p className="font-body-default text-outline-variant mb-8 text-sm">
            Institutional loan origination, corporate balance sheet syndication, and partitioned database isolation.
          </p>

          <div className="space-y-3.5">
            {[
              {
                icon: 'lock_person',
                title: 'Cryptographic DB Isolation',
                desc: 'Strict per-tenant schema segregation. No cross-company data leakage.',
              },
              {
                icon: 'encrypted',
                title: 'Tamper-Proof Audit Vault',
                desc: 'SHA-256 hash-chained immutable logging across all administrative operations.',
              },
              {
                icon: 'timer',
                title: 'Break-Glass Dual Approval',
                desc: 'Privileged ephemeral support access with automated session countdowns.',
              },
            ].map((f, i) => (
              <div
                key={i}
                className="flex items-start gap-3.5 p-3.5 rounded-xl bg-surface-white/5 border border-surface-white/10"
              >
                <div className="w-9 h-9 rounded-lg bg-blue-700/30 border border-blue-600/30 flex items-center justify-center text-blue-100 flex-shrink-0">
                  <span className="material-symbols-outlined text-[20px]">{f.icon}</span>
                </div>
                <div>
                  <h3 className="font-table-cell-bold text-surface-white text-xs">{f.title}</h3>
                  <p className="font-body-dense text-outline-variant text-[11px] mt-0.5">{f.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Bottom Compliance Status */}
        <div className="relative z-10 pt-4 border-t border-navy-900 flex items-center justify-between text-xs text-outline-variant font-label-meta">
          <span>RBI NBFC-AA COMPLIANT</span>
          <span>CLUSTER ID: PROD-IN-SOUTH-1</span>
        </div>
      </div>

      {/* Right Login Form Container */}
      <div className="w-full lg:w-[500px] bg-surface-white flex items-center justify-center p-8 sm:p-12 flex-shrink-0">
        <div className="w-full max-w-sm">
          {/* Header */}
          <div className="mb-6">
            <div className="inline-flex items-center gap-2 bg-success-fill text-success-text text-xs font-semibold px-2.5 py-1 rounded-full mb-3">
              <span className="w-1.5 h-1.5 rounded-full bg-success-text animate-pulse" />
              <span>Super Admin Gatekeeper</span>
            </div>
            <h2 className="font-headline-md text-ink-900 text-2xl font-bold">Secure Administrative Sign-In</h2>
            <p className="font-body-dense text-grey-600 text-xs mt-1">
              Enter your master administrative credentials to access the fleet control plane.
            </p>
          </div>

          {error && (
            <div className="bg-danger-fill border border-danger-text/30 text-danger-text text-xs px-3.5 py-2.5 rounded-lg mb-4 flex items-center gap-2">
              <span className="material-symbols-outlined text-[18px]">error</span>
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block font-label-field text-ink-900 text-xs mb-1 font-semibold">
                Admin Work Email
              </label>
              <div className="relative">
                <input
                  type="email"
                  value={form.email}
                  required
                  placeholder="admin@platform.com"
                  onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
                  className="w-full pl-9 pr-3 py-2 bg-surface-white border border-grey-300 rounded-lg text-xs text-ink-900 focus:outline-none focus:border-blue-600 focus:ring-1 focus:ring-blue-600"
                />
                <span className="material-symbols-outlined text-grey-600 text-[18px] absolute left-2.5 top-2.5">
                  mail
                </span>
              </div>
            </div>

            <div>
              <label className="block font-label-field text-ink-900 text-xs mb-1 font-semibold">
                Passphrase / Token
              </label>
              <div className="relative">
                <input
                  type="password"
                  value={form.password}
                  required
                  placeholder="••••••••••••"
                  onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))}
                  className="w-full pl-9 pr-3 py-2 bg-surface-white border border-grey-300 rounded-lg text-xs text-ink-900 focus:outline-none focus:border-blue-600 focus:ring-1 focus:ring-blue-600"
                />
                <span className="material-symbols-outlined text-grey-600 text-[18px] absolute left-2.5 top-2.5">
                  key
                </span>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full bg-blue-700 hover:bg-navy-900 text-surface-white font-label-field text-xs font-semibold uppercase tracking-wider py-2.5 rounded-lg transition-all shadow-sm active:scale-95 disabled:opacity-50 flex items-center justify-center gap-2 cursor-pointer"
            >
              {loading ? (
                <>
                  <div className="w-4 h-4 border-2 border-surface-white border-t-transparent rounded-full animate-spin" />
                  <span>Verifying Credentials...</span>
                </>
              ) : (
                <>
                  <span>Sign In to Control Plane</span>
                  <span className="material-symbols-outlined text-[16px]">arrow_forward</span>
                </>
              )}
            </button>
          </form>

          {/* Demo Helper Strip */}
          <div className="mt-6 p-3.5 bg-grey-100 rounded-xl border border-grey-300/80">
            <div className="flex items-center justify-between mb-2">
              <span className="font-label-meta text-grey-600 text-[10px] uppercase font-bold flex items-center gap-1">
                <span className="material-symbols-outlined text-[14px]">vpn_key</span>
                Development Credentials
              </span>
              <button
                type="button"
                onClick={handleFillDemo}
                className="font-label-meta text-blue-700 hover:underline uppercase text-[10px] cursor-pointer font-bold"
              >
                Auto-Fill
              </button>
            </div>
            <div className="space-y-1 font-mono text-[11px]">
              <div className="flex justify-between items-center">
                <span className="text-grey-600 font-sans text-xs">Email:</span>
                <span className="text-blue-700 font-bold">admin@platform.com</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-grey-600 font-sans text-xs">Password:</span>
                <span className="text-ink-900">Admin@123456</span>
              </div>
            </div>
          </div>

          {/* Portal Switcher */}
          <div className="mt-4 p-3 bg-blue-100 text-info-text rounded-lg border border-blue-600/20 text-xs">
            <p>
              Are you a company underwriter or borrower?{' '}
              <a
                href="http://localhost:3001"
                className="font-semibold underline text-blue-700 hover:text-navy-950 inline-flex items-center gap-0.5 ml-1"
              >
                Open Corporate Portal <span className="material-symbols-outlined text-[14px]">open_in_new</span>
              </a>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
