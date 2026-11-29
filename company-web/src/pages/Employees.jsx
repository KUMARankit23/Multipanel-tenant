import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import api from '../api';
import {
  Alert, Avatar, Badge, Button, Card, CopyButton, EmptyState, ErrorState, Facts, Icon, Kpi, Modal, Page, PageHeader, Pagination,
  SearchInput, SkeletonRows, StatusBadge, TextField, downloadBlob, inputCls, table, useConfirm, useToast,
} from '../components/ui';
import { apiError, date, dateTime, inr, num } from '../lib/format';

const EMPTY_FORM = { employee_id: '', full_name: '', email: '', phone: '', department: '', designation: '', monthly_salary: '', date_of_joining: '' };
const TEMPLATE = 'employee_id,full_name,email,phone,department,designation,monthly_salary,date_of_joining\r\nE1001,Asha Verma,asha.verma@example.com,+91 98765 43210,Finance,Analyst,55000,2023-04-01\r\n';
const PAGE_SIZE = 25;
const SORTS = [['name', 'Name'], ['employee_id', 'Employee ID'], ['department', 'Department'], ['salary', 'Salary'], ['joined', 'Date joined'], ['created', 'Date added']];
const fullLink = (path) => `${window.location.origin}${path}`;

function InviteLink({ invite, name, reset }) {
  const url = fullLink(invite.path);
  return (
    <div className="space-y-4">
      <p className="text-sm text-ink-700">Send this one-time link to <b>{name}</b>. It lets them {reset ? 'choose a new password' : 'set a password and activate their account'}.</p>
      <div className="flex gap-2">
        <input readOnly value={url} onFocus={(e) => e.target.select()} aria-label="Link" className={`${inputCls()} font-mono text-xs`} />
        <CopyButton text={url} label="Copy link" />
      </div>
      <Alert tone="warning">Expires {dateTime(invite.expires_at)}. It is shown only once and email delivery is not configured, so copy it now and send it to the employee yourself.</Alert>
    </div>
  );
}

function EmployeeForm({ employee, onClose, onSaved }) {
  const editing = !!employee;
  const toast = useToast();
  const [form, setForm] = useState(editing ? Object.fromEntries(Object.keys(EMPTY_FORM).map((k) => [k, employee[k] == null ? '' : k === 'date_of_joining' ? String(employee[k]).slice(0, 10) : employee[k]])) : EMPTY_FORM);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [invite, setInvite] = useState(null);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  async function submit(e) {
    e.preventDefault();
    setError(''); setSaving(true);
    const body = Object.fromEntries(Object.entries(form).map(([k, v]) => [k, typeof v === 'string' ? v.trim() : v]));
    try {
      if (editing) {
        const { email, ...editable } = body; // email is the sign-in identity and cannot be changed here
        await api.patch(`/api/employees/${employee.id}`, editable);
        toast.success(`${form.full_name} updated`);
        onSaved(); onClose();
      } else {
        const { data } = await api.post('/api/employees', body);
        setInvite(data.invite);
        onSaved();
      }
    } catch (err) { setError(apiError(err, 'Could not save the employee')); }
    finally { setSaving(false); }
  }

  if (invite) {
    return (
      <Modal title="Employee added" subtitle={`${form.full_name} · ${form.email}`} onClose={onClose} footer={<Button onClick={onClose}>Done</Button>}>
        <InviteLink invite={invite} name={form.full_name} />
      </Modal>
    );
  }

  return (
    <Modal title={editing ? `Edit ${employee.full_name}` : 'Add employee'} subtitle={editing ? undefined : 'They will receive an invitation link to activate their account.'} onClose={onClose} size="lg"
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button type="submit" form="emp-form" loading={saving}>{editing ? 'Save changes' : 'Add and create invite'}</Button></>}>
      <form id="emp-form" onSubmit={submit} className="space-y-4">
        {error && <Alert tone="danger">{error}</Alert>}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <TextField label="Full name" required value={form.full_name} onChange={set('full_name')} autoComplete="off" />
          <TextField label="Employee ID" required value={form.employee_id} onChange={set('employee_id')} autoComplete="off" />
          <TextField label="Work email" type="email" required disabled={editing} value={form.email} onChange={set('email')} hint={editing ? 'The sign-in email cannot be changed' : undefined} />
          <TextField label="Mobile number" type="tel" value={form.phone} onChange={set('phone')} />
          <TextField label="Department" value={form.department} onChange={set('department')} />
          <TextField label="Designation" value={form.designation} onChange={set('designation')} />
          <TextField label="Monthly salary" prefix="₹" type="number" min="0" step="0.01" value={form.monthly_salary} onChange={set('monthly_salary')} hint="Used for the salary-multiple loan limit" />
          <TextField label="Date of joining" type="date" value={form.date_of_joining} onChange={set('date_of_joining')} />
        </div>
      </form>
    </Modal>
  );
}

