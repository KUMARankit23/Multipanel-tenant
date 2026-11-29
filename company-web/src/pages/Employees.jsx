import { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import api from '../api';

const STATUS_STYLE = {
  active: 'bg-success-fill text-success-text',
  invited: 'bg-warning-fill text-warning-text',
  inactive: 'bg-grey-100 text-grey-600',
  suspended: 'bg-danger-fill text-danger-text',
};

const EMPTY_FORM = { employee_id: '', full_name: '', email: '', phone: '', department: '', designation: '', monthly_salary: '', date_of_joining: '' };
const FIELD_LABELS = {
  employee_id: 'Employee ID *', full_name: 'Full name *', email: 'Work email *', phone: 'Phone',
  department: 'Department', designation: 'Designation', monthly_salary: 'Monthly salary (₹)', date_of_joining: 'Date of joining',
};
const TEMPLATE = 'employee_id,full_name,email,phone,department,designation,monthly_salary,date_of_joining\r\nE1001,Asha Verma,asha.verma@example.com,+91 98765 43210,Finance,Analyst,55000,2023-04-01\r\n';

const fullInviteUrl = (path) => `${window.location.origin}${path}`;
const initials = (name) => (name || '?').split(' ').map((n) => n[0]).join('').slice(0, 2).toUpperCase();

function downloadFile(name, text, type = 'text/csv') {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement('a');
  a.href = url; a.download = name; a.click();
  URL.revokeObjectURL(url);
}

function Modal({ title, onClose, children, wide }) {
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="fixed inset-0 bg-navy-950/60 flex items-center justify-center z-50 p-4" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-modal="true" aria-label={title}
        className={`bg-surface-white rounded-xl w-full ${wide ? 'max-w-3xl' : 'max-w-lg'} max-h-[90vh] overflow-y-auto shadow-2xl border border-grey-300`}>
        <div className="px-6 py-4 border-b border-grey-300 flex items-center justify-between sticky top-0 bg-surface-white">
          <h2 className="font-title-sm text-ink-900">{title}</h2>
          <button onClick={onClose} aria-label="Close" className="text-2xl leading-none text-grey-600 hover:text-ink-900">×</button>
        </div>
        <div className="p-6">{children}</div>
      </div>
    </div>
  );
}

function InviteBox({ invite, name, reset }) {
  const [copied, setCopied] = useState(false);
  const url = fullInviteUrl(invite.path);
  return (
    <div className="space-y-3">
      <p className="text-xs text-ink-900">
        Share this one-time link with <strong>{name}</strong>. It lets them {reset ? 'choose a new password' : 'set a password and activate their account'}.
        It expires on {new Date(invite.expires_at).toLocaleString('en-IN')} and cannot be shown again.
      </p>
      <input readOnly value={url} onFocus={(e) => e.target.select()} aria-label="Invitation link"
        className="w-full px-3 py-2 bg-grey-100 border border-grey-300 rounded-lg text-xs font-mono" />
      <button type="button" className="px-3 py-1.5 border border-grey-300 rounded-lg text-xs hover:bg-grey-100"
        onClick={async () => { try { await navigator.clipboard.writeText(url); setCopied(true); } catch { /* select + copy manually */ } }}>
        {copied ? 'Copied' : 'Copy link'}
      </button>
      <p className="text-[11px] text-grey-600">Email delivery is not configured, so the link must be sent to the employee by you.</p>
    </div>
  );
}

