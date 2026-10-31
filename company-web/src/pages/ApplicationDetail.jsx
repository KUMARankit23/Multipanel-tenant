import { useState, useEffect } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import api from "../api";
import StatusBadge from "../components/ui/StatusBadge";

const inr = (n) => (n === null || n === undefined ? "Not specified" : `₹${Number(n).toLocaleString("en-IN", { minimumFractionDigits: Number(n) % 1 ? 2 : 0 })}`);
const dt = (d) => (d ? new Date(d).toLocaleDateString("en-IN") : "—");
const DOC_LABELS = { salary_slip: "Salary slip", identity_proof: "Identity proof", bank_statement: "Bank statement", employment_letter: "Employment letter", other: "Other" };
const EMPLOYEE_EDITABLE = ["draft", "more_information_required"];
const WITHDRAWABLE = ["submitted", "under_review", "more_information_required", "approved", "disbursement_pending"];

// Where the loan is in its journey. Terminal states that never reach the end are shown as a banner instead.
const STAGES = [["draft", "Draft"], ["submitted", "Submitted"], ["under_review", "In review"], ["approved", "Approved"], ["disbursement_pending", "Offer accepted"], ["disbursed", "Disbursed"], ["completed", "Repaid"]];
const STAGE_OF = { draft: 0, submitted: 1, more_information_required: 1, under_review: 2, approved: 3, disbursement_pending: 4, disbursed: 5, completed: 6 };
const ENDED = {
  rejected: ["Not approved", "danger"], withdrawn: ["Withdrawn", "grey"], cancelled: ["Offer cancelled by your employer", "danger"],
};

// Plain-language explanation for the employee at each status. These describe the process only; nothing here
// claims a disbursement or repayment the backend has not recorded.
const STATUS_HELP = {
  draft: "This is a draft. Finish it and submit when you are ready.",
  submitted: "Submitted. Your employer will review it.",
  under_review: "Your employer is reviewing your application.",
  more_information_required: "Your employer needs more information. Read the note below, update your application and resubmit.",
  approved: "Your employer approved your application and made you an offer. Review the terms below and accept or decline.",
  disbursement_pending: "You accepted the offer. Your employer will confirm once the money has been sent.",
  disbursed: "Your loan has been disbursed. Your repayment schedule is below.",
  completed: "This loan is fully repaid. No further payments are due.",
  rejected: "Not approved. See the reason below.",
  withdrawn: "You withdrew this application.",
  cancelled: "Your employer cancelled this offer. See the reason below.",
};

const HR_ACTIONS_BY_STATUS = {
  submitted: [["review", "Start review"], ["more_info", "Request more information"]],
  under_review: [["approve", "Approve and make an offer"], ["reject", "Reject"], ["more_info", "Request more information"]],
};
const REASON_REQUIRED = ["reject", "more_info", "cancel"];
const METHODS = [["bank_transfer", "Bank transfer"], ["payroll", "Payroll"], ["cheque", "Cheque"], ["other", "Other"]];

const field = "mt-1 w-full px-3 py-2 border border-grey-300 rounded-lg text-xs font-normal";
function Card({ title, children, tone }) {
  const border = tone === "success" ? "border-success-text/30" : tone === "danger" ? "border-danger-text/30" : tone === "action" ? "border-blue-600/30" : "border-grey-300/80";
  return (
    <div className={`bg-surface-white rounded-xl border ${border} p-6 shadow-sm`}>
      {title && <h3 className="font-label-meta text-grey-600 uppercase text-[11px] mb-4">{title}</h3>}
      {children}
    </div>
  );
}
const Facts = ({ rows, cols = 2 }) => (
  <dl className={`grid grid-cols-${cols} gap-3 text-xs`}>
    {rows.map(([k, v]) => (<div key={k} className="bg-grey-100 p-3 rounded"><dt className="font-label-meta text-[10px]">{k}</dt><dd className="font-bold mt-1 break-words">{v}</dd></div>))}
  </dl>
);

