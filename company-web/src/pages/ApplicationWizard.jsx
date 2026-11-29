import { useState, useEffect, useRef } from 'react';
import { useNavigate, useParams, Link } from 'react-router-dom';
import api from '../api';

const STEPS = ['Personal', 'Employment', 'Loan', 'Financial', 'Documents', 'Declaration', 'Review'];
const REQUIRED_DOCS = [
  { type: 'salary_slip', label: 'Latest salary slip', required: true },
  { type: 'identity_proof', label: 'Identity proof', required: true },
  { type: 'bank_statement', label: 'Bank statement', required: false },
  { type: 'employment_letter', label: 'Employment letter', required: false },
];
const DECLARATION =
  'I declare that the information and documents I have provided are true and complete. I authorise my employer and the lender ' +
  'to verify them and to use them to assess my loan request. I understand that giving false information may lead to rejection ' +
  'of my application and other action under my employer\'s policies.';
const inr = (n) => (n === null || n === undefined || n === '' ? '—' : `₹${Number(n).toLocaleString('en-IN')}`);
const PAN_RE = /^[A-Za-z]{5}[0-9]{4}[A-Za-z]$/;

function Field({ label, error, hint, children }) {
  return (
    <label className="block text-xs font-semibold text-ink-900">
      {label}
      <div className="mt-1 font-normal">{children}</div>
      {hint && !error && <span className="block text-[11px] text-grey-600 mt-1 font-normal">{hint}</span>}
      {error && <span role="alert" className="block text-[11px] text-danger-text mt-1 font-normal">{error}</span>}
    </label>
  );
}
const inputCls = (err) =>
  `w-full px-3 py-2 bg-surface-white border rounded-lg text-sm ${err ? 'border-danger-text' : 'border-grey-300'} focus:outline-none focus:border-blue-600 disabled:bg-grey-100 disabled:text-grey-600`;

