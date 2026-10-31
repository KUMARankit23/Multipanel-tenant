import { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import api from '../api';
import AnimatedBackground3D from '../components/AnimatedBackground3D';
import PageLoader from '../components/PageLoader';

// Demo accounts are shown only in a development build with VITE_SHOW_DEMO_CREDENTIALS=true.
const SHOW_DEMO = import.meta.env.DEV && import.meta.env.VITE_SHOW_DEMO_CREDENTIALS === 'true';

const STAFF_CREDS = [
  { role: 'Company Admin', email: 'admin@co1.com', pw: 'Admin@1234' },
  { role: 'Manager', email: 'manager@co1.com', pw: 'Manager@1234' },
  { role: 'Officer', email: 'officer@co1.com', pw: 'Officer@1234' },
];
const EMP_CREDS = [
  { name: 'Rajesh Kumar', email: 'rajesh.kumar@co1.com', pw: 'Employee@1234' },
  { name: 'Priya Sharma', email: 'priya.sharma@co1.com', pw: 'Employee@1234' },
];

export default function Login() {
  const [form, setForm] = useState({ email: '', password: '', user_type: 'customer' });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [showPageLoader, setShowPageLoader] = useState(false);
  const navigate = useNavigate();
  const isStaff = form.user_type === 'staff';

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setLoading(true);
    setShowPageLoader(true);
    try {
      const { data } = await api.post('/api/auth/login', form);
      const payload = data.data || data;
      if (payload.token) {
        localStorage.setItem('token', payload.token);
        localStorage.setItem('user', JSON.stringify(payload.user || {}));
        // Accounts with a temporary password must set their own before using the app
        if (payload.must_change_password) localStorage.setItem('must_change_password', '1');
        else localStorage.removeItem('must_change_password');
        // Wait for loader to finish before navigating
        setTimeout(() => navigate(payload.must_change_password ? '/change-password' : '/dashboard'), 2000);
      } else {
        setError('Login failed: Missing token in response');
        setShowPageLoader(false);
      }
    } catch (err) {
      setError(err.response?.data?.error || err.response?.data?.message || 'Invalid credentials');
      setShowPageLoader(false);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex bg-gradient-to-br from-blue-50 via-white to-indigo-50 font-body-default relative overflow-hidden">
      <PageLoader show={showPageLoader} delay={2000} />
      
      {/* 3D Animated Background */}
      <AnimatedBackground3D />

      {/* Left Panel */}
      <div className="hidden lg:flex flex-1 flex-col justify-between p-12 lg:p-16 bg-gradient-to-br from-blue-700 to-indigo-900 text-surface-white relative overflow-hidden z-10">
        {/* Decorative blobs */}
        <div className="absolute top-20 -left-20 w-72 h-72 bg-blue-500/20 rounded-full blur-3xl" />
        <div className="absolute -bottom-10 -right-10 w-96 h-96 bg-indigo-500/20 rounded-full blur-3xl" />

        {/* Header */}
        <div className="relative z-10">
          <div className="flex items-center gap-3 mb-8">
            <div className="w-12 h-12 bg-surface-white/20 border border-surface-white/50 rounded-xl flex items-center justify-center backdrop-blur-sm">
              <span className="material-symbols-outlined text-2xl">account_balance</span>
            </div>
            <div>
              <h1 className="font-headline-md text-surface-white font-bold">Indi Rupee</h1>
              <p className="font-label-meta text-surface-white/70 text-[10px]">Employee Loan Platform</p>
            </div>
          </div>
        </div>

        {/* Center Content */}
        <div className="relative z-10">
          <h2 className="font-headline-lg text-3xl font-bold text-surface-white mb-4 animate-slide-up-fade">
            Your Loans, Your Way
          </h2>
          <p className="font-body-default text-surface-white/80 mb-8 animate-slide-up-fade" style={{ animationDelay: '0.05s' }}>
            Access competitive employee loan programs backed by your company. Apply in minutes, get approved in hours.
          </p>

          <div className="space-y-3.5">
            {[
              { icon: 'lightning_bolt', title: 'Instant Application', desc: 'Fill a simple form and submit your loan request' },
              { icon: 'verified', title: 'Real-Time Tracking', desc: 'Monitor your application status 24/7' },
              { icon: 'trending_up', title: 'Best Rates', desc: 'Competitive rates starting from 10.5% p.a.' },
              { icon: 'speed', title: 'Fast Disbursement', desc: 'Get funds in your account within 24 hours' },
            ].map((feature, i) => (
              <div
                key={i}
                className="flex items-start gap-3 p-3.5 rounded-xl bg-surface-white/10 border border-surface-white/20 backdrop-blur-sm hover:bg-surface-white/15 hover:border-surface-white/40 transition-all duration-300 hover:scale-102 hover:shadow-xl group cursor-pointer"
                style={{
                  animation: `staggerFadeUp 500ms ease-out forwards`,
                  animationDelay: `${150 + i * 120}ms`
                }}
              >
                <div className="w-8 h-8 rounded-lg bg-surface-white/20 flex items-center justify-center shrink-0 group-hover:bg-surface-white/30 group-hover:scale-110 transition-all duration-300">
                  <span className="material-symbols-outlined text-lg group-hover:rotate-6 transition-transform duration-300">{feature.icon}</span>
                </div>
                <div>
                  <h3 className="font-table-cell-bold text-surface-white text-xs group-hover:text-blue-100 transition-colors duration-200">{feature.title}</h3>
                  <p className="font-body-dense text-surface-white/70 text-[11px] mt-0.5 group-hover:text-surface-white/90 transition-colors duration-200">{feature.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Bottom */}
        <div className="relative z-10 pt-6 border-t border-surface-white/20 flex items-center justify-between text-xs text-surface-white/70 font-label-meta">
          <span>Partner Company Portal</span>
          <div className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-success-text animate-pulse" />
            <span>System Online</span>
          </div>
        </div>
      </div>

      {/* Right Form Panel */}
      <div className="w-full lg:w-[520px] flex items-center justify-center p-8 sm:p-12 flex-shrink-0 relative z-20 animate-slide-in-right">
        <div className="w-full max-w-md">
          {/* Header */}
          <div className="mb-8 animate-slide-up-fade">
            <div className="inline-flex items-center gap-2 bg-blue-100 text-blue-700 text-xs font-semibold px-3 py-1.5 rounded-full mb-4 hover:shadow-sm transition-shadow duration-200">
              <span className="w-2 h-2 rounded-full bg-blue-700 animate-pulse" />
              Welcome Back
            </div>
            <h2 className="font-headline-md text-ink-900 text-2xl font-bold">Sign In</h2>
            <p className="font-body-dense text-grey-600 text-sm mt-2">
              Access your employee loan account
            </p>
          </div>

          {/* Role Toggle */}
          <div className="flex bg-grey-100 p-1.5 rounded-xl mb-6 border border-grey-200 hover:shadow-sm transition-all duration-200 animate-slide-up-fade" style={{ animationDelay: '0.1s' }}>
            {[
              { value: 'customer', label: '👤 Employee', icon: 'person' },
              { value: 'staff', label: '⚙️ Staff', icon: 'admin_panel_settings' },
            ].map((option) => (
              <button
                key={option.value}
                type="button"
                onClick={() => setForm((f) => ({...f, user_type: option.value, email: '', password: ''}))}
                className={`flex-1 py-2.5 px-3 text-xs font-semibold rounded-lg transition-all duration-200 flex items-center justify-center gap-2 ${
                  form.user_type === option.value
                    ? 'bg-surface-white text-blue-700 shadow-md scale-105'
                    : 'text-grey-600 hover:text-ink-900 hover:scale-102'
                }`}
              >
                <span className="material-symbols-outlined text-[16px]">{option.icon}</span>
                <span>{option.label}</span>
              </button>
            ))}
          </div>

          {/* Error Alert */}
          {error && (
            <div className="bg-danger-fill border border-danger-text/30 text-danger-text text-xs px-4 py-3 rounded-lg mb-4 flex items-start gap-2 animate-success-slide">
              <span className="material-symbols-outlined text-lg flex-shrink-0 mt-0.5">error</span>
              <span>{error}</span>
            </div>
          )}

          {/* Form */}
          <form onSubmit={handleSubmit} className="space-y-4">
            {/* Email */}
            <div className="animate-slide-up-fade" style={{ animationDelay: '0.15s' }}>
              <label className="block font-label-field text-ink-900 text-xs font-semibold mb-2">
                Email Address <span className="text-danger-text">*</span>
              </label>
              <div className="relative group">
                <input
                  type="email"
                  required
                  value={form.email}
                  placeholder={isStaff ? 'admin@co1.com' : 'rajesh.kumar@co1.com'}
                  onChange={(e) => setForm((f) => ({...f, email: e.target.value}))}
                  className="w-full pl-10 pr-4 py-2.5 border border-grey-300 rounded-lg text-sm text-ink-900 focus:outline-none focus:ring-2 focus:ring-blue-600/30 focus:border-blue-600 transition-all duration-200 placeholder:text-grey-400 hover:border-grey-400 group-hover:border-blue-300"
                />
                <span className="material-symbols-outlined text-grey-600 text-[18px] absolute left-3 top-2.5 group-focus-within:text-blue-700 transition-all duration-200">mail</span>
              </div>
            </div>

            {/* Password */}
            <div className="animate-slide-up-fade" style={{ animationDelay: '0.2s' }}>
              <label className="block font-label-field text-ink-900 text-xs font-semibold mb-2">
                Password <span className="text-danger-text">*</span>
              </label>
              <div className="relative group">
                <input
                  type="password"
                  required
                  value={form.password}
                  placeholder="Enter your password"
                  onChange={(e) => setForm((f) => ({...f, password: e.target.value}))}
                  className="w-full pl-10 pr-4 py-2.5 border border-grey-300 rounded-lg text-sm text-ink-900 focus:outline-none focus:ring-2 focus:ring-blue-600/30 focus:border-blue-600 transition-all duration-200 placeholder:text-grey-400 hover:border-grey-400 group-hover:border-blue-300"
                />
                <span className="material-symbols-outlined text-grey-600 text-[18px] absolute left-3 top-2.5 group-focus-within:text-blue-700 transition-all duration-200">lock</span>
              </div>
            </div>

            {/* Submit Button */}
            <button
              type="submit"
              disabled={loading}
              className="w-full mt-6 bg-blue-700 hover:bg-blue-800 text-surface-white font-label-field text-xs font-semibold uppercase tracking-wider py-3 rounded-lg transition-all shadow-md active:scale-95 disabled:opacity-60 flex items-center justify-center gap-2 cursor-pointer relative overflow-hidden hover:shadow-lg hover:scale-102 animate-slide-up-fade"
              style={{ animationDelay: '0.25s' }}
            >
              {loading ? (
                <div className="flex items-center justify-center gap-2">
                  <div className="flex gap-1">
                    <div className="w-2.5 h-2.5 bg-surface-white rounded-full animate-bounce" style={{ animationDelay: '0s' }} />
                    <div className="w-2.5 h-2.5 bg-surface-white rounded-full animate-bounce" style={{ animationDelay: '0.15s' }} />
                    <div className="w-2.5 h-2.5 bg-surface-white rounded-full animate-bounce" style={{ animationDelay: '0.3s' }} />
                  </div>
                  <span>Signing In</span>
                </div>
              ) : (
                <>
                  <span>Sign In as {isStaff ? 'Staff' : 'Employee'}</span>
                  <span className="material-symbols-outlined text-[16px]">arrow_forward</span>
                </>
              )}
            </button>
          </form>

          {/* Quick Credentials */}
          {SHOW_DEMO && (
          <div className="mt-6 p-4 bg-grey-100 rounded-xl border border-grey-200 hover:shadow-sm transition-all duration-200 animate-slide-up-fade"
            style={{ animationDelay: '0.3s' }}
          >
            <p className="text-xs font-bold text-grey-600 uppercase tracking-wider mb-3 flex items-center gap-1.5">
              <span className="material-symbols-outlined text-[16px]">vpn_key</span>
              Demo Credentials
            </p>
            <div className="space-y-2">
              {(isStaff ? STAFF_CREDS : EMP_CREDS).map((cred, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => setForm((f) => ({...f, email: cred.email, password: cred.pw}))}
                  className="w-full text-left flex justify-between items-center p-2.5 hover:bg-white rounded-lg transition-all duration-200 border border-grey-300 hover:border-blue-400 hover:shadow-sm hover:scale-102 active:scale-95"
                  style={{
                    animation: `staggerFadeUp 500ms ease-out forwards`,
                    animationDelay: `${300 + i * 100}ms`
                  }}
                >
                  <span className="font-body-dense text-grey-700 text-xs flex-1">{cred.role || cred.name}</span>
                  <span className="font-mono text-blue-700 text-[10px] font-bold">{cred.email}</span>
                </button>
              ))}
            </div>
          </div>
          )}

          {/* Footer Links */}
          <div className="mt-6 space-y-3 animate-slide-up-fade" style={{ animationDelay: '0.35s' }}>
            {!isStaff && (
              <p className="font-body-dense text-grey-600 text-xs">Forgot your password? Ask your HR team for a password-reset link.</p>
            )}

            {!isStaff && (
              <div className="p-3 bg-blue-50 rounded-lg border border-blue-200 hover:shadow-sm hover:bg-blue-100/50 transition-all duration-200">
                <p className="font-body-dense text-blue-900 text-xs">
                  New employee?{' '}
                  <Link to="/register" className="font-semibold underline hover:text-blue-700 transition-colors">
                    Register here →
                  </Link>
                </p>
              </div>
            )}

              {import.meta.env.VITE_ADMIN_PORTAL_URL && (
            <div className="p-3 bg-indigo-50 rounded-lg border border-indigo-200 hover:shadow-sm hover:bg-indigo-100/50 transition-all duration-200">
              <p className="font-body-dense text-indigo-900 text-xs">
                Super Admin?{' '}
                <a
                  href={import.meta.env.VITE_ADMIN_PORTAL_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-semibold underline hover:text-indigo-700 transition-colors"
                >
                  Go to Admin Portal →
                </a>
              </p>
            </div>
              )}
          </div>
        </div>
      </div>
    </div>
  );
}
