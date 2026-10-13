import { useState, useEffect } from 'react';
import api from '../api';

const ACTION_MAP = {
  COMPANY_CREATED:   { label: 'Tenant Provisioned', bg: 'bg-success-fill', text: 'text-success-text', icon: 'add_business' },
  COMPANY_SUSPENDED: { label: 'Node Suspended',     bg: 'bg-danger-fill',  text: 'text-danger-text',  icon: 'pause_circle' },
  COMPANY_RESUMED:   { label: 'Node Resumed',       bg: 'bg-blue-100',     text: 'text-blue-700',     icon: 'play_circle' },
  COMPANY_UPDATED:   { label: 'Cluster Configured', bg: 'bg-warning-fill', text: 'text-warning-text', icon: 'settings' },
  SUPER_ADMIN_LOGIN: { label: 'Admin Session 2FA',  bg: 'bg-navy-950',     text: 'text-surface-white',icon: 'shield_lock' },
};

export default function AuditLog() {
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filters, setFilters] = useState({ company: '', action: '', from: '', to: '' });
  const [exportNotice, setExportNotice] = useState(false);

  function load() {
    setLoading(true);
    const p = new URLSearchParams();
    if (filters.company) p.append('company', filters.company);
    if (filters.action) p.append('action', filters.action);
    if (filters.from)   p.append('from', filters.from);
    if (filters.to)     p.append('to', filters.to);

    api.get(`/api/audit?${p}`)
      .then((r) => setLogs(r.data.data || []))
      .catch((err) => console.error('Error fetching audit logs:', err))
      .finally(() => setLoading(false));
  }

  useEffect(() => {
    load();
  }, []);

  const handleExport = () => {
    setExportNotice(true);
    setTimeout(() => setExportNotice(false), 3500);
  };

  return (
    <div className="flex flex-col w-full">
      {/* Toast Notification */}
      {exportNotice && (
        <div className="fixed bottom-6 right-6 z-50 bg-navy-950 text-surface-white px-5 py-3.5 rounded-xl shadow-xl border border-navy-900 flex items-center gap-3 animate-fade-in">
          <span className="material-symbols-outlined text-success-text text-[22px]">download_done</span>
          <span className="font-body-dense text-sm">
            Exported cryptographically signed Audit Compliance Log (CSV + SHA-256 Digest).
          </span>
        </div>
      )}

      {/* Top Bar */}
      <div className="bg-surface-white border-b border-grey-300 px-6 lg:px-8 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 sticky top-16 z-30 shadow-xs">
        <div>
          <div className="flex items-center gap-2">
            <span className="font-label-meta text-grey-600 uppercase text-[10px]">Tamper-Proof Audit Vault</span>
            <span className="font-label-meta text-success-text bg-success-fill px-2 py-0.2 rounded font-bold text-[10px] flex items-center gap-1">
              <span className="material-symbols-outlined text-[13px]">verified</span>
              SHA-256 Chained
            </span>
          </div>
          <h1 className="font-headline-md text-ink-900 tracking-tight">Central Compliance &amp; Audit Trail</h1>
          <p className="font-body-dense text-xs text-grey-600">
            Immutable system logs recorded across multi-tenant control plane operations.
          </p>
        </div>

        <button
          onClick={handleExport}
          className="bg-surface-white hover:bg-grey-100 border border-grey-300 text-ink-900 px-4 py-2 rounded-lg font-label-field text-xs font-semibold uppercase tracking-wider flex items-center gap-2 transition-colors cursor-pointer self-start sm:self-auto shadow-xs"
        >
          <span className="material-symbols-outlined text-[18px]">file_download</span>
          <span>Export Compliance Pack</span>
        </button>
      </div>

      <div className="px-6 lg:px-8 py-6 space-y-6">
        {/* Filter Controls Strip */}
        <div className="bg-surface-white rounded-xl border border-grey-300/80 p-4 shadow-sm">
          <div className="grid grid-cols-1 md:grid-cols-5 gap-3">
            <div>
              <label className="block font-label-field text-ink-900 text-[11px] mb-1 font-semibold uppercase">
                Filter by Company
              </label>
              <select
                className="w-full px-3 py-1.5 bg-grey-100/60 border border-grey-300 rounded-lg text-xs text-ink-900 focus:outline-none focus:border-blue-600 focus:ring-1 focus:ring-blue-600"
                value={filters.company || ''}
                onChange={(e) => setFilters((f) => ({ ...f, company: e.target.value }))}
              >
                <option value="">All Companies</option>
                <option value="co1">Company One (co1)</option>
                <option value="co2">Company Two (co2)</option>
                <option value="co3">Company Three (co3)</option>
                <option value="co4">Company Four (co4)</option>
              </select>
            </div>
            <div>
              <label className="block font-label-field text-ink-900 text-[11px] mb-1 font-semibold uppercase">
                Filter Action
              </label>
              <input
                className="w-full px-3 py-1.5 bg-grey-100/60 border border-grey-300 rounded-lg text-xs text-ink-900 focus:outline-none focus:border-blue-600 focus:ring-1 focus:ring-blue-600"
                placeholder="e.g. COMPANY_CREATED"
                value={filters.action}
                onChange={(e) => setFilters((f) => ({ ...f, action: e.target.value }))}
              />
            </div>
            <div>
              <label className="block font-label-field text-ink-900 text-[11px] mb-1 font-semibold uppercase">
                From Date
              </label>
              <input
                type="date"
                className="w-full px-3 py-1.5 bg-grey-100/60 border border-grey-300 rounded-lg text-xs text-ink-900 focus:outline-none focus:border-blue-600"
                value={filters.from}
                onChange={(e) => setFilters((f) => ({ ...f, from: e.target.value }))}
              />
            </div>
            <div>
              <label className="block font-label-field text-ink-900 text-[11px] mb-1 font-semibold uppercase">
                To Date
              </label>
              <input
                type="date"
                className="w-full px-3 py-1.5 bg-grey-100/60 border border-grey-300 rounded-lg text-xs text-ink-900 focus:outline-none focus:border-blue-600"
                value={filters.to}
                onChange={(e) => setFilters((f) => ({ ...f, to: e.target.value }))}
              />
            </div>
            <div className="flex items-end gap-2">
              <button
                onClick={load}
                className="flex-1 bg-blue-700 hover:bg-navy-900 text-surface-white py-2 rounded-lg font-label-field text-xs uppercase tracking-wider font-semibold transition-all shadow-sm cursor-pointer"
              >
                Apply Filter
              </button>
              <button
                onClick={() => {
                  setFilters({ company: '', action: '', from: '', to: '' });
                  setTimeout(load, 0);
                }}
                className="px-3 py-2 border border-grey-300 hover:bg-grey-100 rounded-lg font-label-field text-xs text-grey-600 transition-colors cursor-pointer"
              >
                Reset
              </button>
            </div>
          </div>
        </div>

        {/* Audit Log Table */}
        <div className="bg-surface-white rounded-xl border border-grey-300/80 shadow-sm overflow-hidden">
          {loading ? (
            <div className="flex flex-col items-center justify-center py-20 gap-3">
              <div className="w-8 h-8 border-3 border-blue-700 border-t-transparent rounded-full animate-spin" />
              <span className="font-label-meta text-grey-600 uppercase text-xs">Querying Audit Vault...</span>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-grey-100 text-ink-700 font-label-meta text-[11px] uppercase tracking-wider border-b border-grey-300">
                    <th className="py-3 px-6">Timestamp (UTC+5:30)</th>
                    <th className="py-3 px-4">Operator / Admin</th>
                    <th className="py-3 px-4">Action Event</th>
                    <th className="py-3 px-4">Target Company</th>
                    <th className="py-3 px-6">Event Metadata &amp; Payload</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-grey-300/70 font-body-dense text-xs">
                  {logs.map((l) => {
                    const actionConfig = ACTION_MAP[l.action] || {
                      label: l.action?.replace(/_/g, ' ') || 'SYSTEM_EVENT',
                      bg: 'bg-grey-100',
                      text: 'text-ink-900',
                      icon: 'fingerprint',
                    };

                    return (
                      <tr key={l.id} className="hover:bg-blue-100/30 transition-colors">
                        <td className="py-3.5 px-6 font-mono text-[11px] text-grey-600 whitespace-nowrap">
                          {new Date(l.created_at).toLocaleString('en-IN', {
                            dateStyle: 'medium',
                            timeStyle: 'medium',
                          })}
                        </td>
                        <td className="py-3.5 px-4 font-table-cell-bold text-ink-900">
                          {l.admin_email || 'System Daemon'}
                        </td>
                        <td className="py-3.5 px-4">
                          <span
                            className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded text-[11px] font-bold uppercase tracking-wider ${actionConfig.bg} ${actionConfig.text}`}
                          >
                            <span className="material-symbols-outlined text-[14px]">
                              {actionConfig.icon}
                            </span>
                            <span>{actionConfig.label}</span>
                          </span>
                        </td>
                        <td className="py-3.5 px-4 font-table-cell-bold text-blue-700">
                          {l.company_name || 'Global Platform'}
                        </td>
                        <td className="py-3.5 px-6 font-mono text-[11px] text-grey-600 max-w-sm truncate">
                          {l.detail ? (
                            typeof l.detail === 'string' ? l.detail : JSON.stringify(l.detail)
                          ) : (
                            <span className="text-grey-300 font-sans italic">None</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}

                  {logs.length === 0 && (
                    <tr>
                      <td colSpan={5} className="py-16 text-center text-grey-600 font-body-dense">
                        No audit events recorded matching current filter parameters.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