export default function ApplicationWizard() {
  const { id: routeId } = useParams();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [step, setStep] = useState(1);
  const [appId, setAppId] = useState(routeId || null);
  const [reference, setReference] = useState(null);
  const [profile, setProfile] = useState(null);
  const [personal, setPersonal] = useState({ phone: '', address: '', date_of_birth: '', pan_number: '' });
  const [loan, setLoan] = useState({ loan_amount: '', loan_purpose: '', loan_tenure_months: '' });
  const [fin, setFin] = useState({ monthly_income_declared: '', existing_monthly_obligations: '' });
  const [accepted, setAccepted] = useState(false);
  const [docs, setDocs] = useState([]);
  const [errors, setErrors] = useState({});
  const [banner, setBanner] = useState('');
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState({}); // doc type -> percent while uploading
  const [done, setDone] = useState(null); // { reference } after submit
  const [problems, setProblems] = useState([]);
  const [elig, setElig] = useState(null); // the employer's loan policy as it applies to this employee
  const fileRefs = useRef({});

  // ---------- load profile (+ draft when resuming) ----------
  useEffect(() => {
    (async () => {
      try {
        const p = (await api.get('/api/profile')).data;
        setProfile(p);
        api.get('/api/policy/eligibility').then((r) => setElig(r.data)).catch(() => {});
        setPersonal({ phone: p.phone || '', address: p.address || '', date_of_birth: p.date_of_birth ? String(p.date_of_birth).slice(0, 10) : '', pan_number: p.pan_number || '' });
        let start = 1;
        const profileComplete = p.phone && p.address && p.date_of_birth && p.pan_number;
        if (routeId) {
          const a = (await api.get(`/api/applications/${routeId}`)).data;
          if (!['draft', 'more_information_required'].includes(a.status)) { navigate(`/applications/${routeId}`, { replace: true }); return; }
          setReference(a.reference);
          setLoan({ loan_amount: a.loan_amount ?? '', loan_purpose: a.loan_purpose ?? '', loan_tenure_months: a.loan_tenure_months ?? '' });
          setFin({ monthly_income_declared: a.monthly_income_declared ?? '', existing_monthly_obligations: a.existing_monthly_obligations ?? '' });
          setAccepted(!!a.declaration_accepted_at);
          setDocs(a.documents || []);
          const have = new Set((a.documents || []).map((d) => d.document_type));
          if (!profileComplete) start = 1;
          else if (!a.loan_amount || !a.loan_purpose || !a.loan_tenure_months) start = 3;
          else if (a.monthly_income_declared === null) start = 4;
          else if (!REQUIRED_DOCS.filter((d) => d.required).every((d) => have.has(d.type))) start = 5;
          else if (!a.declaration_accepted_at) start = 6;
          else start = 7;
        }
        setStep(start);
      } catch (err) {
        setBanner(err.response?.data?.error || 'Could not load the application');
      } finally { setLoading(false); }
    })();
  }, [routeId]);

  const clearErrors = () => { setErrors({}); setBanner(''); setProblems([]); };

  // ---------- step savers: each returns true when the step can be left ----------
  async function savePersonal() {
    const e = {};
    if (!/^\+?[0-9][0-9 ()-]{5,19}$/.test(personal.phone.trim())) e.phone = 'Enter a valid phone number';
    if (personal.address.trim().length < 5) e.address = 'Enter your full address';
    if (!personal.date_of_birth) e.date_of_birth = 'Enter your date of birth';
    if (!PAN_RE.test(personal.pan_number.trim())) e.pan_number = 'PAN looks like ABCDE1234F';
    if (Object.keys(e).length) { setErrors(e); return false; }
    const { data } = await api.patch('/api/profile', personal);
    setProfile(data);
    return true;
  }

  async function saveLoan() {
    const e = {};
    if (!(Number(loan.loan_amount) > 0)) e.loan_amount = 'Enter the amount you need';
    if (loan.loan_purpose.trim().length < 3) e.loan_purpose = 'Describe the purpose (at least 3 characters)';
    const t = Number(loan.loan_tenure_months);
    if (!Number.isInteger(t) || t < 1 || t > 600) e.loan_tenure_months = 'Enter a tenure in months (1-600)';
    if (elig?.configured) {
      const amt = Number(loan.loan_amount);
      if (elig.min_amount != null && amt < Number(elig.min_amount)) e.loan_amount = e.loan_amount || `The minimum is ${inr(elig.min_amount)}`;
      if (elig.max_eligible_amount != null && amt > Number(elig.max_eligible_amount)) e.loan_amount = e.loan_amount || `You can request up to ${inr(elig.max_eligible_amount)}`;
      if (elig.max_tenure_months != null && t > Number(elig.max_tenure_months)) e.loan_tenure_months = e.loan_tenure_months || `The maximum tenure is ${elig.max_tenure_months} months`;
    }
    if (Object.keys(e).length) { setErrors(e); return false; }
    const body = { loan_amount: Number(loan.loan_amount), loan_purpose: loan.loan_purpose.trim(), loan_tenure_months: t };
    if (appId) {
      await api.put(`/api/applications/${appId}`, body);
    } else {
      const { data } = await api.post('/api/applications', body);
      setAppId(data.id); setReference(data.reference);
      navigate(`/applications/${data.id}/edit`, { replace: true }); // so a refresh resumes this draft
    }
    return true;
  }

  async function saveFinancial() {
    const e = {};
    if (fin.monthly_income_declared === '' || Number(fin.monthly_income_declared) < 0) e.monthly_income_declared = 'Enter your monthly income';
    if (fin.existing_monthly_obligations !== '' && Number(fin.existing_monthly_obligations) < 0) e.existing_monthly_obligations = 'Cannot be negative';
    if (Object.keys(e).length) { setErrors(e); return false; }
    await api.put(`/api/applications/${appId}`, {
      monthly_income_declared: Number(fin.monthly_income_declared),
      ...(fin.existing_monthly_obligations !== '' ? { existing_monthly_obligations: Number(fin.existing_monthly_obligations) } : {}),
    });
    return true;
  }

  function checkDocuments() {
    const have = new Set(docs.map((d) => d.document_type));
    const e = {};
    REQUIRED_DOCS.filter((d) => d.required && !have.has(d.type)).forEach((d) => { e[`doc_${d.type}`] = `${d.label} is required`; });
    if (Object.keys(e).length) { setErrors(e); return false; }
    return true;
  }

  async function saveDeclaration() {
    if (!accepted) { setErrors({ declaration: 'You must accept the declaration to continue' }); return false; }
    await api.put(`/api/applications/${appId}`, { accept_declaration: true });
    return true;
  }

  const SAVERS = { 1: savePersonal, 2: async () => true, 3: saveLoan, 4: saveFinancial, 5: async () => checkDocuments(), 6: saveDeclaration };

  async function next() {
    clearErrors(); setBusy(true);
    try {
      if (await SAVERS[step]()) setStep((s) => s + 1);
    } catch (err) {
      setBanner(err.response?.data?.error || 'Could not save. Your entries are kept; please try again.');
    } finally { setBusy(false); }
  }

  async function saveDraftAndExit() {
    clearErrors(); setBusy(true);
    try {
      if (step === 1) await savePersonal();
      else if (step === 3 && !appId) { if (!(await saveLoan())) { setBusy(false); return; } }
      else if (step === 3) await saveLoan();
      else if (step === 4 && appId) await saveFinancial();
      navigate('/applications');
    } catch (err) {
      setBanner(err.response?.data?.error || 'Could not save the draft');
    } finally { setBusy(false); }
  }

  // ---------- documents ----------
  async function upload(type) {
    const input = fileRefs.current[type];
    const file = input?.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) { setErrors((e) => ({ ...e, [`doc_${type}`]: 'File is larger than 5 MB' })); return; }
    const fd = new FormData();
    fd.append('document_type', type);
    fd.append('file', file);
    setErrors((e) => ({ ...e, [`doc_${type}`]: undefined }));
    setProgress((p) => ({ ...p, [type]: 0 }));
    try {
      const { data } = await api.post(`/api/documents/${appId}`, fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
        onUploadProgress: (ev) => setProgress((p) => ({ ...p, [type]: Math.round((ev.loaded / (ev.total || file.size)) * 100) })),
      });
      setDocs((d) => [...d, data]);
      input.value = '';
    } catch (err) {
      setErrors((e) => ({ ...e, [`doc_${type}`]: err.response?.data?.error || 'Upload failed' }));
    } finally {
      setProgress((p) => { const { [type]: _gone, ...rest } = p; return rest; });
    }
  }

  async function removeDoc(doc) {
    if (!window.confirm(`Remove ${doc.original_name}?`)) return;
    try {
      await api.delete(`/api/documents/${appId}/${doc.id}`);
      setDocs((d) => d.filter((x) => x.id !== doc.id));
    } catch (err) { setBanner(err.response?.data?.error || 'Could not remove the document'); }
  }

  // ---------- submit ----------
  async function submit() {
    clearErrors(); setBusy(true);
    try {
      const { data } = await api.post(`/api/applications/${appId}/submit`);
      setDone({ reference: data.reference || reference });
    } catch (err) {
      const d = err.response?.data;
      if (d?.code === 'INCOMPLETE') setProblems(d.problems || []);
      else setBanner(d?.error || 'Submission failed. Your application is saved as a draft.');
    } finally { setBusy(false); }
  }

  const problemStep = (field) =>
    ['phone', 'address', 'date_of_birth', 'pan_number'].includes(field) ? 1
    : ['loan_amount', 'loan_purpose', 'loan_tenure_months'].includes(field) ? 3
    : field === 'monthly_income_declared' ? 4 : field.startsWith('documents') ? 5 : 6;

  if (loading) return <div className="flex items-center justify-center py-32"><div className="w-8 h-8 border-3 border-blue-700 border-t-transparent rounded-full animate-spin" /></div>;

  if (done) {
    return (
      <div className="max-w-xl mx-auto px-6 py-16 text-center">
        <span className="material-symbols-outlined text-success-text text-[56px]">check_circle</span>
        <h1 className="font-headline-md text-ink-900 mt-2">Application submitted</h1>
        <p className="text-sm text-grey-600 mt-2">Your reference number is</p>
        <div className="font-display-kpi text-blue-700 my-2 select-all">{done.reference}</div>
        <p className="text-xs text-grey-600">Your employer will review it. You will get a notification when its status changes.</p>
        <div className="flex gap-3 justify-center mt-6">
          <Link to={`/applications/${appId}`} className="px-4 py-2 bg-blue-700 text-surface-white rounded-lg text-xs font-semibold uppercase">Track application</Link>
          <Link to="/dashboard" className="px-4 py-2 border border-grey-300 rounded-lg text-xs font-semibold">Back to dashboard</Link>
        </div>
      </div>
    );
  }

  const unverified = profile && !profile.employment_verified;
  const docByType = (t) => docs.filter((d) => d.document_type === t);

  return (
    <div className="max-w-3xl mx-auto w-full px-6 py-8">
      <div className="mb-6">
        <h1 className="font-headline-md text-ink-900">{routeId ? 'Continue your application' : 'New loan application'}</h1>
        {reference && <p className="text-xs text-grey-600 mt-1">Reference {reference} · saved as a draft</p>}
      </div>

      {/* progress */}
      <ol className="flex items-center gap-1 mb-6 overflow-x-auto" aria-label="Progress">
        {STEPS.map((label, i) => {
          const n = i + 1;
          const reachable = n < step;
          return (
            <li key={label} className="flex items-center gap-1 shrink-0" aria-current={n === step ? 'step' : undefined}>
              <button type="button" disabled={!reachable} onClick={() => { clearErrors(); setStep(n); }}
                className={`flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold ${n === step ? 'bg-blue-700 text-surface-white' : reachable ? 'bg-success-fill text-success-text' : 'bg-grey-100 text-grey-600'}`}>
                <span className="w-4 h-4 rounded-full bg-white/30 flex items-center justify-center text-[10px]">{reachable ? '✓' : n}</span>{label}
              </button>
              {n < STEPS.length && <span className="text-grey-300">›</span>}
            </li>
          );
        })}
      </ol>

      {unverified && (
        <div role="status" className="mb-4 bg-warning-fill text-warning-text text-xs p-3 rounded-lg">
          Your employment has not been verified by your HR team yet. You can prepare this application, but you will not be able to submit it until HR verifies you.
        </div>
      )}
      {banner && <div role="alert" className="mb-4 bg-danger-fill text-danger-text text-xs p-3 rounded-lg">{banner}</div>}

      <div className="bg-surface-white rounded-xl border border-grey-300 shadow-sm p-6 space-y-4">
        {step === 1 && (
          <>
            <h2 className="font-title-sm text-ink-900">Personal information</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Field label="Full name"><input className={inputCls()} value={profile?.full_name || ''} disabled /></Field>
              <Field label="Email"><input className={inputCls()} value={profile?.email || ''} disabled /></Field>
              <Field label="Phone *" error={errors.phone}><input className={inputCls(errors.phone)} value={personal.phone} onChange={(e) => setPersonal((p) => ({ ...p, phone: e.target.value }))} /></Field>
              <Field label="Date of birth *" error={errors.date_of_birth}><input type="date" className={inputCls(errors.date_of_birth)} value={personal.date_of_birth} onChange={(e) => setPersonal((p) => ({ ...p, date_of_birth: e.target.value }))} /></Field>
              <div className="sm:col-span-2"><Field label="Address *" error={errors.address}><textarea rows={2} className={inputCls(errors.address)} value={personal.address} onChange={(e) => setPersonal((p) => ({ ...p, address: e.target.value }))} /></Field></div>
              <Field label="PAN *" error={errors.pan_number} hint="Used only to process your application"><input className={inputCls(errors.pan_number)} value={personal.pan_number} maxLength={10} onChange={(e) => setPersonal((p) => ({ ...p, pan_number: e.target.value.toUpperCase() }))} /></Field>
            </div>
          </>
        )}

        {step === 2 && (
          <>
            <h2 className="font-title-sm text-ink-900">Employment information</h2>
            <p className="text-xs text-grey-600">This comes from your employer's records and can only be changed by your HR team.</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {[['Employer', profile?.company?.name], ['Employee ID', profile?.employee_id], ['Department', profile?.department], ['Designation', profile?.designation],
                ['Date of joining', profile?.date_of_joining ? new Date(profile.date_of_joining).toLocaleDateString('en-IN') : null], ['Monthly salary on record', profile?.monthly_salary ? inr(profile.monthly_salary) : null]].map(([k, v]) => (
                <Field key={k} label={k}><input className={inputCls()} value={v || 'Not on record'} disabled /></Field>
              ))}
            </div>
            <div className={`text-xs p-3 rounded-lg ${profile?.employment_verified ? 'bg-success-fill text-success-text' : 'bg-warning-fill text-warning-text'}`}>
              {profile?.employment_verified ? 'Employment verified by your HR team.' : 'Employment verification pending with your HR team.'}
            </div>
          </>
        )}

        {step === 3 && (
          <>
            <h2 className="font-title-sm text-ink-900">Loan requirements</h2>
            {elig && (
              <div role="note" className="text-xs bg-blue-50 border border-blue-200 rounded-lg p-3 text-ink-900">
                {!elig.configured ? 'Your employer has not set limits. They review every request individually.' : (
                  <ul className="space-y-0.5">
                    {elig.max_eligible_amount != null && <li>You can request up to <strong>{inr(elig.max_eligible_amount)}</strong>{elig.salary_multiple != null ? ` (${elig.salary_multiple} × your monthly salary on record)` : ''}.</li>}
                    {elig.salary_missing && <li className="text-warning-text">Your monthly salary is not on record, so your limit cannot be calculated. Ask your HR team to add it.</li>}
                    {elig.min_amount != null && <li>Minimum amount: {inr(elig.min_amount)}.</li>}
                    {elig.max_tenure_months != null && <li>Maximum tenure: {elig.max_tenure_months} months.</li>}
                  </ul>
                )}
              </div>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Field label="Amount needed (₹) *" error={errors.loan_amount}><input type="number" min="1" className={inputCls(errors.loan_amount)} value={loan.loan_amount} onChange={(e) => setLoan((l) => ({ ...l, loan_amount: e.target.value }))} /></Field>
              <Field label="Repayment tenure (months) *" error={errors.loan_tenure_months}><input type="number" min="1" max="600" className={inputCls(errors.loan_tenure_months)} value={loan.loan_tenure_months} onChange={(e) => setLoan((l) => ({ ...l, loan_tenure_months: e.target.value }))} /></Field>
              <div className="sm:col-span-2"><Field label="Purpose *" error={errors.loan_purpose}><input className={inputCls(errors.loan_purpose)} value={loan.loan_purpose} maxLength={500} onChange={(e) => setLoan((l) => ({ ...l, loan_purpose: e.target.value }))} /></Field></div>
            </div>
            <p className="text-[11px] text-grey-600">These are the terms you are asking for. Any approved amount and rate are decided by your employer and shown separately once reviewed.</p>
          </>
        )}

        {step === 4 && (
          <>
            <h2 className="font-title-sm text-ink-900">Financial information</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Field label="Monthly take-home income (₹) *" error={errors.monthly_income_declared}><input type="number" min="0" className={inputCls(errors.monthly_income_declared)} value={fin.monthly_income_declared} onChange={(e) => setFin((f) => ({ ...f, monthly_income_declared: e.target.value }))} /></Field>
              <Field label="Existing monthly EMIs / obligations (₹)" error={errors.existing_monthly_obligations} hint="Leave blank if none"><input type="number" min="0" className={inputCls(errors.existing_monthly_obligations)} value={fin.existing_monthly_obligations} onChange={(e) => setFin((f) => ({ ...f, existing_monthly_obligations: e.target.value }))} /></Field>
            </div>
          </>
        )}

        {step === 5 && (
          <>
            <h2 className="font-title-sm text-ink-900">Documents</h2>
            <p className="text-xs text-grey-600">PDF, JPG or PNG, up to 5 MB each. Documents marked * are required.</p>
            <div className="space-y-4">
              {REQUIRED_DOCS.map((d) => (
                <div key={d.type} className="border border-grey-300 rounded-lg p-3">
                  <div className="flex items-center justify-between gap-3 flex-wrap">
                    <div className="text-xs font-semibold text-ink-900">{d.label}{d.required && ' *'}</div>
                    <div className="flex items-center gap-2">
                      <input type="file" accept=".pdf,.jpg,.jpeg,.png" ref={(el) => { fileRefs.current[d.type] = el; }} aria-label={`Choose file for ${d.label}`} className="text-xs max-w-[14rem]" />
                      <button type="button" onClick={() => upload(d.type)} disabled={progress[d.type] !== undefined}
                        className="px-3 py-1.5 bg-blue-700 text-surface-white rounded text-[11px] font-semibold disabled:opacity-50">Upload</button>
                    </div>
                  </div>
                  {progress[d.type] !== undefined && (
                    <div className="mt-2" role="progressbar" aria-valuenow={progress[d.type]} aria-valuemin={0} aria-valuemax={100}>
                      <div className="h-1.5 bg-grey-100 rounded-full overflow-hidden"><div className="h-full bg-blue-600 transition-all" style={{ width: `${progress[d.type]}%` }} /></div>
                      <span className="text-[10px] text-grey-600">Uploading {progress[d.type]}%</span>
                    </div>
                  )}
                  {errors[`doc_${d.type}`] && <div role="alert" className="text-[11px] text-danger-text mt-1">{errors[`doc_${d.type}`]}</div>}
                  {docByType(d.type).map((doc) => (
                    <div key={doc.id} className="flex items-center justify-between mt-2 bg-grey-100 rounded px-3 py-1.5 text-xs">
                      <span className="truncate">{doc.original_name}</span>
                      <button type="button" onClick={() => removeDoc(doc)} className="text-danger-text hover:underline ml-3">Remove</button>
                    </div>
                  ))}
                </div>
              ))}
            </div>
          </>
        )}

        {step === 6 && (
          <>
            <h2 className="font-title-sm text-ink-900">Declaration and consent</h2>
            <p className="text-sm text-ink-900 bg-grey-100 rounded-lg p-4 leading-relaxed">{DECLARATION}</p>
            <label className="flex items-start gap-2 text-xs text-ink-900">
              <input type="checkbox" className="mt-0.5" checked={accepted} onChange={(e) => setAccepted(e.target.checked)} />
              <span>I have read and agree to the declaration above.</span>
            </label>
            {errors.declaration && <div role="alert" className="text-[11px] text-danger-text">{errors.declaration}</div>}
          </>
        )}

        {step === 7 && (
          <>
            <h2 className="font-title-sm text-ink-900">Review and submit</h2>
            {problems.length > 0 && (
              <div role="alert" className="bg-danger-fill text-danger-text text-xs p-3 rounded-lg">
                <div className="font-semibold mb-1">A few things are still missing:</div>
                <ul className="list-disc ml-4 space-y-0.5">
                  {problems.map((p) => (
                    <li key={p.field}>{p.message} <button type="button" className="underline" onClick={() => { clearErrors(); setStep(problemStep(p.field)); }}>Fix</button></li>
                  ))}
                </ul>
              </div>
            )}
            {[
              ['Personal', 1, [['Name', profile?.full_name], ['Phone', personal.phone], ['Date of birth', personal.date_of_birth], ['PAN', personal.pan_number], ['Address', personal.address]]],
              ['Loan', 3, [['Amount requested', inr(loan.loan_amount)], ['Tenure', loan.loan_tenure_months ? `${loan.loan_tenure_months} months` : '—'], ['Purpose', loan.loan_purpose]]],
              ['Financial', 4, [['Monthly income', inr(fin.monthly_income_declared)], ['Existing obligations', fin.existing_monthly_obligations === '' ? 'None declared' : inr(fin.existing_monthly_obligations)]]],
              ['Documents', 5, docs.map((d) => [REQUIRED_DOCS.find((x) => x.type === d.document_type)?.label || 'Other', d.original_name])],
            ].map(([title, stepNo, rows]) => (
              <div key={title} className="border border-grey-300 rounded-lg">
                <div className="flex items-center justify-between px-3 py-2 bg-grey-100 rounded-t-lg">
                  <span className="text-[11px] font-semibold uppercase text-grey-600">{title}</span>
                  <button type="button" className="text-[11px] text-blue-700 underline" onClick={() => { clearErrors(); setStep(stepNo); }}>Edit</button>
                </div>
                <dl className="px-3 py-2 text-xs grid grid-cols-[10rem_1fr] gap-y-1">
                  {rows.length === 0 ? <dd className="col-span-2 text-grey-600">Nothing added yet</dd> : rows.map(([k, v], i) => (<div key={`${k}-${i}`} className="contents"><dt className="text-grey-600">{k}</dt><dd className="text-ink-900 break-words">{v || '—'}</dd></div>))}
                </dl>
              </div>
            ))}
            <p className="text-[11px] text-grey-600">Declaration accepted: {accepted ? 'Yes' : 'No'}</p>
          </>
        )}

        {/* navigation */}
        <div className="flex items-center justify-between pt-4 border-t border-grey-300/70">
          <div className="flex gap-2">
            <button type="button" disabled={step === 1 || busy} onClick={() => { clearErrors(); setStep((s) => s - 1); }}
              className="px-4 py-2 border border-grey-300 rounded-lg text-xs font-semibold disabled:opacity-40">Back</button>
            {step < 7 && step !== 2 && step !== 5 && step !== 6 && (
              <button type="button" disabled={busy} onClick={saveDraftAndExit} className="px-4 py-2 text-xs text-blue-700 underline disabled:opacity-40">Save draft & exit</button>
            )}
            {(step === 2 || step === 5 || step === 6) && appId && (
              <button type="button" disabled={busy} onClick={() => navigate('/applications')} className="px-4 py-2 text-xs text-blue-700 underline disabled:opacity-40">Exit (draft is saved)</button>
            )}
          </div>
          {step < 7 ? (
            <button type="button" disabled={busy} onClick={next} className="px-6 py-2 bg-blue-700 hover:bg-navy-900 text-surface-white rounded-lg text-xs font-semibold uppercase disabled:opacity-50">
              {busy ? 'Saving...' : 'Save & continue'}
            </button>
          ) : (
            <button type="button" disabled={busy} onClick={() => window.confirm('Submit this application? You will not be able to edit it afterwards unless your employer asks for more information.') && submit()}
              className="px-6 py-2 bg-success-text text-surface-white rounded-lg text-xs font-semibold uppercase disabled:opacity-50">
              {busy ? 'Submitting...' : 'Submit application'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
