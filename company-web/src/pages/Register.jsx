import { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import api from '../api';

export default function Register() {
  const [form, setForm] = useState({ email: '', password: '', full_name: '', phone: '' });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();
  const companyName = import.meta.env.VITE_COMPANY_NAME || 'Company Portal';

  async function handleSubmit(e) {
    e.preventDefault(); setError(''); setLoading(true);
    try {
      const { data } = await api.post('/api/auth/register', form);
      localStorage.setItem('token', data.token);
      localStorage.setItem('user', JSON.stringify(data.user));
      navigate('/dashboard');
    } catch (err) {
      setError(err.response?.data?.error || 'Registration failed');
    } finally { setLoading(false); }
  }

  return (
    <div className="login-wrap">
      <div className="login-card">
        <div className="login-logo">
          <h2>🏦 {companyName}</h2>
          <p>Create your account</p>
        </div>
        {error && <div className="alert alert-error">{error}</div>}
        <form onSubmit={handleSubmit}>
          <div className="form-group">
            <label>Full Name</label>
            <input className="form-control" value={form.full_name}
              onChange={e => setForm(f => ({...f, full_name: e.target.value}))} required />
          </div>
          <div className="form-group">
            <label>Email</label>
            <input className="form-control" type="email" value={form.email}
              onChange={e => setForm(f => ({...f, email: e.target.value}))} required />
          </div>
          <div className="form-group">
            <label>Phone</label>
            <input className="form-control" value={form.phone}
              onChange={e => setForm(f => ({...f, phone: e.target.value}))} />
          </div>
          <div className="form-group">
            <label>Password (min 8 chars)</label>
            <input className="form-control" type="password" value={form.password}
              onChange={e => setForm(f => ({...f, password: e.target.value}))} required minLength={8} />
          </div>
          <button className="btn btn-primary" style={{width:'100%'}} disabled={loading}>
            {loading ? 'Creating account...' : 'Register'}
          </button>
        </form>
        <p style={{textAlign:'center', marginTop:16, fontSize:13, color:'#64748b'}}>
          Already have an account? <Link to="/login" style={{color:'#3b82f6'}}>Sign in</Link>
        </p>
      </div>
    </div>
  );
}
