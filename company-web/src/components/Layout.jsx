import { Outlet, NavLink, useNavigate } from 'react-router-dom';

export default function Layout() {
  const navigate = useNavigate();
  const user = JSON.parse(localStorage.getItem('user') || '{}');
  const isStaff = ['company_admin','manager','officer','viewer'].includes(user.role);
  const isAdmin = user.role === 'company_admin';
  const companyName = import.meta.env.VITE_COMPANY_NAME || 'Company Portal';
  const initials = user.name?.split(' ').map(n=>n[0]).join('').toUpperCase().slice(0,2) || '??';

  const NAV = [
    { to:'/dashboard',    icon:'📊', label:'Dashboard',     show: true },
    { to:'/applications', icon:'📄', label:'Applications',  show: true },
    { to:'/employees',    icon:'👥', label:'Employees',     show: isStaff },
    { to:'/reports',      icon:'📈', label:'Reports',       show: isStaff },
    { to:'/audit',        icon:'🔍', label:'Audit Log',     show: isAdmin },
  ];

  const ROLE_LABEL = { company_admin:'Company Admin', manager:'Manager', officer:'Loan Officer', viewer:'Viewer', customer:'Employee' };
  const ROLE_COLOR = { company_admin:'bg-indigo-100 text-indigo-700', manager:'bg-sky-100 text-sky-700', officer:'bg-amber-100 text-amber-700', viewer:'bg-slate-100 text-slate-600', customer:'bg-emerald-100 text-emerald-700' };

  return (
    <div className="flex min-h-screen bg-slate-50">
      <aside className="w-56 bg-slate-900 flex flex-col fixed h-full z-50">
        <div className="p-4 border-b border-slate-700/50">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 bg-sky-500 rounded-lg flex items-center justify-center text-sm flex-shrink-0">🏦</div>
            <div className="min-w-0">
              <div className="text-white font-bold text-xs truncate">{companyName}</div>
              <div className="text-slate-400 text-xs">{isStaff ? 'Staff Portal' : 'Employee Portal'}</div>
            </div>
          </div>
        </div>

        <nav className="flex-1 p-2.5 space-y-0.5 overflow-y-auto">
          {NAV.filter(n=>n.show).map(n => (
            <NavLink key={n.to} to={n.to} className={({isActive}) =>
              `flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                isActive ? 'bg-sky-600 text-white' : 'text-slate-400 hover:bg-slate-800 hover:text-white'
              }`}>
              <span className="text-base">{n.icon}</span>{n.label}
            </NavLink>
          ))}
        </nav>

        <div className="p-3 border-t border-slate-700/50">
          <div className="flex items-center gap-2.5 p-2 bg-slate-800 rounded-lg mb-2">
            <div className="w-7 h-7 rounded-full bg-sky-600 flex items-center justify-center text-xs font-bold text-white flex-shrink-0">{initials}</div>
            <div className="flex-1 min-w-0">
              <div className="text-white text-xs font-semibold truncate">{user.name}</div>
              <span className={`text-xs px-1.5 py-0.5 rounded font-medium ${ROLE_COLOR[user.role] || 'bg-slate-100 text-slate-600'}`}>
                {ROLE_LABEL[user.role] || user.role}
              </span>
            </div>
          </div>
          <button onClick={() => { localStorage.clear(); navigate('/login'); }}
            className="w-full text-slate-400 hover:text-white text-xs py-1.5 hover:bg-slate-800 rounded-lg transition-colors">
            Sign Out
          </button>
        </div>
      </aside>
      <main className="ml-56 flex-1"><Outlet /></main>
    </div>
  );
}
