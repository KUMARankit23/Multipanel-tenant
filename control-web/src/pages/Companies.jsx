import { useState, useEffect } from 'react';
import api from '../api';
import StatusBadge from '../components/ui/StatusBadge';

const PROVISIONING_LABELS = {
  pending: { label: 'Pending', status: 'pending' },
  running: { label: 'Provisioning', status: 'pending' },
  failed: { label: 'Provisioning failed', status: 'critical' },
  awaiting_api: { label: 'Awaiting API', status: 'degraded' },
  complete: { label: 'Provisioned', status: 'active' },
  legacy: { label: 'Legacy record', status: 'draft' },
};

function ProvisioningBadge({ value }) {
  const p = PROVISIONING_LABELS[value] || { label: value, status: '' };
  return <StatusBadge status={p.status} label={p.label} />;
}

function ProvisioningResult({ result, onRetry, retrying, error, onClose }) {
  const [copied, setCopied] = useState(false);
  const { company, provisioning, initial_admin: admin } = result;
  const done = provisioning.status === 'complete';
  const failed = provisioning.status === 'failed';
  const banner = done
    ? { cls: 'bg-success-fill border-success-text/30 text-success-text', icon: 'check_circle', title: 'Company is active' }
    : failed
    ? { cls: 'bg-danger-fill border-danger-text/30 text-danger-text', icon: 'error', title: 'Provisioning did not finish' }
    : { cls: 'bg-warning-fill border-warning-text/30 text-warning-text', icon: 'hourglass_top', title: 'Provisioned - waiting for the company API' };

  async function copy() {
    try {
      await navigator.clipboard.writeText(admin.temporary_password);
      setCopied(true);
    } catch { /* clipboard unavailable: the password stays selectable on screen */ }
  }

  return (
    <div className="space-y-4">
      <div className={`border rounded-xl p-4 flex items-start gap-3 ${banner.cls}`}>
        <span className="material-symbols-outlined text-[26px]">{banner.icon}</span>
        <div className="min-w-0">
          <h3 className="font-table-cell-bold text-sm">{banner.title}</h3>
          <div className="font-body-dense text-ink-900 text-xs mt-0.5 flex items-center gap-2 flex-wrap">{company.name} <ProvisioningBadge value={provisioning.status} /></div>
          {provisioning.error && <p className="text-xs mt-1.5 break-words">{provisioning.error}</p>}
          {provisioning.next_action && <p className="text-xs text-ink-900 mt-1.5 font-mono break-words">{provisioning.next_action}</p>}
        </div>
      </div>

      {error && <div className="bg-danger-fill text-danger-text text-xs p-3 rounded-lg">{error}</div>}

      {admin && (
        <div className="bg-grey-100 rounded-xl p-4 border border-grey-300/80 space-y-2.5 text-xs">
          <div className="flex items-center justify-between pb-2 border-b border-grey-300">
            <span className="font-label-meta text-grey-600 uppercase">Initial Corporate HR login</span>
            <span className="font-label-meta text-warning-text uppercase bg-warning-fill px-2 py-0.5 rounded font-bold">Shown once</span>
          </div>
          <div className="flex justify-between gap-3"><span className="text-grey-600">Email</span><span className="font-mono select-all break-all text-right">{admin.email}</span></div>
          <div className="flex justify-between gap-3 items-center">
            <span className="text-grey-600">Temporary password</span>
            <span className="font-mono font-bold text-blue-700 select-all break-all text-right">{admin.temporary_password}</span>
          </div>
          <div className="flex items-center justify-between gap-3 pt-1">
            <span className="text-[10px] text-grey-600">It must be changed at first sign-in and cannot be shown again.</span>
            <button type="button" onClick={copy} className="text-xs px-2.5 py-1 border border-grey-300 rounded hover:bg-grey-100 cursor-pointer">{copied ? 'Copied' : 'Copy'}</button>
          </div>
        </div>
      )}

      <div className="flex gap-2">
        {!done && (
          <button type="button" onClick={onRetry} disabled={retrying}
            className="flex-1 border border-blue-700 text-blue-700 hover:bg-blue-100 py-2.5 rounded-lg text-xs uppercase tracking-wider font-semibold disabled:opacity-50 cursor-pointer">
            {retrying ? 'Working...' : failed ? 'Retry provisioning' : 'Verify company API'}
          </button>
        )}
        <button type="button" onClick={onClose}
          className="flex-1 bg-blue-700 hover:bg-navy-900 text-surface-white py-2.5 rounded-lg text-xs uppercase tracking-wider font-semibold cursor-pointer">
          {done ? 'Done' : 'Close'}
        </button>
      </div>
    </div>
  );
}

