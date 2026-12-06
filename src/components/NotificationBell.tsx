import React, { useEffect, useRef, useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { Bell, CheckCheck } from 'lucide-react';

const ago = (iso: string) => {
  const m = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (m < 1) return 'الآن';
  if (m < 60) return `قبل ${m} د`;
  const h = Math.round(m / 60);
  if (h < 24) return `قبل ${h} س`;
  return new Date(iso).toLocaleDateString('ar');
};

// Personal notifications: assignments, status updates on the work you follow, etc.
export default function NotificationBell() {
  const me = localStorage.getItem('studio_user_id');
  const navigate = useNavigate();
  const location = useLocation();
  const [data, setData] = useState<{ items: any[]; unread: number }>({ items: [], unread: 0 });
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  const load = () => { if (me) fetch(`/api/inbox/${me}`).then((r) => r.json()).then((d) => d?.items && setData(d)).catch(() => {}); };
  useEffect(() => {
    load();
    const t = setInterval(() => { if (document.visibilityState === 'visible') load(); }, 30000);
    // new notifications usually arrive with a sync
    const onSync = () => load();
    window.addEventListener('oscar-synced', onSync);
    return () => { clearInterval(t); window.removeEventListener('oscar-synced', onSync); };
  }, [me]);
  useEffect(() => { if (open) { setOpen(false); load(); } }, [location.pathname]);
  useEffect(() => {
    const close = (e: MouseEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen((o) => { if (o) load(); return false; }); };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, []);

  if (!me) return null;
  const openItem = async (n: any) => {
    if (!n.read_at) await fetch(`/api/inbox/item/${n.id}/read`, { method: 'PUT' }).catch(() => {});
    load();
    if (n.link) navigate(n.link);
  };
  const readAll = async () => { await fetch(`/api/inbox/${me}/read-all`, { method: 'PUT' }).catch(() => {}); load(); };

  return (
    <div className="relative" ref={box}>
      <button onClick={() => {
        const next = !open; setOpen(next);
        // opening the list counts as reading it: the red badge goes away (unread ones stay highlighted while the list is open)
        if (next && data.unread > 0) {
          setData((d) => ({ ...d, unread: 0 }));
          fetch(`/api/inbox/${me}/read-all`, { method: 'PUT' }).catch(() => {});
        }
      }} className="relative p-2 rounded-full hover:bg-gray-100" title="الإشعارات">
        <Bell className="w-5 h-5 text-gray-600" />
        {data.unread > 0 && (
          <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-red-500 text-white text-[10px] font-bold flex items-center justify-center">
            {data.unread > 9 ? '9+' : data.unread}
          </span>
        )}
      </button>
      {open && (
        <div className="absolute left-0 mt-2 w-80 max-w-[90vw] bg-white rounded-xl border border-gray-200 shadow-xl z-50 overflow-hidden" dir="rtl">
          <div className="flex items-center justify-between px-4 py-2.5 border-b border-gray-100">
            <span className="font-bold text-gray-900 text-sm">الإشعارات</span>
            {data.unread > 0 && <button onClick={readAll} className="flex items-center gap-1 text-xs text-indigo-600"><CheckCheck className="w-3.5 h-3.5" />تعليم الكل كمقروء</button>}
          </div>
          <div className="max-h-96 overflow-y-auto">
            {data.items.length === 0 && <p className="text-sm text-gray-400 text-center py-8">لا توجد إشعارات</p>}
            {data.items.map((n) => (
              <button key={n.id} onClick={() => openItem(n)} className={`w-full text-right px-4 py-3 border-b border-gray-50 hover:bg-gray-50 ${n.read_at ? '' : 'bg-indigo-50/60'}`}>
                <div className="flex items-start gap-2">
                  {!n.read_at && <span className="mt-1.5 w-2 h-2 rounded-full bg-indigo-500 shrink-0" />}
                  <div className="flex-1">
                    <div className="text-sm font-medium text-gray-900">{n.title}</div>
                    {n.body && <div className="text-xs text-gray-500 mt-0.5">{n.body}</div>}
                    <div className="text-[11px] text-gray-400 mt-1">{ago(n.created_at)}</div>
                  </div>
                </div>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
