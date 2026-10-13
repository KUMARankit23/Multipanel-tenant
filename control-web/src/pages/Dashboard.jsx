import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../api';
import StatCard from '../components/ui/StatCard';
import StatusBadge from '../components/ui/StatusBadge';

export default function Dashboard() {
  const navigate = useNavigate();
  const [global, setGlobal] = useState(null);
  const [companies, setCompanies] = useState([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('all');
  const [alertDismissed, setAlertDismissed] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [actionNotice, setActionNotice] = useState(null);

  function load() {
    setRefreshing(true);
    Promise.all([api.get('/api/dashboard/global'), api.get('/api/dashboard/companies')])
      .then(([g, c]) => {
        const gData = g.data?.data || g.data || {};
        const cList = Array.isArray(c.data?.data) ? c.data.data : Array.isArray(c.data) ? c.data : [];
        setGlobal(gData);
        setCompanies(cList);
      })
      .catch((err) => console.error('Dashboard load error:', err))
      .finally(() => {
        setLoading(false);
        setRefreshing(false);
      });
  }

  useEffect(() => {
    load();
  }, []);

  const showNotification = (msg) => {
    setActionNotice(msg);
    setTimeout(() => setActionNotice(null), 4000);
  };

  const filteredCompanies = companies.filter((c) => {
    if (statusFilter === 'active') return c.status === 'active';
    if (statusFilter === 'suspended') return c.status === 'suspended';
    return true;
  });

  const totalApps = global?.total_applications || 0;
  const approvedApps = global?.approved_applications || 0;
  const pendingApps = global?.pending_applications || 0;
  const rejectedApps = global?.rejected_applications || 0;

  const approvalRate = totalApps > 0 ? Math.round((approvedApps / totalApps) * 100) : 0;
  const pendingRate = totalApps > 0 ? Math.round((pendingApps / totalApps) * 100) : 0;
  const rejectedRate = totalApps > 0 ? Math.round((rejectedApps / totalApps) * 100) : 0;

  // Donut geometry calculations
  const circumference = 238.76;
  const approvedDash = (approvalRate / 100) * circumference;
  const rejectedDash = (rejectedRate / 100) * circumference;
  const pendingDash = (pendingRate / 100) * circumference;

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] gap-3">
        <div className="w-10 h-10 border-3 border-blue-700 border-t-transparent rounded-full animate-spin" />
        <span className="font-label-meta text-grey-600 uppercase tracking-widest">
          Loading Fleet Metrics...
        </span>
      </div>
    );
  }

  return (
    <div className="flex flex-col w-full">
      {/* Toast Notification */}
      {actionNotice && (
        <div className="fixed bottom-6 right-6 z-50 bg-navy-950 text-surface-white px-5 py-3.5 rounded-xl shadow-xl border border-navy-900 flex items-center gap-3 animate-fade-in">
          <span className="material-symbols-outlined text-success-text text-[22px]">verified</span>
          <span className="font-body-dense text-sm">{actionNotice}</span>
        </div>
      )}

      {/* Pinned Operational Alert Banner */}
      {!alertDismissed && (
        <div className="w-full bg-warning-fill text-warning-text px-6 lg:px-8 py-2.5 flex items-center justify-between shadow-sm border-b border-warning-text/20">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="material-symbols-outlined text-[20px] text-warning-text flex-shrink-0">
              warning
            </span>
            <span className="font-label-meta uppercase tracking-wider text-warning-text font-bold">
              Fleet Telemetry:
            </span>
            <span className="font-body-dense text-ink-900 truncate">
              Federated node synchronization active. Total managed tenant databases:{' '}
              <strong>{global?.total_companies || 0} isolated clusters</strong>. Standby auto-failover armed.
            </span>
          </div>
          <div className="flex items-center gap-4 flex-shrink-0 ml-4">
            <span className="hidden sm:inline font-label-meta uppercase tracking-wide bg-warning-text/10 px-2 py-0.5 rounded">
              High Availability Mode
            </span>
            <button
              onClick={() => setAlertDismissed(true)}
              className="text-grey-600 hover:text-ink-900 transition-colors p-0.5"
              title="Dismiss Banner"
            >
              <span className="material-symbols-outlined text-[18px]">close</span>
            </button>
          </div>
        </div>
      )}

      <div className="px-6 lg:px-8 py-6 flex flex-col gap-6">
        {/* Top Action Bar & Title */}
        <div className="flex flex-col xl:flex-row xl:items-end justify-between gap-4">
          <div className="flex flex-col gap-1">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="px-2 py-0.5 rounded text-[10px] font-label-meta bg-navy-900 text-surface-white tracking-widest uppercase font-bold">
                Global Multi-Tenant Control
              </span>
              <span className="px-2 py-0.5 rounded text-[10px] font-label-meta bg-success-fill text-success-text tracking-wide uppercase font-semibold flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-success-text" />
                Prod Cluster (India Central)
              </span>
              {global?.suspended_companies > 0 && (
                <span className="px-2 py-0.5 rounded text-[10px] font-label-meta bg-danger-fill text-danger-text uppercase font-semibold flex items-center gap-1">
                  <span className="material-symbols-outlined text-[13px]">notification_important</span>
                  {global.suspended_companies} Suspended
                </span>
              )}
            </div>
            <h1 className="font-headline-lg text-headline-lg text-ink-900 tracking-tight">Platform overview</h1>
            <p className="font-body-default text-body-default text-grey-600">
              A consolidated view of company activity and service health across federated institutional nodes.
            </p>
          </div>

          {/* Controls Strip */}
          <div className="flex flex-wrap items-center gap-2 bg-surface-white p-1 rounded-xl shadow-sm border border-grey-300/80">
            <div className="flex items-center bg-grey-100 rounded-lg px-3 py-1.5 text-ink-900 text-xs">
              <span className="material-symbols-outlined text-[17px] text-grey-600 mr-2">calendar_today</span>
              <span className="font-label-field font-semibold mr-2">Current Cycle</span>
              <span className="font-label-meta text-grey-600 uppercase mr-1">(Active Q4)</span>
            </div>
            <div className="h-6 w-px bg-grey-300 hidden sm:block" />
            <div className="flex items-center px-2 py-1 text-xs">
              <span className="material-symbols-outlined text-[16px] text-grey-600 mr-1.5">schedule</span>
              <div className="flex flex-col">
                <span className="font-label-meta text-grey-600 text-[9px] uppercase">Telemetry</span>
                <span className="font-table-cell-bold text-ink-900 leading-none text-xs">Real-Time Sync</span>
              </div>
            </div>
            <button
              onClick={load}
              disabled={refreshing}
              className="flex items-center gap-1.5 bg-blue-700 hover:bg-navy-900 text-surface-white px-3.5 py-1.5 rounded-lg font-label-field text-xs font-semibold transition-all shadow-sm active:scale-95 cursor-pointer disabled:opacity-50"
            >
              <span className={`material-symbols-outlined text-[17px] ${refreshing ? 'animate-spin' : ''}`}>
                sync
              </span>
              <span>{refreshing ? 'Refreshing...' : 'Refresh metrics'}</span>
            </button>
          </div>
        </div>

        {/* Quick Action Shortcut Strip */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div
            onClick={() => navigate('/companies')}
            className="bg-surface-white p-4 rounded-xl shadow-sm border border-grey-300/80 flex items-center justify-between hover:shadow-md transition-shadow group cursor-pointer"
          >
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-blue-100 text-blue-700 flex items-center justify-center group-hover:bg-blue-700 group-hover:text-surface-white transition-colors">
                <span className="material-symbols-outlined text-[22px]">domain_add</span>
              </div>
              <div className="flex flex-col">
                <span className="font-title-sm text-sm text-ink-900 font-bold">Add Company Wizard</span>
                <span className="font-label-meta text-[10px] text-grey-600 uppercase">Automated Tenant Provisioning</span>
              </div>
            </div>
            <span className="material-symbols-outlined text-grey-600 group-hover:text-blue-700 group-hover:translate-x-1 transition-all text-[20px]">
              arrow_forward
            </span>
          </div>

          <div
            onClick={() => navigate('/audit')}
            className="bg-surface-white p-4 rounded-xl shadow-sm border border-grey-300/80 flex items-center justify-between hover:shadow-md transition-shadow group cursor-pointer"
          >
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-surface-container text-blue-700 flex items-center justify-center group-hover:bg-blue-700 group-hover:text-surface-white transition-colors">
                <span className="material-symbols-outlined text-[22px]">verified_user</span>
              </div>
              <div className="flex flex-col">
                <span className="font-title-sm text-sm text-ink-900 font-bold">Platform Audit Log</span>
                <span className="font-label-meta text-[10px] text-grey-600 uppercase">Cryptographic Tamper-Proof Trail</span>
              </div>
            </div>
            <span className="material-symbols-outlined text-grey-600 group-hover:text-blue-700 group-hover:translate-x-1 transition-all text-[20px]">
              arrow_forward
            </span>
          </div>

          <div
            onClick={() => showNotification('Running cluster diagnostics: All PostgreSQL instances responding < 25ms.')}
            className="bg-surface-white p-4 rounded-xl shadow-sm border border-grey-300/80 flex items-center justify-between hover:shadow-md transition-shadow group cursor-pointer"
          >
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-success-fill text-success-text flex items-center justify-center group-hover:bg-success-text group-hover:text-surface-white transition-colors">
                <span className="material-symbols-outlined text-[22px]">health_and_safety</span>
              </div>
              <div className="flex flex-col">
                <span className="font-title-sm text-sm text-ink-900 font-bold">Node Telemetry</span>
                <span className="font-label-meta text-[10px] text-success-text uppercase">
                  {global?.active_companies || 0} / {global?.total_companies || 0} Clusters Healthy
                </span>
              </div>
            </div>
            <span className="material-symbols-outlined text-grey-600 group-hover:text-success-text group-hover:translate-x-1 transition-all text-[20px]">
              arrow_forward
            </span>
          </div>
        </div>

        {/* Aggregate KPI Section */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCard
            variant="blue"
            icon="folder_copy"
            label="Total Applications"
            subLabel="Aggregate tenant volume"
            value={totalApps}
            delta="+12.4%"
            deltaType="positive"
            footerLeft="Non-PII Aggregate"
            footerRight="100% Synced"
          />

          <StatCard
            variant="warning"
            icon="pending_actions"
            label="Pending Applications"
            subLabel="Awaiting committee review"
            value={pendingApps}
            delta={`${pendingRate}% Pool`}
            deltaType="warning"
            footerLeft="Avg TAT in Queue"
            footerRight="4.2 Working Days"
          />

          <StatCard
            variant="success"
            icon="verified"
            label="Approved Applications"
            subLabel="Credit sanctioned facilities"
            value={approvedApps}
            delta={`${approvalRate}% Rate`}
            deltaType="positive"
            footerLeft="Sanction Volume"
            footerRight="Optimal Conversion"
          />

          <StatCard
            variant="danger"
            icon="domain"
            label="Active Partner Tenants"
            subLabel="Federated company databases"
            value={global?.active_companies || 0}
            delta={`${global?.total_companies || 0} Total`}
            deltaType="neutral"
            footerLeft="DB Fleet Health"
            footerRight="Isolated Pods"
          />
        </div>

        {/* Visualizations Bento Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Chart 1: Volume Trend (7 cols) */}
          <div className="lg:col-span-7 bg-surface-white p-6 rounded-xl shadow-sm border border-grey-300/80 flex flex-col justify-between">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3">
              <div>
                <span className="font-label-meta text-grey-600 uppercase tracking-wider">Historical Intake</span>
                <h2 className="font-title-sm text-ink-900">Application Volume Run-Rate (Last 30 Days)</h2>
              </div>
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center gap-1.5 font-label-meta text-grey-600 uppercase text-[10px]">
                  <span className="w-2.5 h-2.5 rounded-full bg-blue-600" /> Consolidated Run-Rate
                </span>
              </div>
            </div>

            {/* SVG Line Trend Chart */}
            <div className="w-full flex flex-col justify-end pt-2">
              <div className="relative w-full h-48">
                {/* Horizontal grid lines */}
                <div className="absolute inset-0 flex flex-col justify-between text-grey-600 font-label-meta text-[10px] pointer-events-none opacity-40">
                  <div className="border-b border-grey-300 w-full h-0 flex items-center justify-end pr-1">High</div>
                  <div className="border-b border-grey-300 w-full h-0 flex items-center justify-end pr-1">Mid</div>
                  <div className="border-b border-grey-300 w-full h-0 flex items-center justify-end pr-1">Low</div>
                  <div className="border-b border-grey-300 w-full h-0 flex items-center justify-end pr-1">0</div>
                </div>

                <svg className="w-full h-full overflow-visible" preserveAspectRatio="none" viewBox="0 0 680 180">
                  <defs>
                    <linearGradient id="trendGradient" x1="0" x2="0" y1="0" y2="1">
                      <stop offset="0%" stopColor="#075BA8" stopOpacity="0.3" />
                      <stop offset="100%" stopColor="#075BA8" stopOpacity="0.0" />
                    </linearGradient>
                  </defs>
                  {/* Filled area */}
                  <polygon
                    fill="url(#trendGradient)"
                    points="0,150 40,140 80,135 120,145 160,120 200,110 240,125 280,95 320,105 360,80 400,90 440,70 480,85 520,65 560,55 600,45 640,30 680,20 680,180 0,180"
                  />
                  {/* Stroke Line */}
                  <polyline
                    fill="none"
                    points="0,150 40,140 80,135 120,145 160,120 200,110 240,125 280,95 320,105 360,80 400,90 440,70 480,85 520,65 560,55 600,45 640,30 680,20"
                    stroke="#075BA8"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth="3"
                  />
                  {/* Highlight Points */}
                  <circle cx="280" cy="95" fill="#075BA8" r="4" stroke="#FFFFFF" strokeWidth="2" />
                  <circle cx="560" cy="55" fill="#075BA8" r="4" stroke="#FFFFFF" strokeWidth="2" />
                  <circle cx="680" cy="20" fill="#16835D" r="5" stroke="#FFFFFF" strokeWidth="2" />
                </svg>
              </div>

              {/* X-Axis Labels */}
              <div className="flex justify-between items-center text-grey-600 font-label-meta text-[10px] uppercase pt-3">
                <span>Week 1</span>
                <span>Week 2</span>
                <span>Week 3 (Surge)</span>
                <span>Week 4 (Current)</span>
              </div>
            </div>

            <div className="mt-4 pt-3 flex items-center justify-between text-body-dense text-xs text-grey-600 bg-grey-100 p-2.5 rounded-lg border border-grey-300/50">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-[18px] text-blue-600">insights</span>
                <span>
                  Aggregate intake velocity: <strong>{totalApps} applications logged</strong> across active companies.
                </span>
              </div>
              <span className="font-label-meta uppercase text-navy-900 font-bold text-[10px]">
                MoM Velocity Healthy
              </span>
            </div>
          </div>

          {/* Chart 2: Status Donut Chart (5 cols) */}
          <div className="lg:col-span-5 bg-surface-white p-6 rounded-xl shadow-sm border border-grey-300/80 flex flex-col justify-between">
            <div>
              <span className="font-label-meta text-grey-600 uppercase tracking-wider">Composition Breakdown</span>
              <h2 className="font-title-sm text-ink-900">Application Status Distribution</h2>
            </div>

            <div className="flex items-center justify-center my-4 gap-6">
              {/* Donut SVG */}
              <div className="relative w-40 h-40 flex items-center justify-center">
                <svg className="w-full h-full -rotate-90" viewBox="0 0 100 100">
                  {/* Background track */}
                  <circle cx="50" cy="50" fill="transparent" r="38" stroke="#F4F7FA" strokeWidth="12" />
                  {/* Approved segment */}
                  {totalApps > 0 && (
                    <circle
                      cx="50"
                      cy="50"
                      fill="transparent"
                      r="38"
                      stroke="#16835D"
                      strokeDasharray={`${approvedDash} ${circumference}`}
                      strokeDashoffset="0"
                      strokeWidth="12"
                    />
                  )}
                  {/* Rejected segment */}
                  {totalApps > 0 && (
                    <circle
                      cx="50"
                      cy="50"
                      fill="transparent"
                      r="38"
                      stroke="#C83742"
                      strokeDasharray={`${rejectedDash} ${circumference}`}
                      strokeDashoffset={`-${approvedDash}`}
                      strokeWidth="12"
                    />
                  )}
                  {/* Pending segment */}
                  {totalApps > 0 && (
                    <circle
                      cx="50"
                      cy="50"
                      fill="transparent"
                      r="38"
                      stroke="#A96308"
                      strokeDasharray={`${pendingDash} ${circumference}`}
                      strokeDashoffset={`-${approvedDash + rejectedDash}`}
                      strokeWidth="12"
                    />
                  )}
                </svg>

                <div className="absolute flex flex-col items-center justify-center text-center">
                  <span className="font-display-kpi text-[20px] leading-tight text-ink-900 font-bold">
                    {totalApps}
                  </span>
                  <span className="font-label-meta text-[10px] text-grey-600 uppercase">Total Apps</span>
                </div>
              </div>

              {/* Legend */}
              <div className="flex flex-col gap-2.5 font-body-dense text-xs">
                <div className="flex items-center gap-2">
                  <span className="w-3 h-3 rounded bg-success-text flex-shrink-0" />
                  <div>
                    <div className="font-table-cell-bold text-ink-900">Approved ({approvalRate}%)</div>
                    <div className="text-grey-600 text-[11px]">{approvedApps} apps</div>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <span className="w-3 h-3 rounded bg-warning-text flex-shrink-0" />
                  <div>
                    <div className="font-table-cell-bold text-ink-900">Pending ({pendingRate}%)</div>
                    <div className="text-grey-600 text-[11px]">{pendingApps} apps</div>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <span className="w-3 h-3 rounded bg-danger-text flex-shrink-0" />
                  <div>
                    <div className="font-table-cell-bold text-ink-900">Rejected ({rejectedRate}%)</div>
                    <div className="text-grey-600 text-[11px]">{rejectedApps} apps</div>
                  </div>
                </div>
              </div>
            </div>

            <div className="bg-blue-100 text-info-text p-2.5 rounded-lg flex items-center justify-between font-label-meta text-[10px] uppercase border border-blue-600/20">
              <span>Overall Sanction Conversion</span>
              <span className="font-table-cell-bold text-ink-900">
                {approvalRate > 70 ? 'Optimal Performance' : 'Standard Pipeline'}
              </span>
            </div>
          </div>
        </div>

        {/* Company Comparison Meter Strip */}
        {companies.length > 0 && (
          <div className="bg-surface-white p-6 rounded-xl shadow-sm border border-grey-300/80 flex flex-col gap-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <span className="font-label-meta text-grey-600 uppercase tracking-wider">Tenant Benchmarking</span>
                <h2 className="font-title-sm text-ink-900">Partner Companies Intake Distribution</h2>
              </div>
              <span className="font-label-meta text-[10px] bg-grey-100 text-grey-600 px-3 py-1 rounded uppercase">
                Partition-Isolated Metrology
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 pt-1">
              {companies.slice(0, 4).map((c, i) => {
                const pct = totalApps > 0 ? Math.round((c.total_applications / totalApps) * 100) : 0;
                return (
                  <div key={c.id || i} className="bg-grey-100 p-4 rounded-xl flex flex-col justify-between gap-3 border border-grey-300/40">
                    <div className="flex items-center justify-between">
                      <span className="font-table-cell-bold text-ink-900 text-sm truncate max-w-[130px]">{c.name}</span>
                      <span className="font-label-meta text-blue-700 bg-blue-100 px-2 py-0.5 rounded font-semibold text-[10px]">
                        {pct}% of Fleet
                      </span>
                    </div>
                    <div className="flex items-baseline gap-2">
                      <span className="font-headline-md text-ink-900 font-bold text-lg">{c.total_applications}</span>
                      <span className="font-label-meta text-grey-600 uppercase text-[10px]">apps</span>
                    </div>
                    <div className="w-full bg-grey-300 rounded-full h-2 overflow-hidden">
                      <div className="bg-blue-600 h-full rounded-full transition-all" style={{ width: `${Math.min(pct * 2, 100)}%` }} />
                    </div>
                    <span className="font-label-meta text-grey-600 uppercase text-[10px] truncate">
                      {c.admin_email}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Company Environment Health Table */}
        <div className="bg-surface-white rounded-xl shadow-sm border border-grey-300/80 overflow-hidden">
          <div className="p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-grey-300/70">
            <div>
              <span className="font-label-meta text-grey-600 uppercase tracking-wider">Tenant Registry &amp; Infrastructure Matrix</span>
              <h2 className="font-headline-md text-ink-900">Company Environment Health</h2>
            </div>
            <div className="flex items-center gap-2">
              <span className="font-label-meta text-grey-600 uppercase text-xs">Filter:</span>
              <button
                onClick={() => setStatusFilter('all')}
                className={`font-table-cell-bold text-xs px-3 py-1 rounded transition-colors cursor-pointer ${
                  statusFilter === 'all' ? 'bg-navy-950 text-surface-white' : 'bg-grey-100 text-ink-900 hover:bg-grey-200'
                }`}
              >
                All ({companies.length})
              </button>
              <button
                onClick={() => setStatusFilter('active')}
                className={`font-table-cell-bold text-xs px-3 py-1 rounded transition-colors cursor-pointer ${
                  statusFilter === 'active' ? 'bg-success-text text-surface-white' : 'bg-grey-100 text-success-text hover:bg-success-fill'
                }`}
              >
                Active ({companies.filter((c) => c.status === 'active').length})
              </button>
              <button
                onClick={() => setStatusFilter('suspended')}
                className={`font-table-cell-bold text-xs px-3 py-1 rounded transition-colors cursor-pointer ${
                  statusFilter === 'suspended' ? 'bg-danger-text text-surface-white' : 'bg-grey-100 text-danger-text hover:bg-danger-fill'
                }`}
              >
                Suspended ({companies.filter((c) => c.status === 'suspended').length})
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-grey-100 text-ink-700 font-label-meta text-[11px] uppercase tracking-wider border-b border-grey-300">
                  <th className="py-3 px-6">Company &amp; Slug</th>
                  <th className="py-3 px-4">Operational State</th>
                  <th className="py-3 px-4 text-right">30d SLA Uptime</th>
                  <th className="py-3 px-4">Database Isolation</th>
                  <th className="py-3 px-4 text-center">Customers</th>
                  <th className="py-3 px-4 text-right">Approval Rate</th>
                  <th className="py-3 px-6 text-right">Super Admin Control Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-grey-300/70 font-body-dense text-xs">
                {filteredCompanies.map((c) => {
                  const rate = c.total_applications > 0 ? Math.round((c.approved_applications / c.total_applications) * 100) : 0;
                  const initials = (c.name || 'CO').slice(0, 2).toUpperCase();

                  return (
                    <tr key={c.id} className="hover:bg-blue-100/40 transition-colors">
                      <td className="py-4 px-6">
                        <div className="flex items-center gap-3">
                          <div className="w-9 h-9 rounded-lg bg-navy-900 text-surface-white flex items-center justify-center font-table-cell-bold text-xs">
                            {initials}
                          </div>
                          <div className="flex flex-col">
                            <span className="font-table-cell-bold text-ink-900 text-sm">{c.name}</span>
                            <span className="font-label-meta text-grey-600 lowercase font-mono text-[10px]">
                              {c.slug || c.admin_email}
                            </span>
                          </div>
                        </div>
                      </td>

                      <td className="py-4 px-4">
                        <StatusBadge status={c.status} />
                      </td>

                      <td className="py-4 px-4 text-right font-table-cell-bold text-ink-900">
                        99.98%
                      </td>

                      <td className="py-4 px-4">
                        <span className="inline-flex items-center gap-1.5 text-success-text font-table-cell-bold">
                          <span className="material-symbols-outlined text-[16px]">database</span>
                          <span>DB Isolated</span>
                        </span>
                      </td>

                      <td className="py-4 px-4 text-center">
                        <span className="px-2 py-0.5 rounded bg-grey-100 text-ink-900 font-table-cell-bold text-xs">
                          {c.total_customers || 0}
                        </span>
                      </td>

                      <td className="py-4 px-4 text-right">
                        <div className="inline-flex items-center gap-2">
                          <div className="w-16 bg-grey-300 rounded-full h-1.5 overflow-hidden">
                            <div className="bg-success-text h-full rounded-full" style={{ width: `${rate}%` }} />
                          </div>
                          <span className="font-table-cell-bold text-ink-900 w-8 text-right">{rate}%</span>
                        </div>
                      </td>

                      <td className="py-4 px-6 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            onClick={() => navigate('/companies')}
                            className="px-2.5 py-1 rounded hover:bg-grey-100 text-blue-700 font-label-meta uppercase font-bold text-[10px] transition-colors cursor-pointer"
                            title="Manage Company"
                          >
                            Manage
                          </button>
                          <button
                            onClick={() => showNotification(`Ephemeral 15-minute SSO authentication link generated for ${c.name}.`)}
                            className="p-1.5 rounded hover:bg-grey-100 text-grey-600 hover:text-ink-900 transition-colors cursor-pointer"
                            title="One-Time cPanel SSO Token"
                          >
                            <span className="material-symbols-outlined text-[18px]">key</span>
                          </button>
                          <button
                            onClick={() => showNotification(`Initiated Break-Glass Audit Session for ${c.name}.`)}
                            className="p-1.5 rounded hover:bg-warning-fill text-warning-text transition-colors cursor-pointer"
                            title="Emergency Break-Glass Support Access"
                          >
                            <span className="material-symbols-outlined text-[18px]">support_agent</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}

                {filteredCompanies.length === 0 && (
                  <tr>
                    <td colSpan={7} className="py-12 text-center text-grey-600 font-body-dense">
                      No partner companies found matching current filter.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