function AddCompanyWizardModal({ onClose, onCreated }) {
  const [step, setStep] = useState(1);
  const [form, setForm] = useState({
    name: '',
    domain: '',
    admin_email: '',
    industry: '',
    contact_person: '',
  });
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const STEPS = [
    { num: 1, title: 'Organization Identity' },
    { num: 2, title: 'Infrastructure Isolation' },
    { num: 3, title: 'Admin & Review' },
  ];

  async function handleProvision(e) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const { data } = await api.post('/api/companies', form);
      setResult(data.data);
      onCreated();
    } catch (err) {
      setError(err.response?.data?.message || 'Registration failed. Please check the details and try again.');
    } finally {
      setLoading(false);
    }
  }

  async function handleRetry() {
    setError('');
    setLoading(true);
    try {
      const { data } = await api.post(`/api/companies/${result.company.id}/provision`);
      // keep a one-time admin password that was already shown in this session
      setResult((prev) => ({ ...data.data, initial_admin: data.data.initial_admin || prev.initial_admin }));
      onCreated();
    } catch (err) {
      setError(err.response?.data?.message || 'Retry failed.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div
      className="fixed inset-0 bg-navy-950/60 backdrop-blur-xs flex items-center justify-center z-50 p-4"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="bg-surface-white rounded-2xl w-full max-w-xl shadow-2xl border border-grey-300 overflow-hidden animate-fade-in">
        {/* Modal Header */}
        <div className="bg-navy-950 text-surface-white px-6 py-4 flex items-center justify-between border-b border-navy-900">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded bg-blue-700 flex items-center justify-center text-surface-white">
              <span className="material-symbols-outlined text-[20px]">domain_add</span>
            </div>
            <div>
              <h2 className="font-title-sm text-surface-white">Guided Tenant Provisioning</h2>
              <p className="font-label-meta text-outline-variant uppercase text-[10px]">
                Federated DB Isolation Architecture
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="text-outline-variant hover:text-surface-white transition-colors p-1 rounded hover:bg-navy-900 cursor-pointer"
          >
            <span className="material-symbols-outlined text-[22px]">close</span>
          </button>
        </div>

        {/* Wizard Stepper Bar */}
        {!result && (
          <div className="bg-grey-100 border-b border-grey-300 px-6 py-3 flex items-center justify-between">
            {STEPS.map((s, idx) => (
              <div key={s.num} className="flex items-center gap-2">
                <div
                  className={`w-6 h-6 rounded-full flex items-center justify-center font-table-cell-bold text-xs ${
                    step === s.num
                      ? 'bg-blue-700 text-surface-white shadow-sm'
                      : step > s.num
                      ? 'bg-success-text text-surface-white'
                      : 'bg-grey-300 text-grey-600'
                  }`}
                >
                  {step > s.num ? (
                    <span className="material-symbols-outlined text-[14px]">check</span>
                  ) : (
                    s.num
                  )}
                </div>
                <span
                  className={`font-label-meta text-[11px] uppercase ${
                    step === s.num ? 'text-ink-900 font-bold' : 'text-grey-600'
                  }`}
                >
                  {s.title}
                </span>
                {idx < STEPS.length - 1 && <span className="text-grey-300 mx-1">›</span>}
              </div>
            ))}
          </div>
        )}

        <div className="p-6">
          {result ? (
            <ProvisioningResult result={result} onRetry={handleRetry} retrying={loading} error={error} onClose={onClose} />
          ) : (
            <form onSubmit={handleProvision} className="space-y-4">
              {error && (
                <div className="bg-danger-fill border border-danger-text/30 text-danger-text text-xs p-3 rounded-lg flex items-center gap-2">
                  <span className="material-symbols-outlined text-[18px]">error</span>
                  <span>{error}</span>
                </div>
              )}

              {/* Step 1: Organization Identity */}
              {step === 1 && (
                <div className="space-y-3 animate-fade-in">
                  <div>
                    <label className="block font-label-field text-ink-900 text-xs mb-1 font-semibold">
                      Company Legal Name *
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. Apex Corporate Financing Ltd"
                      value={form.name}
                      onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
                      required
                      className="w-full px-3 py-2 bg-surface-white border border-grey-300 rounded-lg text-sm text-ink-900 focus:outline-none focus:border-blue-600 focus:ring-1 focus:ring-blue-600"
                    />
                  </div>

                  <div>
                    <label className="block font-label-field text-ink-900 text-xs mb-1 font-semibold">
                      Dedicated Domain / FQDN Host *
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. apex.fin.in or apex-loan.company.com"
                      value={form.domain}
                      onChange={(e) => setForm((p) => ({ ...p, domain: e.target.value }))}
                      required
                      className="w-full px-3 py-2 bg-surface-white border border-grey-300 rounded-lg text-sm text-ink-900 focus:outline-none focus:border-blue-600 focus:ring-1 focus:ring-blue-600"
                    />
                  </div>

                  <div>
                    <label className="block font-label-field text-ink-900 text-xs mb-1 font-semibold">
                      Industry Sector
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. Commercial Banking / Infrastructure Syndication"
                      value={form.industry}
                      onChange={(e) => setForm((p) => ({ ...p, industry: e.target.value }))}
                      className="w-full px-3 py-2 bg-surface-white border border-grey-300 rounded-lg text-sm text-ink-900 focus:outline-none focus:border-blue-600 focus:ring-1 focus:ring-blue-600"
                    />
                  </div>

                  <div className="flex justify-end pt-2">
                    <button
                      type="button"
                      disabled={!form.name || !form.domain}
                      onClick={() => setStep(2)}
                      className="bg-blue-700 hover:bg-navy-900 text-surface-white px-5 py-2 rounded-lg font-label-field text-xs font-semibold uppercase tracking-wider transition-all disabled:opacity-40 cursor-pointer"
                    >
                      Next: Infrastructure ›
                    </button>
                  </div>
                </div>
              )}

              {/* Step 2: Infrastructure Isolation */}
              {step === 2 && (
                <div className="space-y-3 animate-fade-in">
                  <div className="bg-blue-100 p-3.5 rounded-lg border border-blue-600/20 text-xs text-ink-900">
                    <div className="flex items-center gap-2 font-table-cell-bold text-blue-700 mb-1">
                      <span className="material-symbols-outlined text-[18px]">security</span>
                      <span>Single-Tenant Data Isolation Enforcement</span>
                    </div>
                    <p className="text-grey-600">
                      Each partner tenant is allocated an isolated PostgreSQL database schema. No PII is blended across company boundaries.
                    </p>
                  </div>

                  <div>
                    <label className="block font-label-field text-ink-900 text-xs mb-1 font-semibold">
                      Contact Person / Operational Sponsor
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. Vikramaditya Singh (VP Credit)"
                      value={form.contact_person}
                      onChange={(e) => setForm((p) => ({ ...p, contact_person: e.target.value }))}
                      className="w-full px-3 py-2 bg-surface-white border border-grey-300 rounded-lg text-sm text-ink-900 focus:outline-none focus:border-blue-600 focus:ring-1 focus:ring-blue-600"
                    />
                  </div>

                  <div className="flex justify-between pt-2">
                    <button
                      type="button"
                      onClick={() => setStep(1)}
                      className="border border-grey-300 hover:bg-grey-100 text-ink-900 px-4 py-2 rounded-lg font-label-field text-xs font-semibold uppercase cursor-pointer"
                    >
                      ‹ Back
                    </button>
                    <button
                      type="button"
                      onClick={() => setStep(3)}
                      className="bg-blue-700 hover:bg-navy-900 text-surface-white px-5 py-2 rounded-lg font-label-field text-xs font-semibold uppercase tracking-wider transition-all cursor-pointer"
                    >
                      Next: Admin Credentials ›
                    </button>
                  </div>
                </div>
              )}

              {/* Step 3: Admin & Review */}
              {step === 3 && (
                <div className="space-y-3 animate-fade-in">
                  <div>
                    <label className="block font-label-field text-ink-900 text-xs mb-1 font-semibold">
                      Tenant Primary Admin Email *
                    </label>
                    <input
                      type="email"
                      placeholder="e.g. admin@apex-finance.in"
                      value={form.admin_email}
                      onChange={(e) => setForm((p) => ({ ...p, admin_email: e.target.value }))}
                      required
                      className="w-full px-3 py-2 bg-surface-white border border-grey-300 rounded-lg text-sm text-ink-900 focus:outline-none focus:border-blue-600 focus:ring-1 focus:ring-blue-600"
                    />
                    <span className="text-[10px] text-grey-600 font-body-dense mt-1 block">
                      Initial break-glass credentials will be issued to this email.
                    </span>
                  </div>

                  <div className="bg-grey-100 p-3 rounded-lg border border-grey-300/80 text-xs space-y-1">
                    <div className="font-label-meta text-grey-600 uppercase text-[10px]">Review Summary</div>
                    <div className="flex justify-between text-ink-900 font-body-dense">
                      <span className="text-grey-600">Tenant:</span>
                      <strong className="font-table-cell-bold">{form.name}</strong>
                    </div>
                    <div className="flex justify-between text-ink-900 font-body-dense">
                      <span className="text-grey-600">Domain:</span>
                      <strong className="font-mono text-[11px]">{form.domain}</strong>
                    </div>
                  </div>

                  <div className="flex justify-between pt-2">
                    <button
                      type="button"
                      onClick={() => setStep(2)}
                      className="border border-grey-300 hover:bg-grey-100 text-ink-900 px-4 py-2 rounded-lg font-label-field text-xs font-semibold uppercase cursor-pointer"
                    >
                      ‹ Back
                    </button>
                    <button
                      type="submit"
                      disabled={loading || !form.admin_email}
                      className="bg-blue-700 hover:bg-navy-900 text-surface-white px-5 py-2 rounded-lg font-label-field text-xs font-semibold uppercase tracking-wider transition-all shadow-sm disabled:opacity-50 cursor-pointer"
                    >
                      {loading ? 'Provisioning Cluster...' : 'Deploy & Provision'}
                    </button>
                  </div>
                </div>
              )}
            </form>
          )}
        </div>
      </div>
    </div>
  );
}

function EditCompanyModal({ company, onClose, onUpdated }) {
  const [form, setForm] = useState({
    name: company.name || '',
    domain: company.domain || '',
    admin_email: company.admin_email || '',
    industry: company.industry || '',
    contact_person: company.contact_person || '',
  });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleUpdate(e) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await api.patch(`/api/companies/${company.id}`, form);
      onUpdated();
      onClose();
    } catch (err) {
      setError(err.response?.data?.error || 'Update failed. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div
      className="fixed inset-0 bg-navy-950/60 backdrop-blur-xs flex items-center justify-center z-50 p-4"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="bg-surface-white rounded-2xl w-full max-w-xl shadow-2xl border border-grey-300 overflow-hidden animate-fade-in">
        {/* Modal Header */}
        <div className="bg-navy-950 text-surface-white px-6 py-4 flex items-center justify-between border-b border-navy-900">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded bg-blue-700 flex items-center justify-center text-surface-white">
              <span className="material-symbols-outlined text-[20px]">edit_note</span>
            </div>
            <div>
              <h2 className="font-title-sm text-surface-white">Edit Company Cluster</h2>
              <p className="font-label-meta text-outline-variant uppercase text-[10px]">
                Update Partner Configuration
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="text-outline-variant hover:text-surface-white transition-colors p-1 rounded hover:bg-navy-900 cursor-pointer"
          >
            <span className="material-symbols-outlined text-[22px]">close</span>
          </button>
        </div>

        <form onSubmit={handleUpdate} className="p-6 space-y-4">
          {error && (
            <div className="bg-danger-fill border border-danger-text/30 text-danger-text text-xs p-3 rounded-lg flex items-center gap-2">
              <span className="material-symbols-outlined text-[18px]">error</span>
              <span>{error}</span>
            </div>
          )}

          <div>
            <label className="block font-label-field text-ink-900 text-xs mb-1 font-semibold">
              Company Name
            </label>
            <input
              type="text"
              value={form.name}
              onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
              className="w-full px-3 py-2 bg-surface-white border border-grey-300 rounded-lg text-sm text-ink-900 focus:outline-none focus:border-blue-600 focus:ring-1 focus:ring-blue-600"
            />
          </div>

          <div>
            <label className="block font-label-field text-ink-900 text-xs mb-1 font-semibold">
              Domain / FQDN
            </label>
            <input
              type="text"
              value={form.domain}
              onChange={(e) => setForm((p) => ({ ...p, domain: e.target.value }))}
              className="w-full px-3 py-2 bg-surface-white border border-grey-300 rounded-lg text-sm text-ink-900 focus:outline-none focus:border-blue-600 focus:ring-1 focus:ring-blue-600"
            />
          </div>

          <div>
            <label className="block font-label-field text-ink-900 text-xs mb-1 font-semibold">
              Admin Email
            </label>
            <input
              type="email"
              value={form.admin_email}
              onChange={(e) => setForm((p) => ({ ...p, admin_email: e.target.value }))}
              className="w-full px-3 py-2 bg-surface-white border border-grey-300 rounded-lg text-sm text-ink-900 focus:outline-none focus:border-blue-600 focus:ring-1 focus:ring-blue-600"
            />
          </div>

          <div>
            <label className="block font-label-field text-ink-900 text-xs mb-1 font-semibold">
              Industry
            </label>
            <input
              type="text"
              value={form.industry}
              onChange={(e) => setForm((p) => ({ ...p, industry: e.target.value }))}
              className="w-full px-3 py-2 bg-surface-white border border-grey-300 rounded-lg text-sm text-ink-900 focus:outline-none focus:border-blue-600 focus:ring-1 focus:ring-blue-600"
            />
          </div>

          <div>
            <label className="block font-label-field text-ink-900 text-xs mb-1 font-semibold">
              Contact Person
            </label>
            <input
              type="text"
              value={form.contact_person}
              onChange={(e) => setForm((p) => ({ ...p, contact_person: e.target.value }))}
              className="w-full px-3 py-2 bg-surface-white border border-grey-300 rounded-lg text-sm text-ink-900 focus:outline-none focus:border-blue-600 focus:ring-1 focus:ring-blue-600"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="border border-grey-300 hover:bg-grey-100 text-ink-900 px-4 py-2 rounded-lg font-label-field text-xs font-semibold uppercase cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading}
              className="bg-blue-700 hover:bg-navy-900 text-surface-white px-5 py-2 rounded-lg font-label-field text-xs font-semibold uppercase tracking-wider transition-all shadow-sm disabled:opacity-50 cursor-pointer"
            >
              {loading ? 'Updating...' : 'Save Changes'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default function Companies() {
  const [companies, setCompanies] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [editingCompany, setEditingCompany] = useState(null);

  function load() {
    setLoading(true);
    api.get('/api/companies')
      .then((r) => setCompanies(Array.isArray(r.data?.data) ? r.data.data : Array.isArray(r.data) ? r.data : []))
      .catch((err) => console.error('Error fetching companies:', err))
      .finally(() => setLoading(false));
  }

  useEffect(() => {
    load();
  }, []);

  const [busyId, setBusyId] = useState(null);
  const [notice, setNotice] = useState(null);

  async function runAction(id, request, confirmText) {
    if (confirmText && !confirm(confirmText)) return;
    setBusyId(id);
    setNotice(null);
    try {
      const { data } = await request();
      setNotice({ ok: true, text: data.message || 'Done' });
    } catch (err) {
      setNotice({ ok: false, text: err.response?.data?.message || 'The request failed.' });
    } finally {
      setBusyId(null);
      load();
    }
  }

  const suspend = (id) => runAction(id, () => api.post(`/api/companies/${id}/suspend`),
    'Suspend this company? Its API will block all requests until it is resumed. No data is deleted.');
  const resume = (id) => runAction(id, () => api.post(`/api/companies/${id}/resume`));
  const retryProvisioning = (id) => runAction(id, () => api.post(`/api/companies/${id}/provision`));

  const activeCount = companies.filter((c) => c.status === 'active').length;
  const suspendedCount = companies.filter((c) => c.status === 'suspended').length;

  return (
    <div className="flex flex-col w-full">
      {/* Top Header */}
      <div className="bg-surface-white border-b border-grey-300 px-6 lg:px-8 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 sticky top-16 z-30 shadow-xs">
        <div>
          <div className="flex items-center gap-2">
            <span className="font-label-meta text-grey-600 uppercase text-[10px]">Tenant Management</span>
            <span className="font-label-meta text-blue-700 bg-blue-100 px-2 py-0.2 rounded font-bold text-[10px]">
              {companies.length} Total Nodes
            </span>
          </div>
          <h1 className="font-headline-md text-ink-900 tracking-tight">Partner Companies Registry</h1>
          <p className="font-body-dense text-xs text-grey-600">
            Control plane for corporate loan syndication partners and automated tenant provisioning.
          </p>
        </div>

        <button
          onClick={() => setShowModal(true)}
          className="bg-blue-700 hover:bg-navy-900 text-surface-white px-4 py-2 rounded-lg font-label-field text-xs font-semibold uppercase tracking-wider flex items-center gap-2 shadow-sm transition-all active:scale-95 cursor-pointer self-start sm:self-auto"
        >
          <span className="material-symbols-outlined text-[18px]">add_business</span>
          <span>Add Company</span>
        </button>
      </div>

      {showModal && <AddCompanyWizardModal onClose={() => setShowModal(false)} onCreated={load} />}
      {editingCompany && (
        <EditCompanyModal
          company={editingCompany}
          onClose={() => setEditingCompany(null)}
          onUpdated={load}
        />
      )}

      <div className="px-6 lg:px-8 py-6 space-y-6">
        {notice && (
          <div role="status" className={`text-xs p-3 rounded-lg border ${notice.ok ? 'bg-success-fill text-success-text border-success-text/30' : 'bg-danger-fill text-danger-text border-danger-text/30'}`}>{notice.text}</div>
        )}
        {/* Metric Overview Row */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="bg-surface-white rounded-xl border border-grey-300/80 p-5 shadow-sm flex items-center justify-between">
            <div>
              <span className="font-label-meta text-grey-600 uppercase text-[10px]">Total Corporate Partners</span>
              <div className="font-display-kpi text-ink-900 text-2xl font-bold mt-1">{companies.length}</div>
            </div>
            <div className="w-10 h-10 rounded-lg bg-blue-100 text-blue-700 flex items-center justify-center">
              <span className="material-symbols-outlined text-[22px]">domain</span>
            </div>
          </div>

          <div className="bg-surface-white rounded-xl border border-grey-300/80 p-5 shadow-sm flex items-center justify-between">
            <div>
              <span className="font-label-meta text-grey-600 uppercase text-[10px]">Active Production Pods</span>
              <div className="font-display-kpi text-success-text text-2xl font-bold mt-1">{activeCount}</div>
            </div>
            <div className="w-10 h-10 rounded-lg bg-success-fill text-success-text flex items-center justify-center">
              <span className="material-symbols-outlined text-[22px]">verified</span>
            </div>
          </div>

          <div className="bg-surface-white rounded-xl border border-grey-300/80 p-5 shadow-sm flex items-center justify-between">
            <div>
              <span className="font-label-meta text-grey-600 uppercase text-[10px]">Suspended Fleet Nodes</span>
              <div className="font-display-kpi text-danger-text text-2xl font-bold mt-1">{suspendedCount}</div>
            </div>
            <div className="w-10 h-10 rounded-lg bg-danger-fill text-danger-text flex items-center justify-center">
              <span className="material-symbols-outlined text-[22px]">pause_circle</span>
            </div>
          </div>
        </div>

        {/* Companies List */}
        {loading ? (
          <div className="flex flex-col items-center justify-center py-20 gap-3">
            <div className="w-8 h-8 border-3 border-blue-700 border-t-transparent rounded-full animate-spin" />
            <span className="font-label-meta text-grey-600 uppercase text-xs">Loading Tenant Pods...</span>
          </div>
        ) : (
          <div className="space-y-4">
            {companies.map((c) => {
              const total = c.total_applications || 0;
              const approved = c.approved_applications || 0;
              const initials = (c.name || 'CO').slice(0, 2).toUpperCase();

              return (
                <div
                  key={c.id}
                  className="bg-surface-white rounded-xl border border-grey-300/80 p-5 shadow-sm hover:shadow-md transition-shadow"
                >
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                    {/* Left: Identity */}
                    <div className="flex items-center gap-4 flex-1 min-w-0">
                      <div className="w-12 h-12 rounded-xl bg-navy-950 text-surface-white flex items-center justify-center font-table-cell-bold text-sm flex-shrink-0 shadow-xs">
                        {initials}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2.5 flex-wrap">
                          <h3 className="font-title-sm text-ink-900 text-base">{c.name}</h3>
                          <StatusBadge status={c.status === 'provisioning' ? 'pending' : c.status} label={c.status === 'provisioning' ? 'Provisioning' : undefined} />
                          {c.provisioning_status && c.provisioning_status !== 'complete' && <ProvisioningBadge value={c.provisioning_status} />}
                        </div>
                        <div className="text-xs text-grey-600 font-mono mt-1 flex items-center gap-2">
                          <span>{c.admin_email}</span>
                          <span className="text-grey-300">•</span>
                          <span className="bg-grey-100 px-2 py-0.5 rounded text-[11px] text-ink-700 font-sans">
                            {c.domain}
                          </span>
                        </div>
                      </div>
                    </div>

                    {c.status === 'provisioning' && (c.provisioning_error || c.next_action) && (
                      <div className="text-xs text-grey-600 w-full lg:w-72 break-words">
                        {c.provisioning_error && <div className="text-danger-text mb-1">{c.provisioning_error}</div>}
                        {c.next_action && <div className="font-mono">{c.next_action}</div>}
                      </div>
                    )}

                    {/* Right: Metrics & Actions */}
                    <div className="flex flex-wrap items-center gap-6 lg:gap-8 flex-shrink-0 pt-2 lg:pt-0 border-t lg:border-t-0 border-grey-300/60">
                      <div className="text-left sm:text-center">
                        <div className="font-display-kpi text-lg font-bold text-ink-900 leading-tight">
                          {c.total_customers || 0}
                        </div>
                        <div className="font-label-meta text-[10px] text-grey-600 uppercase">Borrowers</div>
                      </div>

                      <div className="text-left sm:text-center">
                        <div className="font-display-kpi text-lg font-bold text-ink-900 leading-tight">
                          {total}
                        </div>
                        <div className="font-label-meta text-[10px] text-grey-600 uppercase">Total Apps</div>
                      </div>

                      <div className="text-left sm:text-center">
                        <div className="font-display-kpi text-lg font-bold text-success-text leading-tight">
                          {approved}
                        </div>
                        <div className="font-label-meta text-[10px] text-grey-600 uppercase">Sanctioned</div>
                      </div>

                      <div className="text-left sm:text-center">
                        <div className="font-display-kpi text-lg font-bold text-warning-text leading-tight">
                          {c.pending_applications || 0}
                        </div>
                        <div className="font-label-meta text-[10px] text-grey-600 uppercase">Pending</div>
                      </div>

                      <div className="flex items-center gap-2 flex-wrap">
                        {c.status === 'active' && (
                          <>
                            <button onClick={() => setEditingCompany(c)}
                              className="text-xs px-3 py-1.5 bg-blue-100 hover:bg-blue-700 hover:text-surface-white text-blue-700 border border-blue-700/20 rounded-lg font-label-field font-semibold uppercase tracking-wider transition-colors cursor-pointer">
                              Edit Company
                            </button>
                            <button onClick={() => suspend(c.id)} disabled={busyId === c.id}
                              className="text-xs px-3 py-1.5 bg-danger-fill hover:bg-danger-text hover:text-surface-white text-danger-text border border-danger-text/20 rounded-lg font-label-field font-semibold uppercase tracking-wider transition-colors disabled:opacity-50 cursor-pointer">
                              Suspend Pod
                            </button>
                          </>
                        )}
                        {c.status === 'suspended' && (
                          <button onClick={() => resume(c.id)} disabled={busyId === c.id}
                            className="text-xs px-3 py-1.5 bg-success-fill hover:bg-success-text hover:text-surface-white text-success-text border border-success-text/20 rounded-lg font-label-field font-semibold uppercase tracking-wider transition-colors disabled:opacity-50 cursor-pointer">
                            Resume Pod
                          </button>
                        )}
                        {c.status === 'provisioning' && (
                          <button onClick={() => retryProvisioning(c.id)} disabled={busyId === c.id}
                            className="text-xs px-3 py-1.5 bg-warning-fill hover:bg-warning-text hover:text-surface-white text-warning-text border border-warning-text/20 rounded-lg font-label-field font-semibold uppercase tracking-wider transition-colors disabled:opacity-50 cursor-pointer">
                            {busyId === c.id ? 'Working...' : c.provisioning_status === 'awaiting_api' ? 'Verify API' : 'Retry provisioning'}
                          </button>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Bottom Sanction Velocity Bar */}
                  <div className="mt-4 pt-3 border-t border-grey-300/50 flex items-center gap-3">
                    <div className="flex-1 bg-grey-100 rounded-full h-1.5 overflow-hidden">
                      <div
                        className="bg-blue-600 h-full rounded-full transition-all"
                        style={{ width: total > 0 ? `${(approved / total) * 100}%` : '0%' }}
                      />
                    </div>
                    <span className="font-table-cell-bold text-xs text-grey-600">
                      {total > 0 ? Math.round((approved / total) * 100) : 0}% fleet conversion
                    </span>
                  </div>
                </div>
              );
            })}

            {companies.length === 0 && (
              <div className="bg-surface-white rounded-xl border border-dashed border-grey-300 py-16 text-center">
                <span className="material-symbols-outlined text-[48px] text-grey-600 mb-2">domain_disabled</span>
                <div className="font-title-sm text-ink-900 font-bold">No Corporate Partners Registered</div>
                <div className="font-body-dense text-grey-600 text-xs mt-1">
                  Launch the tenant provisioning wizard to deploy your first partner company cluster.
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

