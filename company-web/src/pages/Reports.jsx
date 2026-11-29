import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../api';
import { Alert, Button, Card, CardHeader, EmptyState, ErrorState, Kpi, Page, PageHeader, PageLoading, Pagination, StatusBadge, TextField, downloadBlob, inputCls, table, useToast } from '../components/ui';
import { STATUS, apiError, date, inr, inrCompact, num, pct } from '../lib/format';

const REPORT_STATUSES = ['submitted', 'under_review', 'more_information_required', 'approved', 'disbursement_pending', 'disbursed', 'completed', 'rejected', 'withdrawn', 'cancelled'];
const iso = (d) => d.toISOString().slice(0, 10);
const PRESETS = [
  ['This month', () => { const n = new Date(); return [iso(new Date(n.getFullYear(), n.getMonth(), 1)), iso(n)]; }],
  ['Last 3 months', () => { const n = new Date(); return [iso(new Date(n.getFullYear(), n.getMonth() - 2, 1)), iso(n)]; }],
  ['This year', () => { const n = new Date(); return [iso(new Date(n.getFullYear(), 0, 1)), iso(n)]; }],
  ['All time', () => ['', '']],
];
const PAGE_SIZE = 25;
const COUNT_KEY = { submitted: 'submitted', under_review: 'under_review', more_information_required: 'more_info_required', approved: 'awaiting_acceptance', disbursement_pending: 'awaiting_disbursement', disbursed: 'disbursed', completed: 'completed', rejected: 'rejected', withdrawn: 'withdrawn', cancelled: 'cancelled' };

