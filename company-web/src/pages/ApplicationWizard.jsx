import { useState, useEffect, useRef } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import api from '../api';
import { Alert, Badge, Button, Card, Icon, Page, PageLoading, TextArea, TextField, useConfirm, useToast } from '../components/ui';
import { DOC_LABELS, apiError, date, inr } from '../lib/format';

const STEPS = [
  { title: 'Personal details', icon: 'person' },
  { title: 'Employment', icon: 'badge' },
  { title: 'Loan request', icon: 'request_quote' },
  { title: 'Finances', icon: 'account_balance_wallet' },
  { title: 'Documents', icon: 'upload_file' },
  { title: 'Declaration', icon: 'verified_user' },
  { title: 'Review & submit', icon: 'fact_check' },
];
const DOCS = [
  { type: 'salary_slip', label: 'Latest salary slip', required: true, hint: 'Your most recent monthly payslip' },
  { type: 'identity_proof', label: 'Identity proof', required: true, hint: 'PAN card, Aadhaar, passport or driving licence' },
  { type: 'bank_statement', label: 'Bank statement', required: false, hint: 'Last 3 months, if available' },
  { type: 'employment_letter', label: 'Employment letter', required: false, hint: 'Offer or confirmation letter, if available' },
];
const MAX_MB = 5;
const DECLARATION =
  'I declare that the information and documents I have provided are true and complete. I authorise my employer and the lender ' +
  'to verify them and to use them to assess my loan request. I understand that giving false information may lead to rejection ' +
  "of my application and other action under my employer's policies.";
const PAN_RE = /^[A-Z]{5}[0-9]{4}[A-Z]$/;

function previewEmi(P, months, rate = 12) {
  const n = Number(months); const r = rate / 1200; const p = Number(P);
  if (!(p > 0) || !(n > 0)) return null;
  return (p * r * (1 + r) ** n) / ((1 + r) ** n - 1);
}

