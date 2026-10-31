import { useState, useEffect } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import api from "../api";
import StatusBadge from "../components/ui/StatusBadge";

const inr = (n) => (n === null || n === undefined ? "Not specified" : `₹${Number(n).toLocaleString("en-IN")}`);
const DOC_LABELS = { salary_slip: "Salary slip", identity_proof: "Identity proof", bank_statement: "Bank statement", employment_letter: "Employment letter", other: "Other" };
const EMPLOYEE_EDITABLE = ["draft", "more_information_required"];

// What each status means to the employee. These describe the process; they never claim a
// disbursement or repayment that the backend has not recorded.
const STATUS_HELP = {
  draft: "This is a draft. Finish it and submit when you are ready.",
  submitted: "Submitted. Your employer will review it.",
  under_review: "Your employer is reviewing your application.",
  more_information_required: "Your employer needs more information. Check the note below, update your application and resubmit.",
  approved: "Approved by your employer.",
  rejected: "Not approved. See the reason below.",
};

// HR actions by current status (the server enforces the same transitions).
const HR_ACTIONS_BY_STATUS = {
  submitted: [["review", "Start review"], ["more_info", "Request more information"]],
  under_review: [["approve", "Approve"], ["reject", "Reject"], ["more_info", "Request more information"]],
};
const REASON_REQUIRED = ["reject", "more_info"];

