import { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import api from '../api';

export default function ApplicationDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [app, setApp] = useState(null);
  const [loading, setLoading] = useState(true);
  const [action, setAction] = useState('');
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const fileRef = useRef();
  const user = JSON.parse(localStorage.getItem('user') || '{}');
  const isStaff = ['company_admin', 'manager', 'officer', 'viewer'].includes(user.role);
  const canDecide = ['company_admin', 'manager', 'officer'].includes(user.role);

  function load() {
    api.get(`/api/applications/${id}`).then(r => setApp(r.data)).catch(() => navigate('/applications')).finally(() => setLoading(false));
  }

  useEffect(load, [id]);

  async function submitDecision(e) {
    e.preventDefault(); if (!action) return;
    setSubmitting(true); setError(''); setSuccess('');
    try {
      const { data } = await api.post(`/api/applications/${id}/decision`, { action, note });
      setSuccess(data.message); setAction(''); setNote(''); load();
    } catch (err) { setError(err.response?.data?.error || 'Failed'); }
    finally { setSubmitting(false); }
  }

  async function submitApp() {
    setSubmitting(true); setError('');
    try { await api.post(`/api/applications/${id}/submit`); setSuccess('Submitted!'); load(); }
    catch (err) { setError(err.response?.data?.error || 'Failed'); }
    finally { setSubmitting(false); }
  }

  async function uploadFile() {
    const file = fileRef.current?.files?.[0];
    if (!file) return;
    const fd = new FormData(); fd.append('file', file);
    setSubmitting(true); setError('');
    try { await api.post(`/api/documents/${id}`, fd, { headers: {'Content-Type':'multipart/form-data'} }); setSuccess('File uploaded!'); load(); fileRef.current.value = ''; }
    catch (err) { setError(err.response?.data?.error || 'Upload failed'); }
    finally { setSubmitting(false); }
  }

  async function downloadDoc(docId, name) {
    try {
      const r = await api.get(`/api/documents/${id}/${docId}`, { responseType: 'blob' });
      const url = URL.createObjectURL(r.data);
      const a = document.createElement('a'); a.href = url; a.download = name; a.click(); URL.revokeObjectURL(url);
    } catch { setError('Download failed'); }
  }

  if (loading) return <div className="page-content"><div className="spinner"/></div>;
  if (!app) return null;

  return (
    <div className="page-content">
      <div className="topbar">
        <h1>Application Details</h1>
        <button className="btn btn-ghost btn-sm" onClick={() => navigate('/applications')}>← Back</button>
      </div>

      <div style={{display:'grid', gridTemplateColumns:'1fr 340px', gap:20, marginTop:24}}>
        <div>
          {error && <div className="alert alert-error">{error}</div>}
          {success && <div className="alert alert-success">{success}</div>}

          <div className="card">
            <div className="flex-between" style={{marginBottom:14}}>
              <div className="card-title" style={{marginBottom:0}}>Loan Details</div>
              <span className={`badge badge-${app.status}`}>{app.status.replace(/_/g,' ')}</span>
            </div>
            <table style={{width:'100%'}}>
              <tbody>
                <tr><td style={{color:'#888',width:160}}>Customer</td><td><strong>{app.customer_name}</strong> ({app.customer_email})</td></tr>
                <tr><td style={{color:'#888'}}>Amount</td><td>₹{Number(app.loan_amount).toLocaleString()}</td></tr>
                <tr><td style={{color:'#888'}}>Purpose</td><td>{app.loan_purpose}</td></tr>
                <tr><td style={{color:'#888'}}>Tenure</td><td>{app.loan_tenure_months ? `${app.loan_tenure_months} months` : '—'}</td></tr>
                <tr><td style={{color:'#888'}}>Notes</td><td>{app.notes || '—'}</td></tr>
                {app.decision_note && <tr><td style={{color:'#888'}}>Decision Note</td><td>{app.decision_note}</td></tr>}
                {app.decided_at && <tr><td style={{color:'#888'}}>Decided At</td><td>{new Date(app.decided_at).toLocaleString()}</td></tr>}
                <tr><td style={{color:'#888'}}>Applied</td><td>{new Date(app.created_at).toLocaleString()}</td></tr>
              </tbody>
            </table>

            {app.status === 'draft' && user.role === 'customer' && (
              <button className="btn btn-primary" style={{marginTop:16}} onClick={submitApp} disabled={submitting}>
                Submit Application
              </button>
            )}
          </div>

          <div className="card">
            <div className="card-title">Documents ({app.documents?.length || 0})</div>
            {app.documents?.map(d => (
              <div key={d.id} className="flex-between" style={{padding:'8px 0',borderBottom:'1px solid #f1f5f9'}}>
                <span>{d.original_name} <span className="text-muted">({(d.size_bytes/1024).toFixed(0)} KB)</span></span>
                <button className="btn btn-ghost btn-sm" onClick={() => downloadDoc(d.id, d.original_name)}>Download</button>
              </div>
            ))}
            {(user.role === 'customer' || isStaff) && (
              <div style={{marginTop:14, display:'flex', gap:10, alignItems:'center'}}>
                <input type="file" ref={fileRef} accept=".pdf,.jpg,.jpeg,.png" />
                <button className="btn btn-primary btn-sm" onClick={uploadFile} disabled={submitting}>Upload</button>
              </div>
            )}
          </div>
        </div>

        <div>
          <div className="card">
            <div className="card-title">Status History</div>
            {app.history?.length === 0 ? <div className="text-muted">No history</div> : (
              <ul className="status-timeline">
                {app.history?.map((h, i) => (
                  <li key={i}>
                    <div><span className={`badge badge-${h.to_status}`}>{h.to_status.replace(/_/g,' ')}</span></div>
                    {h.note && <div style={{fontSize:12,marginTop:4,color:'#555'}}>{h.note}</div>}
                    <div className="text-muted" style={{fontSize:11,marginTop:3}}>
                      {h.changed_by_name || 'System'} · {new Date(h.created_at).toLocaleString()}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {isStaff && canDecide && !['approved','rejected'].includes(app.status) && (
            <div className="card">
              <div className="card-title">Make Decision</div>
              <form onSubmit={submitDecision}>
                <div className="form-group">
                  <label>Action</label>
                  <select className="form-control" value={action} onChange={e=>setAction(e.target.value)} required>
                    <option value="">Select action</option>
                    <option value="review">Move to Review</option>
                    <option value="more_info">Request More Info</option>
                    {['company_admin','manager'].includes(user.role) && (
                      <>
                        <option value="approve">Approve</option>
                        <option value="reject">Reject</option>
                      </>
                    )}
                  </select>
                </div>
                <div className="form-group">
                  <label>Note</label>
                  <textarea className="form-control" rows={3} value={note}
                    onChange={e=>setNote(e.target.value)} placeholder="Add a note..." />
                </div>
                <button className="btn btn-primary" style={{width:'100%'}} disabled={submitting || !action}>
                  {submitting ? 'Submitting...' : 'Submit Decision'}
                </button>
              </form>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