function EmployeeModal({ employee, onClose, onSaved }) {
  const editing = !!employee;
  const [form, setForm] = useState(editing ? Object.fromEntries(Object.keys(EMPTY_FORM).map((k) => [k, employee[k] ?? ''])) : EMPTY_FORM);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [invite, setInvite] = useState(null);

  async function submit(e) {
    e.preventDefault();
    setError(''); setSaving(true);
    try {
      if (editing) {
        const { email, ...editable } = form; // email is the account identity and is not editable
        await api.patch(`/api/employees/${employee.id}`, editable);
        onSaved('Employee updated');
        onClose();
      } else {
        const { data } = await api.post('/api/employees', form);
        setInvite(data.invite);
        onSaved('Employee created');
      }
    } catch (err) {
      setError(err.response?.data?.error || 'Could not save the employee');
    } finally { setSaving(false); }
  }

  if (invite) {
    return (
      <Modal title="Employee created" onClose={onClose}>
        <InviteBox invite={invite} name={form.full_name} />
        <button className="mt-4 w-full bg-blue-700 hover:bg-navy-900 text-surface-white py-2 rounded-lg text-xs font-semibold uppercase" onClick={onClose}>Done</button>
      </Modal>
    );
  }

  return (
    <Modal title={editing ? `Edit ${employee.full_name}` : 'Add employee'} onClose={onClose}>
      <form onSubmit={submit} className="space-y-3">
        {error && <div role="alert" className="bg-danger-fill text-danger-text text-xs p-3 rounded-lg">{error}</div>}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {Object.keys(EMPTY_FORM).map((k) => (
            <label key={k} className="block text-xs font-semibold text-ink-900">
              {FIELD_LABELS[k]}
              <input
                className="mt-1 w-full px-3 py-2 bg-surface-white border border-grey-300 rounded-lg text-sm font-normal disabled:bg-grey-100 disabled:text-grey-600"
                type={k === 'email' ? 'email' : k === 'monthly_salary' ? 'number' : k === 'date_of_joining' ? 'date' : 'text'}
                min={k === 'monthly_salary' ? 0 : undefined} step={k === 'monthly_salary' ? '0.01' : undefined}
                required={['employee_id', 'full_name', 'email'].includes(k)}
                disabled={editing && k === 'email'}
                value={form[k]} onChange={(e) => setForm((f) => ({ ...f, [k]: e.target.value }))} />
            </label>
          ))}
        </div>
        <div className="flex gap-2 pt-2">
          <button type="button" onClick={onClose} className="flex-1 border border-grey-300 rounded-lg py-2 text-xs font-semibold">Cancel</button>
          <button disabled={saving} className="flex-1 bg-blue-700 hover:bg-navy-900 text-surface-white rounded-lg py-2 text-xs font-semibold uppercase disabled:opacity-50">
            {saving ? 'Saving...' : editing ? 'Save changes' : 'Create & invite'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function ImportModal({ onClose, onDone }) {
  const [file, setFile] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);

  async function run(dryRun) {
    if (!file) { setError('Choose a CSV file first'); return; }
    setBusy(true); setError('');
    const fd = new FormData();
    fd.append('file', file);
    try {
      const { data } = await api.post(`/api/employees/import${dryRun ? '?dry_run=true' : ''}`, fd, { headers: { 'Content-Type': 'multipart/form-data' } });
      setResult(data);
      if (!dryRun) onDone(`Imported ${data.created} employee${data.created === 1 ? '' : 's'}`);
    } catch (err) {
      setResult(null);
      setError(err.response?.data?.error || 'Import failed');
    } finally { setBusy(false); }
  }

  function downloadInvites() {
    const q = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const rows = result.invitations.map((i) => [i.employee_id, i.full_name, i.email, fullInviteUrl(i.invite_path), i.expires_at].map(q).join(','));
    downloadFile('employee-invitations.csv', ['employee_id,full_name,email,invite_link,expires_at', ...rows].join('\r\n') + '\r\n');
  }

  const committed = result && !result.dry_run && result.created > 0;
  return (
    <Modal title="Import employees from CSV" onClose={onClose} wide>
      <div className="space-y-4">
        <p className="text-xs text-grey-600">
          Required columns: <code>employee_id, full_name, email</code>. Optional: <code>phone, department, designation, monthly_salary, date_of_joining</code> (YYYY-MM-DD).
          Up to 1,000 rows. Cells starting with <code>= + - @</code> are rejected. Every row is checked and failures are listed below.{' '}
          <button type="button" className="text-blue-700 underline" onClick={() => downloadFile('employee-import-template.csv', TEMPLATE)}>Download template</button>
        </p>
        <input type="file" accept=".csv,text/csv" aria-label="CSV file" className="text-xs"
          onChange={(e) => { setFile(e.target.files?.[0] || null); setResult(null); setError(''); }} />
        {error && <div role="alert" className="bg-danger-fill text-danger-text text-xs p-3 rounded-lg">{error}</div>}

        <div className="flex gap-2">
          <button disabled={busy || !file} onClick={() => run(true)} className="px-4 py-2 border border-blue-700 text-blue-700 rounded-lg text-xs font-semibold disabled:opacity-50">
            {busy ? 'Working...' : 'Validate only'}
          </button>
          <button disabled={busy || !file || committed} onClick={() => run(false)} className="px-4 py-2 bg-blue-700 hover:bg-navy-900 text-surface-white rounded-lg text-xs font-semibold disabled:opacity-50">
            Import valid rows
          </button>
        </div>

        {result && (
          <div className="space-y-3">
            <div className="grid grid-cols-3 gap-3 text-center">
              {[['Rows', result.total], ['Valid', result.valid], [result.dry_run ? 'Would create' : 'Created', result.dry_run ? result.valid : result.created]].map(([k, v]) => (
                <div key={k} className="bg-grey-100 rounded-lg p-3"><div className="text-[10px] uppercase text-grey-600">{k}</div><div className="font-display-kpi text-ink-900">{v}</div></div>
              ))}
            </div>
            {result.ignored_columns?.length > 0 && <p className="text-xs text-warning-text">Ignored columns: {result.ignored_columns.join(', ')}</p>}
            {result.failed.length > 0 && (
              <div>
                <div className="text-xs font-semibold text-danger-text mb-1">{result.failed.length} row{result.failed.length === 1 ? '' : 's'} not imported</div>
                <div className="max-h-56 overflow-y-auto border border-grey-300 rounded-lg">
                  <table className="w-full text-xs">
                    <thead className="bg-grey-100 sticky top-0"><tr><th className="text-left p-2">Row</th><th className="text-left p-2">Employee</th><th className="text-left p-2">Problem</th></tr></thead>
                    <tbody className="divide-y divide-grey-300/70">
                      {result.failed.map((f) => (
                        <tr key={f.row}><td className="p-2">{f.row}</td><td className="p-2">{f.employee_id || f.email || '—'}</td><td className="p-2 text-danger-text">{f.errors.join('; ')}</td></tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
            {committed && (
              <div className="bg-success-fill text-success-text rounded-lg p-3 text-xs flex items-center justify-between gap-3">
                <span>{result.created} invitation link{result.created === 1 ? '' : 's'} created. Download them now; they cannot be shown again.</span>
                <button onClick={downloadInvites} className="px-3 py-1.5 bg-surface-white border border-success-text/30 rounded-lg font-semibold">Download links (CSV)</button>
              </div>
            )}
          </div>
        )}
      </div>
    </Modal>
  );
}

export default function Employees() {
  const [data, setData] = useState({ data: [], total: 0, departments: [] });
  const [headcount, setHeadcount] = useState(null);
  const [loading, setLoading] = useState(true);
  const [filters, setFilters] = useState({ search: '', dept: '', status: '' });
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [modal, setModal] = useState(null); // { type: 'create' | 'edit' | 'import' | 'invite', employee? }
  const [notice, setNotice] = useState(null);
  const limit = 25;

  const load = useCallback(() => {
    setLoading(true);
    const params = new URLSearchParams({ limit, page });
    Object.entries(filters).forEach(([k, v]) => v && params.append(k, v));
    Promise.all([api.get(`/api/employees?${params}`), api.get('/api/employees/summary')])
      .then(([list, summary]) => { setData(list.data); setHeadcount(summary.data); })
      .catch((err) => setNotice({ ok: false, text: err.response?.data?.error || 'Could not load employees' }))
      .finally(() => setLoading(false));
  }, [filters, page]);

  useEffect(() => { load(); }, [page]); // filters apply when the user presses Search

  function openEmployee(id) {
    setDetailLoading(true);
    api.get(`/api/employees/${id}`).then((r) => setSelected(r.data)).finally(() => setDetailLoading(false));
  }

  async function setStatus(emp, status) {
    const verb = status === 'active' ? 'reactivate' : 'deactivate';
    if (!window.confirm(`${verb[0].toUpperCase()}${verb.slice(1)} ${emp.full_name}? ${status === 'active' ? '' : 'They will be signed out and unable to log in.'}`)) return;
    try {
      await api.patch(`/api/employees/${emp.id}/status`, { status });
      setNotice({ ok: true, text: `${emp.full_name} ${status === 'active' ? 'reactivated' : 'deactivated'}` });
      load();
    } catch (err) { setNotice({ ok: false, text: err.response?.data?.error || 'Could not change status' }); }
  }

  async function verify(emp) {
    if (!window.confirm(`Confirm that ${emp.full_name} is employed by your company? They will then be able to submit loan applications.`)) return;
    try {
      await api.post(`/api/employees/${emp.id}/verify-employment`);
      setNotice({ ok: true, text: `${emp.full_name}'s employment is verified` });
      load();
    } catch (err) { setNotice({ ok: false, text: err.response?.data?.error || 'Could not verify employment' }); }
  }

  async function resetPassword(emp) {
    if (!window.confirm(`Create a one-time password-reset link for ${emp.full_name}?`)) return;
    try {
      const { data: res } = await api.post(`/api/employees/${emp.id}/reset-password`);
      setModal({ type: 'invite', employee: emp, invite: res.reset, title: 'Password reset link', reset: true });
    } catch (err) { setNotice({ ok: false, text: err.response?.data?.error || 'Could not create a reset link' }); }
  }

  async function reinvite(emp) {
    try {
      const { data: res } = await api.post(`/api/employees/${emp.id}/invite`);
      setModal({ type: 'invite', employee: emp, invite: res.invite });
    } catch (err) { setNotice({ ok: false, text: err.response?.data?.error || 'Could not create an invitation' }); }
  }

  const done = (text) => { setNotice({ ok: true, text }); load(); };
  const pages = Math.max(1, Math.ceil(data.total / limit));

  return (
    <div className="page-content">
      <div className="topbar">
        <div>
          <h1>Employees</h1>
          <p className="text-muted">Manage who in your company can apply for loans</p>
        </div>
        <div className="flex gap-2">
          <button className="px-4 py-2 border border-grey-300 hover:bg-grey-100 rounded-lg text-xs font-semibold" onClick={() => setModal({ type: 'import' })}>Import CSV</button>
          <button className="px-4 py-2 bg-blue-700 hover:bg-navy-900 text-surface-white rounded-lg text-xs font-semibold uppercase" onClick={() => setModal({ type: 'create' })}>+ Add employee</button>
        </div>
      </div>

      {headcount && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mt-6">
          {[['Total', headcount.total], ['Active', headcount.active], ['Pending invitations', headcount.pending_invitations], ['Awaiting verification', headcount.pending_verification]].map(([k, v]) => (
            <div key={k} className="bg-surface-white rounded-xl border border-grey-300 p-4 shadow-sm">
              <div className="text-[10px] uppercase text-grey-600 font-label-meta">{k}</div>
              <div className="font-display-kpi text-ink-900 mt-1">{v}</div>
            </div>
          ))}
        </div>
      )}

      {notice && (
        <div role="status" className={`mt-4 text-xs p-3 rounded-lg border flex justify-between ${notice.ok ? 'bg-success-fill text-success-text border-success-text/30' : 'bg-danger-fill text-danger-text border-danger-text/30'}`}>
          <span>{notice.text}</span><button onClick={() => setNotice(null)} aria-label="Dismiss">×</button>
        </div>
      )}

      <div className={`grid gap-6 mt-6 ${selected ? 'grid-cols-1 lg:grid-cols-3' : 'grid-cols-1'}`}>
        <div className={selected ? 'lg:col-span-2' : ''}>
          <form className="bg-surface-white rounded-xl border border-grey-300 p-4 shadow-sm mb-4 flex flex-col sm:flex-row gap-3"
            onSubmit={(e) => { e.preventDefault(); setPage(1); page === 1 ? load() : null; }}>
            <input aria-label="Search employees" className="flex-1 px-4 py-2 bg-grey-100 border border-grey-300 rounded-lg text-sm"
              placeholder="Search by name, employee ID or email..." value={filters.search}
              onChange={(e) => setFilters((f) => ({ ...f, search: e.target.value }))} />
            <select aria-label="Department" className="px-3 py-2 bg-grey-100 border border-grey-300 rounded-lg text-sm" value={filters.dept}
              onChange={(e) => setFilters((f) => ({ ...f, dept: e.target.value }))}>
              <option value="">All departments</option>
              {data.departments.map((d) => <option key={d} value={d}>{d}</option>)}
            </select>
            <select aria-label="Status" className="px-3 py-2 bg-grey-100 border border-grey-300 rounded-lg text-sm" value={filters.status}
              onChange={(e) => setFilters((f) => ({ ...f, status: e.target.value }))}>
              <option value="">All statuses</option>
              {Object.keys(STATUS_STYLE).map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
            <button className="px-6 py-2 bg-blue-700 hover:bg-navy-900 text-surface-white rounded-lg text-xs uppercase font-semibold">Search</button>
          </form>

          {loading ? (
            <div className="flex items-center justify-center py-20"><div className="w-8 h-8 border-3 border-blue-700 border-t-transparent rounded-full animate-spin" /></div>
          ) : (
            <div className="bg-surface-white rounded-xl border border-grey-300 shadow-sm overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm border-collapse">
                  <thead>
                    <tr className="bg-grey-100 text-ink-700 text-[11px] uppercase tracking-wider border-b border-grey-300">
                      <th className="py-3 px-4">Employee</th><th className="py-3 px-4">Department</th>
                      <th className="py-3 px-4 text-right">Salary</th><th className="py-3 px-4 text-center">Loans</th>
                      <th className="py-3 px-4">Status</th><th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-grey-300/70">
                    {data.data.map((e) => (
                      <tr key={e.id} className="hover:bg-blue-100/30 transition-colors">
                        <td className="py-3 px-4 cursor-pointer" onClick={() => openEmployee(e.id)}>
                          <div className="flex items-center gap-3">
                            <div className="w-8 h-8 rounded-full bg-blue-100 text-blue-700 flex items-center justify-center font-bold text-xs shrink-0">{initials(e.full_name)}</div>
                            <div className="min-w-0">
                              <div className="font-table-cell-bold text-ink-900 truncate">{e.full_name}</div>
                              <div className="text-xs text-grey-600 truncate">{e.employee_id} · {e.email}</div>
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-4 text-ink-900">{e.department || '—'}<div className="text-xs text-grey-600">{e.designation || ''}</div></td>
                        <td className="py-3 px-4 text-right font-table-cell-bold">{e.monthly_salary ? `₹${Number(e.monthly_salary).toLocaleString('en-IN')}` : '—'}</td>
                        <td className="py-3 px-4 text-center">{e.total_applications} <span className="text-success-text">({e.approved_loans} ✓)</span></td>
                        <td className="py-3 px-4"><span className={`inline-flex px-2.5 py-0.5 rounded-lg text-xs font-bold uppercase ${STATUS_STYLE[e.status] || 'bg-grey-100 text-grey-600'}`}>{e.status}</span>{!e.employment_verified_at && <div className="text-[10px] text-warning-text mt-1">Unverified</div>}</td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <button className="px-2 py-1 text-xs text-blue-700 hover:underline" onClick={() => setModal({ type: 'edit', employee: e })}>Edit</button>
                          {e.status === 'invited' && <button className="px-2 py-1 text-xs text-blue-700 hover:underline" onClick={() => reinvite(e)}>New invite</button>}
                          {!e.employment_verified_at && ['active', 'invited'].includes(e.status) && <button className="px-2 py-1 text-xs text-success-text hover:underline" onClick={() => verify(e)}>Verify</button>}
                          {e.status === 'active' && <button className="px-2 py-1 text-xs text-blue-700 hover:underline" onClick={() => resetPassword(e)}>Reset password</button>}
                          {e.status === 'active' || e.status === 'suspended'
                            ? <button className="px-2 py-1 text-xs text-danger-text hover:underline" onClick={() => setStatus(e, 'inactive')}>Deactivate</button>
                            : e.status === 'inactive' && <button className="px-2 py-1 text-xs text-success-text hover:underline" onClick={() => setStatus(e, 'active')}>Reactivate</button>}
                        </td>
                      </tr>
                    ))}
                    {data.data.length === 0 && (
                      <tr><td colSpan={6} className="py-10 text-center text-grey-600">
                        {headcount?.total === 0 ? 'No employees yet. Add one, or import a CSV to get started.' : 'No employees match these filters.'}
                      </td></tr>
                    )}
                  </tbody>
                </table>
              </div>
              {pages > 1 && (
                <div className="flex items-center justify-between px-4 py-3 border-t border-grey-300 text-xs">
                  <span>Page {page} of {pages} · {data.total} employees</span>
                  <div className="flex gap-2">
                    <button disabled={page <= 1} onClick={() => setPage((p) => p - 1)} className="px-3 py-1 border border-grey-300 rounded disabled:opacity-40">Previous</button>
                    <button disabled={page >= pages} onClick={() => setPage((p) => p + 1)} className="px-3 py-1 border border-grey-300 rounded disabled:opacity-40">Next</button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {selected && (
          <div className="lg:col-span-1">
            <div className="bg-surface-white rounded-xl border border-grey-300 shadow-sm p-6 sticky top-24">
              <div className="flex justify-between items-start mb-6">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-full bg-blue-700 text-surface-white flex items-center justify-center font-bold text-lg">{initials(selected.full_name)}</div>
                  <div className="min-w-0">
                    <div className="font-headline-md text-ink-900">{selected.full_name}</div>
                    <div className="text-xs text-grey-600">{selected.designation}</div>
                  </div>
                </div>
                <button className="text-2xl text-grey-600 hover:text-ink-900" aria-label="Close details" onClick={() => setSelected(null)}>×</button>
              </div>
              {detailLoading ? (
                <div className="flex items-center justify-center py-12"><div className="w-6 h-6 border-2 border-blue-700 border-t-transparent rounded-full animate-spin" /></div>
              ) : (
                <>
                  <div className="grid grid-cols-2 gap-3 mb-6">
                    {[['Employee ID', selected.employee_id], ['Department', selected.department],
                      ['Monthly salary', selected.monthly_salary ? `₹${Number(selected.monthly_salary).toLocaleString('en-IN')}` : '—'],
                      ['Phone', selected.phone], ['Joined', selected.date_of_joining ? new Date(selected.date_of_joining).toLocaleDateString('en-IN') : '—'],
                      ['Account created', new Date(selected.created_at).toLocaleDateString('en-IN')]].map(([k, v]) => (
                      <div key={k} className="bg-grey-100 rounded-lg p-3"><div className="text-[10px] uppercase text-grey-600">{k}</div><div className="font-table-cell-bold text-ink-900 mt-1 text-xs truncate">{v || '—'}</div></div>
                    ))}
                  </div>
                  <div className="font-label-field text-ink-900 mb-3">Loan applications ({selected.applications?.length || 0})</div>
                  {selected.applications?.length === 0 ? (
                    <div className="text-xs text-grey-600 text-center py-6">No submitted applications</div>
                  ) : (
                    <div className="space-y-2 max-h-48 overflow-y-auto">
                      {selected.applications.map((a) => (
                        <Link key={a.id} to={`/applications/${a.id}`} className="no-underline text-inherit">
                          <div className="border border-grey-300 rounded-lg p-3 hover:border-blue-600 transition-all">
                            <div className="flex justify-between gap-2 mb-1">
                              <span className="font-table-cell-bold text-ink-900 text-xs">{a.loan_purpose}</span>
                              <span className="text-[10px] font-bold uppercase whitespace-nowrap text-grey-600">{a.status.replace(/_/g, ' ')}</span>
                            </div>
                            <div className="text-xs text-grey-600">₹{Number(a.loan_amount).toLocaleString('en-IN')}{a.loan_tenure_months ? ` · ${a.loan_tenure_months}m` : ''}</div>
                          </div>
                        </Link>
                      ))}
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        )}
      </div>

      {(modal?.type === 'create' || modal?.type === 'edit') && (
        <EmployeeModal employee={modal.type === 'edit' ? modal.employee : null} onClose={() => setModal(null)} onSaved={done} />
      )}
      {modal?.type === 'import' && <ImportModal onClose={() => setModal(null)} onDone={done} />}
      {modal?.type === 'invite' && (
        <Modal title={modal.title || 'New invitation'} onClose={() => setModal(null)}>
          <InviteBox invite={modal.invite} name={modal.employee.full_name} reset={modal.reset} />
        </Modal>
      )}
    </div>
  );
}
