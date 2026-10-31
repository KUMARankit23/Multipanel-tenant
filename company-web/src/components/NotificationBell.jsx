import { useState, useEffect, useRef, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../api';

// Bell with an unread badge and a dropdown of the employee's latest notifications.
export default function NotificationBell() {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState([]);
  const [unread, setUnread] = useState(0);
  const box = useRef(null);

  const load = useCallback(() => {
    api.get('/api/notifications?limit=8').then((r) => { setItems(r.data.data || []); setUnread(r.data.unread || 0); }).catch(() => {});
  }, []);

  useEffect(() => {
    load();
    const timer = setInterval(load, 60000);
    return () => clearInterval(timer);
  }, [load]);

  useEffect(() => {
    const onDoc = (e) => { if (box.current && !box.current.contains(e.target)) setOpen(false); };
    const onKey = (e) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', onDoc);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onDoc); document.removeEventListener('keydown', onKey); };
  }, []);

  async function openItem(n) {
    setOpen(false);
    if (!n.read_at) { await api.post(`/api/notifications/${n.id}/read`).catch(() => {}); load(); }
    if (n.application_id) navigate(`/applications/${n.application_id}`);
  }

  async function readAll() {
    await api.post('/api/notifications/read-all').catch(() => {});
    load();
  }

  return (
    <div className="relative" ref={box}>
      <button type="button" aria-label={`Notifications${unread ? `, ${unread} unread` : ''}`} aria-expanded={open}
        onClick={() => { setOpen((o) => !o); if (!open) load(); }}
        className="relative w-9 h-9 rounded border border-grey-300 flex items-center justify-center text-ink-700 hover:bg-grey-100">
        <span className="material-symbols-outlined text-[20px]">notifications</span>
        {unread > 0 && <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-danger-text text-surface-white text-[10px] font-bold flex items-center justify-center">{unread > 9 ? '9+' : unread}</span>}
      </button>
      {open && (
        <div role="menu" className="absolute right-0 mt-2 w-80 max-w-[90vw] bg-surface-white border border-grey-300 rounded-xl shadow-xl z-50 overflow-hidden">
          <div className="flex items-center justify-between px-4 py-2 border-b border-grey-300">
            <span className="text-xs font-semibold text-ink-900">Notifications</span>
            {unread > 0 && <button className="text-[11px] text-blue-700 underline" onClick={readAll}>Mark all read</button>}
          </div>
          <div className="max-h-96 overflow-y-auto divide-y divide-grey-300/60">
            {items.length === 0 && <div className="p-6 text-center text-xs text-grey-600">No notifications yet</div>}
            {items.map((n) => (
              <button key={n.id} role="menuitem" onClick={() => openItem(n)} className={`w-full text-left px-4 py-3 hover:bg-grey-100 ${n.read_at ? '' : 'bg-blue-100/40'}`}>
                <div className="text-xs font-semibold text-ink-900">{n.title}</div>
                {n.body && <div className="text-[11px] text-grey-600 mt-0.5 line-clamp-2">{n.body}</div>}
                <div className="text-[10px] text-grey-600 mt-1">{new Date(n.created_at).toLocaleString('en-IN')}</div>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
