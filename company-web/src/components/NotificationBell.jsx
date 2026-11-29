import { useState, useEffect, useRef, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../api';
import { Icon } from './ui';
import { timeAgo } from '../lib/format';

// Bell with an unread count and the employee's latest notifications. Polls every minute while the tab is visible.
export default function NotificationBell() {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState([]);
  const [unread, setUnread] = useState(0);
  const [loaded, setLoaded] = useState(false);
  const box = useRef(null);

  const load = useCallback(() => {
    api.get('/api/notifications?limit=8')
      .then((r) => { setItems(r.data.data || []); setUnread(r.data.unread || 0); })
      .catch(() => {})
      .finally(() => setLoaded(true));
  }, []);

  useEffect(() => {
    load();
    const timer = setInterval(() => { if (document.visibilityState === 'visible') load(); }, 60000);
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
      <button type="button" aria-label={`Notifications${unread ? `, ${unread} unread` : ''}`} aria-expanded={open} aria-haspopup="menu"
        onClick={() => { setOpen((o) => !o); if (!open) load(); }}
        className="relative w-9 h-9 rounded-lg flex items-center justify-center text-ink-700 hover:bg-grey-100 cursor-pointer">
        <Icon name="notifications" className="text-[22px]" />
        {unread > 0 && (
          <span className="absolute top-1 right-1 min-w-[17px] h-[17px] px-1 rounded-full bg-danger-text text-white text-[10px] font-bold flex items-center justify-center ring-2 ring-white">
            {unread > 9 ? '9+' : unread}
          </span>
        )}
      </button>
      {open && (
        <div role="menu" className="absolute right-0 mt-2 w-[22rem] max-w-[calc(100vw-2rem)] bg-white border border-grey-300 rounded-xl shadow-xl z-50 overflow-hidden animate-fade-in">
          <div className="flex items-center justify-between px-4 py-3 border-b border-grey-200">
            <span className="text-sm font-semibold text-ink-900">Notifications</span>
            {unread > 0 && <button type="button" className="text-xs font-medium text-blue-700 hover:underline cursor-pointer" onClick={readAll}>Mark all as read</button>}
          </div>
          <div className="max-h-[26rem] overflow-y-auto divide-y divide-grey-200">
            {loaded && items.length === 0 && (
              <div className="px-6 py-10 text-center">
                <Icon name="notifications_off" className="text-[28px] text-grey-400" />
                <p className="text-sm text-grey-600 mt-2">You're all caught up.</p>
              </div>
            )}
            {items.map((n) => (
              <button key={n.id} role="menuitem" type="button" onClick={() => openItem(n)}
                className={`w-full text-left px-4 py-3 flex gap-3 hover:bg-grey-50 cursor-pointer ${n.read_at ? '' : 'bg-blue-50/70'}`}>
                <span className={`mt-1.5 w-2 h-2 rounded-full shrink-0 ${n.read_at ? 'bg-transparent' : 'bg-blue-600'}`} />
                <span className="min-w-0">
                  <span className="block text-sm font-medium text-ink-900">{n.title}</span>
                  {n.body && <span className="block text-xs text-grey-600 mt-0.5 line-clamp-2">{n.body}</span>}
                  <span className="block text-[11px] text-grey-500 mt-1">{timeAgo(n.created_at)}</span>
                </span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
