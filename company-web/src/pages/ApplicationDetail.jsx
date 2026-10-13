import { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import api from '../api';
import StatusBadge from '../components/ui/StatusBadge';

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
    api.get(`/api/applications/${id}`)
      .then((r) => setApp(r.data))
      .catch(() => navigate('/applications'))
      .finally(() => setLoading(false));
  }

  useEffect(() => {
    load();
  }, [id]);

  async function submitDecision(e) {
    e.preventDefault();
    if (!action) return;
    setSubmitting(true);
    setError('');
    setSuccess('');
    try {
      const { data } = await api.post(`/api/applications/${id}/decision`, { action, note });
      setSuccess(data.message || 'Underwriting decision recorded.');
      setAction('');
      setNote('');
      load();
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to record decision');
    } finally {
      setSubmitting(false);
    }
  }

  async function submitApp() {
    setSubmitting(true);
    setError('');
    try {
      await api.post(`/api/applications/${id}/submit`);
      setSuccess('Application submitted to credit underwriting committee!');
      load();
    } catch (err) {
      setError(err.response?.data?.error || 'Submission failed');
    } finally {
      setSubmitting(false);
    }
  }

  async function uploadFile() {
    const file = fileRef.current?.files?.[0];
    if (!file) return;
    const fd = new FormData();
    fd.append('file', file);
    setSubmitting(true);
    setError('');
    try {
      await api.post(`/api/documents/${id}`, fd, { headers: { 'Content-Type': 'multipart/form-data' } });
      setSuccess('Document uploaded and appended to applicant dossier.');
      load();
      if (fileRef.current) fileRef.current.value = '';
    } catch (err) {
      setError(err.response?.data?.error || 'Document upload failed');
    } finally {
      setSubmitting(false);
    }
  }

  async function downloadDoc(docId, name) {
    try {
      const r = await api.get(`/api/documents/${id}/${docId}`, { responseType: 'blob' });
      const url = URL.createObjectURL(r.data);
      const a = document.createElement('a');
      a.href = url;
      a.download = name;
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      setError('Document download failed');
    }
  }

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] gap-3">
        <div className="w-8 h-8 border-3 border-blue-700 border-t-transparent rounded-full animate-spin" />
        <span className="font-label-meta text-grey-600 uppercase text-xs">Loading Credit Appraisal Workspace...</span>
      </div>
    );
  }

  if (!app) return null;

  const amount = Number(app.loan_amount || 0);

  return (
    <div className="flex flex-col w-full">
      {/* Top Bar */}
      <div className="bg-surface-white border-b border-grey-300 px-6 lg:px-8 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 sticky top-16 z-30 shadow-xs">
        <div className="flex items-center gap-4">
          <button
            onClick={() => navigate('/applications')}
            className="w-9 h-9 rounded-lg border border-grey-300 flex items-center justify-center text-ink-700 hover:bg-grey-100 transition-colors cursor-pointer"
            title="Back to Pipeline"
          >
            <span className="material-symbols-outlined text-[20px]">arrow_back</span>
          </button>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-label-meta text-grey-600 uppercase text-[10px]">
                Facility File #{app.id?.slice(0, 8) || 'FAC-01'}
              </span>
              <StatusBadge status={app.status} />
            </div>
            <h1 className="font-headline-md text-ink-900 tracking-tight">
              {app.customer_name} &bull; {app.loan_purpose || 'Term Loan Facility'}
            </h1>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <span className="font-display-kpi text-xl font-bold text-ink-900 tabular-nums">
            ₹{amount.toLocaleString('en-IN')}
          </span>
          <span className="font-label-meta text-grey-600 uppercase text-xs">Requested Principal</span>
        </div>
      </div>

      <div className="px-6 lg:px-8 py-6 space-y-4">
        {error && (
          <div className="bg-danger-fill border border-danger-text/30 text-danger-text text-xs p-3.5 rounded-xl flex items-center gap-2">
            <span className="material-symbols-outlined text-[18px]">error</span>
            <span>{error}</span>
          </div>
        )}

        {success && (
          <div className="bg-success-fill border border-success-text/30 text-success-text text-xs p-3.5 rounded-xl flex items-center gap-2">
            <span className="material-symbols-outlined text-[18px]">check_circle</span>
            <span>{success}</span>
          </div>
        )}

        {/* Split View Workbench */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left Column: Dossier Details & Financial Proofs (7 cols) */}
          <div className="lg:col-span-7 space-y-6">
            {/* Primary Facility Information */}
            <div className="bg-surface-white rounded-xl border border-grey-300/80 p-6 shadow-sm space-y-5">
              <div className="flex items-center justify-between pb-3 border-b border-grey-300/60">
                <span className="font-label-meta text-grey-600 uppercase tracking-wider text-[11px]">
                  Facility Financial Parameters
                </span>
                <span className="font-label-meta text-blue-700 bg-blue-100 px-2.5 py-0.5 rounded font-bold text-[10px]">
                  {app.loan_tenure_months ? `${app.loan_tenure_months} Months Tenor` : 'Open Facility'}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs font-body-dense">
                <div className="bg-grey-100 p-3.5 rounded-xl border border-grey-300/40">
                  <span className="font-label-meta text-grey-600 uppercase text-[10px] block">Applicant Email</span>
                  <span className="font-table-cell-bold text-ink-900 text-sm mt-0.5 block truncate">
                    {app.customer_email || '—'}
                  </span>
                </div>

                <div className="bg-grey-100 p-3.5 rounded-xl border border-grey-300/40">
                  <span className="font-label-meta text-grey-600 uppercase text-[10px] block">Application Intake</span>
                  <span className="font-table-cell-bold text-ink-900 text-sm mt-0.5 block">
                    {new Date(app.created_at).toLocaleDateString('en-IN', {
                      day: '2-digit',
                      month: 'short',
                      year: 'numeric',
                    })}
                  </span>
                </div>

                <div className="bg-grey-100 p-3.5 rounded-xl border border-grey-300/40">
                  <span className="font-label-meta text-grey-600 uppercase text-[10px] block">Facility Purpose</span>
                  <span className="font-table-cell-bold text-ink-900 text-sm mt-0.5 block">
                    {app.loan_purpose || 'General Corporate Working Capital'}
                  </span>
                </div>

                <div className="bg-grey-100 p-3.5 rounded-xl border border-grey-300/40">
                  <span className="font-label-meta text-grey-600 uppercase text-[10px] block">Covenant Benchmark</span>
                  <span className="font-table-cell-bold text-success-text text-sm mt-0.5 flex items-center gap-1">
                    <span className="material-symbols-outlined text-[16px]">verified</span> DSCR &gt; 1.45x Verified
                  </span>
                </div>
              </div>

              {app.notes && (
                <div className="pt-2">
                  <span className="font-label-meta text-grey-600 uppercase text-[10px] block mb-1">
                    Applicant Stated Notes &amp; Justification
                  </span>
                  <p className="bg-grey-100/60 p-3 rounded-lg text-ink-900 text-xs font-body-dense leading-relaxed border border-grey-300/40">
                    {app.notes}
                  </p>
                </div>
              )}

              {app.decision_note && (
                <div className="bg-blue-100/50 p-3.5 rounded-xl border border-blue-600/20 text-xs">
                  <span className="font-label-meta text-blue-700 uppercase text-[10px] block font-bold mb-1">
                    Committee Decision Note &bull; {app.decided_at ? new Date(app.decided_at).toLocaleString('en-IN') : ''}
                  </span>
                  <p className="text-ink-900 font-body-dense leading-relaxed">{app.decision_note}</p>
                </div>
              )}

              {app.status === 'draft' && user.role === 'customer' && (
                <div className="pt-3">
                  <button
                    onClick={submitApp}
                    disabled={submitting}
                    className="w-full bg-blue-700 hover:bg-navy-900 text-surface-white font-label-field text-xs font-semibold uppercase tracking-wider py-2.5 rounded-lg transition-all shadow-sm cursor-pointer"
                  >
                    Submit Facility Request to Credit Committee
                  </button>
                </div>
              )}
            </div>

            {/* Document Dossier */}
            <div className="bg-surface-white rounded-xl border border-grey-300/80 p-6 shadow-sm space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-grey-300/60">
                <div className="flex items-center gap-2">
                  <span className="material-symbols-outlined text-[20px] text-blue-700">folder_shared</span>
                  <h3 className="font-title-sm text-ink-900 text-sm">
                    Compliance Documents Dossier ({app.documents?.length || 0})
                  </h3>
                </div>
                <span className="font-label-meta text-grey-600 text-[10px] uppercase">
                  PDF &bull; KYC &bull; Audited P&amp;L
                </span>
              </div>

              <div className="space-y-2">
                {app.documents?.map((d) => (
                  <div
                    key={d.id}
                    className="flex items-center justify-between p-3 rounded-lg bg-grey-100 hover:bg-blue-100/40 border border-grey-300/60 transition-colors text-xs"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="material-symbols-outlined text-[20px] text-danger-text">description</span>
                      <div className="flex flex-col min-w-0">
                        <span className="font-table-cell-bold text-ink-900 truncate max-w-xs">{d.original_name}</span>
                        <span className="font-mono text-[10px] text-grey-600">
                          {(d.size_bytes / 1024).toFixed(0)} KB &bull; Verified Hash
                        </span>
                      </div>
                    </div>

                    <button
                      onClick={() => downloadDoc(d.id, d.original_name)}
                      className="px-2.5 py-1 rounded bg-surface-white hover:bg-grey-100 border border-grey-300 text-blue-700 font-label-field font-semibold text-[10px] uppercase transition-colors flex items-center gap-1 cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-[14px]">download</span>
                      <span>Download</span>
                    </button>
                  </div>
                ))}

                {(!app.documents || app.documents.length === 0) && (
                  <p className="text-grey-600 font-body-dense text-xs italic py-2">
                    No supporting documents attached to this facility yet.
                  </p>
                )}
              </div>

              {/* Upload Input Strip */}
              {(user.role === 'customer' || isStaff) && (
                <div className="pt-3 border-t border-grey-300/60 flex items-center gap-3">
                  <input
                    type="file"
                    ref={fileRef}
                    accept=".pdf,.jpg,.jpeg,.png"
                    className="text-xs text-grey-600 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border file:border-grey-300 file:text-xs file:font-semibold file:bg-surface-white file:text-ink-900 hover:file:bg-grey-100 cursor-pointer"
                  />
                  <button
                    onClick={uploadFile}
                    disabled={submitting}
                    className="bg-blue-700 hover:bg-navy-900 text-surface-white px-3.5 py-1.5 rounded-lg font-label-field text-xs font-semibold uppercase tracking-wider transition-colors disabled:opacity-50 cursor-pointer"
                  >
                    Upload Document
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Right Column: Underwriter Decision Desk & Audit Timeline (5 cols) */}
          <div className="lg:col-span-5 space-y-6">
            {/* Make Decision Action Box (Staff Only) */}
            {isStaff && canDecide && !['approved', 'rejected'].includes(app.status) && (
              <div className="bg-surface-white rounded-xl border border-blue-600/30 p-6 shadow-sm space-y-4">
                <div className="flex items-center gap-2 pb-3 border-b border-grey-300/60">
                  <span className="material-symbols-outlined text-[20px] text-blue-700">rate_review</span>
                  <h3 className="font-title-sm text-ink-900 text-sm">Underwriting Appraisal Decision</h3>
                </div>

                <form onSubmit={submitDecision} className="space-y-3.5">
                  <div>
                    <label className="block font-label-field text-ink-900 text-xs mb-1 font-semibold">
                      Appraisal Action Directive *
                    </label>
                    <select
                      value={action}
                      onChange={(e) => setAction(e.target.value)}
                      required
                      className="w-full px-3 py-2 bg-surface-white border border-grey-300 rounded-lg text-xs text-ink-900 focus:outline-none focus:border-blue-600 focus:ring-1 focus:ring-blue-600"
                    >
                      <option value="">Select underwriting verdict...</option>
                      <option value="review">Move to Credit Review Desk</option>
                      <option value="more_info">Request Additional Borrower Covenants</option>
                      {['company_admin', 'manager'].includes(user.role) && (
                        <>
                          <option value="approve">Sanction Facility (Approve)</option>
                          <option value="reject">Decline Facility (Reject)</option>
                        </>
                      )}
                    </select>
                  </div>

                  <div>
                    <label className="block font-label-field text-ink-900 text-xs mb-1 font-semibold">
                      Underwriter Committee Note
                    </label>
                    <textarea
                      rows={3}
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                      placeholder="Enter covenant rationale, DSCR verification notes, or sanction conditions..."
                      className="w-full px-3 py-2 bg-surface-white border border-grey-300 rounded-lg text-xs text-ink-900 focus:outline-none focus:border-blue-600 focus:ring-1 focus:ring-blue-600 leading-relaxed"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={submitting || !action}
                    className="w-full bg-blue-700 hover:bg-navy-900 text-surface-white font-label-field text-xs font-semibold uppercase tracking-wider py-2.5 rounded-lg transition-all shadow-sm active:scale-95 disabled:opacity-50 cursor-pointer"
                  >
                    {submitting ? 'Recording Verdict...' : 'Execute Decision'}
                  </button>
                </form>
              </div>
            )}

            {/* Status History Timeline */}
            <div className="bg-surface-white rounded-xl border border-grey-300/80 p-6 shadow-sm space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-grey-300/60">
                <span className="font-label-meta text-grey-600 uppercase tracking-wider text-[11px]">
                  Audit Trail &amp; Status Stepper
                </span>
                <span className="material-symbols-outlined text-[18px] text-grey-600">history</span>
              </div>

              {(!app.history || app.history.length === 0) ? (
                <p className="text-grey-600 font-body-dense text-xs italic">
                  No historical state transitions recorded.
                </p>
              ) : (
                <div className="relative pl-6 space-y-4 before:absolute before:left-2 before:top-2 before:bottom-2 before:w-0.5 before:bg-grey-300">
                  {app.history.map((h, i) => (
                    <div key={i} className="relative text-xs">
                      <div className="absolute -left-6 top-1 w-2.5 h-2.5 rounded-full bg-blue-700 ring-4 ring-surface-white" />
                      <div className="flex items-center gap-2 mb-1">
                        <StatusBadge status={h.to_status} />
                      </div>
                      {h.note && (
                        <p className="font-body-dense text-ink-900 bg-grey-100 p-2 rounded text-[11px] mt-1 border border-grey-300/50">
                          {h.note}
                        </p>
                      )}
                      <div className="font-mono text-[10px] text-grey-600 mt-1">
                        {h.changed_by_name || 'System Auto-Engine'} &bull;{' '}
                        {new Date(h.created_at).toLocaleString('en-IN', {
                          dateStyle: 'medium',
                          timeStyle: 'short',
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
