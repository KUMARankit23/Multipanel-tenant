import { useState, useEffect } from 'react';
import api from '../api';

export default function AuditLog() {
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filters, setFilters] = useState({ action: '', from: '', to: '' });

  function load() {
    setLoading(true);
    const params = new URLSearchParams();
    if (filters.action) params.append('action', filters.action);
    if (filters.from)   params.append('from', filters.from);
    if (filters.to)     params.append('to', filters.to);
    api.get(`/api/audit?${params}`)
      .then(r => setLogs(r.data.data || []))
      .finally(() => setLoading(false));
  }

  useEffect(load, []);

  return (
    <div className="page-content">
      <div className="topbar"><h1>Audit Log</h1></div>

      <div className="card" style={{marginTop:24}}>
        <div className="form-row" style={{alignItems:'end', marginBottom:16}}>
          <div className="form-group" style={{marginBottom:0}}>
            <label>Action</label>
            <input className="form-control" placeholder="e.g. LOGIN"
              value={filters.action} onChange={e => setFilters(f => ({...f, action: e.target.value}))} />
          </div>
          <div className="form-group" style={{marginBottom:0}}>
            <label>From</label>
            <input className="form-control" type="date" value={filters.from}
              onChange={e => setFilters(f => ({...f, from: e.target.value}))} />
          </div>
          <div className="form-group" style={{marginBottom:0}}>
            <label>To</label>
            <input className="form-control" type="date" value={filters.to}
              onChange={e => setFilters(f => ({...f, to: e.target.value}))} />
          </div>
          <button className="btn btn-primary" onClick={load}>Filter</button>
        </div>

        {loading ? <div className="spinner"/> : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr><th>Time</th><th>Actor</th><th>Role</th><th>Action</th><th>Resource</th><th>IP</th></tr>
              </thead>
              <tbody>
                {logs.map(l => (
                  <tr key={l.id}>
                    <td className="text-muted">{new Date(l.created_at).toLocaleString()}</td>
                    <td>{l.actor_id ? l.actor_id.substring(0,8)+'...' : '—'}</td>
                    <td>{l.actor_role || '—'}</td>
                    <td><span className="badge badge-submitted">{l.action}</span></td>
                    <td className="text-muted">{l.resource_type || '—'} {l.resource_id ? l.resource_id.substring(0,8)+'...' : ''}</td>
                    <td className="text-muted">{l.ip_address || '—'}</td>
                  </tr>
                ))}
                {logs.length === 0 && <tr><td colSpan={6} className="empty">No audit entries</td></tr>}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
