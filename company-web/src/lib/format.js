// Formatting shared by every page, so money, dates and statuses read the same everywhere.

const isBlank = (v) => v === null || v === undefined || v === '';

// ₹1,23,456 (Indian grouping). Paise are shown only when present.
export function inr(n, { blank = '—' } = {}) {
  if (isBlank(n) || Number.isNaN(Number(n))) return blank;
  const v = Number(n);
  return `₹${v.toLocaleString('en-IN', { minimumFractionDigits: v % 1 ? 2 : 0, maximumFractionDigits: 2 })}`;
}

// ₹4.85 Cr / ₹12.5 L / ₹85,000 — for KPI tiles where space is tight.
export function inrCompact(n) {
  if (isBlank(n) || Number.isNaN(Number(n))) return '—';
  const v = Number(n);
  const abs = Math.abs(v);
  if (abs >= 1e7) return `₹${(v / 1e7).toFixed(abs >= 1e9 ? 0 : 2).replace(/\.?0+$/, '')} Cr`;
  if (abs >= 1e5) return `₹${(v / 1e5).toFixed(2).replace(/\.?0+$/, '')} L`;
  return inr(v);
}

export const num = (n) => (isBlank(n) ? '—' : Number(n).toLocaleString('en-IN'));
export const pct = (n) => (isBlank(n) ? '—' : `${Number(n).toLocaleString('en-IN', { maximumFractionDigits: 1 })}%`);

export function date(d) {
  if (!d) return '—';
  const x = new Date(d);
  return Number.isNaN(x.getTime()) ? '—' : x.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

export function dateTime(d) {
  if (!d) return '—';
  const x = new Date(d);
  return Number.isNaN(x.getTime()) ? '—'
    : x.toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

// "3 min ago", "yesterday", "12 Mar 2026"
export function timeAgo(d) {
  if (!d) return '—';
  const ms = Date.now() - new Date(d).getTime();
  if (Number.isNaN(ms)) return '—';
  const s = Math.round(ms / 1000);
  if (s < 45) return 'just now';
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} h ago`;
  const days = Math.round(h / 24);
  if (days === 1) return 'yesterday';
  if (days < 7) return `${days} days ago`;
  return date(d);
}

// For <input type="date"> values.
export const isoDay = (d) => (d ? String(d).slice(0, 10) : '');

export const initials = (name) =>
  (name || '?').trim().split(/\s+/).map((p) => p[0]).join('').slice(0, 2).toUpperCase();

export const titleCase = (s) => String(s || '').replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());

// ---- Loan application statuses: one label and tone per status, used by every badge, filter and chart.
export const STATUS = {
  draft:                     { label: 'Draft',             tone: 'neutral', icon: 'edit_note' },
  submitted:                 { label: 'Submitted',         tone: 'info',    icon: 'send' },
  under_review:              { label: 'In review',         tone: 'warning', icon: 'hourglass_top' },
  more_information_required: { label: 'Info requested',    tone: 'warning', icon: 'help' },
  approved:                  { label: 'Offer made',        tone: 'info',    icon: 'handshake' },
  disbursement_pending:      { label: 'To disburse',       tone: 'info',    icon: 'account_balance_wallet' },
  disbursed:                 { label: 'Active loan',       tone: 'success', icon: 'payments' },
  completed:                 { label: 'Repaid',            tone: 'success', icon: 'task_alt' },
  rejected:                  { label: 'Rejected',          tone: 'danger',  icon: 'cancel' },
  withdrawn:                 { label: 'Withdrawn',         tone: 'neutral', icon: 'undo' },
  cancelled:                 { label: 'Offer cancelled',   tone: 'danger',  icon: 'block' },
  // installments
  scheduled:                 { label: 'Scheduled',         tone: 'neutral', icon: 'event' },
  paid:                      { label: 'Paid',              tone: 'success', icon: 'check_circle' },
  overdue:                   { label: 'Overdue',           tone: 'danger',  icon: 'warning' },
  missed:                    { label: 'Missed',            tone: 'danger',  icon: 'event_busy' },
  // accounts
  active:                    { label: 'Active',            tone: 'success', icon: 'check_circle' },
  invited:                   { label: 'Invited',           tone: 'warning', icon: 'mail' },
  inactive:                  { label: 'Inactive',          tone: 'neutral', icon: 'pause_circle' },
  suspended:                 { label: 'Suspended',         tone: 'danger',  icon: 'block' },
};

export const statusMeta = (s) => STATUS[s] || { label: titleCase(s || 'unknown'), tone: 'neutral', icon: 'circle' };

export const DOC_LABELS = {
  salary_slip: 'Salary slip', identity_proof: 'Identity proof', bank_statement: 'Bank statement',
  employment_letter: 'Employment letter', other: 'Other document',
};

export const METHOD_LABELS = { bank_transfer: 'Bank transfer', payroll: 'Payroll', cheque: 'Cheque', other: 'Other' };

// Pulls the message out of an API error (the company API answers { error, code }).
export function apiError(err, fallback = 'Something went wrong. Please try again.') {
  const d = err?.response?.data;
  if (!err?.response) return 'Cannot reach the server. Check your connection and try again.';
  return d?.error || d?.message || fallback;
}
