import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import api from '../api';

const STATUSES = ['', 'draft', 'submitted', 'under_review', 'more_information_required', 'approved', 'rejected'];

export default function Applications() {
  const [apps, setApps] = useState([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const user = JSON.parse(localStorage.getItem('user') || '{}');
  const isStaff = ['company_admin', 'manager', 'officer', 'viewer'].includes(user.role);
  const limit = 15;

  function load() {
    setLoading(true);
    const params = new URLSearchParams({ page, limit });
    if (status) params.append('status', status);
    api.get(`/api/applications?${params}`)
      .then(r => { setApps(r.data.data || []); setTotal(r.data.total || 0); })
      .finally(() => setLoading(false));
  }

  useEffect(load, [status, page]);

  return (
    <div className="page-content">
      <div className="topbar">
        <h1>Applications</h1>
        {!isStaff && <Link to="/applications/new" className="btn btn-primary">+ New Application</Link>}
      </div>

      <div className="card" style={{marginTop:24}}>
        <div className="flex-between" style={{marginBottom:14}}>
          <select className="form-control" style={{width:220}}
            value={status} onChange={e => { setStatus(e.target.value); setPage(1); }}>
            {STATUSES.map(s => <option key={s} value={s}>{s || 'All Statuses'}</option>)}
          </select>
          <span className="text-muted">{total} total</span>
        </div>

        {loading ? <div className="spinner"/> : (
          <>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    {isStaff && <th>Customer</th>}
                    <th>Purpose</th><th>Amount</th><th>Tenure</th>
                    <th>Status</th><th>Date</th><th></th>
                  </tr>
                </thead>
                <tbody>
                  {apps.map(a => (
                    <tr key={a.id}>
                      {isStaff && <td><strong>{a.customer_name}</strong><div className="text-muted">{a.customer_email}</div></td>}
                      <td>{a.loan_purpose}</td>
                      <td>₹{Number(a.loan_amount).toLocaleString()}</td>
                      <td>{a.loan_tenure_months ? `${a.loan_tenure_months}m` : '—'}</td>
                      <td><span className={`badge badge-${a.status}`}>{a.status.replace(/_/g,' ')}</span></td>
                      <td className="text-muted">{new Date(a.created_at).toLocaleDateString()}</td>
                      <td><Link to={`/applications/${a.id}`} className="btn btn-ghost btn-sm">View</Link></td>
                    </tr>
                  ))}
                  {apps.length === 0 && <tr><td colSpan={7} className="empty">No applications</td></tr>}
                </tbody>
              </table>
            </div>
            <div className="flex-between" style={{marginTop:14}}>
              <button className="btn btn-ghost btn-sm" disabled={page === 1} onClick={() => setPage(p => p-1)}>← Prev</button>
              <span className="text-muted">Page {page}</span>
              <button className="btn btn-ghost btn-sm" disabled={apps.length < limit} onClick={() => setPage(p => p+1)}>Next →</button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
