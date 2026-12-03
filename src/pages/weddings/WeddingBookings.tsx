import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Plus, Search } from 'lucide-react';
import LoadingSpinner from '@/components/LoadingSpinner';
import BookingForm from '@/components/weddings/BookingForm';
import { STATUSES, SEGMENTS, DELIVERY_FLAGS, api, fmtDate, money, todayStr } from '@/lib/weddings';

export default function WeddingBookings() {
  const navigate = useNavigate();
  const [rows, setRows] = useState<any[] | null>(null);
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState('upcoming');
  const [adding, setAdding] = useState(false);

  const load = () => api('/api/weddings').then(setRows).catch(() => setRows([]));
  useEffect(() => { load(); }, []);

  const list = useMemo(() => {
    if (!rows) return [];
    const t = todayStr();
    let r = rows;
    if (filter === 'upcoming') r = r.filter((b) => b.event_date >= t && b.status !== 'cancelled');
    else if (filter === 'past') r = r.filter((b) => b.event_date < t).reverse();
    else if (filter !== 'all') r = r.filter((b) => b.status === filter);
    if (q.trim()) r = r.filter((b) => `${b.groom_name} ${b.phone || ''} ${b.venue || ''}`.includes(q.trim()));
    return r;
  }, [rows, q, filter]);

  if (!rows) return <LoadingSpinner />;

  return (
    <div className="space-y-5" dir="rtl">
      {adding && <BookingForm onClose={() => setAdding(false)} onSaved={(id) => navigate(`/weddings/bookings/${id}`)} />}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold text-gray-900">حجوزات الأفراح</h1>
        <button onClick={() => setAdding(true)} className="flex items-center gap-2 bg-indigo-600 text-white px-4 py-2 rounded-lg hover:bg-indigo-700"><Plus className="w-4 h-4" />حجز جديد</button>
      </div>

      <div className="flex flex-wrap gap-2 items-center">
        <div className="relative">
          <Search className="w-4 h-4 absolute right-3 top-2.5 text-gray-400" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="بحث باسم العريس أو الهاتف أو القاعة" className="border border-gray-300 rounded-lg pr-9 pl-3 py-2 text-sm w-72" />
        </div>
        {[['upcoming', 'القادمة'], ['past', 'السابقة'], ['all', 'الكل'], ...Object.entries(STATUSES).map(([k, v]) => [k, v.label])].map(([k, v]) => (
          <button key={k} onClick={() => setFilter(k)} className={`px-3 py-1.5 rounded-full text-xs border ${filter === k ? 'bg-gray-900 text-white border-gray-900' : 'bg-white text-gray-600 border-gray-300'}`}>{v}</button>
        ))}
      </div>

      <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 text-gray-600">
            <tr>
              <th className="text-right p-3">العريس</th><th className="text-right p-3">التاريخ</th><th className="text-right p-3">التغطية</th>
              <th className="text-right p-3">الحالة</th><th className="text-right p-3">الطاقم</th><th className="text-right p-3">المتبقي</th><th className="text-right p-3">التسليم</th>
            </tr>
          </thead>
          <tbody>
            {list.length === 0 && <tr><td colSpan={7} className="p-8 text-center text-gray-400">لا توجد حجوزات</td></tr>}
            {list.map((b) => (
              <tr key={b.id} onClick={() => navigate(`/weddings/bookings/${b.id}`)} className="border-t border-gray-100 hover:bg-gray-50 cursor-pointer">
                <td className="p-3 font-medium">{b.groom_name}<div className="text-xs text-gray-400">{b.venue}</div></td>
                <td className="p-3 whitespace-nowrap">{fmtDate(b.event_date)}<div className="text-xs text-gray-400">{b.start_time}</div></td>
                <td className="p-3 text-xs">{b.segments.map((s: string) => SEGMENTS[s]).join('، ') || '—'}</td>
                <td className="p-3"><span className={`text-xs px-2 py-0.5 rounded-full border ${STATUSES[b.status]?.color}`}>{STATUSES[b.status]?.label}</span></td>
                <td className="p-3">{Number(b.crew_count) || <span className="text-red-500 text-xs">لا أحد</span>}</td>
                <td className={`p-3 ${b.remaining > 0 ? 'text-red-600' : 'text-green-700'}`}>{money(b.remaining)}</td>
                <td className="p-3 text-xs">
                  {b.status === 'delivered' ? <span className="text-green-700">سُلّم</span>
                    : b.delivery_flag ? <span className={DELIVERY_FLAGS[b.delivery_flag].color}>{DELIVERY_FLAGS[b.delivery_flag].label}</span>
                    : <span className="text-gray-400">{b.delivery_due}</span>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
