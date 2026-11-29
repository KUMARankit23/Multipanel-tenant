import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import api from '../api';
import {
  Alert, Avatar, Badge, Button, Card, CardHeader, EmptyState, ErrorState, Facts, Icon, Modal, Page, PageLoading,
  SelectField, StatusBadge, TextArea, TextField, downloadBlob, table, useConfirm, useToast,
} from '../components/ui';
import { DOC_LABELS, METHOD_LABELS, apiError, date, dateTime, inr, isoDay, statusMeta } from '../lib/format';
import { isEmployee as isEmp, isHR as isStaff } from '../lib/session';

const EMPLOYEE_EDITABLE = ['draft', 'more_information_required'];
const WITHDRAWABLE = ['submitted', 'under_review', 'more_information_required', 'approved', 'disbursement_pending'];

// The journey. Terminal states that never reach the end are shown as a banner instead.
const STAGES = [['submitted', 'Submitted'], ['under_review', 'In review'], ['approved', 'Offer'], ['disbursement_pending', 'Accepted'], ['disbursed', 'Disbursed'], ['completed', 'Repaid']];
const STAGE_OF = { draft: -1, submitted: 0, more_information_required: 0, under_review: 1, approved: 2, disbursement_pending: 3, disbursed: 4, completed: 6 };
const ENDED = { rejected: 'This application was not approved.', withdrawn: 'This application was withdrawn.', cancelled: 'This offer was cancelled by the employer.' };

// Plain-language explanation for the employee at each status. Nothing here claims a disbursement or
// repayment the backend has not recorded.
const STATUS_HELP = {
  draft: 'This is a draft. Finish it and submit when you are ready.',
  submitted: 'Submitted. Your HR team will review it.',
  under_review: 'Your HR team is reviewing your application.',
  more_information_required: 'Your HR team needs more information. Read their note, update your application and resubmit.',
  approved: 'Your application was approved and you have an offer. Review the terms and accept or decline.',
  disbursement_pending: 'You accepted the offer. HR will confirm here once the money has been sent.',
  disbursed: 'Your loan has been disbursed. Your repayment schedule is below.',
  completed: 'This loan is fully repaid. No further payments are due.',
  rejected: 'Your application was not approved. The reason is shown below.',
  withdrawn: 'You withdrew this application.',
  cancelled: 'Your employer cancelled this offer. The reason is shown below.',
};

// Reducing-balance EMI, for the live preview only (the server calculates the real figure in paise).
function previewEmi(amount, rate, months) {
  const P = Number(amount); const n = Number(months); const r = Number(rate) / 1200;
  if (!(P > 0) || !(n > 0) || Number.isNaN(r)) return null;
  if (r === 0) return P / n;
  return (P * r * (1 + r) ** n) / ((1 + r) ** n - 1);
}

