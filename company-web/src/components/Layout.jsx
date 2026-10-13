import { Outlet, NavLink, useNavigate } from 'react-router-dom';

export default function Layout() {
  const navigate = useNavigate();
  let user = {};
  try {
    const raw = localStorage.getItem('user');
    if (raw && raw !== 'undefined' && raw !== 'null') {
      user = JSON.parse(raw);
    }
  } catch (e) {
    user = {};
  }
  const isStaff = ['company_admin', 'manager', 'officer', 'viewer'].includes(user.role);
  const isAdmin = user.role === 'company_admin';
  const companyName = import.meta.env.VITE_COMPANY_NAME || 'Bharat Enterprise Partner';
  const initials = user.name?.split(' ').map((n) => n[0]).join('').toUpperCase().slice(0, 2) || 'US';

  const NAV = [
    { to: '/dashboard',    icon: 'dashboard',   label: 'Portal Dashboard', show: true },
    { to: '/applications', icon: 'lan',         label: isStaff ? 'Underwriting Pipeline' : 'My Facility Requests', show: true },
    { to: '/employees',    icon: 'badge',       label: 'Employee Roster', show: isStaff },
    { to: '/reports',      icon: 'monitoring',  label: 'Portfolio Reports', show: isStaff },
    { to: '/audit',        icon: 'policy',      label: 'Tenant Audit Vault', show: isAdmin },
  ];

  const ROLE_CONFIG = {
    company_admin: { label: 'Company Admin', bg: 'bg-blue-100', text: 'text-blue-700' },
    manager:       { label: 'Credit Manager', bg: 'bg-navy-900', text: 'text-surface-white' },
    officer:       { label: 'Loan Underwriter', bg: 'bg-warning-fill', text: 'text-warning-text' },
    viewer:        { label: 'Audit Viewer', bg: 'bg-grey-100', text: 'text-grey-600' },
    customer:      { label: 'Corporate Borrower', bg: 'bg-success-fill', text: 'text-success-text' },
  };

  const currentRole = ROLE_CONFIG[user.role] || { label: user.role || 'Staff', bg: 'bg-grey-100', text: 'text-ink-900' };

  const handleSignOut = () => {
    localStorage.clear();
    navigate('/login');
  };

  return (
    <div className="min-h-screen bg-grey-100 text-ink-900 font-body-default">
      {/* Fixed Institutional Navy Sidebar */}
      <aside className="fixed left-0 top-0 h-full w-64 bg-navy-950 text-surface-white z-50 flex flex-col justify-between border-r border-navy-900 shadow-[0_4px_12px_rgba(8,43,82,0.12)]">
        <div className="flex flex-col flex-1 min-h-0">
          {/* Masthead */}
          <div className="h-16 px-space-lg flex items-center justify-between border-b border-navy-900 bg-navy-950">
            <div className="flex items-center gap-space-sm">
              <div className="w-8 h-8 rounded bg-primary-container flex items-center justify-center text-surface-white shadow-sm">
                <span className="material-symbols-outlined text-[20px]">account_balance</span>
              </div>
              <div className="flex flex-col min-w-0">
                <span className="font-title-sm text-surface-white leading-none truncate max-w-[140px]">
                  {companyName}
                </span>
                <span className="font-label-meta text-outline-variant uppercase text-[10px] tracking-wider mt-0.5">
                  {isStaff ? 'Institutional Staff Portal' : 'Borrower Loan Portal'}
                </span>
              </div>
            </div>
          </div>

          {/* Active Tenant Context Bar */}
          <div className="p-space-md border-b border-navy-900 bg-navy-900/60">
            <div className="flex items-center justify-between mb-space-xs">
              <span className="font-label-meta text-outline-variant uppercase tracking-wider text-[10px]">
                Isolation Scope
              </span>
              <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-success-fill text-success-text uppercase">
                Isolated
              </span>
            </div>
            <div className="flex items-center justify-between px-space-sm py-1.5 rounded bg-navy-950 border border-navy-900">
              <div className="flex items-center gap-space-sm">
                <span className="material-symbols-outlined text-info-text text-[18px]">dns</span>
                <span className="font-table-cell-bold text-surface-white truncate max-w-[130px] text-xs">
                  Dedicated Tenant Pod
                </span>
              </div>
              <span className="material-symbols-outlined text-outline-variant text-[16px]">lock</span>
            </div>
          </div>

          {/* Nav Items */}
          <div className="flex-1 overflow-y-auto px-space-sm py-space-md space-y-1">
            <div className="px-space-sm py-1 font-label-meta text-outline-variant uppercase tracking-wider text-[10px]">
              {isStaff ? 'Credit & Underwriting' : 'Borrower Workspace'}
            </div>
            <nav className="space-y-1">
              {NAV.filter((n) => n.show).map((n) => (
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

        {/* User Card */}
        <div className="p-space-md border-t border-navy-900 bg-navy-950">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-space-sm min-w-0">
              <div className="w-8 h-8 rounded-full bg-blue-700 flex items-center justify-center font-table-cell-bold text-surface-white text-xs flex-shrink-0">
                {initials}
              </div>
              <div className="flex flex-col min-w-0">
                <span className="font-table-cell-bold text-surface-white leading-tight truncate text-xs">
                  {user.name || 'User'}
                </span>
                <span className="font-label-meta text-outline-variant text-[10px] truncate">
                  {currentRole.label}
                </span>
              </div>
            </div>
            <button
              onClick={handleSignOut}
              className="text-outline-variant hover:text-danger-text transition-colors p-1.5 rounded hover:bg-navy-900 cursor-pointer"
              title="Sign Out"
            >
              <span className="material-symbols-outlined text-[20px]">logout</span>
            </button>
          </div>
        </div>
      </aside>

      {/* Main Container */}
      <div className="pl-64">
        {/* Fixed Header */}
        <header className="fixed top-0 left-64 right-0 h-16 bg-surface-white border-b border-grey-300 z-40 flex items-center justify-between px-gutter shadow-[0_1px_8px_rgba(8,43,82,0.04)]">
          <div className="flex items-center gap-space-md">
            <div className="flex items-center gap-2">
              <span className="font-headline-md text-ink-900 font-bold">{companyName}</span>
              <span className="text-grey-600 text-xs px-2 py-0.5 rounded bg-grey-100 font-mono">Tenant Portal</span>
            </div>
            <div className="h-5 w-px bg-grey-300" />
            <div className="flex items-center gap-space-sm">
              <span className={`px-2.5 py-0.5 rounded font-label-meta text-[11px] font-bold uppercase tracking-wide ${currentRole.bg} ${currentRole.text}`}>
                {currentRole.label}
              </span>
              <span className="px-2.5 py-0.5 rounded bg-success-fill text-success-text border border-success-text/20 font-label-meta font-semibold uppercase text-[10px] flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-success-text" />
                Live Session
              </span>
            </div>
          </div>

          <div className="flex items-center gap-space-md">
            <div className="flex items-center gap-space-sm">
              <button
                className="w-9 h-9 rounded border border-grey-300 flex items-center justify-center text-ink-700 hover:bg-grey-100 hover:text-ink-900 transition-colors cursor-pointer"
                title="Notifications"
              >
                <span className="material-symbols-outlined text-[20px]">notifications</span>
              </button>
              <button
                className="w-9 h-9 rounded border border-grey-300 flex items-center justify-center text-ink-700 hover:bg-grey-100 hover:text-ink-900 transition-colors cursor-pointer"
                title="Documentation"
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