export default function ApplicationDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [app, setApp] = useState(null);
  const [loading, setLoading] = useState(true);
  const [action, setAction] = useState("");
  const [note, setNote] = useState("");
  const [approvedAmount, setApprovedAmount] = useState("");
  const [interestRate, setInterestRate] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const user = JSON.parse(localStorage.getItem("user") || "{}");
  const isStaff = user.role === "corporate_hr";
  const isEmployee = user.role === "employee";

  function load() {
    return api.get(`/api/applications/${id}`)
      .then((r) => setApp(r.data))
      .catch(() => navigate("/applications"))
      .finally(() => setLoading(false));
  }
  useEffect(() => { load(); }, [id]);

  async function submitDecision(e) {
    e.preventDefault();
    if (!action) return;
    if (REASON_REQUIRED.includes(action) && note.trim().length < 5) { setError("Please enter a reason of at least 5 characters."); return; }
    if (["approve", "reject"].includes(action) && !window.confirm(`Are you sure you want to ${action} this application? This cannot be undone.`)) return;
    setSubmitting(true); setError(""); setSuccess("");
    try {
      const body = { action, note };
      if (action === "approve") {
        if (approvedAmount !== "") body.approved_amount = Number(approvedAmount);
        if (interestRate !== "") body.interest_rate = Number(interestRate);
      }
      const { data } = await api.post(`/api/applications/${id}/decision`, body);
      setSuccess(data.message || "Decision recorded.");
      setAction(""); setNote(""); setApprovedAmount(""); setInterestRate("");
      await load();
    } catch (err) {
      setError(err.response?.data?.error || "Failed to record decision");
    } finally { setSubmitting(false); }
  }

  async function resubmit() {
    if (!window.confirm("Submit this application for review?")) return;
    setSubmitting(true); setError(""); setSuccess("");
    try {
      await api.post(`/api/applications/${id}/submit`);
      setSuccess("Application submitted.");
      await load();
    } catch (err) {
      const d = err.response?.data;
      if (d?.code === "INCOMPLETE") setError(`Some details are missing: ${d.problems.map((p) => p.message).join("; ")}. Use "Update application" to fix them.`);
      else setError(d?.error || "Submission failed");
    } finally { setSubmitting(false); }
  }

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

  const editable = isEmployee && EMPLOYEE_EDITABLE.includes(app.status);
  const lastNote = [...(app.history || [])].reverse().find((h) => h.note && h.changed_by_role === "corporate_hr");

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
            <StatusBadge status={app.status} />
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

        {isEmployee && (
          <div className="bg-blue-50 border border-blue-200 rounded-xl p-4 text-xs text-ink-900">
            {STATUS_HELP[app.status]}
            {["approved", "rejected", "more_information_required"].includes(app.status) && app.history?.length > 0 && lastNote && (
              <div className="mt-2 bg-white border border-blue-200 rounded p-2"><span className="font-semibold">Note from your employer: </span>{lastNote.note}</div>
            )}
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 space-y-6">
            <div className="bg-surface-white rounded-xl border border-grey-300/80 p-6 shadow-sm">
              <h3 className="font-label-meta text-grey-600 uppercase text-[11px] mb-4">Requested terms</h3>
              <dl className="grid grid-cols-2 gap-3 text-xs">
                {[["Amount requested", inr(app.loan_amount)], ["Tenure", app.loan_tenure_months ? `${app.loan_tenure_months} months` : "Not specified"],
                  ["Applied", new Date(app.submitted_at || app.created_at).toLocaleDateString("en-IN")],
                  ["Monthly income declared", inr(app.monthly_income_declared)], ["Existing obligations", inr(app.existing_monthly_obligations)],
                  ["Declaration", app.declaration_accepted_at ? `Accepted ${new Date(app.declaration_accepted_at).toLocaleDateString("en-IN")}` : "Not accepted"]].map(([k, v]) => (
                  <div key={k} className="bg-grey-100 p-3 rounded"><dt className="font-label-meta text-[10px]">{k}</dt><dd className="font-bold mt-1">{v}</dd></div>
                ))}
              </dl>
              {isStaff && (
                <dl className="grid grid-cols-2 gap-3 text-xs mt-3">
                  {[["Employee", app.customer_name], ["Email", app.customer_email], ["Employee ID", app.employee_id], ["Department", app.department],
                    ["Designation", app.designation], ["Monthly salary on record", app.monthly_salary ? inr(app.monthly_salary) : "Not on record"]].map(([k, v]) => (
                    <div key={k} className="bg-grey-100 p-3 rounded"><dt className="font-label-meta text-[10px]">{k}</dt><dd className="font-bold mt-1 break-words">{v || "—"}</dd></div>
                  ))}
                </dl>
              )}
            </div>

            {["approved", "rejected"].includes(app.status) && (
              <div className={`rounded-xl border p-6 shadow-sm ${app.status === "approved" ? "border-success-text/30 bg-success-fill/40" : "border-danger-text/30 bg-danger-fill/40"}`}>
                <h3 className="font-label-meta text-grey-600 uppercase text-[11px] mb-4">{app.status === "approved" ? "Approved terms" : "Decision"}</h3>
                {app.status === "approved" ? (
                  <dl className="grid grid-cols-2 gap-3 text-xs">
                    {[["Approved amount", inr(app.approved_amount)], ["Interest rate", app.interest_rate != null ? `${app.interest_rate}% p.a.` : "Not specified"],
                      ["Decided on", app.decided_at ? new Date(app.decided_at).toLocaleDateString("en-IN") : "—"],
                      ["Disbursement", app.disbursed_at ? `${inr(app.disbursed_amount)} on ${new Date(app.disbursed_at).toLocaleDateString("en-IN")}` : "Not disbursed yet"]].map(([k, v]) => (
                      <div key={k} className="bg-white/70 p-3 rounded"><dt className="font-label-meta text-[10px]">{k}</dt><dd className="font-bold mt-1">{v}</dd></div>
                    ))}
                  </dl>
                ) : (
                  <p className="text-xs text-ink-900">{app.decision_note || "No reason was recorded."}</p>
                )}
                {app.status === "approved" && app.decision_note && <p className="text-xs text-ink-900 mt-3"><span className="font-semibold">Note: </span>{app.decision_note}</p>}
              </div>
            )}

            {app.status === "approved" && (
              <div className="bg-surface-white rounded-xl border border-grey-300/80 p-6 shadow-sm">
                <h3 className="font-label-meta text-grey-600 uppercase text-[11px] mb-3">Repayment schedule</h3>
                {app.repayments?.length ? (
                  <table className="w-full text-xs">
                    <thead><tr className="text-left text-grey-600 uppercase text-[10px]"><th className="pb-2">#</th><th className="pb-2">Due</th><th className="pb-2 text-right">Amount</th><th className="pb-2 text-right">Status</th></tr></thead>
                    <tbody className="divide-y divide-grey-300/60">
                      {app.repayments.map((r) => (
                        <tr key={r.installment_number}><td className="py-1.5">{r.installment_number}</td><td>{new Date(r.due_date).toLocaleDateString("en-IN")}</td><td className="text-right">{inr(r.total_amount)}</td><td className="text-right capitalize">{r.status}</td></tr>
                      ))}
                    </tbody>
                  </table>
                ) : (
                  <p className="text-xs text-grey-600">No repayment schedule has been recorded for this loan yet. It will appear here once the loan is disbursed.</p>
                )}
              </div>
            )}

            <div className="bg-surface-white rounded-xl border border-grey-300/80 p-6 shadow-sm">
              <h3 className="font-label-meta text-grey-600 uppercase text-[11px] mb-4">Documents</h3>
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
            </div>
          </div>

          <div className="lg:col-span-5 space-y-6">
            {editable && (
              <div className="bg-surface-white rounded-xl border border-blue-600/30 p-6 shadow-sm space-y-3">
                <h3 className="font-title-sm text-sm">{app.status === "draft" ? "Finish your application" : "Information requested"}</h3>
                <Link to={`/applications/${app.id}/edit`} className="block text-center w-full bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold py-2.5 rounded-lg">
                  {app.status === "draft" ? "Continue application" : "Update application"}
                </Link>
                <button onClick={resubmit} disabled={submitting} className="w-full border border-blue-700 text-blue-700 hover:bg-blue-100 text-xs font-semibold py-2.5 rounded-lg disabled:opacity-50">
                  {submitting ? "Submitting..." : app.status === "draft" ? "Submit now" : "Resubmit"}
                </button>
              </div>
            )}

            {isStaff && HR_ACTIONS_BY_STATUS[app.status] && (
              <div className="bg-surface-white rounded-xl border border-blue-600/30 p-6 shadow-sm">
                <div className="flex items-center gap-2 pb-3 border-b border-grey-300/60 mb-4"><span className="material-symbols-outlined text-blue-700">rate_review</span><h3 className="font-title-sm text-sm">Decision</h3></div>
                <form onSubmit={submitDecision} className="space-y-3">
                  <label className="block text-xs font-semibold">Action
                    <select value={action} onChange={(e) => setAction(e.target.value)} required className="mt-1 w-full px-3 py-2 border border-grey-300 rounded-lg text-xs font-normal">
                      <option value="">Select...</option>
                      {HR_ACTIONS_BY_STATUS[app.status].map(([value, text]) => <option key={value} value={value}>{text}</option>)}
                    </select>
                  </label>
                  {action === "approve" && (
                    <div className="grid grid-cols-2 gap-3">
                      <label className="block text-xs font-semibold">Approved amount (₹)
                        <input type="number" min="1" max={app.loan_amount} value={approvedAmount} onChange={(e) => setApprovedAmount(e.target.value)} placeholder={`up to ${app.loan_amount}`} className="mt-1 w-full px-3 py-2 border border-grey-300 rounded-lg text-xs font-normal" />
                      </label>
                      <label className="block text-xs font-semibold">Interest rate (% p.a.)
                        <input type="number" min="0" max="100" step="0.01" value={interestRate} onChange={(e) => setInterestRate(e.target.value)} className="mt-1 w-full px-3 py-2 border border-grey-300 rounded-lg text-xs font-normal" />
                      </label>
                      <p className="col-span-2 text-[10px] text-grey-600">Optional. Only what you enter here is shown to the employee as approved terms.</p>
                    </div>
                  )}
                  <label className="block text-xs font-semibold">{REASON_REQUIRED.includes(action) ? "Reason (required)" : "Notes"}
                    <textarea rows={3} value={note} maxLength={2000} required={REASON_REQUIRED.includes(action)} onChange={(e) => setNote(e.target.value)} placeholder="Add notes..." className="mt-1 w-full px-3 py-2 border border-grey-300 rounded-lg text-xs font-normal" />
                  </label>
                  <button type="submit" disabled={submitting || !action} className="w-full bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold py-2.5 rounded-lg disabled:opacity-50">{submitting ? "Submitting..." : "Submit decision"}</button>
                </form>
              </div>
            )}

            <div className="bg-surface-white rounded-xl border border-grey-300/80 p-6 shadow-sm">
              <h3 className="font-label-meta text-grey-600 uppercase text-[11px] mb-4">{isEmployee ? "Application timeline" : "History"}</h3>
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
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