export default function Reports() {
  const toast = useToast();
  const [filters, setFilters] = useState({ from: '', to: '', status: '' });
  const [applied, setApplied] = useState(filters);
  const [page, setPage] = useState(1);
  const [summary, setSummary] = useState(null);
  const [apps, setApps] = useState(null);
  const [error, setError] = useState('');
  const [exporting, setExporting] = useState(false);

  const qs = (f, extra = {}) => { const p = new URLSearchParams(extra); Object.entries(f).forEach(([k, v]) => v && p.set(k, v)); return p.toString(); };

  useEffect(() => {
    setError(''); setSummary(null);
    api.get(`/api/reports/summary?${qs({ from: applied.from, to: applied.to })}`).then((r) => setSummary(r.data)).catch((err) => setError(apiError(err, 'Could not load the report')));
  }, [applied]);
  useEffect(() => {
    setApps(null);
    api.get(`/api/reports/applications?${qs(applied, { limit: PAGE_SIZE, page })}`).then((r) => setApps(r.data)).catch(() => setApps({ data: [], total: 0 }));
  }, [applied, page]);

  const apply = (f) => { setFilters(f); setApplied(f); setPage(1); };

  async function exportCsv() {
    setExporting(true);
    try {
      const r = await api.get(`/api/reports/applications/export?${qs(applied)}`, { responseType: 'blob' });
      downloadBlob(`applications${applied.from ? `-${applied.from}` : ''}${applied.to ? `-to-${applied.to}` : ''}.csv`, r.data);
      toast.success('Export downloaded. It has been recorded in the audit log.');
    } catch (err) {
      toast.error(err.response?.status === 413 ? 'Too many rows to export. Narrow the date range.' : 'Export failed. Please try again.');
    } finally { setExporting(false); }
  }

  if (error) return <Page><ErrorState message={error} onRetry={() => setApplied({ ...applied })} /></Page>;

  const m = summary?.metrics;
  const total = Number(summary?.applications.total || 0);

  return (
    <Page>
      <PageHeader title="Reports" subtitle="Your loan programme in numbers. Drafts are private to employees and never counted."
        actions={<Button variant="secondary" icon="download" loading={exporting} onClick={exportCsv}>Export CSV</Button>} />

      <Card className="space-y-4">
        <div className="flex flex-wrap gap-2">
          {PRESETS.map(([label, fn]) => {
            const [from, to] = fn();
            const active = applied.from === from && applied.to === to;
            return <Button key={label} size="sm" variant={active ? 'primary' : 'secondary'} onClick={() => apply({ ...filters, from, to })}>{label}</Button>;
          })}
        </div>
        <form className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_1fr_auto] gap-3 items-end" onSubmit={(e) => { e.preventDefault(); apply(filters); }}>
          <TextField label="From" type="date" value={filters.from} max={filters.to || undefined} onChange={(e) => setFilters((f) => ({ ...f, from: e.target.value }))} />
          <TextField label="To" type="date" value={filters.to} min={filters.from || undefined} onChange={(e) => setFilters((f) => ({ ...f, to: e.target.value }))} />
          <div>
            <label className="block text-[13px] font-medium text-ink-900 mb-1.5" htmlFor="rep-status">Status (list and export)</label>
            <select id="rep-status" className={inputCls()} value={filters.status} onChange={(e) => setFilters((f) => ({ ...f, status: e.target.value }))}>
              <option value="">All statuses</option>{REPORT_STATUSES.map((s) => <option key={s} value={s}>{STATUS[s].label}</option>)}
            </select>
          </div>
          <Button type="submit" icon="filter_alt">Apply</Button>
        </form>
      </Card>

      {!summary ? <PageLoading label="Calculating" /> : (
        <>
          <section className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <Kpi label="Applications" icon="assignment" value={num(total)} hint={`${num(m.participating_employees)} employees applied`} />
            <Kpi label="Approval rate" icon="thumb_up" tone="success" value={pct(m.approval_rate)} hint={`${num(summary.applications.approved)} approved of ${num(m.decided)} decided`} />
            <Kpi label="Rejection rate" icon="thumb_down" tone="danger" value={pct(m.rejection_rate)} hint={`${num(summary.applications.rejected)} rejected`} />
            <Kpi label="Participation" icon="groups" tone="neutral" value={pct(m.participation_rate)} hint={`of ${num(m.active_employees)} active employees`} />
            <Kpi label="Amount requested" icon="request_quote" tone="neutral" value={inrCompact(m.requested_amount)} hint={`${inrCompact(m.requested_amount_on_approved)} on approved applications`} />
            <Kpi label="Amount approved" icon="handshake" value={inrCompact(m.approved_amount)} hint={m.approved_amount === null ? 'No approved amounts recorded' : 'Offer terms recorded by HR'} />
            <Kpi label="Disbursed" icon="north_east" tone="success" value={inrCompact(m.disbursed_amount)} hint={`${num(summary.applications.disbursed)} active · ${num(summary.applications.completed)} repaid`} />
            <Kpi label="Outstanding" icon="account_balance" value={inrCompact(summary.book.outstanding_principal)} hint={`${inrCompact(summary.book.collected)} collected · ${num(summary.book.overdue_installments)} overdue`} />
          </section>
          {(applied.from || applied.to) && <Alert tone="info">Application figures cover {applied.from ? date(applied.from) : 'the start'} to {applied.to ? date(applied.to) : 'today'}. Outstanding, collected and overdue amounts always show the current loan book.</Alert>}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <Card>
              <CardHeader title="Where applications are now" subtitle="Current status of applications in this period" />
              {total === 0 ? <EmptyState compact icon="bar_chart" title="No applications in this period" /> : (
                <ul className="space-y-2.5">
                  {REPORT_STATUSES.map((s) => {
                    const n = Number(summary.applications[COUNT_KEY[s]] || 0);
                    return (
                      <li key={s} className="grid grid-cols-[9.5rem_1fr_3rem] items-center gap-3 text-sm">
                        <StatusBadge status={s} />
                        <div className="h-2.5 rounded-full bg-grey-100 overflow-hidden"><div className="h-full rounded-full bg-blue-600" style={{ width: `${(n / total) * 100}%` }} /></div>
                        <span className="text-right tabular-nums font-medium">{num(n)}</span>
                      </li>
                    );
                  })}
                </ul>
              )}
            </Card>
            <Card padded={false} className="overflow-hidden">
              <div className="p-5 pb-3"><CardHeader className="mb-0" title="By month" subtitle={applied.from || applied.to ? 'Months in the selected period' : 'Last 12 months'} /></div>
              {!summary.trend.length ? <EmptyState compact icon="calendar_month" title="No applications in this period" /> : (
                <div className={table.wrap}>
                  <table className={table.base}>
                    <thead className={table.thead}><tr><th className={table.th}>Month</th><th className={`${table.th} text-right`}>Received</th><th className={`${table.th} text-right`}>Approved</th><th className={`${table.th} text-right`}>Rejected</th><th className={`${table.th} text-right`}>Requested</th></tr></thead>
                    <tbody>
                      {summary.trend.map((t) => (
                        <tr key={t.month} className={table.tr}>
                          <td className={table.td}>{new Date(`${t.month}-01`).toLocaleDateString('en-IN', { month: 'short', year: 'numeric' })}</td>
                          <td className={`${table.td} text-right tabular-nums`}>{num(t.submitted)}</td>
                          <td className={`${table.td} text-right tabular-nums text-success-text`}>{num(t.approved)}</td>
                          <td className={`${table.td} text-right tabular-nums text-danger-text`}>{num(t.rejected)}</td>
                          <td className={`${table.td} text-right tabular-nums`}>{inr(t.requested_amount)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
          </div>

          <Card padded={false} className="overflow-hidden">
            <div className="p-5 pb-3"><CardHeader className="mb-0" title="Applications" subtitle={applied.status ? `Status: ${STATUS[applied.status].label}` : 'All statuses'} /></div>
            {!apps ? <div className="p-6"><PageLoading /></div> : apps.data.length === 0 ? <EmptyState compact icon="search_off" title="No applications match" /> : (
              <>
                <div className={table.wrap}>
                  <table className={table.base}>
                    <thead className={table.thead}><tr><th className={table.th}>Employee</th><th className={table.th}>Purpose</th><th className={`${table.th} text-right`}>Amount</th><th className={table.th}>Status</th><th className={table.th}>Applied</th><th className={table.th}>Decided</th></tr></thead>
                    <tbody>
                      {apps.data.map((a) => (
                        <tr key={a.id} className={table.tr}>
                          <td className={table.td}><Link to={`/applications/${a.id}`} className="font-medium hover:text-blue-700">{a.customer_name}</Link><div className="text-xs text-grey-600">{a.customer_email}</div></td>
                          <td className={`${table.td} max-w-[220px]`}><span className="line-clamp-1">{a.loan_purpose}</span></td>
                          <td className={`${table.td} text-right tabular-nums font-medium`}>{inr(a.loan_amount)}</td>
                          <td className={table.td}><StatusBadge status={a.status} /></td>
                          <td className={`${table.td} text-grey-600 whitespace-nowrap`}>{date(a.created_at)}</td>
                          <td className={`${table.td} text-grey-600 whitespace-nowrap`}>{date(a.decided_at)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <Pagination page={page} pageSize={PAGE_SIZE} total={apps.total} noun="applications" onChange={setPage} />
              </>
            )}
          </Card>
        </>
      )}
    </Page>
  );
}
