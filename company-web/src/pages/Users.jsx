import { useState, useEffect } from 'react';
import api from '../api';

const ROLES = ['company_admin', 'manager', 'officer', 'viewer'];

function UserModal({ onClose, onSaved }) {
  const [form, setForm] = useState({ email: '', password: '', full_name: '', role: 'officer' });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault(); setError(''); setLoading(true);
    try {
      await api.post('/api/users', form);
      onSaved();
      onClose();
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to create user');
    } finally { setLoading(false); }
  }

  return (
    <div className="modal-overlay" onClick={e => e.target === e.currentTarget && onClose()}>
      <div className="modal">
        <div className="modal-header">
          <span className="modal-title">Add Staff User</span>
          <button className="modal-close" onClick={onClose}>×</button>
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
            <label>Password</label>
            <input className="form-control" type="password" value={form.password}
              onChange={e => setForm(f => ({...f, password: e.target.value}))} required minLength={8} />
          </div>
          <div className="form-group">
            <label>Role</label>
            <select className="form-control" value={form.role}
              onChange={e => setForm(f => ({...f, role: e.target.value}))}>
              {ROLES.map(r => <option key={r} value={r}>{r.replace('_', ' ').toUpperCase()}</option>)}
            </select>
          </div>
          <div className="flex gap-2" style={{marginTop:4}}>
            <button type="button" className="btn btn-ghost" style={{flex:1}} onClick={onClose}>Cancel</button>
            <button className="btn btn-primary" style={{flex:1}} disabled={loading}>
              {loading ? 'Creating...' : 'Create User'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default function Users() {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const currentUser = JSON.parse(localStorage.getItem('user') || '{}');

  function load() {
    setLoading(true);
    api.get('/api/users').then(r => setUsers(r.data)).finally(() => setLoading(false));
  }

  useEffect(load, []);

  async function updateRole(id, role) {
    try { await api.patch(`/api/users/${id}`, { role }); load(); }
    catch (err) { alert(err.response?.data?.error || 'Failed'); }
  }

  async function toggleStatus(id, currentStatus) {
    const newStatus = currentStatus === 'active' ? 'disabled' : 'active';
    try { await api.patch(`/api/users/${id}`, { status: newStatus }); load(); }
    catch (err) { alert(err.response?.data?.error || 'Failed'); }
  }

  return (
    <div className="page-content">
      <div className="topbar">
        <h1>Staff Users</h1>
        <button className="btn btn-primary" onClick={() => setShowModal(true)}>+ Add User</button>
      </div>

      {showModal && <UserModal onClose={() => setShowModal(false)} onSaved={load} />}

      <div className="card" style={{marginTop:24}}>
        {loading ? <div className="spinner"/> : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr><th>Name</th><th>Email</th><th>Role</th><th>Status</th><th>Actions</th></tr>
              </thead>
              <tbody>
                {users.map(u => (
                  <tr key={u.id}>
                    <td><strong>{u.full_name}</strong></td>
                    <td>{u.email}</td>
                    <td>
                      {u.id === currentUser.id ? (
                        <span className="badge badge-active">{u.role.replace('_',' ')}</span>
                      ) : (
                        <select className="form-control" style={{width:140, padding:'4px 8px'}}
                          value={u.role} onChange={e => updateRole(u.id, e.target.value)}>
                          {ROLES.map(r => <option key={r} value={r}>{r.replace('_',' ')}</option>)}
                        </select>
                      )}
                    </td>
                    <td>
                      <span className={`badge badge-${u.status}`}>{u.status}</span>
                    </td>
                    <td>
                      {u.id !== currentUser.id && (
                        <button
                          className={`btn btn-sm ${u.status === 'active' ? 'btn-danger' : 'btn-success'}`}
                          onClick={() => toggleStatus(u.id, u.status)}>
                          {u.status === 'active' ? 'Disable' : 'Enable'}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
                {users.length === 0 && (
                  <tr><td colSpan={5} className="empty">No staff users yet</td></tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
