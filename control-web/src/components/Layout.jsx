import { useState, useEffect } from 'react';
import { Outlet, NavLink, useNavigate } from 'react-router-dom';

const NAV = [
  { to: '/dashboard', icon: 'shield_person', label: 'Platform Tenants', tag: 'Super Admin Control' },
  { to: '/companies', icon: 'add_business',  label: 'Tenant Provisioning', tag: 'Super Admin Control' },
  { to: '/employees', icon: 'groups',        label: 'Borrowers & Loans', tag: 'Super Admin Control' },
  { to: '/loans',     icon: 'monetization_on', label: 'Loan Approvals', tag: 'Super Admin Control' },
  { to: '/audit',     icon: 'policy',        label: 'Audit & Compliance',  tag: 'Super Admin Control' },
];

export default function Layout() {
  const navigate = useNavigate();
  let admin = {};
  try {
    const raw = localStorage.getItem('admin_info');
    if (raw && raw !== 'undefined' && raw !== 'null') {
      admin = JSON.parse(raw);
    }
  } catch (e) {
    admin = {};
  }
  const initials = admin?.name?.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2) || 'SA';

  // Support session countdown simulation (5 minutes)
  const [secondsLeft, setSecondsLeft] = useState(278); // 4m 38s
  const [sessionActive, setSessionActive] = useState(true);

  useEffect(() => {
    if (!sessionActive || secondsLeft <= 0) return;
    const interval = setInterval(() => setSecondsLeft(s => (s > 0 ? s - 1 : 0)), 1000);
    return () => clearInterval(interval);
  }, [sessionActive, secondsLeft]);

  const formatTimer = (secs) => {
    const m = Math.floor(secs / 60).toString().padStart(2, '0');
    const s = (secs % 60).toString().padStart(2, '0');
    return `${m}:${s}`;
  };

  const handleSignOut = () => {
    localStorage.clear();
    navigate('/login');
  };

  return (
    <div className="min-h-screen bg-grey-100 text-ink-900 font-body-default">
      {/* Institutional Navy Fixed Sidebar */}
      <aside className="fixed left-0 top-0 h-full w-64 bg-navy-950 text-surface-white z-50 flex flex-col justify-between border-r border-navy-900 shadow-[0_4px_12px_rgba(8,43,82,0.12)]">
        <div className="flex flex-col flex-1 min-h-0">
          {/* Masthead */}
          <div className="h-16 px-space-lg flex items-center justify-between border-b border-navy-900 bg-navy-950">
            <div className="flex items-center gap-space-sm">
              <div className="w-8 h-8 rounded bg-primary-container flex items-center justify-center text-surface-white shadow-sm">
                <span className="material-symbols-outlined text-[20px]">account_balance</span>
              </div>
              <div className="flex flex-col">
                <span className="font-title-sm text-surface-white leading-none">Indi Rupee</span>
                <span className="font-label-meta text-outline-variant uppercase tracking-wider mt-0.5">Loan Platform</span>
              </div>
            </div>
          </div>

          {/* Active Portal Scope Strip */}
          <div className="p-space-md border-b border-navy-900 bg-navy-900/60">
            <div className="flex items-center justify-between mb-space-xs">
              <span className="font-label-meta text-outline-variant uppercase tracking-wider">Active Portal</span>
              <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-success-fill text-success-text uppercase">Online</span>
            </div>
            <div className="flex items-center justify-between px-space-sm py-1.5 rounded bg-navy-950 border border-navy-900">
              <div className="flex items-center gap-space-sm">
                <span className="material-symbols-outlined text-info-text text-[18px]">domain</span>
                <span className="font-table-cell-bold text-surface-white truncate max-w-[130px]">Multi-Tenant Fleet</span>
              </div>
              <span className="material-symbols-outlined text-outline-variant text-[16px]">verified</span>
            </div>
          </div>

          {/* Navigation Links */}
          <div className="flex-1 overflow-y-auto px-space-sm py-space-md space-y-space-md">
            <div className="space-y-1">
              <div className="px-space-sm py-1 font-label-meta text-outline-variant uppercase tracking-wider">
                Super Admin Control Plane
              </div>
              <nav className="space-y-1">
                {NAV.map((n) => (
                  <NavLink
                    key={n.to}
                    to={n.to}
                    className={({ isActive }) =>
                      `flex items-center gap-space-sm px-space-sm py-2.5 rounded-lg transition-colors text-sm font-medium ${
                        isActive
                          ? 'bg-blue-700 text-surface-white font-semibold shadow-sm'
                          : 'text-outline-variant hover:bg-navy-900 hover:text-surface-white'
                      }`
                    }
                  >
                    <span className="material-symbols-outlined text-[19px]">{n.icon}</span>
                    <span>{n.label}</span>
                  </NavLink>
                ))}
              </nav>
            </div>
          </div>
        </div>

        {/* User Card in Footer */}
        <div className="p-space-md border-t border-navy-900 bg-navy-950">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-space-sm min-w-0">
              <div className="w-8 h-8 rounded-full bg-blue-700 flex items-center justify-center font-table-cell-bold text-surface-white text-xs flex-shrink-0">
                {initials}
              </div>
              <div className="flex flex-col min-w-0">
                <span className="font-table-cell-bold text-surface-white leading-tight truncate">
                  {admin.name || 'Master Admin'}
                </span>
                <span className="font-label-meta text-outline-variant truncate">Super Administrator</span>
              </div>
            </div>
            <button
              onClick={handleSignOut}
              className="text-outline-variant hover:text-danger-text transition-colors p-1.5 rounded hover:bg-navy-900"
              title="Sign Out"
            >
              <span className="material-symbols-outlined text-[20px]">logout</span>
            </button>
          </div>
        </div>
      </aside>

      {/* Main Layout Area */}
      <div className="pl-64">
        {/* Fixed Header */}
        <header className="fixed top-0 left-64 right-0 h-16 bg-surface-white border-b border-grey-300 z-40 flex items-center justify-between px-gutter shadow-[0_1px_8px_rgba(8,43,82,0.04)]">
          <div className="flex items-center gap-space-md">
            <div className="flex items-center gap-2">
              <span className="font-headline-md text-ink-900 font-bold">Indi Rupee</span>
              <span className="text-grey-600 text-xs px-2 py-0.5 rounded bg-grey-100 font-mono">v1.0.0</span>
            </div>
            <div className="h-5 w-px bg-grey-300" />
            <div className="flex items-center gap-space-sm">
              <span className="px-2.5 py-1 rounded bg-blue-100 text-info-text border border-blue-600/20 font-label-meta font-semibold uppercase tracking-wide">
                T-ID: IND-SYND-4491
              </span>
              <span className="px-2.5 py-1 rounded bg-success-fill text-success-text border border-success-text/20 font-label-meta font-semibold uppercase flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-success-text animate-pulse" />
                PROD-IN-SOUTH-1
              </span>
            </div>
          </div>

          <div className="flex items-center gap-space-md">
            {sessionActive && (
              <div className="hidden lg:flex items-center px-space-md py-1.5 rounded bg-warning-fill border border-warning-text/30 gap-space-sm">
                <span className="material-symbols-outlined text-warning-text text-[18px]">timer</span>
                <span className="font-label-meta text-warning-text font-semibold uppercase tracking-wide">
                  Support Session: {formatTimer(secondsLeft)}
                </span>
                <button
                  onClick={() => setSessionActive(false)}
                  className="font-label-meta text-navy-950 font-semibold underline hover:text-danger-text transition-colors ml-1 cursor-pointer"
                >
                  End
                </button>
              </div>
            )}

            <div className="flex items-center gap-space-sm">
              <button
                className="w-9 h-9 rounded border border-grey-300 flex items-center justify-center text-ink-700 hover:bg-grey-100 hover:text-ink-900 transition-colors"
                title="System Notifications"
              >
                <span className="material-symbols-outlined text-[20px]">notifications</span>
              </button>
              <button
                className="w-9 h-9 rounded border border-grey-300 flex items-center justify-center text-ink-700 hover:bg-grey-100 hover:text-ink-900 transition-colors"
                title="Platform Documentation"
                onClick={() => window.open('https://stitch.withgoogle.com', '_blank')}
              >
                <span className="material-symbols-outlined text-[20px]">help_outline</span>
              </button>
            </div>

            <div className="h-5 w-px bg-grey-300" />
            <div className="w-8 h-8 rounded-full bg-blue-700 flex items-center justify-center text-surface-white font-bold text-xs">
              {initials}
            </div>
          </div>
        </header>

        {/* Content Outlet */}
        <main className="w-full pt-16 bg-grey-100 min-h-screen">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
