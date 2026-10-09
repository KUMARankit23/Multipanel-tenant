import { useState, useEffect } from 'react';
import api from '../api';

export default function Reports() {
  const [summary, setSummary] = useState(null);
  const [apps, setApps] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filters, setFilters] = useState({ from: '', to: '', status: '' });

  function load() {
    setLoading(true);
    const params = new URLSearchParams();
    if (filters.from)   params.append('from', filters.from);
    if (filters.to)     params.append('to', filters.to);
    if (filters.status) params.append('status', filters.status);

    Promise.all([
      api.get(`/api/reports/summary?${params}`),
      api.get(`/api/reports/applications?${params}&limit=50`)
    ]).then(([s, a]) => {
      setSummary(s.data);
      setApps(a.data.data || []);
    }).finally(() => setLoading(false));
  }

  useEffect(load, []);

  return (
    <div className="page-content">
      <div className="topbar"><h1>Reports</h1></div>

      {/* Filters */}
      <div className="card" style={{marginTop:24}}>
        <div className="form-row" style={{alignItems:'end', marginBottom:0}}>
          <div className="form-group" style={{marginBottom:0}}>
            <label>From Date</label>
            <input className="form-control" type="date" value={filters.from}
              onChange={e => setFilters(f => ({...f, from: e.target.value}))} />
          </div>
          <div className="form-group" style={{marginBottom:0}}>
            <label>To Date</label>
            <input className="form-control" type="date" value={filters.to}
              onChange={e => setFilters(f => ({...f, to: e.target.value}))} />
          </div>
          <div className="form-group" style={{marginBottom:0}}>
            <label>Status</label>
            <select className="form-control" value={filters.status}
              onChange={e => setFilters(f => ({...f, status: e.target.value}))}>
              <option value="">All</option>
              <option value="draft">Draft</option>
              <option value="submitted">Submitted</option>
              <option value="under_review">Under Review</option>
              <option value="more_information_required">More Info Required</option>
              <option value="approved">Approved</option>
              <option value="rejected">Rejected</option>
            </select>
          </div>
          <button className="btn btn-primary" onClick={load}>Apply Filters</button>
          <button className="btn btn-ghost" onClick={() => { setFilters({ from:'', to:'', status:'' }); setTimeout(load, 0); }}>
            Clear
          </button>
        </div>
      </div>

      {loading ? <div className="spinner"/> : (
        <>
          {/* Summary stats */}
          {summary && (
            <div className="stats-grid">
              <div className="stat-card"><div className="stat-label">Total</div><div className="stat-value blue">{summary.applications.total}</div></div>
              <div className="stat-card"><div className="stat-label">Draft</div><div className="stat-value" style={{color:'#64748b'}}>{summary.applications.draft}</div></div>
              <div className="stat-card"><div className="stat-label">Submitted</div><div className="stat-value orange">{summary.applications.submitted}</div></div>
              <div className="stat-card"><div className="stat-label">Under Review</div><div className="stat-value" style={{color:'#8b5cf6'}}>{summary.applications.under_review}</div></div>
              <div className="stat-card"><div className="stat-label">More Info</div><div className="stat-value" style={{color:'#f59e0b'}}>{summary.applications.more_info_required}</div></div>
              <div className="stat-card"><div className="stat-label">Approved</div><div className="stat-value green">{summary.applications.approved}</div></div>
              <div className="stat-card"><div className="stat-label">Rejected</div><div className="stat-value red">{summary.applications.rejected}</div></div>
              <div className="stat-card"><div className="stat-label">Customers</div><div className="stat-value blue">{summary.total_customers}</div></div>
            </div>
          )}

          {/* Applications table */}
          <div className="card">
            <div className="card-title">Applications ({apps.length})</div>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Customer</th><th>Purpose</th><th>Amount</th>
                    <th>Status</th><th>Applied</th><th>Decided</th>
                  </tr>
                </thead>
                <tbody>
                  {apps.map(a => (
                    <tr key={a.id}>
                      <td>
                        <strong>{a.customer_name}</strong>
                        <div className="text-muted">{a.customer_email}</div>
                      </td>
                      <td>{a.loan_purpose}</td>
                      <td>₹{Number(a.loan_amount).toLocaleString()}</td>
                      <td><span className={`badge badge-${a.status}`}>{a.status.replace(/_/g,' ')}</span></td>
                      <td className="text-muted">{new Date(a.created_at).toLocaleDateString()}</td>
                      <td className="text-muted">{a.decided_at ? new Date(a.decided_at).toLocaleDateString() : '—'}</td>
                    </tr>
                  ))}
                  {apps.length === 0 && <tr><td colSpan={6} className="empty">No applications found</td></tr>}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