function DocSlot({ doc, files, progress, error, onPick, onRemove, disabled }) {
  const input = useRef(null);
  const [drag, setDrag] = useState(false);
  const uploading = progress !== undefined;
  const has = files.length > 0;
  return (
    <div className={`rounded-xl border-2 border-dashed transition-colors ${drag ? 'border-blue-600 bg-blue-50' : error ? 'border-danger-text/50' : has ? 'border-success-text/40 bg-success-fill/30' : 'border-grey-300'}`}
      onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)}
      onDrop={(e) => { e.preventDefault(); setDrag(false); const f = e.dataTransfer.files?.[0]; if (f && !disabled) onPick(f); }}>
      <div className="p-4 flex flex-col sm:flex-row sm:items-center gap-3">
        <span className={`w-10 h-10 rounded-lg flex items-center justify-center shrink-0 ${has ? 'bg-success-fill text-success-text' : 'bg-grey-100 text-grey-600'}`}>
          <Icon name={has ? 'task' : 'upload_file'} className="text-[22px]" />
        </span>
        <div className="flex-1 min-w-0">
          <div className="text-sm font-semibold text-ink-900 flex items-center gap-2">{doc.label}{doc.required ? <Badge tone="neutral">Required</Badge> : <Badge tone="neutral">Optional</Badge>}</div>
          <div className="text-xs text-grey-600 mt-0.5">{doc.hint}</div>
        </div>
        <input ref={input} type="file" accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png" className="hidden" aria-label={`Choose file for ${doc.label}`}
          onChange={(e) => { const f = e.target.files?.[0]; if (f) onPick(f); e.target.value = ''; }} />
        <Button variant={has ? 'secondary' : 'outline'} size="sm" icon="attach_file" disabled={uploading || disabled} onClick={() => input.current?.click()}>
          {has ? 'Add another' : 'Choose file'}
        </Button>
      </div>
      {uploading && (
        <div className="px-4 pb-4" role="progressbar" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100} aria-label={`Uploading ${doc.label}`}>
          <div className="h-1.5 bg-grey-200 rounded-full overflow-hidden"><div className="h-full bg-blue-600 transition-all" style={{ width: `${progress}%` }} /></div>
          <div className="text-xs text-grey-600 mt-1">Uploading… {progress}%</div>
        </div>
      )}
      {error && <div role="alert" className="px-4 pb-3 text-xs text-danger-text flex items-center gap-1"><Icon name="error" className="text-[14px]" />{error}</div>}
      {has && (
        <ul className="border-t border-grey-200 divide-y divide-grey-200">
          {files.map((f) => (
            <li key={f.id} className="flex items-center gap-3 px-4 py-2.5 text-sm">
              <Icon name={/pdf/i.test(f.mime_type || f.original_name) ? 'picture_as_pdf' : 'image'} className="text-[18px] text-grey-600" />
              <span className="flex-1 min-w-0 truncate">{f.original_name}</span>
              {f.size_bytes && <span className="text-xs text-grey-500">{Math.max(1, Math.round(f.size_bytes / 1024))} KB</span>}
              <button type="button" onClick={() => onRemove(f)} className="text-xs font-medium text-danger-text hover:underline cursor-pointer">Remove</button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default function ApplicationWizard() {
  const { id: routeId } = useParams();
  const navigate = useNavigate();
  const confirm = useConfirm();
  const toast = useToast();
  const [loading, setLoading] = useState(true);
  const [step, setStep] = useState(1);
  const [maxStep, setMaxStep] = useState(1);
  const [appId, setAppId] = useState(routeId || null);
  const [reference, setReference] = useState(null);
  const [status, setStatus] = useState('draft');
  const [profile, setProfile] = useState(null);
  const [personal, setPersonal] = useState({ phone: '', address: '', date_of_birth: '', pan_number: '' });
  const [loan, setLoan] = useState({ loan_amount: '', loan_purpose: '', loan_tenure_months: '' });
  const [fin, setFin] = useState({ monthly_income_declared: '', existing_monthly_obligations: '' });
  const [accepted, setAccepted] = useState(false);
  const [docs, setDocs] = useState([]);
  const [errors, setErrors] = useState({});
  const [banner, setBanner] = useState('');
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState({});
  const [done, setDone] = useState(null);
  const [problems, setProblems] = useState([]);
  const [elig, setElig] = useState(null);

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
          setReference(a.reference); setStatus(a.status);
          setLoan({ loan_amount: a.loan_amount ?? '', loan_purpose: a.loan_purpose ?? '', loan_tenure_months: a.loan_tenure_months ?? '' });
          setFin({ monthly_income_declared: a.monthly_income_declared ?? '', existing_monthly_obligations: a.existing_monthly_obligations ?? '' });
          setAccepted(!!a.declaration_accepted_at);
          setDocs(a.documents || []);
          const have = new Set((a.documents || []).map((d) => d.document_type));
          if (!profileComplete) start = 1;
          else if (!a.loan_amount || !a.loan_purpose || !a.loan_tenure_months) start = 3;
          else if (a.monthly_income_declared === null) start = 4;
          else if (!DOCS.filter((d) => d.required).every((d) => have.has(d.type))) start = 5;
          else if (!a.declaration_accepted_at) start = 6;
          else start = 7;
        } else if (profileComplete) start = 2;
        setStep(start); setMaxStep(start);
      } catch (err) {
        setBanner(apiError(err, 'Could not load the application'));
      } finally { setLoading(false); }
    })();
  }, [routeId, navigate]);

  const clearErrors = () => { setErrors({}); setBanner(''); setProblems([]); };
  const goTo = (n) => { clearErrors(); setStep(n); setMaxStep((m) => Math.max(m, n)); window.scrollTo({ top: 0, behavior: 'smooth' }); };

  // ---------- step savers: each returns true when the step can be left ----------
  async function savePersonal() {
    const e = {};
    if (!/^\+?[0-9][0-9 ()-]{5,19}$/.test(personal.phone.trim())) e.phone = 'Enter a valid phone number';
    if (personal.address.trim().length < 5) e.address = 'Enter your full address';
    if (!personal.date_of_birth) e.date_of_birth = 'Enter your date of birth';
    else {
      const age = (Date.now() - new Date(personal.date_of_birth).getTime()) / 31557600000;
      if (age < 18 || age > 100) e.date_of_birth = 'Check your date of birth';
    }
    if (!PAN_RE.test(personal.pan_number.trim())) e.pan_number = 'PAN has 10 characters, like ABCDE1234F';
    if (Object.keys(e).length) { setErrors(e); return false; }
    const { data } = await api.patch('/api/profile', { ...personal, phone: personal.phone.trim(), address: personal.address.trim(), pan_number: personal.pan_number.trim() });
    setProfile(data);
    return true;
  }

  async function saveLoan() {
    const e = {};
    const amt = Number(loan.loan_amount);
    const t = Number(loan.loan_tenure_months);
    if (!(amt > 0)) e.loan_amount = 'Enter the amount you need';
    if (String(loan.loan_purpose).trim().length < 3) e.loan_purpose = 'Describe the purpose (at least 3 characters)';
    if (!Number.isInteger(t) || t < 1 || t > 600) e.loan_tenure_months = 'Enter a whole number of months (1–600)';
    if (elig?.configured) {
      if (elig.min_amount != null && amt < Number(elig.min_amount)) e.loan_amount = e.loan_amount || `The minimum is ${inr(elig.min_amount)}`;
      if (elig.max_eligible_amount != null && amt > Number(elig.max_eligible_amount)) e.loan_amount = e.loan_amount || `You can request up to ${inr(elig.max_eligible_amount)}`;
      if (elig.max_tenure_months != null && t > Number(elig.max_tenure_months)) e.loan_tenure_months = e.loan_tenure_months || `The maximum tenure is ${elig.max_tenure_months} months`;
    }
    if (Object.keys(e).length) { setErrors(e); return false; }
    const body = { loan_amount: amt, loan_purpose: String(loan.loan_purpose).trim(), loan_tenure_months: t };
    if (appId) {
      await api.put(`/api/applications/${appId}`, body);
    } else {
      const { data } = await api.post('/api/applications', body);
      setAppId(data.id); setReference(data.reference);
      navigate(`/applications/${data.id}/edit`, { replace: true }); // a refresh resumes this draft
    }
    return true;
  }

  async function saveFinancial() {
    const e = {};
    if (fin.monthly_income_declared === '' || !(Number(fin.monthly_income_declared) > 0)) e.monthly_income_declared = 'Enter your monthly take-home income';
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
    DOCS.filter((d) => d.required && !have.has(d.type)).forEach((d) => { e[`doc_${d.type}`] = `${d.label} is required`; });
    if (Object.keys(e).length) { setErrors(e); return false; }
    return true;
  }

  async function saveDeclaration() {
    if (!accepted) { setErrors({ declaration: 'Please accept the declaration to continue' }); return false; }
    await api.put(`/api/applications/${appId}`, { accept_declaration: true });
    return true;
  }

  const SAVERS = { 1: savePersonal, 2: async () => true, 3: saveLoan, 4: saveFinancial, 5: async () => checkDocuments(), 6: saveDeclaration };

  async function next() {
    clearErrors(); setBusy(true);
    try { if (await SAVERS[step]()) goTo(step + 1); }
    catch (err) { setBanner(apiError(err, 'Could not save. Your entries are kept; please try again.')); }
    finally { setBusy(false); }
  }

  async function saveAndExit() {
    clearErrors(); setBusy(true);
    try {
      if (step === 1) { if (!(await savePersonal())) return; }
      else if (step === 3) { if (!(await saveLoan())) return; }
      else if (step === 4 && appId) { if (!(await saveFinancial())) return; }
      toast.success(appId ? 'Draft saved. You can continue it any time from My applications.' : 'Your details are saved.');
      navigate('/applications');
    } catch (err) {
      setBanner(apiError(err, 'Could not save the draft'));
    } finally { setBusy(false); }
  }

  // ---------- documents ----------
  async function upload(type, file) {
    const key = `doc_${type}`;
    if (file.size > MAX_MB * 1024 * 1024) { setErrors((e) => ({ ...e, [key]: `This file is larger than ${MAX_MB} MB` })); return; }
    if (!/\.(pdf|jpe?g|png)$/i.test(file.name)) { setErrors((e) => ({ ...e, [key]: 'Upload a PDF, JPG or PNG file' })); return; }
    const fd = new FormData();
    fd.append('document_type', type);
    fd.append('file', file);
    setErrors((e) => ({ ...e, [key]: undefined }));
    setProgress((p) => ({ ...p, [type]: 0 }));
    try {
      const { data } = await api.post(`/api/documents/${appId}`, fd, {
        onUploadProgress: (ev) => setProgress((p) => ({ ...p, [type]: Math.round((ev.loaded / (ev.total || file.size)) * 100) })),
      });
      setDocs((d) => [...d, data]);
    } catch (err) {
      setErrors((e) => ({ ...e, [key]: apiError(err, 'Upload failed') }));
    } finally {
      setProgress((p) => { const { [type]: _gone, ...rest } = p; return rest; });
    }
  }

  async function removeDoc(doc) {
    if (!(await confirm({ title: 'Remove this document?', body: doc.original_name, confirmLabel: 'Remove', tone: 'danger' }))) return;
    try { await api.delete(`/api/documents/${appId}/${doc.id}`); setDocs((d) => d.filter((x) => x.id !== doc.id)); }
    catch (err) { toast.error(apiError(err, 'Could not remove the document')); }
  }

  // ---------- submit ----------
  async function submit() {
    if (!(await confirm({ title: status === 'draft' ? 'Submit your application?' : 'Resubmit your application?', confirmLabel: 'Submit application', tone: 'success',
      body: 'Your HR team will review it. You will not be able to edit it unless they ask for more information.' }))) return;
    clearErrors(); setBusy(true);
    try {
      const { data } = await api.post(`/api/applications/${appId}/submit`);
      setDone({ reference: data.reference || reference });
    } catch (err) {
      const d = err.response?.data;
      if (d?.code === 'INCOMPLETE') setProblems(d.problems || []);
      else setBanner(apiError(err, 'Submission failed. Your application is saved as a draft.'));
    } finally { setBusy(false); }
  }

  const problemStep = (field) =>
    ['phone', 'address', 'date_of_birth', 'pan_number'].includes(field) ? 1
      : field === 'employment_verified' ? 2
        : ['loan_amount', 'loan_purpose', 'loan_tenure_months'].includes(field) ? 3
          : field === 'monthly_income_declared' ? 4 : String(field).startsWith('document') ? 5 : 6;

  if (loading) return <PageLoading label="Loading your application" />;

  if (done) {
    return (
      <Page width="max-w-xl">
        <Card className="text-center py-10 px-6">
          <span className="mx-auto w-16 h-16 rounded-full bg-success-fill text-success-text flex items-center justify-center"><Icon name="check_circle" filled className="text-[40px]" /></span>
          <h1 className="text-2xl font-semibold mt-4">Application submitted</h1>
          <p className="text-sm text-grey-600 mt-2">Your reference number</p>
          <div className="text-2xl font-mono font-semibold text-blue-700 mt-1 select-all">{done.reference}</div>
          <p className="text-sm text-grey-600 mt-4 max-w-sm mx-auto">Your HR team will review it. You'll get a notification each time its status changes.</p>
          <div className="flex flex-col sm:flex-row gap-2 justify-center mt-6">
            <Button icon="timeline" to={`/applications/${appId}`}>Track application</Button>
            <Button variant="secondary" to="/dashboard">Back to home</Button>
          </div>
        </Card>
      </Page>
    );
  }

  const unverified = profile && !profile.employment_verified;
  const docsOf = (t) => docs.filter((d) => d.document_type === t);
  const set = (setter, k, transform = (v) => v) => (e) => setter((x) => ({ ...x, [k]: transform(e.target.value) }));
  const emiGuess = previewEmi(loan.loan_amount, loan.loan_tenure_months);

  return (
    <Page width="max-w-6xl">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <div className="text-[11px] font-semibold uppercase tracking-wider text-grey-600">{status === 'more_information_required' ? 'Update requested by HR' : routeId ? 'Draft application' : 'New application'}</div>
          <h1 className="text-2xl font-semibold tracking-tight mt-1">Loan application</h1>
          {reference && <p className="text-sm text-grey-600 mt-1">Reference <span className="font-mono">{reference}</span> · changes are saved as you go</p>}
        </div>
        <span className="text-sm text-grey-600">Step {step} of {STEPS.length}</span>
      </div>

      {/* mobile progress */}
      <div className="lg:hidden h-1.5 rounded-full bg-grey-200 overflow-hidden"><div className="h-full bg-blue-700 transition-all" style={{ width: `${(step / STEPS.length) * 100}%` }} /></div>

      <div className="grid grid-cols-1 lg:grid-cols-[240px_1fr] gap-6 items-start">
        <nav aria-label="Application steps" className="hidden lg:block lg:sticky lg:top-20">
          <ol className="space-y-1">
            {STEPS.map((s, i) => {
              const n = i + 1;
              const reachable = n <= maxStep && n !== step;
              const complete = n < maxStep || (n < step);
              return (
                <li key={s.title}>
                  <button type="button" disabled={!reachable || busy} onClick={() => goTo(n)} aria-current={n === step ? 'step' : undefined}
                    className={`w-full flex items-center gap-3 px-3 h-11 rounded-lg text-sm text-left transition-colors ${n === step ? 'bg-white shadow-sm ring-1 ring-grey-300 font-semibold text-ink-900' : reachable ? 'text-ink-700 hover:bg-white/70 cursor-pointer' : 'text-grey-500'}`}>
                    <span className={`w-7 h-7 rounded-full flex items-center justify-center text-xs shrink-0 ${n === step ? 'bg-blue-700 text-white' : complete ? 'bg-success-fill text-success-text' : 'bg-grey-200 text-grey-600'}`}>
                      {complete && n !== step ? <Icon name="check" className="text-[16px]" /> : n}
                    </span>
                    {s.title}
                  </button>
                </li>
              );
            })}
          </ol>
        </nav>

        <div className="space-y-4 min-w-0">
          {unverified && <Alert tone="warning" title="Employment not yet verified">You can prepare this application now, but you can submit it only after your HR team verifies your employment.</Alert>}
          {status === 'more_information_required' && <Alert tone="warning">HR asked for more information. Update the relevant details, then resubmit on the last step.</Alert>}
          {banner && <Alert tone="danger" onClose={() => setBanner('')}>{banner}</Alert>}

          <Card className="p-6">
            <div className="flex items-center gap-3 mb-6">
              <span className="w-10 h-10 rounded-lg bg-blue-50 text-blue-700 flex items-center justify-center"><Icon name={STEPS[step - 1].icon} className="text-[22px]" /></span>
              <h2 className="text-lg font-semibold">{STEPS[step - 1].title}</h2>
            </div>

            {step === 1 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <TextField label="Full name" value={profile?.full_name || ''} disabled hint="From your account" />
                <TextField label="Email" value={profile?.email || ''} disabled hint="From your account" />
                <TextField label="Mobile number" required type="tel" autoComplete="tel" value={personal.phone} onChange={set(setPersonal, 'phone')} error={errors.phone} />
                <TextField label="Date of birth" required type="date" max={new Date().toISOString().slice(0, 10)} value={personal.date_of_birth} onChange={set(setPersonal, 'date_of_birth')} error={errors.date_of_birth} />
                <TextArea className="sm:col-span-2" label="Current address" required rows={2} value={personal.address} onChange={set(setPersonal, 'address')} error={errors.address} />
                <TextField label="PAN" required maxLength={10} value={personal.pan_number} onChange={set(setPersonal, 'pan_number', (v) => v.toUpperCase().replace(/\s/g, ''))} error={errors.pan_number} hint="Used only to process your application" />
              </div>
            )}

            {step === 2 && (
              <div className="space-y-4">
                <p className="text-sm text-grey-600">This comes from your employer's records. Only your HR team can change it.</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {[['Employer', profile?.company?.name], ['Employee ID', profile?.employee_id], ['Department', profile?.department], ['Designation', profile?.designation],
                    ['Date of joining', profile?.date_of_joining ? date(profile.date_of_joining) : null], ['Monthly salary on record', profile?.monthly_salary ? inr(profile.monthly_salary) : null]].map(([k, v]) => (
                    <TextField key={k} label={k} value={v || 'Not on record'} disabled />
                  ))}
                </div>
                {profile?.employment_verified
                  ? <Alert tone="success">Your employment has been verified by HR.</Alert>
                  : <Alert tone="warning">Verification is pending with your HR team.</Alert>}
              </div>
            )}

            {step === 3 && (
              <div className="space-y-5">
                {elig && (
                  <div className="rounded-lg bg-blue-50 ring-1 ring-blue-200 p-4 text-sm text-ink-900">
                    <div className="font-semibold flex items-center gap-2 mb-1"><Icon name="policy" className="text-[18px] text-blue-700" />Your employer's limits</div>
                    {!elig.configured ? <p className="text-ink-700">No limits have been set. HR reviews every request individually.</p> : (
                      <ul className="space-y-0.5 text-ink-700">
                        {elig.max_eligible_amount != null && <li>You can request up to <b>{inr(elig.max_eligible_amount)}</b>{elig.salary_multiple != null ? ` (${Number(elig.salary_multiple)} × your monthly salary)` : ''}.</li>}
                        {elig.salary_missing && <li className="text-warning-text">Your salary is not on record, so your limit cannot be calculated yet. Ask HR to add it.</li>}
                        {elig.min_amount != null && <li>Minimum amount: {inr(elig.min_amount)}.</li>}
                        {elig.max_tenure_months != null && <li>Maximum tenure: {elig.max_tenure_months} months.</li>}
                      </ul>
                    )}
                  </div>
                )}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <TextField label="Amount needed" required prefix="₹" type="number" inputMode="numeric" min="1" step="1" value={loan.loan_amount} onChange={set(setLoan, 'loan_amount')} error={errors.loan_amount}
                    hint={loan.loan_amount ? inr(loan.loan_amount) : undefined} />
                  <TextField label="Repayment period (months)" required type="number" inputMode="numeric" min="1" max={elig?.max_tenure_months || 600} step="1" value={loan.loan_tenure_months} onChange={set(setLoan, 'loan_tenure_months')} error={errors.loan_tenure_months} />
                  <TextArea className="sm:col-span-2" label="Purpose" required rows={2} maxLength={500} value={loan.loan_purpose} onChange={set(setLoan, 'loan_purpose')} error={errors.loan_purpose} placeholder="e.g. Medical expenses, home repairs, education fees" />
                </div>
                {emiGuess && (
                  <div className="rounded-lg bg-grey-50 ring-1 ring-grey-200 p-4 flex items-center justify-between gap-4">
                    <div className="text-sm text-ink-700">Illustrative monthly installment at 12% p.a.<div className="text-xs text-grey-600">Your actual rate and EMI are set by HR in the offer.</div></div>
                    <div className="text-lg font-semibold tabular-nums">{inr(Math.round(emiGuess))}</div>
                  </div>
                )}
              </div>
            )}

            {step === 4 && (
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <TextField label="Monthly take-home income" required prefix="₹" type="number" inputMode="numeric" min="1" value={fin.monthly_income_declared} onChange={set(setFin, 'monthly_income_declared')} error={errors.monthly_income_declared} />
                  <TextField label="Existing EMIs and obligations per month" prefix="₹" type="number" inputMode="numeric" min="0" value={fin.existing_monthly_obligations} onChange={set(setFin, 'existing_monthly_obligations')} error={errors.existing_monthly_obligations} hint="Leave blank if you have none" />
                </div>
                <p className="text-xs text-grey-600">HR uses these figures to check that the repayment is affordable for you.</p>
              </div>
            )}

            {step === 5 && (
              <div className="space-y-3">
                <p className="text-sm text-grey-600">PDF, JPG or PNG, up to {MAX_MB} MB each. Drag a file onto a box or choose one.</p>
                {DOCS.map((d) => (
                  <DocSlot key={d.type} doc={d} files={docsOf(d.type)} progress={progress[d.type]} error={errors[`doc_${d.type}`]} disabled={!appId}
                    onPick={(f) => upload(d.type, f)} onRemove={removeDoc} />
                ))}
              </div>
            )}

            {step === 6 && (
              <div className="space-y-4">
                <div className="rounded-lg bg-grey-50 ring-1 ring-grey-200 p-5 text-sm leading-7 text-ink-900">{DECLARATION}</div>
                <label className={`flex items-start gap-3 rounded-lg p-4 ring-1 cursor-pointer ${accepted ? 'ring-blue-600 bg-blue-50' : errors.declaration ? 'ring-danger-text' : 'ring-grey-300'}`}>
                  <input type="checkbox" className="mt-0.5 w-4 h-4 accent-blue-700" checked={accepted} onChange={(e) => setAccepted(e.target.checked)} />
                  <span className="text-sm text-ink-900">I have read the declaration and agree to it.</span>
                </label>
                {errors.declaration && <p role="alert" className="text-xs text-danger-text">{errors.declaration}</p>}
              </div>
            )}

            {step === 7 && (
              <div className="space-y-4">
                {problems.length > 0 && (
                  <Alert tone="danger" title="A few things are still missing">
                    <ul className="mt-1 space-y-1">
                      {problems.map((p) => (
                        <li key={p.field} className="flex items-center justify-between gap-3">{p.message}
                          {p.field !== 'employment_verified' && <button type="button" className="font-semibold underline cursor-pointer" onClick={() => goTo(problemStep(p.field))}>Fix</button>}</li>
                      ))}
                    </ul>
                  </Alert>
                )}
                {[
                  ['Personal details', 1, [['Name', profile?.full_name], ['Mobile', personal.phone], ['Date of birth', date(personal.date_of_birth)], ['PAN', personal.pan_number], ['Address', personal.address]]],
                  ['Loan request', 3, [['Amount', inr(loan.loan_amount)], ['Period', loan.loan_tenure_months ? `${loan.loan_tenure_months} months` : '—'], ['Purpose', loan.loan_purpose]]],
                  ['Finances', 4, [['Monthly income', inr(fin.monthly_income_declared)], ['Existing obligations', fin.existing_monthly_obligations === '' ? 'None declared' : inr(fin.existing_monthly_obligations)]]],
                  ['Documents', 5, docs.map((d) => [DOC_LABELS[d.document_type] || 'Document', d.original_name])],
                  ['Declaration', 6, [['Accepted', accepted ? 'Yes' : 'No']]],
                ].map(([title, n, rows]) => (
                  <div key={title} className="rounded-lg ring-1 ring-grey-200 overflow-hidden">
                    <div className="flex items-center justify-between px-4 py-2.5 bg-grey-50 border-b border-grey-200">
                      <span className="text-sm font-semibold">{title}</span>
                      <button type="button" className="text-sm font-medium text-blue-700 hover:underline cursor-pointer" onClick={() => goTo(n)}>Edit</button>
                    </div>
                    <dl className="px-4 py-3 grid grid-cols-1 sm:grid-cols-[11rem_1fr] gap-x-4 gap-y-1.5 text-sm">
                      {rows.length === 0 ? <dd className="text-grey-600">Nothing added yet</dd> : rows.map(([k, v], i) => (
                        <div key={`${k}-${i}`} className="contents"><dt className="text-grey-600">{k}</dt><dd className="text-ink-900 break-words">{v || '—'}</dd></div>
                      ))}
                    </dl>
                  </div>
                ))}
              </div>
            )}

            {/* navigation */}
            <div className="flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-3 pt-6 mt-6 border-t border-grey-200">
              <div className="flex gap-2">
                <Button variant="secondary" icon="arrow_back" disabled={step === 1 || busy} onClick={() => goTo(step - 1)}>Back</Button>
                {step < 7 && <Button variant="ghost" disabled={busy} onClick={saveAndExit}>Save & exit</Button>}
              </div>
              {step < 7
                ? <Button iconRight="arrow_forward" loading={busy} onClick={next}>Save & continue</Button>
                : <Button variant="success" icon="send" loading={busy} onClick={submit} disabled={unverified}>{status === 'draft' ? 'Submit application' : 'Resubmit application'}</Button>}
            </div>
            {step === 7 && unverified && <p className="text-xs text-warning-text mt-2 text-right">Submission unlocks once HR verifies your employment.</p>}
          </Card>
        </div>
      </div>
    </Page>
  );
}
