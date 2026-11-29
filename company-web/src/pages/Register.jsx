import { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import api from '../api';
import PageLoader from '../components/PageLoader';

export default function Register() {
  const [form, setForm] = useState({ email: '', password: '', full_name: '', phone: '' });
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [loading, setLoading] = useState(false);
  const [showPageLoader, setShowPageLoader] = useState(false);
  const navigate = useNavigate();
  const companyName = import.meta.env.VITE_COMPANY_NAME || 'Bajaj Finserv';

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setSuccess('');
    setLoading(true);
    try {
      const { data } = await api.post('/api/auth/register', form);
      setSuccess('Account created successfully! Redirecting...');
      localStorage.setItem('token', data.token);
      localStorage.setItem('user', JSON.stringify(data.user));
      setShowPageLoader(true);
      setTimeout(() => navigate('/dashboard'), 2000);
    } catch (err) {
      setError(err.response?.data?.error || 'Registration failed. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex bg-gradient-to-br from-blue-50 via-white to-indigo-50 font-body-default">
      <PageLoader show={showPageLoader} delay={2000} />
      
      {/* Left Branding Panel */}
      <div className="hidden lg:flex flex-1 flex-col justify-between p-12 lg:p-16 bg-gradient-to-br from-blue-700 to-indigo-900 text-surface-white relative overflow-hidden animate-slide-in-left">
        {/* Decorative gradient blobs */}
        <div className="absolute top-20 -left-20 w-72 h-72 bg-blue-500/20 rounded-full blur-3xl" />
        <div className="absolute -bottom-10 -right-10 w-96 h-96 bg-indigo-500/20 rounded-full blur-3xl" />

        {/* Header */}
        <div className="relative z-10 animate-slide-up-fade">
          <div className="flex items-center gap-3 mb-8">
            <div className="w-12 h-12 bg-surface-white/20 border border-surface-white/50 rounded-xl flex items-center justify-center backdrop-blur-sm hover:bg-surface-white/30 transition-all duration-300">
              <span className="material-symbols-outlined text-2xl">assignment_ind</span>
            </div>
            <div>
              <h1 className="font-headline-md text-surface-white font-bold">Indi Rupee</h1>
              <p className="font-label-meta text-surface-white/70 text-[10px]">Employee Loan Portal</p>
            </div>
          </div>
        </div>

        {/* Center Content */}
        <div className="relative z-10 animate-slide-up-fade" style={{ animationDelay: '0.1s' }}>
          <h2 className="font-headline-lg text-3xl font-bold text-surface-white mb-4">
            Join {companyName}
          </h2>
          <p className="font-body-default text-surface-white/80 mb-8 leading-relaxed">
            Get instant access to preferential employee loan programs. Apply, track, and get disbursements in days.
          </p>

          <div className="space-y-4">
            {[
              { icon: 'check_circle', title: 'Zero Processing Fee', desc: 'No hidden charges for partner employees' },
              { icon: 'trending_up', title: 'Competitive Rates', desc: '10.5% p.a. onwards for approved applicants' },
              { icon: 'speed', title: 'Instant Disbursal', desc: 'Get funds within 24 hours of approval' },
            ].map((item, i) => (
              <div 
                key={i} 
                className="flex items-start gap-3 p-3.5 rounded-xl bg-surface-white/10 border border-surface-white/20 backdrop-blur-sm hover:bg-surface-white/15 hover:border-surface-white/40 transition-all duration-300 hover:scale-102 hover:shadow-xl group cursor-pointer"
                style={{
                  animation: `staggerFadeUp 500ms ease-out forwards`,
                  animationDelay: `${200 + i * 120}ms`
                }}
              >
                <div className="w-8 h-8 rounded-lg bg-surface-white/20 flex items-center justify-center shrink-0 group-hover:bg-surface-white/30 group-hover:scale-110 transition-all duration-300">
                  <span className="material-symbols-outlined text-lg group-hover:rotate-6 transition-transform duration-300">{item.icon}</span>
                </div>
                <div className="flex-1">
                  <div className="font-table-cell-bold text-surface-white text-xs group-hover:text-blue-100 transition-colors duration-200">{item.title}</div>
                  <div className="font-body-dense text-surface-white/70 text-[11px] mt-0.5 group-hover:text-surface-white/90 transition-colors duration-200">{item.desc}</div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Footer */}
        <div className="relative z-10 pt-6 border-t border-surface-white/20 flex items-center justify-between text-xs text-surface-white/70 font-label-meta animate-slide-up-fade"
          style={{ animationDelay: '0.2s' }}
        >
          <span>Partner Company Portal</span>
          <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-success-text animate-pulse" /> LIVE</span>
        </div>
      </div>

      {/* Right Form Panel */}
      <div className="w-full lg:w-[500px] flex items-center justify-center p-8 sm:p-12 flex-shrink-0 animate-slide-in-right">
        <div className="w-full max-w-sm">
          {/* Header */}
          <div className="mb-8 animate-slide-up-fade">
            <div className="inline-flex items-center gap-2 bg-blue-100 text-blue-700 text-xs font-semibold px-3 py-1.5 rounded-full mb-4 hover:shadow-sm transition-all duration-200">
              <span className="w-2 h-2 rounded-full bg-blue-700 animate-pulse" />
              Create Your Account
            </div>
            <h2 className="font-headline-md text-ink-900 text-2xl font-bold">Get Started</h2>
            <p className="font-body-dense text-grey-600 text-sm mt-2">
              Register as an employee to apply for loans
            </p>
          </div>

          {/* Error Alert */}
          {error && (
            <div className="bg-danger-fill border border-danger-text/30 text-danger-text text-xs px-4 py-3 rounded-lg mb-4 flex items-start gap-2 animate-success-slide">
              <span className="material-symbols-outlined text-lg flex-shrink-0 mt-0.5">error</span>
              <span>{error}</span>
            </div>
          )}

          {/* Success Alert */}
          {success && (
            <div className="bg-success-fill border border-success-text/30 text-success-text text-xs px-4 py-3 rounded-lg mb-4 flex items-start gap-2 animate-success-slide">
              <span className="material-symbols-outlined text-lg flex-shrink-0">check_circle</span>
              <span>{success}</span>
            </div>
          )}

          {/* Form */}
          <form onSubmit={handleSubmit} className="space-y-4">
            {/* Full Name */}
            <div className="animate-slide-up-fade" style={{ animationDelay: '0.1s' }}>
              <label className="block font-label-field text-ink-900 text-xs font-semibold mb-2">
                Full Name <span className="text-danger-text">*</span>
              </label>
              <div className="relative group">
                <input
                  type="text"
                  placeholder="Rajesh Kumar"
                  value={form.full_name}
                  onChange={e => setForm(f => ({...f, full_name: e.target.value}))}
                  required
                  className="w-full pl-10 pr-4 py-2.5 border border-grey-300 rounded-lg text-sm text-ink-900 focus:outline-none focus:ring-2 focus:ring-blue-600/30 focus:border-blue-600 transition-all duration-200 placeholder:text-grey-400 hover:border-grey-400 group-hover:border-blue-300"
                />
                <span className="material-symbols-outlined text-grey-600 text-[18px] absolute left-3 top-2.5 group-focus-within:text-blue-700 transition-all duration-200">person</span>
              </div>
            </div>

            {/* Email */}
            <div className="animate-slide-up-fade" style={{ animationDelay: '0.15s' }}>
              <label className="block font-label-field text-ink-900 text-xs font-semibold mb-2">
                Work Email <span className="text-danger-text">*</span>
              </label>
              <div className="relative group">
                <input
                  type="email"
                  placeholder="rajesh.kumar@company.com"
                  value={form.email}
                  onChange={e => setForm(f => ({...f, email: e.target.value}))}
                  required
                  className="w-full pl-10 pr-4 py-2.5 border border-grey-300 rounded-lg text-sm text-ink-900 focus:outline-none focus:ring-2 focus:ring-blue-600/30 focus:border-blue-600 transition-all duration-200 placeholder:text-grey-400 hover:border-grey-400 group-hover:border-blue-300"
                />
                <span className="material-symbols-outlined text-grey-600 text-[18px] absolute left-3 top-2.5 group-focus-within:text-blue-700 transition-all duration-200">mail</span>
              </div>
            </div>

            {/* Phone */}
            <div className="animate-slide-up-fade" style={{ animationDelay: '0.2s' }}>
              <label className="block font-label-field text-ink-900 text-xs font-semibold mb-2">
                Phone Number
              </label>
              <div className="relative group">
                <input
                  type="tel"
                  placeholder="+91 98765 43210"
                  value={form.phone}
                  onChange={e => setForm(f => ({...f, phone: e.target.value}))}
                  className="w-full pl-10 pr-4 py-2.5 border border-grey-300 rounded-lg text-sm text-ink-900 focus:outline-none focus:ring-2 focus:ring-blue-600/30 focus:border-blue-600 transition-all duration-200 placeholder:text-grey-400 hover:border-grey-400 group-hover:border-blue-300"
                />
                <span className="material-symbols-outlined text-grey-600 text-[18px] absolute left-3 top-2.5 group-focus-within:text-blue-700 transition-all duration-200">phone</span>
              </div>
            </div>

            {/* Password */}
            <div className="animate-slide-up-fade" style={{ animationDelay: '0.25s' }}>
              <label className="block font-label-field text-ink-900 text-xs font-semibold mb-2">
                Password (min 8 characters) <span className="text-danger-text">*</span>
              </label>
              <div className="relative group">
                <input
                  type="password"
                  placeholder="••••••••••"
                  value={form.password}
                  onChange={e => setForm(f => ({...f, password: e.target.value}))}
                  required
                  minLength={8}
                  className="w-full pl-10 pr-4 py-2.5 border border-grey-300 rounded-lg text-sm text-ink-900 focus:outline-none focus:ring-2 focus:ring-blue-600/30 focus:border-blue-600 transition-all duration-200 placeholder:text-grey-400 hover:border-grey-400 group-hover:border-blue-300"
                />
                <span className="material-symbols-outlined text-grey-600 text-[18px] absolute left-3 top-2.5 group-focus-within:text-blue-700 transition-all duration-200">lock</span>
              </div>
              <p className="font-body-dense text-grey-500 text-xs mt-1">Must include uppercase, numbers, and special characters</p>
            </div>

            {/* Submit Button */}
            <button
              type="submit"
              disabled={loading}
              className="w-full mt-6 bg-blue-700 hover:bg-blue-800 text-surface-white font-label-field text-xs font-semibold uppercase tracking-wider py-3 rounded-lg transition-all shadow-md active:scale-95 disabled:opacity-60 flex items-center justify-center gap-2 cursor-pointer hover:shadow-lg hover:scale-102 animate-slide-up-fade"
              style={{ animationDelay: '0.3s' }}
            >
              {loading ? (
                <div className="flex items-center justify-center gap-2">
                  {/* Dribble-style bouncing dots loader */}
                  <div className="flex gap-1">
                    <div className="w-2 h-2 bg-surface-white rounded-full animate-bounce" style={{animationDelay: '0s'}} />
                    <div className="w-2 h-2 bg-surface-white rounded-full animate-bounce" style={{animationDelay: '0.15s'}} />
                    <div className="w-2 h-2 bg-surface-white rounded-full animate-bounce" style={{animationDelay: '0.3s'}} />
                  </div>
                  <span>Creating Account</span>
                </div>
              ) : (
                <>
                  <span>Create Account</span>
                  <span className="material-symbols-outlined text-[16px]">arrow_forward</span>
                </>
              )}
            </button>
          </form>

          {/* Footer */}
          <div className="mt-6 p-4 bg-grey-100 rounded-xl border border-grey-200 hover:shadow-sm transition-all duration-200 animate-slide-up-fade"
            style={{ animationDelay: '0.35s' }}
          >
            <p className="font-body-dense text-grey-600 text-xs">
              Already registered?{' '}
              <Link to="/login" className="font-semibold text-blue-700 hover:text-blue-800 hover:underline transition-colors">
                Sign in here
              </Link>
            </p>
          </div>

          {/* Portal Link */}
          <div className="mt-3 p-3 bg-indigo-50 rounded-lg border border-indigo-200 hover:shadow-sm hover:bg-indigo-100/50 transition-all duration-200 animate-slide-up-fade"
            style={{ animationDelay: '0.4s' }}
          >
            <p className="font-body-dense text-indigo-700 text-xs">
              Are you a Super Admin?{' '}
              <a
                href="http://localhost:3000"
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold underline hover:text-indigo-900 cursor-pointer transition-colors"
              >
                Go to Admin Panel
              </a>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
