import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ChevronLeft } from 'lucide-react';
import Toast from '@/components/Toast';
import { STATUSES, SEGMENTS, DELIVERY_FLAGS, api, daysBetween, money, todayStr } from '@/lib/weddings';

const COLUMNS = ['shot', 'editing', 'ready', 'delivered'];
const NEXT: Record<string, string> = { confirmed: 'shot', shot: 'editing', editing: 'ready', ready: 'delivered' };

export default function WeddingDeliveries() {
  const navigate = useNavigate();
  const [rows, setRows] = useState<any[]>([]);
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);
  const t = todayStr();

  const load = () => {
    // last 60 days of weddings
    const from = new Date(Date.now() - 60 * 86400000).toLocaleDateString('en-CA');
    api(`/api/weddings?from=${from}&to=${t}`).then(setRows).catch(() => setRows([]));
  };
  useEffect(load, []);

  const advance = async (b: any) => {
    try { await api(`/api/weddings/${b.id}/status`, 'PUT', { status: NEXT[b.status] }); load(); }
    catch (e: any) { setToast({ message: e.message, type: 'error' }); }
  };

  // weddings that happened but are still "confirmed" belong in the first column
  const inCol = (col: string) => rows.filter((b) => b.status === col || (col === 'shot' && b.status === 'confirmed'))
    .filter((b) => col !== 'delivered' || daysBetween(b.delivered_at || b.event_date, t) <= 14);

  return (
    <div className="space-y-4" dir="rtl">
      {toast && <Toast message={toast.message} type={toast.type} onClose={() => setToast(null)} />}
      <div>
        <h1 className="text-2xl font-bold text-gray-900">لوحة التسليمات</h1>
        <p className="text-sm text-gray-500">الهدف: التسليم خلال 5 أيام من الفرح — الحد الأقصى 7 أيام.</p>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
        {COLUMNS.map((col) => {
          const items = inCol(col);
          return (
            <div key={col} className="bg-gray-50 rounded-xl border border-gray-200 p-3 min-h-[200px]">
              <div className="flex items-center justify-between mb-3">
                <span className="font-bold text-sm flex items-center gap-2"><span className="w-2.5 h-2.5 rounded-full" style={{ background: STATUSES[col].dot }} />{STATUSES[col].label}</span>
                <span className="text-xs bg-white border border-gray-200 rounded-full px-2">{items.length}</span>
              </div>
              <div className="space-y-2">
                {items.map((b) => {
                  const daysLeft = daysBetween(t, b.delivery_due);
                  const flag = b.delivery_flag ? DELIVERY_FLAGS[b.delivery_flag] : null;
                  return (
                    <div key={b.id} className="bg-white rounded-lg border border-gray-200 p-3 shadow-sm">
                      <button onClick={() => navigate(`/weddings/bookings/${b.id}`)} className="font-bold text-sm text-right hover:text-indigo-600">{b.groom_name}</button>
                      <div className="text-xs text-gray-500">فرح {b.event_date} · {b.segments.map((s: string) => SEGMENTS[s]).join('، ') || '—'}</div>
                      {col !== 'delivered' ? (
                        <div className={`text-xs mt-1 ${flag?.color || 'text-gray-600'}`}>
                          {daysLeft >= 0 ? `باقي ${daysLeft} يوم على التسليم` : `متأخر ${-daysLeft} يوم`} {flag && flag.label !== 'ضمن المدة' ? `· ${flag.label}` : ''}
                        </div>
                      ) : <div className="text-xs text-green-700 mt-1">سُلّم {b.delivered_at}</div>}
                      {b.remaining > 0 && <div className="text-xs text-red-600 mt-1">متبقي عليه {money(b.remaining)}</div>}
                      {NEXT[b.status] && (
                        <button onClick={() => advance(b)} className="mt-2 w-full flex items-center justify-center gap-1 text-xs border border-gray-200 rounded-md py-1 hover:bg-gray-50">
                          نقل إلى: {STATUSES[NEXT[b.status]].label} <ChevronLeft className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