function Journey({ status }) {
  if (ENDED[status]) {
    const [label, tone] = ENDED[status];
    return <div className={`rounded-xl px-4 py-3 text-xs font-semibold ${tone === "danger" ? "bg-danger-fill text-danger-text" : "bg-grey-100 text-grey-600"}`}>{label}</div>;
  }
  const at = STAGE_OF[status] ?? 0;
  return (
    <ol className="flex items-center gap-1 overflow-x-auto pb-1" aria-label="Loan progress">
      {STAGES.map(([key, label], i) => (
        <li key={key} className="flex items-center gap-1 shrink-0" aria-current={i === at ? "step" : undefined}>
          <span className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold ${i < at || status === "completed" ? "bg-success-fill text-success-text" : i === at ? "bg-blue-700 text-surface-white" : "bg-grey-100 text-grey-600"}`}>
            {i < at || status === "completed" ? "✓ " : ""}{label}
          </span>
          {i < STAGES.length - 1 && <span className="text-grey-300">›</span>}
        </li>
      ))}
    </ol>
  );
}

export default function ApplicationDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [app, setApp] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [action, setAction] = useState("");
  const [note, setNote] = useState("");
  const [terms, setTerms] = useState({ approved_amount: "", interest_rate: "", approved_tenure_months: "" });
  const [revising, setRevising] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [withdrawing, setWithdrawing] = useState(false);
  const [reason, setReason] = useState("");
  const [disb, setDisb] = useState({ method: "bank_transfer", reference: "", amount: "", disbursed_on: "", first_due_date: "" });
  const [payFor, setPayFor] = useState(null);
  const [pay, setPay] = useState({ reference: "", paid_on: "" });

  const user = JSON.parse(localStorage.getItem("user") || "{}");
  const isStaff = user.role === "corporate_hr";
  const isEmployee = user.role === "employee";

  async function load() {
    try { setApp((await api.get(`/api/applications/${id}`)).data); }
    catch { navigate("/applications"); }
    finally { setLoading(false); }
  }
  useEffect(() => { load(); }, [id]);

  // Runs one backend action; shows the backend's real answer and reloads. Nothing is shown as done before it is.
  async function run(request, okMessage) {
    setBusy(true); setError(""); setSuccess("");
    try {
      const { data } = await request();
      setSuccess(typeof okMessage === "function" ? okMessage(data) : okMessage);
      await load();
      return true;
    } catch (err) {
      const d = err.response?.data;
      setError(d?.code === "INCOMPLETE" ? `Some details are missing: ${d.problems.map((p) => p.message).join("; ")}. Use "Update application" to fix them.` : d?.error || "The request failed");
      return false;
    } finally { setBusy(false); }
  }

  const termsFor = (a) => ({ approved_amount: a.approved_amount ?? a.loan_amount ?? "", interest_rate: a.interest_rate ?? "", approved_tenure_months: a.approved_tenure_months ?? a.loan_tenure_months ?? "" });
  const termsBody = () => ({ approved_amount: Number(terms.approved_amount), interest_rate: terms.interest_rate === "" ? undefined : Number(terms.interest_rate), ...(terms.approved_tenure_months !== "" ? { approved_tenure_months: Number(terms.approved_tenure_months) } : {}) });

  async function decide(e) {
    e.preventDefault();
    if (!action) return;
    if (REASON_REQUIRED.includes(action) && note.trim().length < 5) { setError("Please enter a reason of at least 5 characters."); return; }
    if (["approve", "reject"].includes(action) && !window.confirm(`Are you sure you want to ${action} this application?${action === "approve" ? " The employee will be sent an offer with these terms." : " This cannot be undone."}`)) return;
    const body = { action, note, ...(action === "approve" ? termsBody() : {}) };
    if (await run(() => api.post(`/api/applications/${id}/decision`, body), (d) => d.message || "Decision recorded.")) { setAction(""); setNote(""); }
  }

  async function reviseTerms(e) {
    e.preventDefault();
    if (await run(() => api.post(`/api/applications/${id}/decision`, { action: "revise_terms", note, ...termsBody() }), "Offer terms updated. The employee has been notified.")) { setRevising(false); setNote(""); }
  }

  async function cancelOffer(e) {
    e.preventDefault();
    if (reason.trim().length < 5) { setError("Please enter a reason of at least 5 characters."); return; }
    if (!window.confirm("Cancel this offer? The employee will be told and the loan will be closed.")) return;
    if (await run(() => api.post(`/api/applications/${id}/decision`, { action: "cancel", note: reason }), "Offer cancelled.")) { setCancelling(false); setReason(""); }
  }

  async function recordDisbursement(e) {
    e.preventDefault();
    if (!window.confirm(`Confirm that ${inr(disb.amount || app.approved_amount)} has really been sent to the employee (reference ${disb.reference})? This records that it happened; it does not send any money.`)) return;
    const body = { method: disb.method, reference: disb.reference, ...(disb.amount !== "" ? { amount: Number(disb.amount) } : {}), ...(disb.disbursed_on ? { disbursed_on: disb.disbursed_on } : {}), ...(disb.first_due_date ? { first_due_date: disb.first_due_date } : {}) };
    await run(() => api.post(`/api/applications/${id}/disburse`, body), (d) => `Disbursement recorded. ${d.installments} installments generated, first due ${dt(d.first_due_date)}.`);
  }

  async function recordPayment(e) {
    e.preventDefault();
    const n = payFor;
    if (!window.confirm(`Confirm that installment ${n} was received?`)) return;
    const body = { ...(pay.reference ? { reference: pay.reference } : {}), ...(pay.paid_on ? { paid_on: pay.paid_on } : {}) };
    if (await run(() => api.post(`/api/applications/${id}/installments/${n}/pay`, body), (d) => d.loan_status === "completed" ? "Final installment recorded. The loan is fully repaid." : `Installment ${n} recorded. ${d.remaining} remaining.`)) { setPayFor(null); setPay({ reference: "", paid_on: "" }); }
  }

  const markMissed = (n) => window.confirm(`Mark installment ${n} as missed? The employee will be notified.`) && run(() => api.post(`/api/applications/${id}/installments/${n}/miss`), `Installment ${n} marked as missed.`);
  const accept = () => window.confirm("Accept this offer on these terms?") && run(() => api.post(`/api/applications/${id}/accept-offer`), "Offer accepted. Your employer will confirm the disbursement.");
  const submitNow = () => window.confirm("Submit this application for review?") && run(() => api.post(`/api/applications/${id}/submit`), "Application submitted.");
  async function withdraw(e) {
    e.preventDefault();
    if (!window.confirm(app.status === "approved" ? "Decline this offer and close the application?" : "Withdraw this application? This closes it.")) return;
    if (await run(() => api.post(`/api/applications/${id}/withdraw`, { reason }), "Application withdrawn.")) { setWithdrawing(false); setReason(""); }
  }
  const discard = () => window.confirm("Discard this draft and its uploaded documents?") && api.delete(`/api/applications/${id}`).then(() => navigate("/applications")).catch((err) => setError(err.response?.data?.error || "Could not discard the draft"));

  async function downloadDoc(docId, name) {
    try {
      const r = await api.get(`/api/documents/${id}/${docId}`, { responseType: "blob" });
      const url = URL.createObjectURL(r.data);
      const a = document.createElement("a");
      a.href = url; a.download = name; a.click();
      URL.revokeObjectURL(url);
    } catch { setError("Download failed"); }
  }

  if (loading) return <div className="flex items-center justify-center min-h-screen"><div className="w-8 h-8 border-3 border-blue-700 border-t-transparent rounded-full animate-spin" /></div>;
  if (!app) return null;

  const s = app.status;
  const editable = isEmployee && EMPLOYEE_EDITABLE.includes(s);
  const lastNote = [...(app.history || [])].reverse().find((h) => h.note && h.changed_by_role === "corporate_hr");
  const hasTerms = app.approved_amount != null && app.interest_rate != null && app.approved_tenure_months;
  const sum = app.loan_summary;
  const nextPayable = app.repayments?.find((r) => r.status !== "paid")?.installment_number;
  const pc = app.policy_check;

  return (
    <div className="flex flex-col w-full">
      <div className="bg-surface-white border-b border-grey-300 px-6 lg:px-8 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 sticky top-16 z-30 shadow-xs">
        <div className="flex items-center gap-4">
          <button onClick={() => navigate("/applications")} aria-label="Back to applications" className="w-9 h-9 rounded-lg border border-grey-300 flex items-center justify-center hover:bg-grey-100">
            <span className="material-symbols-outlined">arrow_back</span>
          </button>
          <div>
            <div className="text-[11px] font-mono text-grey-600">{app.reference}</div>
            <h1 className="font-headline-md">{isStaff ? `${app.customer_name} · ` : ""}{app.loan_purpose}</h1>
            <StatusBadge status={s} />
          </div>
        </div>
        <div className="text-right">
          <div className="text-[10px] uppercase text-grey-600">Requested</div>
          <span className="font-display-kpi text-xl font-bold">{inr(app.loan_amount)}</span>
        </div>
      </div>

      <div className="px-6 lg:px-8 py-6 space-y-4">
        {error && <div role="alert" className="bg-danger-fill text-danger-text text-xs p-3 rounded-lg flex items-center gap-2"><span className="material-symbols-outlined">error</span><span>{error}</span></div>}
        {success && <div role="status" className="bg-success-fill text-success-text text-xs p-3 rounded-lg flex items-center gap-2"><span className="material-symbols-outlined">check_circle</span><span>{success}</span></div>}

        <Journey status={s} />

        {isEmployee && (
          <div className="bg-blue-50 border border-blue-200 rounded-xl p-4 text-xs text-ink-900">
            {STATUS_HELP[s]}
            {["approved", "rejected", "more_information_required", "cancelled"].includes(s) && lastNote && (
              <div className="mt-2 bg-white border border-blue-200 rounded p-2"><span className="font-semibold">Note from your employer: </span>{lastNote.note}</div>
            )}
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 space-y-6">
            <Card title="Requested terms">
              <Facts rows={[["Amount requested", inr(app.loan_amount)], ["Tenure", app.loan_tenure_months ? `${app.loan_tenure_months} months` : "Not specified"],
                ["Applied", dt(app.submitted_at || app.created_at)], ["Monthly income declared", inr(app.monthly_income_declared)],
                ["Existing obligations", inr(app.existing_monthly_obligations)], ["Declaration", app.declaration_accepted_at ? `Accepted ${dt(app.declaration_accepted_at)}` : "Not accepted"]]} />
              {isStaff && (
                <div className="mt-3"><Facts rows={[["Employee", app.customer_name], ["Email", app.customer_email], ["Employee ID", app.employee_id || "—"], ["Department", app.department || "—"],
                  ["Designation", app.designation || "—"], ["Monthly salary on record", app.monthly_salary ? inr(app.monthly_salary) : "Not on record"]]} /></div>
              )}
            </Card>

            {isStaff && pc && ["submitted", "under_review", "approved", "disbursement_pending"].includes(s) && (
              <Card title="Policy check">
                {pc.problems.length === 0 ? <p className="text-xs text-success-text font-semibold">Within your company's loan policy.</p> : (
                  <ul className="list-disc ml-4 text-xs text-danger-text space-y-1">{pc.problems.map((p, i) => <li key={i}>{p.message}</li>)}</ul>
                )}
                {pc.emi_to_income_percent !== null && (
                  <p className={`text-xs mt-3 ${pc.max_emi_income_percent && pc.emi_to_income_percent > Number(pc.max_emi_income_percent) ? "text-danger-text font-semibold" : "text-ink-900"}`}>
                    Affordability: EMI plus existing obligations are {pc.emi_to_income_percent}% of declared income{pc.max_emi_income_percent ? ` (policy limit ${pc.max_emi_income_percent}%)` : ""}.
                  </p>
                )}
              </Card>
            )}

            {["approved", "disbursement_pending", "disbursed", "completed", "cancelled"].includes(s) && hasTerms && (
              <Card title={s === "approved" ? "Offer" : "Approved terms"} tone={s === "cancelled" ? "danger" : "success"}>
                <Facts rows={[["Approved amount", inr(app.approved_amount)], ["Interest rate", `${Number(app.interest_rate)}% per year`], ["Tenure", `${app.approved_tenure_months} months`], ["Monthly installment (EMI)", inr(app.emi_amount)],
                  ["Decided on", dt(app.decided_at)], ["Offer accepted", app.offer_accepted_at ? dt(app.offer_accepted_at) : "Not yet"]]} />
                {app.disbursed_at && (
                  <div className="mt-3"><Facts rows={[["Disbursed", `${inr(app.disbursed_amount)} on ${dt(app.disbursed_at)}`], ["Method", (app.disbursement_method || "").replace("_", " ")],
                    ["Payment reference", app.disbursement_reference || "—"], ["First installment due", dt(app.first_due_date)]]} /></div>
                )}
                {app.decision_note && <p className="text-xs text-ink-900 mt-3"><span className="font-semibold">Note: </span>{app.decision_note}</p>}
              </Card>
            )}
            {s === "approved" && !hasTerms && isEmployee && <Card><p className="text-xs text-grey-600">Your employer has approved this application but has not recorded the final terms yet.</p></Card>}
            {s === "rejected" && <Card title="Decision" tone="danger"><p className="text-xs text-ink-900">{app.decision_note || "No reason was recorded."}</p></Card>}

            {app.repayments?.length > 0 && (
              <Card title="Repayment schedule">
                {sum && (
                  <div className="mb-4"><Facts cols={4} rows={[["Outstanding principal", inr(sum.outstanding_principal)], ["Paid so far", inr(sum.paid_total)], ["Installments left", `${sum.remaining} of ${sum.installments}`],
                    [sum.overdue ? "Overdue" : "Next due", sum.overdue ? `${sum.overdue} installment${sum.overdue > 1 ? "s" : ""}` : (sum.remaining ? dt(sum.next_due_date) : "—")]]} /></div>
                )}
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead><tr className="text-left text-grey-600 uppercase text-[10px]"><th className="pb-2">#</th><th className="pb-2">Due</th><th className="pb-2 text-right">Principal</th><th className="pb-2 text-right">Interest</th><th className="pb-2 text-right">Total</th><th className="pb-2 pl-3">Status</th>{isStaff && s === "disbursed" && <th className="pb-2" />}</tr></thead>
                    <tbody className="divide-y divide-grey-300/60">
                      {app.repayments.map((r) => (
                        <tr key={r.installment_number} className={r.overdue ? "bg-danger-fill/40" : ""}>
                          <td className="py-1.5">{r.installment_number}</td><td>{dt(r.due_date)}</td>
                          <td className="text-right">{inr(r.principal_amount)}</td><td className="text-right">{inr(r.interest_amount)}</td><td className="text-right font-semibold">{inr(r.total_amount)}</td>
                          <td className="pl-3"><StatusBadge status={r.overdue && r.status !== "missed" ? "overdue" : r.status} />{r.status === "paid" && <div className="text-[10px] text-grey-600 mt-0.5">{dt(r.paid_at)}{r.payment_reference ? ` · ${r.payment_reference}` : ""}</div>}</td>
                          {isStaff && s === "disbursed" && (
                            <td className="text-right whitespace-nowrap">
                              {r.installment_number === nextPayable && <button disabled={busy} onClick={() => { setPayFor(r.installment_number); setPay({ reference: "", paid_on: "" }); }} className="text-blue-700 hover:underline mr-2">Record payment</button>}
                              {r.status === "scheduled" && r.overdue && <button disabled={busy} onClick={() => markMissed(r.installment_number)} className="text-danger-text hover:underline">Mark missed</button>}
                            </td>
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {isStaff && payFor && (
                  <form onSubmit={recordPayment} className="mt-4 border border-blue-600/30 rounded-lg p-4 space-y-3 bg-blue-50/50">
                    <div className="text-xs font-semibold">Record payment for installment {payFor}: {inr(app.repayments.find((x) => x.installment_number === payFor)?.total_amount)}</div>
                    <div className="grid grid-cols-2 gap-3">
                      <label className="text-xs font-semibold">Date received<input type="date" value={pay.paid_on} onChange={(e) => setPay((p) => ({ ...p, paid_on: e.target.value }))} className={field} /><span className="text-[10px] font-normal text-grey-600">Blank = today</span></label>
                      <label className="text-xs font-semibold">Reference (optional)<input value={pay.reference} maxLength={100} onChange={(e) => setPay((p) => ({ ...p, reference: e.target.value }))} className={field} /></label>
                    </div>
                    <div className="flex gap-2"><button disabled={busy} className="px-4 py-2 bg-blue-700 text-white rounded-lg text-xs font-semibold disabled:opacity-50">Confirm payment received</button><button type="button" onClick={() => setPayFor(null)} className="px-4 py-2 border border-grey-300 rounded-lg text-xs">Cancel</button></div>
                  </form>
                )}
              </Card>
            )}
            {s === "disbursement_pending" && isEmployee && null}

            <Card title="Documents">
              <div className="space-y-2">
                {app.documents?.map((d) => (
                  <div key={d.id} className="flex items-center justify-between p-3 bg-grey-100 rounded-lg text-xs">
                    <span className="flex items-center gap-2 flex-1 min-w-0"><span className="material-symbols-outlined">description</span>
                      <span className="truncate">{d.original_name}</span><span className="text-[10px] uppercase text-grey-600 whitespace-nowrap">{DOC_LABELS[d.document_type] || d.document_type}</span></span>
                    <button onClick={() => downloadDoc(d.id, d.original_name)} className="px-2 py-1 bg-white border border-grey-300 rounded text-blue-700 hover:bg-blue-100 text-[10px] font-semibold ml-3">Download</button>
                  </div>
                ))}
                {(!app.documents || app.documents.length === 0) && <p className="text-grey-600 text-xs italic">No documents</p>}
              </div>
            </Card>
          </div>

          <div className="lg:col-span-5 space-y-6">
            {/* ---------------------------------------------------------------- employee actions */}
            {editable && (
              <Card title={s === "draft" ? "Finish your application" : "Information requested"} tone="action">
                <div className="space-y-3">
                  <Link to={`/applications/${app.id}/edit`} className="block text-center w-full bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold py-2.5 rounded-lg">{s === "draft" ? "Continue application" : "Update application"}</Link>
                  <button onClick={submitNow} disabled={busy} className="w-full border border-blue-700 text-blue-700 hover:bg-blue-100 text-xs font-semibold py-2.5 rounded-lg disabled:opacity-50">{busy ? "Working..." : s === "draft" ? "Submit now" : "Resubmit"}</button>
                  {s === "draft" && <button onClick={discard} className="w-full text-xs text-danger-text hover:underline">Discard this draft</button>}
                </div>
              </Card>
            )}

            {isEmployee && s === "approved" && hasTerms && (
              <Card title="Your decision" tone="action">
                <p className="text-xs text-ink-900 mb-3">By accepting you agree to borrow <strong>{inr(app.approved_amount)}</strong> at <strong>{Number(app.interest_rate)}%</strong> per year over <strong>{app.approved_tenure_months} months</strong> (EMI <strong>{inr(app.emi_amount)}</strong>).</p>
                <div className="flex gap-2">
                  <button onClick={accept} disabled={busy} className="flex-1 bg-success-text text-surface-white text-xs font-semibold py-2.5 rounded-lg disabled:opacity-50">Accept offer</button>
                  <button onClick={() => { setWithdrawing(true); setReason(""); }} disabled={busy} className="flex-1 border border-danger-text text-danger-text text-xs font-semibold py-2.5 rounded-lg disabled:opacity-50">Decline</button>
                </div>
              </Card>
            )}

            {isEmployee && WITHDRAWABLE.includes(s) && s !== "approved" && !withdrawing && (
              <button onClick={() => { setWithdrawing(true); setReason(""); }} className="w-full border border-grey-300 text-grey-600 hover:bg-grey-100 text-xs font-semibold py-2.5 rounded-lg">Withdraw application</button>
            )}
            {isEmployee && withdrawing && (
              <Card title={s === "approved" ? "Decline offer" : "Withdraw application"} tone="danger">
                <form onSubmit={withdraw} className="space-y-3">
                  <label className="block text-xs font-semibold">Reason (optional)<textarea rows={2} maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} className={field} /></label>
                  <div className="flex gap-2"><button disabled={busy} className="flex-1 bg-danger-text text-white text-xs font-semibold py-2 rounded-lg disabled:opacity-50">Confirm</button><button type="button" onClick={() => setWithdrawing(false)} className="flex-1 border border-grey-300 text-xs py-2 rounded-lg">Keep application</button></div>
                </form>
              </Card>
            )}

            {/* ---------------------------------------------------------------- HR actions */}
            {isStaff && HR_ACTIONS_BY_STATUS[s] && (
              <Card title="Decision" tone="action">
                <form onSubmit={decide} className="space-y-3">
                  <label className="block text-xs font-semibold">Action
                    <select value={action} onChange={(e) => { setAction(e.target.value); if (e.target.value === "approve") setTerms(termsFor(app)); }} required className={field}>
                      <option value="">Select...</option>
                      {HR_ACTIONS_BY_STATUS[s].map(([value, text]) => <option key={value} value={value}>{text}</option>)}
                    </select>
                  </label>
                  {action === "approve" && (
                    <div className="grid grid-cols-3 gap-3">
                      <label className="block text-xs font-semibold">Amount (₹)<input type="number" min="1" max={app.loan_amount} required value={terms.approved_amount} onChange={(e) => setTerms((t) => ({ ...t, approved_amount: e.target.value }))} className={field} /></label>
                      <label className="block text-xs font-semibold">Rate (% p.a.)<input type="number" min="0" max="100" step="0.01" required value={terms.interest_rate} onChange={(e) => setTerms((t) => ({ ...t, interest_rate: e.target.value }))} className={field} /></label>
                      <label className="block text-xs font-semibold">Tenure (months)<input type="number" min="1" max="600" value={terms.approved_tenure_months} onChange={(e) => setTerms((t) => ({ ...t, approved_tenure_months: e.target.value }))} className={field} /></label>
                      <p className="col-span-3 text-[10px] text-grey-600">These become the employee's offer. The monthly installment is calculated from them on a reducing balance. Amount cannot exceed {inr(app.loan_amount)}.</p>
                    </div>
                  )}
                  <label className="block text-xs font-semibold">{REASON_REQUIRED.includes(action) ? "Reason (required)" : "Notes"}
                    <textarea rows={3} value={note} maxLength={2000} required={REASON_REQUIRED.includes(action)} onChange={(e) => setNote(e.target.value)} placeholder="Add notes..." className={field} /></label>
                  <button type="submit" disabled={busy || !action} className="w-full bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold py-2.5 rounded-lg disabled:opacity-50">{busy ? "Submitting..." : "Submit decision"}</button>
                </form>
              </Card>
            )}

            {isStaff && s === "approved" && (
              <Card title="Waiting for the employee" tone="action">
                <p className="text-xs text-ink-900">The offer has been sent. Disbursement can be recorded after the employee accepts it.</p>
                {!revising ? <button onClick={() => { setRevising(true); setTerms(termsFor(app)); setNote(""); }} className="mt-3 w-full border border-blue-700 text-blue-700 text-xs font-semibold py-2 rounded-lg">Revise offer terms</button> : (
                  <form onSubmit={reviseTerms} className="mt-3 space-y-3">
                    <div className="grid grid-cols-3 gap-3">
                      <label className="block text-xs font-semibold">Amount (₹)<input type="number" min="1" max={app.loan_amount} required value={terms.approved_amount} onChange={(e) => setTerms((t) => ({ ...t, approved_amount: e.target.value }))} className={field} /></label>
                      <label className="block text-xs font-semibold">Rate (% p.a.)<input type="number" min="0" max="100" step="0.01" required value={terms.interest_rate} onChange={(e) => setTerms((t) => ({ ...t, interest_rate: e.target.value }))} className={field} /></label>
                      <label className="block text-xs font-semibold">Tenure (months)<input type="number" min="1" max="600" value={terms.approved_tenure_months} onChange={(e) => setTerms((t) => ({ ...t, approved_tenure_months: e.target.value }))} className={field} /></label>
                    </div>
                    <textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Why are the terms changing? (shown to the employee)" className={field} />
                    <div className="flex gap-2"><button disabled={busy} className="flex-1 bg-blue-700 text-white text-xs font-semibold py-2 rounded-lg disabled:opacity-50">Update offer</button><button type="button" onClick={() => setRevising(false)} className="flex-1 border border-grey-300 text-xs py-2 rounded-lg">Cancel</button></div>
                  </form>
                )}
              </Card>
            )}

            {isStaff && s === "disbursement_pending" && (
              <Card title="Record disbursement" tone="action">
                <p className="text-xs text-ink-900 mb-3">The employee accepted the offer. After the money has actually been sent, record it here with its payment reference. This only <strong>records</strong> the payment; it does not send money. Recording it creates the repayment schedule.</p>
                <form onSubmit={recordDisbursement} className="space-y-3">
                  <div className="grid grid-cols-2 gap-3">
                    <label className="block text-xs font-semibold">Method<select value={disb.method} onChange={(e) => setDisb((d) => ({ ...d, method: e.target.value }))} className={field}>{METHODS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
                    <label className="block text-xs font-semibold">Payment reference *<input required minLength={3} maxLength={100} value={disb.reference} onChange={(e) => setDisb((d) => ({ ...d, reference: e.target.value }))} placeholder="bank / payroll transaction id" className={field} /></label>
                    <label className="block text-xs font-semibold">Amount sent (₹)<input type="number" min="1" max={app.approved_amount} value={disb.amount} onChange={(e) => setDisb((d) => ({ ...d, amount: e.target.value }))} placeholder={String(app.approved_amount)} className={field} /></label>
                    <label className="block text-xs font-semibold">Date sent<input type="date" value={disb.disbursed_on} onChange={(e) => setDisb((d) => ({ ...d, disbursed_on: e.target.value }))} className={field} /></label>
                    <label className="block text-xs font-semibold col-span-2">First installment due<input type="date" value={disb.first_due_date} onChange={(e) => setDisb((d) => ({ ...d, first_due_date: e.target.value }))} className={field} /><span className="text-[10px] font-normal text-grey-600">Blank = one month after the date sent</span></label>
                  </div>
                  <button disabled={busy} className="w-full bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold py-2.5 rounded-lg disabled:opacity-50">{busy ? "Recording..." : "Confirm funds were sent"}</button>
                </form>
              </Card>
            )}

            {isStaff && ["approved", "disbursement_pending"].includes(s) && (
              !cancelling ? <button onClick={() => { setCancelling(true); setReason(""); }} className="w-full border border-danger-text text-danger-text hover:bg-danger-fill text-xs font-semibold py-2.5 rounded-lg">Cancel this offer</button> : (
                <Card title="Cancel offer" tone="danger">
                  <form onSubmit={cancelOffer} className="space-y-3">
                    <label className="block text-xs font-semibold">Reason (required, shown to the employee)<textarea rows={2} required minLength={5} maxLength={2000} value={reason} onChange={(e) => setReason(e.target.value)} className={field} /></label>
                    <div className="flex gap-2"><button disabled={busy} className="flex-1 bg-danger-text text-white text-xs font-semibold py-2 rounded-lg disabled:opacity-50">Cancel offer</button><button type="button" onClick={() => setCancelling(false)} className="flex-1 border border-grey-300 text-xs py-2 rounded-lg">Keep offer</button></div>
                  </form>
                </Card>
              )
            )}

            <Card title={isEmployee ? "Application timeline" : "History"}>
              {(!app.history || app.history.length === 0) ? <p className="text-grey-600 text-xs italic">No history</p> : (
                <ol className="relative pl-6 space-y-4 before:absolute before:left-2 before:top-2 before:bottom-2 before:w-0.5 before:bg-grey-300">
                  {app.history.map((h, i) => (
                    <li key={i} className="relative text-xs">
                      <div className="absolute -left-6 top-1 w-2.5 h-2.5 rounded-full bg-blue-700 ring-4 ring-white" />
                      <StatusBadge status={h.to_status} />
                      {h.note && <p className="text-ink-900 bg-grey-100 p-2 rounded text-[11px] mt-1 border border-grey-300/50">{h.note}</p>}
                      <div className="text-grey-600 text-[10px] mt-1">{h.changed_by_name || "System"} · {new Date(h.created_at).toLocaleString("en-IN")}</div>
                    </li>
                  ))}
                </ol>
              )}
            </Card>
          </div>
        </div>
      </div>
    </div>
  );
}