function Journey({ status }) {
  if (ENDED[status]) {
    const m = statusMeta(status);
    return <Alert tone={m.tone === 'danger' ? 'danger' : 'info'} title={m.label}>{ENDED[status]}</Alert>;
  }
  const at = STAGE_OF[status] ?? -1;
  return (
    <Card className="py-4">
      <ol aria-label="Loan progress" className="flex items-center">
        {STAGES.map(([key, label], i) => {
          const done = i < at || status === 'completed';
          const current = i === at && status !== 'completed';
          return (
            <li key={key} className="flex items-center flex-1 last:flex-none min-w-0" aria-current={current ? 'step' : undefined}>
              <div className="flex flex-col items-center gap-1.5 min-w-0">
                <span className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-semibold shrink-0 ${
                  done ? 'bg-success-text text-white' : current ? 'bg-blue-700 text-white ring-4 ring-blue-100' : 'bg-grey-100 text-grey-500 ring-1 ring-grey-300'}`}>
                  {done ? <Icon name="check" className="text-[18px]" /> : i + 1}
                </span>
                <span className={`text-[11px] sm:text-xs text-center truncate max-w-full ${current ? 'font-semibold text-ink-900' : 'text-grey-600'}`}>{label}</span>
              </div>
              {i < STAGES.length - 1 && <span className={`flex-1 h-0.5 mx-1 sm:mx-2 -mt-5 rounded ${i < at || status === 'completed' ? 'bg-success-text' : 'bg-grey-200'}`} />}
            </li>
          );
        })}
      </ol>
      {status === 'more_information_required' && <p className="text-xs text-warning-text text-center mt-3">Waiting for the employee to provide more information.</p>}
    </Card>
  );
}

function TermsFields({ terms, setTerms, maxAmount }) {
  const emi = previewEmi(terms.approved_amount, terms.interest_rate, terms.approved_tenure_months);
  const set = (k) => (e) => setTerms((t) => ({ ...t, [k]: e.target.value }));
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <TextField label="Amount" prefix="₹" type="number" min="1" max={maxAmount} step="1" required value={terms.approved_amount} onChange={set('approved_amount')} hint={`Up to ${inr(maxAmount)}`} />
        <TextField label="Interest (% p.a.)" type="number" min="0" max="100" step="0.01" required value={terms.interest_rate} onChange={set('interest_rate')} />
        <TextField label="Tenure (months)" type="number" min="1" max="600" step="1" required value={terms.approved_tenure_months} onChange={set('approved_tenure_months')} />
      </div>
      <div className="rounded-lg bg-blue-50 ring-1 ring-blue-200 px-4 py-3 flex items-center justify-between gap-3">
        <span className="text-sm text-ink-700">Estimated monthly installment</span>
        <span className="text-lg font-semibold tabular-nums text-ink-900">{emi ? inr(Math.round(emi)) : '—'}</span>
      </div>
      <p className="text-xs text-grey-600">Calculated on a reducing balance. The exact EMI is computed by the system when you save.</p>
    </div>
  );
}

export default function ApplicationDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const confirm = useConfirm();
  const toast = useToast();
  const [app, setApp] = useState(null);
  const [loadError, setLoadError] = useState('');
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState('');
  const [modal, setModal] = useState(null); // 'approve' | 'revise' | 'disburse' | { pay: n }
  const [terms, setTerms] = useState({ approved_amount: '', interest_rate: '', approved_tenure_months: '' });
  const [note, setNote] = useState('');
  const [disb, setDisb] = useState({ method: 'bank_transfer', reference: '', amount: '', disbursed_on: '', first_due_date: '' });
  const [pay, setPay] = useState({ reference: '', paid_on: '' });
  const hr = isStaff();
  const employee = isEmp();

  const load = useCallback(async () => {
    try { setApp((await api.get(`/api/applications/${id}`)).data); setLoadError(''); }
    catch (err) {
      if (err.response?.status === 404) { setLoadError('This application does not exist or you do not have access to it.'); setApp(null); }
      else setLoadError(apiError(err, 'Could not load the application'));
    }
  }, [id]);
  useEffect(() => { setApp(null); load(); }, [load]);

  // Runs one backend action, shows the backend's real answer and reloads. Nothing is shown as done before it is.
  async function run(request, okMessage) {
    setBusy(true); setFormError('');
    try {
      const { data } = await request();
      toast.success(typeof okMessage === 'function' ? okMessage(data) : okMessage);
      setModal(null);
      await load();
      return true;
    } catch (err) {
      const d = err.response?.data;
      const msg = d?.code === 'INCOMPLETE' ? `Some details are missing: ${d.problems.map((p) => p.message).join('; ')}` : apiError(err, 'The request failed');
      if (modal) setFormError(msg); else toast.error(msg);
      return false;
    } finally { setBusy(false); }
  }

  if (loadError && !app) return <Page><ErrorState message={loadError} onRetry={load} /><div className="text-center"><Button variant="ghost" icon="arrow_back" to="/applications">Back to applications</Button></div></Page>;
  if (!app) return <PageLoading label="Loading application" />;

  const s = app.status;
  const termsFor = (a) => ({ approved_amount: a.approved_amount ?? a.loan_amount ?? '', interest_rate: a.interest_rate ?? '', approved_tenure_months: a.approved_tenure_months ?? a.loan_tenure_months ?? '' });
  const termsBody = () => ({ approved_amount: Number(terms.approved_amount), interest_rate: Number(terms.interest_rate), approved_tenure_months: Number(terms.approved_tenure_months) });
  const lastNote = [...(app.history || [])].reverse().find((h) => h.note && h.changed_by_role === 'corporate_hr');
  const hasTerms = app.approved_amount != null && app.interest_rate != null && app.approved_tenure_months;
  const sum = app.loan_summary;
  const nextPayable = app.repayments?.find((r) => r.status !== 'paid')?.installment_number;
  const pc = app.policy_check;
  const editable = employee && EMPLOYEE_EDITABLE.includes(s);

  // ---------------------------------------------------------------- actions
  const startReview = async () => { if (await confirm({ title: 'Start review?', body: 'The employee will see that their application is being reviewed.', confirmLabel: 'Start review' })) run(() => api.post(`/api/applications/${id}/decision`, { action: 'review', note: '' }), 'Review started.'); };
  const requestInfo = async () => {
    const r = await confirm({ title: 'Request more information', body: 'The application goes back to the employee to update and resubmit.', confirmLabel: 'Send request',
      reason: { label: 'What do you need from the employee?', required: true, min: 5, placeholder: 'e.g. Please upload your latest 3 months of salary slips.', hint: 'Shown to the employee.' } });
    if (r) run(() => api.post(`/api/applications/${id}/decision`, { action: 'more_info', note: r.reason }), 'Request sent to the employee.');
  };
  const reject = async () => {
    const r = await confirm({ title: 'Reject this application?', tone: 'danger', confirmLabel: 'Reject application', body: 'This is final. The employee will be notified with your reason.',
      reason: { label: 'Reason for rejection', required: true, min: 5, hint: 'Shown to the employee.' } });
    if (r) run(() => api.post(`/api/applications/${id}/decision`, { action: 'reject', note: r.reason }), 'Application rejected.');
  };
  const cancelOffer = async () => {
    const r = await confirm({ title: 'Cancel this offer?', tone: 'danger', confirmLabel: 'Cancel offer', body: 'The loan will be closed and the employee told why.',
      reason: { label: 'Reason', required: true, min: 5, hint: 'Shown to the employee.' } });
    if (r) run(() => api.post(`/api/applications/${id}/decision`, { action: 'cancel', note: r.reason }), 'Offer cancelled.');
  };
  const markMissed = async (n) => { if (await confirm({ title: `Mark installment ${n} as missed?`, tone: 'danger', confirmLabel: 'Mark missed', body: 'The employee will be notified. You can still record the payment later.' })) run(() => api.post(`/api/applications/${id}/installments/${n}/miss`), `Installment ${n} marked as missed.`); };
  const accept = async () => {
    if (await confirm({ title: 'Accept this offer?', tone: 'success', confirmLabel: 'Accept offer',
      body: <>You agree to borrow <b>{inr(app.approved_amount)}</b> at <b>{Number(app.interest_rate)}% p.a.</b> over <b>{app.approved_tenure_months} months</b>, repaid in monthly installments of <b>{inr(app.emi_amount)}</b>.</> }))
      run(() => api.post(`/api/applications/${id}/accept-offer`), 'Offer accepted. HR will confirm the disbursement.');
  };
  const withdraw = async () => {
    const declining = s === 'approved';
    const r = await confirm({ title: declining ? 'Decline this offer?' : 'Withdraw this application?', tone: 'danger', confirmLabel: declining ? 'Decline offer' : 'Withdraw',
      body: 'This closes the application. You can start a new one later.', reason: { label: 'Reason (optional)', required: false, max: 500 } });
    if (r) run(() => api.post(`/api/applications/${id}/withdraw`, { reason: r.reason }), declining ? 'Offer declined.' : 'Application withdrawn.');
  };
  const submitNow = async () => { if (await confirm({ title: s === 'draft' ? 'Submit this application?' : 'Resubmit this application?', confirmLabel: 'Submit', body: 'You will not be able to edit it afterwards unless HR asks for more information.' })) run(() => api.post(`/api/applications/${id}/submit`), 'Application submitted.'); };
  const discard = async () => {
    if (!(await confirm({ title: 'Discard this draft?', tone: 'danger', confirmLabel: 'Discard draft', body: 'The draft and its uploaded documents will be deleted.' }))) return;
    try { await api.delete(`/api/applications/${id}`); toast.success('Draft discarded.'); navigate('/applications'); } catch (err) { toast.error(apiError(err, 'Could not discard the draft')); }
  };

  async function downloadDoc(docId, name) {
    try { const r = await api.get(`/api/documents/${id}/${docId}`, { responseType: 'blob' }); downloadBlob(name, r.data); }
    catch { toast.error('Download failed. The file may have been removed.'); }
  }

  const openModal = (m) => { setFormError(''); setNote(''); if (m === 'approve' || m === 'revise') setTerms(termsFor(app)); if (m === 'disburse') setDisb({ method: 'bank_transfer', reference: '', amount: '', disbursed_on: isoDay(new Date().toISOString()), first_due_date: '' }); if (m?.pay) setPay({ reference: '', paid_on: isoDay(new Date().toISOString()) }); setModal(m); };
  const payRow = modal?.pay ? app.repayments.find((x) => x.installment_number === modal.pay) : null;

  // ---------------------------------------------------------------- action panel content
  const actionPanel = (() => {
    if (hr && s === 'submitted') return (
      <Card tone="action"><CardHeader title="New application" subtitle="Start a review, or ask the employee for more information." icon="assignment_ind" />
        <div className="space-y-2"><Button className="w-full" icon="play_arrow" onClick={startReview} loading={busy}>Start review</Button><Button variant="secondary" className="w-full" icon="help" onClick={requestInfo}>Request more information</Button></div></Card>);
    if (hr && s === 'under_review') return (
      <Card tone="action"><CardHeader title="Your decision" subtitle="Approving sends the employee an offer with the terms you set." icon="gavel" />
        <div className="space-y-2">
          <Button variant="success" className="w-full" icon="check_circle" onClick={() => openModal('approve')}>Approve and make offer</Button>
          <Button variant="secondary" className="w-full" icon="help" onClick={requestInfo}>Request more information</Button>
          <Button variant="danger-outline" className="w-full" icon="cancel" onClick={reject}>Reject</Button>
        </div></Card>);
    if (hr && s === 'approved') return (
      <Card tone="action"><CardHeader title="Waiting for the employee" subtitle="Disbursement can be recorded once they accept the offer." icon="hourglass_top" />
        <div className="space-y-2"><Button variant="secondary" className="w-full" icon="edit" onClick={() => openModal('revise')}>Revise offer terms</Button><Button variant="danger-outline" className="w-full" icon="block" onClick={cancelOffer}>Cancel offer</Button></div></Card>);
    if (hr && s === 'disbursement_pending') return (
      <Card tone="action"><CardHeader title="Record the disbursement" subtitle="The employee accepted. Once the money has actually been sent, record it with its payment reference." icon="account_balance_wallet" />
        <div className="space-y-2"><Button className="w-full" icon="task_alt" onClick={() => openModal('disburse')}>Record disbursement</Button><Button variant="danger-outline" className="w-full" icon="block" onClick={cancelOffer}>Cancel offer</Button></div>
        <p className="text-xs text-grey-600 mt-3">This records a payment that already happened. It does not send money.</p></Card>);
    if (hr && s === 'disbursed' && nextPayable) return (
      <Card tone="action"><CardHeader title="Collections" subtitle={`Next installment: #${nextPayable}`} icon="payments" />
        <Button className="w-full" icon="add_card" onClick={() => openModal({ pay: nextPayable })}>Record installment #{nextPayable}</Button></Card>);
    if (editable) return (
      <Card tone="action"><CardHeader title={s === 'draft' ? 'Finish your application' : 'Information requested'} subtitle={s === 'draft' ? 'Complete every step, then submit.' : 'Update your application and resubmit it.'} icon="edit_document" />
        <div className="space-y-2">
          <Button className="w-full" icon="edit" to={`/applications/${app.id}/edit`}>{s === 'draft' ? 'Continue application' : 'Update application'}</Button>
          <Button variant="outline" className="w-full" icon="send" onClick={submitNow} loading={busy}>{s === 'draft' ? 'Submit now' : 'Resubmit'}</Button>
          {s === 'draft' && <Button variant="ghost" className="w-full text-danger-text" icon="delete" onClick={discard}>Discard draft</Button>}
        </div></Card>);
    if (employee && s === 'approved' && hasTerms) return (
      <Card tone="action"><CardHeader title="Your offer" subtitle="Review the terms, then accept or decline." icon="handshake" />
        <div className="rounded-lg bg-grey-50 ring-1 ring-grey-200 p-4 mb-4">
          <div className="text-xs text-grey-600">Monthly installment</div>
          <div className="text-2xl font-semibold tabular-nums">{inr(app.emi_amount)}</div>
          <div className="text-xs text-grey-600 mt-1">{inr(app.approved_amount)} · {Number(app.interest_rate)}% p.a. · {app.approved_tenure_months} months</div>
        </div>
        <div className="grid grid-cols-2 gap-2"><Button variant="success" icon="check" onClick={accept} loading={busy}>Accept</Button><Button variant="danger-outline" onClick={withdraw}>Decline</Button></div></Card>);
    return null;
  })();

  return (
    <Page>
      {/* Header */}
      <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
        <div className="flex items-start gap-3 min-w-0">
          <Button variant="secondary" size="sm" icon="arrow_back" className="mt-1 !px-2" aria-label="Back to applications" onClick={() => (window.history.length > 1 ? navigate(-1) : navigate('/applications'))} />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs text-grey-600"><span className="font-mono">{app.reference}</span><span>·</span><span>Created {date(app.created_at)}</span></div>
            <h1 className="text-2xl font-semibold tracking-tight text-ink-900 mt-1 break-words">{hr ? app.customer_name : app.loan_purpose || 'Untitled draft'}</h1>
            <div className="flex flex-wrap items-center gap-2 mt-2">
              <StatusBadge status={s} />
              {hr && <span className="text-sm text-grey-600">{app.loan_purpose}</span>}
            </div>
          </div>
        </div>
        <div className="flex gap-6 md:text-right shrink-0">
          <div><div className="text-xs text-grey-600">Requested</div><div className="text-xl font-semibold tabular-nums">{inr(app.loan_amount)}</div></div>
          {hasTerms && <div><div className="text-xs text-grey-600">Approved</div><div className="text-xl font-semibold tabular-nums text-success-text">{inr(app.approved_amount)}</div></div>}
        </div>
      </div>

      {s !== 'draft' && <Journey status={s} />}

      {employee && (
        <Alert tone={['rejected', 'cancelled'].includes(s) ? 'danger' : s === 'more_information_required' || s === 'approved' ? 'warning' : 'info'}>
          {STATUS_HELP[s]}
          {['approved', 'rejected', 'more_information_required', 'cancelled'].includes(s) && lastNote && (
            <div className="mt-2 rounded-md bg-white/70 ring-1 ring-black/5 px-3 py-2 text-ink-900"><b>Note from HR:</b> {lastNote.note}</div>
          )}
        </Alert>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-8 space-y-6">
          {hr && (
            <Card>
              <CardHeader title="Employee" icon="badge" action={app.employee_id && <Badge tone="neutral">ID {app.employee_id}</Badge>} />
              <div className="flex items-center gap-3 mb-4"><Avatar name={app.customer_name} size="lg" /><div className="min-w-0"><div className="font-semibold truncate">{app.customer_name}</div><div className="text-sm text-grey-600 truncate">{app.customer_email}{app.customer_phone ? ` · ${app.customer_phone}` : ''}</div></div></div>
              <Facts cols={3} items={[['Department', app.department], ['Designation', app.designation], ['Salary on record', app.monthly_salary ? `${inr(app.monthly_salary)} / month` : 'Not on record']]} />
            </Card>
          )}

          <Card>
            <CardHeader title="Requested terms" icon="request_quote" />
            <Facts cols={3} items={[
              ['Amount requested', inr(app.loan_amount)], ['Tenure', app.loan_tenure_months ? `${app.loan_tenure_months} months` : null],
              ['Submitted', app.submitted_at ? dateTime(app.submitted_at) : 'Not yet'],
              ['Monthly income (declared)', inr(app.monthly_income_declared)], ['Existing EMIs / obligations', app.existing_monthly_obligations == null ? 'None declared' : inr(app.existing_monthly_obligations)],
              ['Declaration', app.declaration_accepted_at ? `Accepted ${date(app.declaration_accepted_at)}` : 'Not accepted'],
            ]} />
            {app.loan_purpose && <div className="mt-4 pt-4 border-t border-grey-200"><div className="text-xs text-grey-600">Purpose</div><p className="text-sm text-ink-900 mt-0.5 whitespace-pre-line">{app.loan_purpose}</p></div>}
          </Card>

          {hr && pc && ['submitted', 'under_review', 'approved', 'disbursement_pending'].includes(s) && (
            <Card tone={pc.problems.length ? 'warning' : 'success'}>
              <CardHeader title="Policy check" subtitle="Against your company's loan policy" icon="rule" />
              {pc.problems.length === 0
                ? <div className="flex items-center gap-2 text-sm text-success-text font-medium"><Icon name="verified" filled className="text-[20px]" />Within your company's loan policy.</div>
                : <ul className="space-y-1.5">{pc.problems.map((p, i) => <li key={i} className="flex gap-2 text-sm text-warning-text"><Icon name="warning" className="text-[18px] mt-px" />{p.message}</li>)}</ul>}
              {pc.emi_to_income_percent !== null && pc.emi_to_income_percent !== undefined && (
                <div className="mt-4 pt-4 border-t border-grey-200">
                  <div className="flex justify-between text-sm mb-1.5"><span className="text-grey-600">Affordability: EMI + existing obligations vs. declared income</span><span className="font-semibold tabular-nums">{pc.emi_to_income_percent}%</span></div>
                  <div className="h-2 rounded-full bg-grey-100 overflow-hidden"><div className={`h-full rounded-full ${pc.max_emi_income_percent && pc.emi_to_income_percent > Number(pc.max_emi_income_percent) ? 'bg-danger-text' : 'bg-success-text'}`} style={{ width: `${Math.min(100, pc.emi_to_income_percent)}%` }} /></div>
                  {pc.max_emi_income_percent && <div className="text-xs text-grey-600 mt-1">Policy guideline: up to {Number(pc.max_emi_income_percent)}%</div>}
                </div>
              )}
            </Card>
          )}

          {['approved', 'disbursement_pending', 'disbursed', 'completed', 'cancelled'].includes(s) && hasTerms && (
            <Card tone={s === 'cancelled' ? 'danger' : 'success'}>
              <CardHeader title={s === 'approved' ? 'Offer' : 'Approved terms'} icon="handshake" action={app.offer_accepted_at && <Badge tone="success" icon="check">Accepted {date(app.offer_accepted_at)}</Badge>} />
              <Facts cols={4} items={[['Approved amount', inr(app.approved_amount)], ['Interest rate', `${Number(app.interest_rate)}% p.a.`], ['Tenure', `${app.approved_tenure_months} months`], ['Monthly EMI', inr(app.emi_amount)]]} />
              {app.disbursed_at && (
                <div className="mt-4 pt-4 border-t border-grey-200">
                  <Facts cols={4} items={[['Disbursed', inr(app.disbursed_amount)], ['On', date(app.disbursed_at)], ['Method', METHOD_LABELS[app.disbursement_method] || app.disbursement_method], ['Payment reference', <span className="font-mono text-xs">{app.disbursement_reference}</span>]]} />
                </div>
              )}
              {app.decision_note && <p className="text-sm text-ink-700 mt-4 pt-4 border-t border-grey-200"><b>HR note:</b> {app.decision_note}</p>}
            </Card>
          )}
          {s === 'approved' && !hasTerms && employee && <Alert tone="info">Your application has been approved, but HR has not recorded the final terms yet.</Alert>}
          {s === 'rejected' && <Card tone="danger"><CardHeader title="Decision" icon="cancel" /><p className="text-sm text-ink-900">{app.decision_note || 'No reason was recorded.'}</p></Card>}

          {app.repayments?.length > 0 && (
            <Card padded={false} className="overflow-hidden">
              <div className="p-5 pb-0"><CardHeader title="Repayment schedule" icon="calendar_month" /></div>
              {sum && (
                <div className="px-5 pb-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {[['Outstanding principal', inr(sum.outstanding_principal)], ['Paid so far', inr(sum.paid_total)], ['Installments left', `${sum.remaining} of ${sum.installments}`],
                    [sum.overdue ? 'Overdue' : 'Next due', sum.overdue ? `${sum.overdue} installment${sum.overdue > 1 ? 's' : ''}` : sum.remaining ? date(sum.next_due_date) : '—']].map(([k, v]) => (
                    <div key={k} className={`rounded-lg px-3 py-2.5 ${k === 'Overdue' ? 'bg-danger-fill' : 'bg-grey-50 ring-1 ring-grey-200'}`}><div className="text-xs text-grey-600">{k}</div><div className={`text-sm font-semibold tabular-nums mt-0.5 ${k === 'Overdue' ? 'text-danger-text' : ''}`}>{v}</div></div>
                  ))}
                </div>
              )}
              <div className={table.wrap}>
                <table className={table.base}>
                  <thead className={table.thead}><tr><th className={table.th}>#</th><th className={table.th}>Due</th><th className={`${table.th} text-right`}>Principal</th><th className={`${table.th} text-right`}>Interest</th><th className={`${table.th} text-right`}>Installment</th><th className={table.th}>Status</th>{hr && s === 'disbursed' && <th className={table.th}><span className="sr-only">Actions</span></th>}</tr></thead>
                  <tbody>
                    {app.repayments.map((r) => (
                      <tr key={r.installment_number} className={`${table.tr} ${r.overdue && r.status !== 'paid' ? 'bg-danger-fill/40' : ''}`}>
                        <td className={`${table.td} tabular-nums text-grey-600`}>{r.installment_number}</td>
                        <td className={`${table.td} whitespace-nowrap`}>{date(r.due_date)}</td>
                        <td className={`${table.td} text-right tabular-nums`}>{inr(r.principal_amount)}</td>
                        <td className={`${table.td} text-right tabular-nums text-grey-600`}>{inr(r.interest_amount)}</td>
                        <td className={`${table.td} text-right tabular-nums font-semibold`}>{inr(r.total_amount)}</td>
                        <td className={table.td}>
                          <StatusBadge status={r.overdue && r.status === 'scheduled' ? 'overdue' : r.status} />
                          {r.status === 'paid' && <div className="text-[11px] text-grey-600 mt-0.5">{date(r.paid_at)}{r.payment_reference ? ` · ${r.payment_reference}` : ''}</div>}
                        </td>
                        {hr && s === 'disbursed' && (
                          <td className={`${table.td} text-right whitespace-nowrap`}>
                            {r.installment_number === nextPayable && <Button size="sm" variant="outline" onClick={() => openModal({ pay: r.installment_number })}>Record payment</Button>}
                            {r.status === 'scheduled' && r.overdue && <Button size="sm" variant="ghost" className="text-danger-text ml-1" onClick={() => markMissed(r.installment_number)}>Mark missed</Button>}
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          )}

          <Card>
            <CardHeader title="Documents" icon="folder" subtitle={app.documents?.length ? `${app.documents.length} file${app.documents.length === 1 ? '' : 's'}` : undefined} />
            {!app.documents?.length ? <EmptyState compact icon="folder_off" title="No documents uploaded" /> : (
              <ul className="divide-y divide-grey-200 -my-2">
                {app.documents.map((d) => (
                  <li key={d.id} className="flex items-center gap-3 py-3">
                    <span className="w-9 h-9 rounded-lg bg-grey-100 text-grey-600 flex items-center justify-center shrink-0"><Icon name={/pdf/i.test(d.mime_type || d.original_name) ? 'picture_as_pdf' : 'image'} className="text-[20px]" /></span>
                    <div className="min-w-0 flex-1"><div className="text-sm font-medium truncate">{d.original_name}</div><div className="text-xs text-grey-600">{DOC_LABELS[d.document_type] || d.document_type}{d.size_bytes ? ` · ${Math.round(d.size_bytes / 1024)} KB` : ''}{d.uploaded_at ? ` · ${date(d.uploaded_at)}` : ''}</div></div>
                    <Button variant="secondary" size="sm" icon="download" onClick={() => downloadDoc(d.id, d.original_name)}>Download</Button>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>

        <div className="lg:col-span-4 space-y-6 lg:sticky lg:top-20">
          {actionPanel}
          {employee && WITHDRAWABLE.includes(s) && s !== 'approved' && (
            <Button variant="ghost" className="w-full text-grey-600" icon="undo" onClick={withdraw}>Withdraw application</Button>
          )}

          <Card>
            <CardHeader title={employee ? 'Timeline' : 'History'} icon="history" />
            {!app.history?.length ? <p className="text-sm text-grey-600">No activity yet.</p> : (
              <ol className="relative space-y-5 before:absolute before:left-[7px] before:top-2 before:bottom-2 before:w-px before:bg-grey-300">
                {[...app.history].reverse().map((h, i) => (
                  <li key={i} className="relative pl-7">
                    <span className={`absolute left-0 top-1 w-[15px] h-[15px] rounded-full ring-4 ring-white ${i === 0 ? 'bg-blue-700' : 'bg-grey-400'}`} />
                    <StatusBadge status={h.to_status} />
                    {h.note && <p className="text-sm text-ink-900 bg-grey-50 ring-1 ring-grey-200 rounded-md px-3 py-2 mt-2 whitespace-pre-line">{h.note}</p>}
                    <div className="text-xs text-grey-600 mt-1.5">{h.changed_by_name || 'System'} · {dateTime(h.created_at)}</div>
                  </li>
                ))}
              </ol>
            )}
          </Card>
        </div>
      </div>

      {/* ---------------------------------------------------------------- modals */}
      {(modal === 'approve' || modal === 'revise') && (
        <Modal title={modal === 'approve' ? 'Approve and make an offer' : 'Revise offer terms'} subtitle={`${app.customer_name} · requested ${inr(app.loan_amount)}${app.loan_tenure_months ? ` over ${app.loan_tenure_months} months` : ''}`} onClose={() => setModal(null)} size="lg"
          footer={<><Button variant="secondary" onClick={() => setModal(null)}>Cancel</Button><Button variant={modal === 'approve' ? 'success' : 'primary'} type="submit" form="terms-form" loading={busy}>{modal === 'approve' ? 'Approve and send offer' : 'Update offer'}</Button></>}>
          <form id="terms-form" className="space-y-4" onSubmit={(e) => { e.preventDefault(); run(() => api.post(`/api/applications/${id}/decision`, { action: modal === 'approve' ? 'approve' : 'revise_terms', note, ...termsBody() }), modal === 'approve' ? 'Approved. The employee has been sent the offer.' : 'Offer updated. The employee has been notified.'); }}>
            {formError && <Alert tone="danger">{formError}</Alert>}
            <TermsFields terms={terms} setTerms={setTerms} maxAmount={app.loan_amount} />
            <TextArea label={modal === 'approve' ? 'Note to the employee (optional)' : 'Why are the terms changing?'} rows={2} maxLength={2000} value={note} onChange={(e) => setNote(e.target.value)} hint="Shown to the employee." />
          </form>
        </Modal>
      )}

      {modal === 'disburse' && (
        <Modal title="Record disbursement" subtitle={`Approved ${inr(app.approved_amount)} for ${app.customer_name}`} onClose={() => setModal(null)} size="lg"
          footer={<><Button variant="secondary" onClick={() => setModal(null)}>Cancel</Button><Button type="submit" form="disb-form" loading={busy} icon="task_alt">Confirm funds were sent</Button></>}>
          <form id="disb-form" className="space-y-4" onSubmit={async (e) => {
            e.preventDefault();
            const body = { method: disb.method, reference: disb.reference.trim(), ...(disb.amount !== '' ? { amount: Number(disb.amount) } : {}), ...(disb.disbursed_on ? { disbursed_on: disb.disbursed_on } : {}), ...(disb.first_due_date ? { first_due_date: disb.first_due_date } : {}) };
            run(() => api.post(`/api/applications/${id}/disburse`, body), (d) => `Disbursement recorded. ${d.installments} installments scheduled, first due ${date(d.first_due_date)}.`);
          }}>
            {formError && <Alert tone="danger">{formError}</Alert>}
            <Alert tone="warning">Only record this after the money has actually left your account. Recording it creates the employee's repayment schedule and cannot be undone.</Alert>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <SelectField label="Payment method" required value={disb.method} onChange={(e) => setDisb((d) => ({ ...d, method: e.target.value }))} options={Object.entries(METHOD_LABELS)} />
              <TextField label="Payment reference" required minLength={3} maxLength={100} value={disb.reference} onChange={(e) => setDisb((d) => ({ ...d, reference: e.target.value }))} placeholder="UTR / transaction ID" hint="Must be unique" />
              <TextField label="Amount sent" prefix="₹" type="number" min="1" max={app.approved_amount} value={disb.amount} onChange={(e) => setDisb((d) => ({ ...d, amount: e.target.value }))} placeholder={String(Number(app.approved_amount))} hint="Leave blank for the full approved amount" />
              <TextField label="Date sent" type="date" max={isoDay(new Date().toISOString())} value={disb.disbursed_on} onChange={(e) => setDisb((d) => ({ ...d, disbursed_on: e.target.value }))} />
              <TextField className="sm:col-span-2" label="First installment due" type="date" value={disb.first_due_date} onChange={(e) => setDisb((d) => ({ ...d, first_due_date: e.target.value }))} hint="Leave blank for one month after the date sent" />
            </div>
          </form>
        </Modal>
      )}

      {payRow && (
        <Modal title={`Record installment #${payRow.installment_number}`} subtitle={`${inr(payRow.total_amount)} due ${date(payRow.due_date)}`} onClose={() => setModal(null)} size="sm"
          footer={<><Button variant="secondary" onClick={() => setModal(null)}>Cancel</Button><Button type="submit" form="pay-form" loading={busy} icon="check">Confirm payment received</Button></>}>
          <form id="pay-form" className="space-y-4" onSubmit={(e) => {
            e.preventDefault();
            const n = payRow.installment_number;
            run(() => api.post(`/api/applications/${id}/installments/${n}/pay`, { ...(pay.reference.trim() ? { reference: pay.reference.trim() } : {}), ...(pay.paid_on ? { paid_on: pay.paid_on } : {}) }),
              (d) => (d.loan_status === 'completed' ? 'Final installment recorded — the loan is fully repaid.' : `Installment ${n} recorded. ${d.remaining} remaining.`));
          }}>
            {formError && <Alert tone="danger">{formError}</Alert>}
            <p className="text-sm text-ink-700">Record the full installment of <b>{inr(payRow.total_amount)}</b> as received.</p>
            <TextField label="Date received" type="date" max={isoDay(new Date().toISOString())} value={pay.paid_on} onChange={(e) => setPay((p) => ({ ...p, paid_on: e.target.value }))} />
            <TextField label="Reference" maxLength={100} value={pay.reference} onChange={(e) => setPay((p) => ({ ...p, reference: e.target.value }))} hint="Optional — payroll run, UTR or receipt number" />
          </form>
        </Modal>
      )}
    </Page>
  );
}
