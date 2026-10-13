import { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import api from '../api';

const STAFF_CREDS  = [
  { role: 'Company Admin', email: 'admin@company1.com',   pw: 'Admin@1234'   },
  { role: 'Manager',       email: 'manager@company1.com', pw: 'Manager@1234' },
  { role: 'Officer',       email: 'officer@company1.com', pw: 'Officer@1234' },
];
const EMP_CREDS = [
  { name: 'Rahul Sharma',  email: 'rahul.sharma@company1.com', pw: 'Employee@1234' },
  { name: 'Priya Patel',   email: 'priya.patel@company1.com',  pw: 'Employee@1234' },
];

export default function Login() {
  const [form, setForm] = useState({ email: '', password: '', user_type: 'customer' });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();
  const companyName = import.meta.env.VITE_COMPANY_NAME || 'Corporate Loan Portal';

  async function handleSubmit(e) {
    e.preventDefault(); setError(''); setLoading(true);
    try {
      const { data } = await api.post('/api/auth/login', form);
      const payload = data.data || data;
      if (payload.token) {
        localStorage.setItem('token', payload.token);
        localStorage.setItem('user', JSON.stringify(payload.user || {}));
        navigate('/dashboard');
      } else {
        setError('Login failed: Missing token in response');
      }
    } catch (err) { setError(err.response?.data?.error || err.response?.data?.message || 'Invalid credentials'); }
    finally { setLoading(false); }
  }

  const isStaff = form.user_type === 'staff';

  return (
    <div className="min-h-screen flex bg-gradient-to-br from-sky-950 via-slate-900 to-sky-950">
      {/* Left */}
      <div className="hidden lg:flex flex-1 flex-col justify-center items-center p-16 text-white">
        <div className="max-w-md">
          <div className="flex items-center gap-3 mb-10">
            <div className="w-12 h-12 bg-sky-500 rounded-2xl flex items-center justify-center text-2xl shadow-lg shadow-sky-500/40">🏦</div>
            <div>
              <h1 className="text-2xl font-bold">{companyName}</h1>
              <p className="text-slate-400 text-sm">Employee Loan Portal</p>
            </div>
          </div>
          <h2 className="text-3xl font-bold mb-3">Your Company, Your Loans</h2>
          <p className="text-slate-400 mb-10">As an employee of our partner company, you can apply for loans at preferential rates. Track status, upload documents, and get disbursements quickly.</p>

          <div className="space-y-3">
            {[
              { icon: '💼', title: 'Employee-Linked Loans', desc: 'Your loan is linked to your company & employee ID automatically' },
              { icon: '⚡', title: 'Fast Processing',       desc: 'Applications reviewed within 24-48 hours for partner employees' },
              { icon: '📑', title: 'Digital Documents',     desc: 'Upload salary slips, ID proof and forms directly online' },
              { icon: '🔔', title: 'Live Status Updates',   desc: 'Track every stage of your application in real time' },
            ].map((f,i) => (
              <div key={i} className="flex gap-3 p-3.5 rounded-xl bg-white/5 border border-white/8">
                <span className="text-xl">{f.icon}</span>
                <div>
                  <div className="font-semibold text-sm">{f.title}</div>
                  <div className="text-slate-400 text-xs mt-0.5">{f.desc}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Right form */}
      <div className="w-full lg:w-[460px] bg-white flex items-center justify-center p-10 flex-shrink-0">
        <div className="w-full max-w-sm">
          <div className="mb-7">
            <div className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-3">{companyName}</div>
            <h2 className="text-2xl font-bold text-slate-900">Sign In</h2>
            <p className="text-slate-500 text-sm mt-1">Access your loan account</p>
          </div>

          {/* Toggle */}
          <div className="flex bg-slate-100 p-1 rounded-xl mb-6">
            {[{v:'customer',l:'👤 Employee'},{v:'staff',l:'⚙️ Staff'}].map(t => (
              <button key={t.v} type="button"
                onClick={() => setForm(f => ({...f, user_type: t.v, email:'', password:''}))}
                className={`flex-1 py-2 text-sm font-semibold rounded-lg transition-all ${
                  form.user_type === t.v ? 'bg-white text-sky-600 shadow-sm' : 'text-slate-500 hover:text-slate-700'
                }`}>
                {t.l}
              </button>
            ))}
          </div>

          {error && <div className="bg-red-50 border border-red-200 text-red-700 text-sm p-3 rounded-lg mb-4 flex items-center gap-2">⚠️ {error}</div>}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-sm font-semibold text-slate-700 mb-1.5">Email</label>
              <input type="email" required value={form.email}
                placeholder={isStaff ? 'admin@company1.com' : 'rahul.sharma@company1.com'}
                onChange={e => setForm(f=>({...f,email:e.target.value}))}
                className="w-full px-4 py-2.5 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-sky-500" />
            </div>
            <div>
              <label className="block text-sm font-semibold text-slate-700 mb-1.5">Password</label>
              <input type="password" required value={form.password}
                placeholder="Enter your password"
                onChange={e => setForm(f=>({...f,password:e.target.value}))}
                className="w-full px-4 py-2.5 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-sky-500" />
            </div>
            <button type="submit" disabled={loading}
              className="w-full bg-sky-600 hover:bg-sky-700 text-white font-semibold py-2.5 rounded-lg text-sm transition-colors disabled:opacity-60 flex items-center justify-center gap-2">
              {loading ? <><span className="animate-spin">⏳</span> Signing in...</> : `→ Sign In as ${isStaff ? 'Staff' : 'Employee'}`}
            </button>
          </form>

          {!isStaff && (
            <p className="text-center mt-4 text-xs text-slate-400">
              New employee? <Link to="/register" className="text-sky-600 font-semibold hover:underline">Register here →</Link>
            </p>
          )}

          {/* Quick-fill credentials */}
          <div className="mt-5 p-4 bg-slate-50 rounded-xl border border-slate-200">
            <p className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-2">🔑 Demo Credentials</p>
            {(isStaff ? STAFF_CREDS : EMP_CREDS).map((c,i) => (
              <button key={i} type="button"
                onClick={() => setForm(f => ({...f, email: c.email, password: c.pw}))}
                className="w-full text-left flex justify-between items-center py-1.5 px-2 hover:bg-slate-100 rounded-lg transition-colors">
                <span className="text-xs text-slate-400">{c.role || c.name}</span>
                <span className="text-xs font-mono text-sky-600">{c.email}</span>
              </button>
            ))}
            <p className="text-xs text-slate-400 mt-2">Click any row to auto-fill</p>
          </div>

          <div className="mt-4 p-3 bg-indigo-50 rounded-lg border border-indigo-200">
            <p className="text-xs text-indigo-700">
              Super Admin? <a href="http://localhost:3000" target="_blank" className="font-semibold underline">Admin Panel →</a>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
