import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../api';

export default function NewApplication() {
  const [form, setForm] = useState({ loan_amount: '', loan_purpose: '', loan_tenure_months: '', notes: '' });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  async function handleSubmit(e) {
    e.preventDefault(); setError(''); setLoading(true);
    try {
      const { data } = await api.post('/api/applications', form);
      navigate(`/applications/${data.id}`);
    } catch (err) { setError(err.response?.data?.error || 'Failed'); }
    finally { setLoading(false); }
  }

  return (
    <div className="page-content">
      <div className="topbar"><h1>New Loan Application</h1></div>
      <div className="card" style={{maxWidth:560, marginTop:24}}>
        <div className="card-title">Loan Details</div>
        {error && <div className="alert alert-error">{error}</div>}
        <form onSubmit={handleSubmit}>
          <div className="form-row">
            <div className="form-group">
              <label>Loan Amount (₹)</label>
              <input className="form-control" type="number" min="1" value={form.loan_amount}
                onChange={e => setForm(f=>({...f,loan_amount:e.target.value}))} required />
            </div>
            <div className="form-group">
              <label>Tenure (months)</label>
              <input className="form-control" type="number" min="1" value={form.loan_tenure_months}
                onChange={e => setForm(f=>({...f,loan_tenure_months:e.target.value}))} />
            </div>
          </div>
          <div className="form-group">
            <label>Purpose</label>
            <input className="form-control" value={form.loan_purpose}
              onChange={e => setForm(f=>({...f,loan_purpose:e.target.value}))} required placeholder="e.g. Home renovation, Business expansion" />
          </div>
          <div className="form-group">
            <label>Additional Notes</label>
            <textarea className="form-control" rows={4} value={form.notes}
              onChange={e => setForm(f=>({...f,notes:e.target.value}))} placeholder="Any additional information..." />
          </div>
          <div className="flex gap-2">
            <button type="button" className="btn btn-ghost" onClick={() => navigate('/applications')}>Cancel</button>
            <button className="btn btn-primary" disabled={loading}>{loading ? 'Saving...' : 'Create Application'}</button>
          </div>
        </form>
      </div>
    </div>
  );
}