function ImportDialog({ onClose, onDone }) {
  const [file, setFile] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);
  const input = useRef(null);

  async function run(dryRun) {
    if (!file) return;
    setBusy(true); setError('');
    const fd = new FormData();
    fd.append('file', file);
    try {
      const { data } = await api.post(`/api/employees/import${dryRun ? '?dry_run=true' : ''}`, fd);
      setResult(data);
      if (!dryRun) onDone();
    } catch (err) { setResult(null); setError(apiError(err, 'Import failed')); }
    finally { setBusy(false); }
  }

  function downloadInvites() {
    const q = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const rows = result.invitations.map((i) => [i.employee_id, i.full_name, i.email, fullLink(i.invite_path), i.expires_at].map(q).join(','));
    downloadBlob('employee-invitations.csv', ['employee_id,full_name,email,invite_link,expires_at', ...rows].join('\r\n') + '\r\n');
  }

  const committed = result && !result.dry_run && result.created > 0;
  return (
    <Modal title="Import employees from CSV" onClose={onClose} size="xl"
      footer={committed ? <Button onClick={onClose}>Done</Button> : <>
        <Button variant="secondary" onClick={onClose}>Cancel</Button>
        <Button variant="outline" disabled={!file} loading={busy} onClick={() => run(true)}>Validate only</Button>
        <Button disabled={!file || busy} onClick={() => run(false)}>Import valid rows</Button>
      </>}>
      <div className="space-y-4">
        <div className="text-sm text-ink-700 space-y-1">
          <p>Required columns: <code className="text-xs bg-grey-100 px-1 rounded">employee_id</code>, <code className="text-xs bg-grey-100 px-1 rounded">full_name</code>, <code className="text-xs bg-grey-100 px-1 rounded">email</code>. Optional: phone, department, designation, monthly_salary, date_of_joining (YYYY-MM-DD).</p>
          <p className="text-grey-600">Up to 1,000 rows. Every row is checked; problems are listed per row and nothing invalid is imported.</p>
          <button type="button" className="text-blue-700 font-medium hover:underline cursor-pointer inline-flex items-center gap-1" onClick={() => downloadBlob('employee-import-template.csv', TEMPLATE)}><Icon name="download" className="text-[16px]" />Download the template</button>
        </div>
        <button type="button" onClick={() => input.current?.click()}
          className="w-full rounded-xl border-2 border-dashed border-grey-300 hover:border-blue-600 hover:bg-blue-50 p-6 text-center cursor-pointer transition-colors">
          <Icon name="upload_file" className="text-[28px] text-grey-500" />
          <div className="text-sm font-medium mt-1">{file ? file.name : 'Choose a CSV file'}</div>
          {file && <div className="text-xs text-grey-600">{Math.max(1, Math.round(file.size / 1024))} KB · click to choose another</div>}
        </button>
        <input ref={input} type="file" accept=".csv,text/csv" className="hidden" aria-label="CSV file" onChange={(e) => { setFile(e.target.files?.[0] || null); setResult(null); setError(''); }} />
        {error && <Alert tone="danger">{error}</Alert>}

        {result && (
          <div className="space-y-3">
            <div className="grid grid-cols-3 gap-3">
              {[['Rows read', result.total], ['Valid', result.valid], [result.dry_run ? 'Would be created' : 'Created', result.dry_run ? result.valid : result.created]].map(([k, v]) => (
                <div key={k} className="rounded-lg bg-grey-50 ring-1 ring-grey-200 p-3"><div className="text-xs text-grey-600">{k}</div><div className="text-xl font-semibold tabular-nums">{v}</div></div>
              ))}
            </div>
            {result.ignored_columns?.length > 0 && <Alert tone="warning">Ignored columns: {result.ignored_columns.join(', ')}</Alert>}
            {result.failed.length > 0 && (
              <div>
                <div className="text-sm font-semibold text-danger-text mb-2">{result.failed.length} row{result.failed.length === 1 ? '' : 's'} not imported</div>
                <div className="max-h-56 overflow-y-auto rounded-lg ring-1 ring-grey-200">
                  <table className={table.base}><thead className={`${table.thead} sticky top-0`}><tr><th className={table.th}>Row</th><th className={table.th}>Employee</th><th className={table.th}>Problem</th></tr></thead>
                    <tbody>{result.failed.map((f) => <tr key={f.row} className={table.tr}><td className={`${table.td} tabular-nums`}>{f.row}</td><td className={table.td}>{f.employee_id || f.email || '—'}</td><td className={`${table.td} text-danger-text`}>{f.errors.join('; ')}</td></tr>)}</tbody>
                  </table>
                </div>
              </div>
            )}
            {result.dry_run && result.failed.length === 0 && result.valid > 0 && <Alert tone="success">All rows are valid. Select “Import valid rows” to create them.</Alert>}
            {committed && (
              <Alert tone="success" title={`${result.created} employee${result.created === 1 ? '' : 's'} created`}
                action={<Button size="sm" variant="secondary" icon="download" onClick={downloadInvites}>Invitation links (CSV)</Button>}>
                Download their invitation links now — they cannot be shown again.
              </Alert>
            )}
          </div>
        )}
      </div>
    </Modal>
  );
}

