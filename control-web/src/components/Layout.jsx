import { useEffect, useRef, useState } from 'react';
import { Outlet, NavLink, Link, useLocation, useNavigate } from 'react-router-dom';
import { Avatar, Icon, IconButton } from './ui';
import { endSession, getAdmin } from '../lib/session';

const NAV = [
  { to: '/dashboard', icon: 'space_dashboard', label: 'Platform overview' },
  { to: '/companies', icon: 'domain', label: 'Partner companies' },
  { to: '/audit', icon: 'history', label: 'Audit log' },
];

function Sidebar({ onNavigate }) {
  return (
    <div className="flex h-full flex-col bg-navy-950 text-white">
      <div className="h-16 shrink-0 px-5 flex items-center gap-3 border-b border-white/10">
        <span className="w-9 h-9 rounded-lg bg-blue-700 flex items-center justify-center shadow-sm"><Icon name="account_balance" className="text-[20px]" /></span>
        <div className="min-w-0">
          <div className="text-sm font-semibold leading-tight">Indi Rupee</div>
          <div className="text-[11px] text-white/60 leading-tight mt-0.5">Platform control plane</div>
        </div>
      </div>
      <nav aria-label="Main" className="flex-1 overflow-y-auto px-3 py-4 space-y-0.5">
        {NAV.map((n) => (
          <NavLink key={n.to} to={n.to} onClick={onNavigate}
            className={({ isActive }) => `flex items-center gap-3 h-10 px-3 rounded-lg text-sm transition-colors ${
              isActive ? 'bg-white/12 text-white font-semibold shadow-[inset_3px_0_0_#4FA3E8]' : 'text-white/70 hover:bg-white/6 hover:text-white'}`}>
            <Icon name={n.icon} className="text-[20px]" /><span>{n.label}</span>
          </NavLink>
        ))}
      </nav>
      <div className="px-5 py-4 border-t border-white/10 text-[11px] text-white/45 leading-relaxed">
        You see aggregate figures only. Employee records stay inside each company's own environment.
      </div>
    </div>
  );
}

function UserMenu({ admin }) {
  const [open, setOpen] = useState(false);
  const box = useRef(null);
  const navigate = useNavigate();
  useEffect(() => {
    const onDoc = (e) => { if (box.current && !box.current.contains(e.target)) setOpen(false); };
    const onKey = (e) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', onDoc);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onDoc); document.removeEventListener('keydown', onKey); };
  }, []);
  return (
    <div className="relative" ref={box}>
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-haspopup="menu" className="flex items-center gap-2.5 rounded-lg pl-1 pr-2 py-1 hover:bg-grey-100 cursor-pointer">
        <Avatar name={admin?.name || 'Super Admin'} size="sm" tone="dark" />
        <span className="hidden sm:flex flex-col items-start leading-tight">
          <span className="text-sm font-medium text-ink-900 max-w-[160px] truncate">{admin?.name || 'Super Admin'}</span>
          <span className="text-[11px] text-grey-600">Super Admin</span>
        </span>
        <Icon name="expand_more" className="text-[18px] text-grey-600" />
      </button>
      {open && (
        <div role="menu" className="absolute right-0 mt-2 w-64 rounded-xl border border-grey-300 bg-white shadow-xl z-50 overflow-hidden animate-fade-in">
          <div className="px-4 py-3 border-b border-grey-200"><div className="text-sm font-semibold truncate">{admin?.name}</div><div className="text-xs text-grey-600 truncate">{admin?.email}</div></div>
          <Link role="menuitem" to="/account" onClick={() => setOpen(false)} className="flex items-center gap-3 px-4 py-2.5 text-sm text-ink-900 hover:bg-grey-50 no-underline"><Icon name="manage_accounts" className="text-[18px] text-grey-600" />My account</Link>
          <button role="menuitem" type="button" onClick={() => { endSession(); navigate('/login', { replace: true }); }}
            className="w-full flex items-center gap-3 px-4 py-2.5 text-sm text-danger-text hover:bg-danger-fill cursor-pointer border-t border-grey-200"><Icon name="logout" className="text-[18px]" />Sign out</button>
        </div>
      )}
    </div>
  );
}

export default function Layout() {
  const admin = getAdmin();
  const [drawer, setDrawer] = useState(false);
  const location = useLocation();
  useEffect(() => { setDrawer(false); window.scrollTo(0, 0); }, [location.pathname]);

  return (
    <div className="min-h-screen bg-grey-100">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[200] focus:bg-white focus:px-3 focus:py-2 focus:rounded-lg">Skip to content</a>
      <aside className="hidden lg:block fixed inset-y-0 left-0 w-64 z-40"><Sidebar /></aside>
      {drawer && (
        <div className="lg:hidden fixed inset-0 z-[90]">
          <div className="absolute inset-0 bg-navy-950/50 animate-fade-in" onClick={() => setDrawer(false)} />
          <aside className="absolute inset-y-0 left-0 w-72 max-w-[85vw] shadow-2xl"><Sidebar onNavigate={() => setDrawer(false)} /></aside>
        </div>
      )}
      <div className="lg:pl-64">
        <header className="sticky top-0 z-30 h-16 bg-white/95 backdrop-blur border-b border-grey-300 flex items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-2 min-w-0">
            <IconButton icon="menu" label="Open navigation" className="lg:hidden -ml-2" onClick={() => setDrawer(true)} />
            <span className="text-sm text-grey-600 truncate">Super Admin control plane</span>
          </div>
          <UserMenu admin={admin} />
        </header>
        <main id="main" className="pb-16 min-w-0"><Outlet /></main>
      </div>
    </div>
  );
}
