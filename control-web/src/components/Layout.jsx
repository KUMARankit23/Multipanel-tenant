import { Outlet, NavLink, useNavigate } from 'react-router-dom';

const NAV = [
  { to: '/dashboard', icon: '📊', label: 'Dashboard' },
  { to: '/companies', icon: '🏢', label: 'Companies' },
  { to: '/audit',     icon: '📋', label: 'Audit Log' },
];

export default function Layout() {
  const navigate = useNavigate();
  const admin = JSON.parse(localStorage.getItem('admin_info') || '{}');
  const initials = admin.name?.split(' ').map(n => n[0]).join('').toUpperCase().slice(0,2) || 'SA';

  return (
    <div className="flex min-h-screen bg-slate-50">
      {/* Sidebar */}
      <aside className="w-60 bg-slate-900 flex flex-col fixed h-full z-50">
        <div className="p-5 border-b border-slate-700/50">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 bg-indigo-500 rounded-lg flex items-center justify-center text-sm">🏦</div>
            <div>
              <div className="text-white font-bold text-sm">LoanAdmin</div>
              <div className="text-slate-400 text-xs">Super Admin</div>
            </div>
          </div>
        </div>

        <nav className="flex-1 p-3 space-y-1">
          <p className="text-slate-500 text-xs font-semibold uppercase tracking-wider px-3 py-2">Main Menu</p>
          {NAV.map(n => (
            <NavLink key={n.to} to={n.to} className={({ isActive }) =>
              `flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                isActive ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:bg-slate-800 hover:text-white'
              }`}>
              <span>{n.icon}</span>{n.label}
            </NavLink>
          ))}
        </nav>

        <div className="p-3 border-t border-slate-700/50">
          <div className="flex items-center gap-3 p-2 bg-slate-800 rounded-lg mb-2">
            <div className="w-8 h-8 rounded-full bg-indigo-500 flex items-center justify-center text-xs font-bold text-white">{initials}</div>
            <div className="flex-1 min-w-0">
              <div className="text-white text-xs font-semibold truncate">{admin.name || 'Admin'}</div>
              <div className="text-slate-400 text-xs">Super Admin</div>
            </div>
          </div>
          <button onClick={() => { localStorage.clear(); navigate('/login'); }}
            className="w-full text-slate-400 hover:text-white text-xs py-2 hover:bg-slate-800 rounded-lg transition-colors">
            Sign Out
          </button>
        </div>
      </aside>

      {/* Main */}
      <main className="ml-60 flex-1"><Outlet /></main>
    </div>
  );
}