function RowMenu({ items }) {
  const [open, setOpen] = useState(false);
  const box = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const onDoc = (e) => { if (box.current && !box.current.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, [open]);
  const visible = items.filter(Boolean);
  return (
    <div className="relative inline-block" ref={box}>
      <button type="button" aria-label="Actions" aria-haspopup="menu" aria-expanded={open} onClick={(e) => { e.stopPropagation(); setOpen((o) => !o); }}
        className="w-8 h-8 rounded-lg inline-flex items-center justify-center text-grey-600 hover:bg-grey-100 cursor-pointer"><Icon name="more_vert" className="text-[20px]" /></button>
      {open && (
        <div role="menu" className="absolute right-0 mt-1 w-52 rounded-lg border border-grey-300 bg-white shadow-lg z-20 py-1 animate-fade-in">
          {visible.map((it) => (
            <button key={it.label} role="menuitem" type="button" onClick={(e) => { e.stopPropagation(); setOpen(false); it.onClick(); }}
              className={`w-full text-left flex items-center gap-2.5 px-3 py-2 text-sm hover:bg-grey-50 cursor-pointer ${it.danger ? 'text-danger-text' : 'text-ink-900'}`}>
              <Icon name={it.icon} className="text-[18px]" />{it.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export default function Employees() {
  const toast = useToast();
  const confirm = useConfirm();
  const [params, setParams] = useSearchParams();
  const [search, setSearch] = useState(params.get('q') || '');
  const [list, setList] = useState(null);
  const [headcount, setHeadcount] = useState(null);
  const [error, setError] = useState('');
  const [selected, setSelected] = useState(null);
  const [modal, setModal] = useState(params.get('add') ? { type: 'create' } : null);
  const [reload, setReload] = useState(0);

  const filters = { q: params.get('q') || '', dept: params.get('dept') || '', status: params.get('status') || '', verification: params.get('verification') || '', sort: params.get('sort') || 'name', order: params.get('order') || 'asc' };
  const page = Math.max(1, parseInt(params.get('page'), 10) || 1);
  const update = (patch) => {
    const next = new URLSearchParams(params);
    next.delete('add');
    Object.entries(patch).forEach(([k, v]) => (v ? next.set(k, v) : next.delete(k)));
    if (!('page' in patch)) next.delete('page');
    setParams(next, { replace: true });
  };

  useEffect(() => {
    const t = setTimeout(() => { if (search.trim() !== filters.q) update({ q: search.trim() }); }, 300);
    return () => clearTimeout(t);
  }, [search]); // eslint-disable-line react-hooks/exhaustive-deps

  const refresh = useCallback(() => setReload((x) => x + 1), []);
  useEffect(() => {
    setList(null); setError('');
    const q = new URLSearchParams({ page, limit: PAGE_SIZE, sort: filters.sort, order: filters.order });
    if (filters.q) q.set('search', filters.q);
    if (filters.dept) q.set('dept', filters.dept);
    if (filters.status) q.set('status', filters.status);
    if (filters.verification) q.set('verification', filters.verification);
    Promise.all([api.get(`/api/employees?${q}`), api.get('/api/employees/summary')])
      .then(([l, s]) => { setList(l.data); setHeadcount(s.data); })
      .catch((err) => setError(apiError(err, 'Could not load employees')));
  }, [params, reload]); // eslint-disable-line react-hooks/exhaustive-deps

  async function openEmployee(id) {
    setSelected({ loading: true });
    try { setSelected((await api.get(`/api/employees/${id}`)).data); }
    catch (err) { setSelected(null); toast.error(apiError(err, 'Could not load the employee')); }
  }

  async function act(fn, ok) {
    try { await fn(); toast.success(ok); refresh(); if (selected?.id) openEmployee(selected.id); }
    catch (err) { toast.error(apiError(err)); }
  }
  const verify = async (e) => { if (await confirm({ title: `Verify ${e.full_name}?`, body: 'Confirm that this person is employed by your company. They will then be able to submit loan applications.', confirmLabel: 'Verify employment', tone: 'success' })) act(() => api.post(`/api/employees/${e.id}/verify-employment`), `${e.full_name}'s employment is verified`); };
  const setStatus = async (e, status) => {
    const off = status === 'inactive';
    if (await confirm({ title: `${off ? 'Deactivate' : 'Reactivate'} ${e.full_name}?`, tone: off ? 'danger' : 'primary', confirmLabel: off ? 'Deactivate' : 'Reactivate',
      body: off ? 'They will be signed out immediately and cannot sign in until reactivated. Their applications and loans are kept.' : 'They will be able to sign in again.' }))
      act(() => api.patch(`/api/employees/${e.id}/status`, { status }), `${e.full_name} ${off ? 'deactivated' : 'reactivated'}`);
  };
  const resetPassword = async (e) => {
    if (!(await confirm({ title: `Reset ${e.full_name}'s password?`, body: 'A one-time link will be created for them to choose a new password.', confirmLabel: 'Create reset link' }))) return;
    try { const { data } = await api.post(`/api/employees/${e.id}/reset-password`); setModal({ type: 'link', employee: e, invite: data.reset, reset: true }); }
    catch (err) { toast.error(apiError(err, 'Could not create a reset link')); }
  };
  const reinvite = async (e) => {
    try { const { data } = await api.post(`/api/employees/${e.id}/invite`); setModal({ type: 'link', employee: e, invite: data.invite }); }
    catch (err) { toast.error(apiError(err, 'Could not create an invitation')); }
  };

  const menuFor = (e) => [
    { label: 'View details', icon: 'visibility', onClick: () => openEmployee(e.id) },
    { label: 'Edit', icon: 'edit', onClick: () => setModal({ type: 'edit', employee: e }) },
    !e.employment_verified_at && ['active', 'invited'].includes(e.status) && { label: 'Verify employment', icon: 'how_to_reg', onClick: () => verify(e) },
    e.status === 'invited' && { label: 'New invitation link', icon: 'forward_to_inbox', onClick: () => reinvite(e) },
    e.status === 'active' && { label: 'Reset password', icon: 'lock_reset', onClick: () => resetPassword(e) },
    (e.status === 'active' || e.status === 'suspended') && { label: 'Deactivate', icon: 'person_off', danger: true, onClick: () => setStatus(e, 'inactive') },
    e.status === 'inactive' && { label: 'Reactivate', icon: 'person_check', onClick: () => setStatus(e, 'active') },
  ];

  const sortBy = (key) => update({ sort: key, order: filters.sort === key && filters.order === 'asc' ? 'desc' : 'asc' });
  const SortTh = ({ k, children, right }) => (
    <th className={`${table.th} ${right ? 'text-right' : ''}`} aria-sort={filters.sort === k ? (filters.order === 'asc' ? 'ascending' : 'descending') : 'none'}>
      <button type="button" onClick={() => sortBy(k)} className="inline-flex items-center gap-1 uppercase tracking-wider hover:text-ink-900 cursor-pointer">
        {children}<Icon name={filters.sort === k ? (filters.order === 'asc' ? 'arrow_upward' : 'arrow_downward') : 'unfold_more'} className="text-[14px]" />
      </button>
    </th>
  );
  const filtered = filters.q || filters.dept || filters.status || filters.verification;

  return (
    <Page>
      <PageHeader title="Employees" subtitle="Who in your company can apply for loans. Add people one at a time or import a spreadsheet."
        actions={<><Button variant="secondary" icon="upload" onClick={() => setModal({ type: 'import' })}>Import CSV</Button><Button icon="person_add" onClick={() => setModal({ type: 'create' })}>Add employee</Button></>} />

      {headcount && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <Kpi label="Total" icon="groups" value={num(headcount.total)} hint={`${num(headcount.inactive)} inactive`} />
          <Kpi label="Active" icon="person_check" tone="success" value={num(headcount.active)} />
          <Kpi label="Invited" icon="forward_to_inbox" tone="warning" value={num(headcount.pending_invitations)} hint="Not yet activated" />
          <Kpi label="To verify" icon="how_to_reg" tone={headcount.pending_verification ? 'warning' : 'neutral'} value={num(headcount.pending_verification)} hint="Active but unverified" />
        </div>
      )}

      <Card padded={false} className="overflow-hidden">
        <div className="p-4 border-b border-grey-200 flex flex-col lg:flex-row gap-3">
          <SearchInput className="flex-1" value={search} onChange={setSearch} placeholder="Search name, employee ID or email" />
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 lg:w-[34rem]">
            <select aria-label="Department" className={inputCls()} value={filters.dept} onChange={(e) => update({ dept: e.target.value })}>
              <option value="">All departments</option>{(list?.departments || []).map((d) => <option key={d} value={d}>{d}</option>)}
            </select>
            <select aria-label="Status" className={inputCls()} value={filters.status} onChange={(e) => update({ status: e.target.value })}>
              <option value="">All statuses</option>{[['active', 'Active'], ['invited', 'Invited'], ['inactive', 'Inactive'], ['suspended', 'Suspended']].map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
            <select aria-label="Verification" className={inputCls()} value={filters.verification} onChange={(e) => update({ verification: e.target.value })}>
              <option value="">Any verification</option><option value="pending">Not verified</option><option value="verified">Verified</option>
            </select>
          </div>
        </div>

        {error ? <ErrorState message={error} onRetry={refresh} />
          : !list ? <SkeletonRows rows={8} cols={6} />
            : list.data.length === 0 ? (
              <EmptyState icon={filtered ? 'person_search' : 'group_add'} title={filtered ? 'No employees match these filters' : 'No employees yet'}
                body={filtered ? undefined : 'Add your first employee, or import everyone from a CSV file.'}
                action={filtered ? <Button variant="secondary" onClick={() => { setSearch(''); update({ q: '', dept: '', status: '', verification: '' }); }}>Clear filters</Button>
                  : <Button icon="person_add" onClick={() => setModal({ type: 'create' })}>Add employee</Button>} />
            ) : (
              <>
                <div className={table.wrap}>
                  <table className={table.base}>
                    <thead className={table.thead}>
                      <tr><SortTh k="name">Employee</SortTh><SortTh k="department">Department</SortTh><SortTh k="salary" right>Salary / mo</SortTh>
                        <th className={`${table.th} text-center`}>Loans</th><th className={table.th}>Status</th><SortTh k="joined">Joined</SortTh><th className={table.th}><span className="sr-only">Actions</span></th></tr>
                    </thead>
                    <tbody>
                      {list.data.map((e) => (
                        <tr key={e.id} className={`${table.tr} cursor-pointer`} onClick={() => openEmployee(e.id)}>
                          <td className={table.td}>
                            <div className="flex items-center gap-3">
                              <Avatar name={e.full_name} size="sm" />
                              <div className="min-w-0"><div className="font-medium truncate max-w-[220px]">{e.full_name}</div><div className="text-xs text-grey-600 truncate max-w-[220px]"><span className="font-mono">{e.employee_id || '—'}</span> · {e.email}</div></div>
                            </div>
                          </td>
                          <td className={table.td}><div>{e.department || '—'}</div><div className="text-xs text-grey-600">{e.designation}</div></td>
                          <td className={`${table.td} text-right tabular-nums`}>{e.monthly_salary ? inr(e.monthly_salary) : <span className="text-grey-500">—</span>}</td>
                          <td className={`${table.td} text-center tabular-nums`}>{Number(e.total_applications) > 0 ? <span>{e.total_applications}{Number(e.pending_loans) > 0 && <Badge tone="warning" className="ml-1.5">{e.pending_loans} pending</Badge>}</span> : <span className="text-grey-500">0</span>}</td>
                          <td className={table.td}>
                            <div className="flex flex-col items-start gap-1"><StatusBadge status={e.status} />{!e.employment_verified_at && e.status !== 'inactive' && <span className="text-[11px] text-warning-text font-medium">Not verified</span>}</div>
                          </td>
                          <td className={`${table.td} text-grey-600 whitespace-nowrap`}>{date(e.date_of_joining)}</td>
                          <td className={`${table.td} text-right`} onClick={(ev) => ev.stopPropagation()}><RowMenu items={menuFor(e)} /></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <Pagination page={page} pageSize={PAGE_SIZE} total={list.total} noun="employees" onChange={(p) => update({ page: String(p) })} />
              </>
            )}
      </Card>

      {/* Detail drawer */}
      {selected && (
        <div className="fixed inset-0 z-[95]" role="dialog" aria-modal="true" aria-label="Employee details">
          <div className="absolute inset-0 bg-navy-950/40 animate-fade-in" onClick={() => setSelected(null)} />
          <aside className="absolute inset-y-0 right-0 w-full max-w-md bg-white shadow-2xl flex flex-col animate-slide-up-fade">
            <div className="flex items-center justify-between px-5 h-16 border-b border-grey-200 shrink-0">
              <span className="font-semibold">Employee</span>
              <button type="button" aria-label="Close" onClick={() => setSelected(null)} className="w-9 h-9 rounded-lg hover:bg-grey-100 flex items-center justify-center cursor-pointer"><Icon name="close" /></button>
            </div>
            {selected.loading ? <div className="p-10 text-center text-sm text-grey-600">Loading…</div> : (
              <div className="flex-1 overflow-y-auto p-5 space-y-6">
                <div className="flex items-center gap-4">
                  <Avatar name={selected.full_name} size="lg" />
                  <div className="min-w-0"><div className="text-lg font-semibold truncate">{selected.full_name}</div><div className="text-sm text-grey-600 truncate">{selected.email}</div>
                    <div className="flex flex-wrap gap-1.5 mt-1.5"><StatusBadge status={selected.status} />{selected.employment_verified_at ? <Badge tone="success" icon="verified">Verified</Badge> : <Badge tone="warning">Not verified</Badge>}</div></div>
                </div>
                <div className="flex flex-wrap gap-2">
                  {menuFor(selected).filter(Boolean).filter((m) => m.label !== 'View details').map((m) => (
                    <Button key={m.label} size="sm" variant={m.danger ? 'danger-outline' : 'secondary'} icon={m.icon} onClick={m.onClick}>{m.label}</Button>
                  ))}
                </div>
                <Facts cols={2} items={[['Employee ID', selected.employee_id], ['Phone', selected.phone], ['Department', selected.department], ['Designation', selected.designation],
                  ['Monthly salary', selected.monthly_salary ? inr(selected.monthly_salary) : null], ['Date of joining', date(selected.date_of_joining)],
                  ['Verified on', selected.employment_verified_at ? date(selected.employment_verified_at) : 'Not verified'], ['Added', date(selected.created_at)]]} />
                <div>
                  <div className="text-sm font-semibold mb-2">Loan applications ({selected.applications?.length || 0})</div>
                  {!selected.applications?.length ? <p className="text-sm text-grey-600">No submitted applications.</p> : (
                    <ul className="space-y-2">
                      {selected.applications.map((a) => (
                        <li key={a.id}>
                          <Link to={`/applications/${a.id}`} className="flex items-center justify-between gap-3 rounded-lg ring-1 ring-grey-200 hover:ring-blue-600/50 px-3 py-2.5 no-underline text-inherit">
                            <span className="min-w-0"><span className="block text-sm font-medium truncate">{a.loan_purpose}</span><span className="block text-xs text-grey-600"><span className="font-mono">{a.reference}</span> · {inr(a.approved_amount ?? a.loan_amount)}</span></span>
                            <StatusBadge status={a.status} />
                          </Link>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            )}
          </aside>
        </div>
      )}

      {(modal?.type === 'create' || modal?.type === 'edit') && <EmployeeForm employee={modal.type === 'edit' ? modal.employee : null} onClose={() => { setModal(null); update({}); }} onSaved={() => { refresh(); if (selected?.id) openEmployee(selected.id); }} />}
      {modal?.type === 'import' && <ImportDialog onClose={() => setModal(null)} onDone={refresh} />}
      {modal?.type === 'link' && (
        <Modal title={modal.reset ? 'Password reset link' : 'Invitation link'} subtitle={modal.employee.full_name} onClose={() => setModal(null)} footer={<Button onClick={() => setModal(null)}>Done</Button>}>
          <InviteLink invite={modal.invite} name={modal.employee.full_name} reset={modal.reset} />
        </Modal>
      )}
    </Page>
  );
}
